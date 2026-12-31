import * as THREE from 'three/webgpu'
import { Game } from '../Game.js'
import { Events } from '../Events.js'
import { clamp, lerp, remap, remapClamp, smallestAngle } from '../utilities/maths.js'
import { AIR, ENGINE_STEP, getAirHold, getInertia, getParkingBrake, getSlopeHold, getTurn, getWheelieGrip } from './driving.js'
import { getDriftMotion, getDriftSide, getDriftSteer, getSlipAngle } from './drift.js'
import { Nitro } from './nitro.js'
import { Flood, getEngineDepth, getFilled, getLift, getRighting, getSkim, getSkimLift, getSoaked, getWaterDrag, getWadingPower, WATER } from './wading.js'
import { getBump, getDug, getFooting } from './surfaces.js'
import { HARD } from '../Land/underfoot.js'
import { CRASH } from '../Cars/damage/crash.js'
import { getWheelY } from '../../data/cars.js'

export class PhysicsVehicle
{
    constructor()
    {
        this.game = Game.getInstance()

        this.events = new Events()

        this.idleBrake = 0.06
        this.reverseBrake = 0.4

        this.sideward = new THREE.Vector3(0, 0, 1)
        this.upward = new THREE.Vector3(0, 1, 0)
        this.forward = new THREE.Vector3(1, 0, 0)
        this.position = new THREE.Vector3(0, 4, 0)
        this.quaternion = new THREE.Quaternion()
        this.velocity = new THREE.Vector3()
        this.direction = this.forward.clone()
        this.speed = 0
        this.xzSpeed = 0

        this.readCar(this.game.cars.tuned)

        // Debug
        if(this.game.debug.active)
        {
            this.debugPanel = this.game.physics.debugPanel.addFolder({
                title: 'Vehicle',
                expanded: true,
            })

            this.debugPanel.addBinding(this, 'steeringAmplitude', { min: 0, max: Math.PI * 0.5, step: 0.01 })
            this.debugPanel.addBinding(this, 'engineForceAmplitude', { min: 1, max: 20, step: 1 })
            this.debugPanel.addBinding(this, 'boostMultiplier', { min: 1, max: 5, step: 0.01 })
            this.debugPanel.addBinding(this, 'topSpeed', { min: 0, max: 20, step: 0.1 })
            this.debugPanel.addBinding(this, 'topSpeedBoost', { min: 0, max: 20, step: 0.1 })
            this.debugPanel.addBinding(this, 'brakeAmplitude', { min: 0, max: 200, step: 0.01 })
            this.debugPanel.addBinding(this, 'idleBrake', { min: 0, max: 1, step: 0.001 })
            this.debugPanel.addBinding(this, 'reverseBrake', { min: 0, max: 1, step: 0.001 })

            this.debugPanel.addBinding(this.suspensionsHeights, 'low', { min: 0, max: 2, step: 0.01 })
            this.debugPanel.addBinding(this.suspensionsHeights, 'mid', { min: 0, max: 2, step: 0.01 })
            this.debugPanel.addBinding(this.suspensionsHeights, 'high', { min: 0, max: 2, step: 0.01 })

            this.debugPanel.addBinding(this.suspensionsStiffness, 'low', { min: 0, max: 100, step: 0.1 })
            this.debugPanel.addBinding(this.suspensionsStiffness, 'mid', { min: 0, max: 100, step: 0.1 })
            this.debugPanel.addBinding(this.suspensionsStiffness, 'high', { min: 0, max: 100, step: 0.1 })
        }

        this.setChassis()
        this.controller = this.game.physics.world.createVehicleController(this.chassis.physical.body)
        this.setWheels()
        this.setDrift()
        this.setNitro()
        this.setWater()
        this.setStop()
        this.setUpsideDown()
        this.setStuck()
        // this.setBackWheel()
        this.setFlip()

        this.game.physics.events.on('beforeStep', (delta) =>
        {
            this.updatePrePhysics(delta)
        })
        this.game.physics.events.on('afterStep', (delta) =>
        {
            this.measure(delta)
        })
        this.game.ticker.events.on('tick', () =>
        {
            this.updatePostPhysics()
        }, 5)
    }

    readCar(car)
    {
        this.car = car
        this.steeringAmplitude = car.steering
        this.engineForceAmplitude = car.engine.force * car.mass / 2.5
        this.boostMultiplier = car.engine.boost
        this.topSpeed = car.engine.topSpeed
        this.topSpeedBoost = car.engine.topSpeedBoost
        this.brakeAmplitude = car.engine.brake * car.mass / 2.5
        this.suspensionsHeights = car.wheels.heights
        this.suspensionsStiffness = car.wheels.stiffness

        // From the middle of the chassis to the ground, and the whole height
        this.clearance = car.wheels.radius - getWheelY(car.wheels)
        this.height = this.clearance + Math.max(...car.colliders.map(({ size, y }) => y + size[1]))
    }

    /**
     * Another car on the same body, so everything that holds on to it keeps working
     */
    setCar(car)
    {
        this.readCar(car)

        const { physical } = this.chassis
        this.game.physics.setColliders(physical, this.getChassisDescription())
        physical.body.recomputeMassPropertiesFromColliders()
        this.chassis.mass = physical.body.mass()

        this.wheels.readCar()
        this.wheels.updateSettings()

        this.nitro.charge = 0
        this.drift.strength = 0
        this.drift.side = 0

        // On its wheels, whatever the height of the previous one
        this.moveTo(this.position.clone().add(new THREE.Vector3(0, 1, 0)), this.yRotation)
    }

    getChassisDescription()
    {
        // All the weight is in the first one, low enough to stay on the wheels
        return {
            friction: 0.4,
            colliders: this.car.colliders.map(({ size, x = 0, y, bumper }, i) => ({
                shape: 'cuboid',
                parameters: size,
                position: { x, y, z: 0 },
                mass: i === 0 ? this.car.mass : 0,
                ...(i === 0 && { centerOfMass: { x: 0, y: this.car.centerOfMass, z: 0 }, inertia: getInertia(this.car) }),
                ...(bumper && { category: 'bumper' }),
            })),
            onCollision: (force, position, hit) =>
            {
                this.game.audio.groups.get('hitDefault').playRandomNext(force, position)
                this.reportCrash(hit)
            }
        }
    }

    setChassis()
    {
        this.chassis = {}
        const object = this.game.objects.add(null, {
            ...this.getChassisDescription(),
            type: 'dynamic',
            position: this.position,
            rotation: new THREE.Quaternion().setFromAxisAngle(new THREE.Euler(0, 1, 0), Math.PI * 0),
            canSleep: false,
        })
        this.chassis.physical = object.physical
        this.chassis.physical.hasOwnWater = true
        this.chassis.physical.body.enableCcd(true)
        this.chassis.mass = this.chassis.physical.body.mass()
    }

    /** What the bodywork feels: a crash, or something hard that scratches along it */
    reportCrash(hit)
    {
        const jolt = hit.impulse / this.chassis.mass
        const isCrash = jolt > CRASH.softest

        if(!isCrash && this.xzSpeed < CRASH.scratching)
            return

        const place = hit.getPlace()
        if(place)
            this.events.trigger(isCrash ? 'crash' : 'scratch', [ { jolt, ...place } ])
    }

    setWheels()
    {
        // Setup
        this.wheels = {}
        this.wheels.inContactCount = 0
        this.wheels.justTouchedCount = 0
        this.wheels.iceRatio = 0 // From 0 to 1, how much of the grip the ice takes
        this.wheels.items = []

        // Create wheels
        for(let i = 0; i < 4; i++)
        {
            const wheel = {}

            wheel.inContact = false
            wheel.wasInContact = false
            wheel.contactPoint = null
            wheel.ground = HARD // What it stands on
            wheel.footing = getFooting(HARD) // What that does to it
            wheel.dug = 0 // How far it has dug itself in
            wheel.suspensionLength = null
            wheel.suspensionState = 'low'
            wheel.lastTouchTime = this.game.ticker.elapsed

            // Default wheel with random parameters
            this.controller.addWheel(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), 1, 1)

            // Base position
            wheel.basePosition = new THREE.Vector3()

            this.wheels.items.push(wheel)
        }

        // Settings
        this.wheels.settings = {
            directionCs: { x: 0, y: -1, z: 0 },
            axleCs: { x: 0, y: 0, z: 1 },
            maxSuspensionTravel: 2,
        }

        this.wheels.readCar = () =>
        {
            const { front, back, z, radius } = this.car.wheels
            Object.assign(this.wheels.settings, this.car.grip, { front, back, z, radius })
        }

        this.wheels.readCar()

        this.wheels.updateSettings = () =>
        {
            this.wheels.perimeter = this.wheels.settings.radius * Math.PI * 2

            const { front, back, z } = this.wheels.settings
            const wheelsPositions = [ [ front, z ], [ front, - z ], [ back, z ], [ back, - z ] ]

            let i = 0
            for(const wheel of this.wheels.items)
            {
                wheel.basePosition.set(wheelsPositions[i][0], 0, wheelsPositions[i][1])
                
                this.controller.setWheelDirectionCs(i, this.wheels.settings.directionCs)
                this.controller.setWheelAxleCs(i, this.wheels.settings.axleCs)
                this.controller.setWheelRadius(i, this.wheels.settings.radius)
                this.controller.setWheelChassisConnectionPointCs(i, wheel.basePosition)
                this.controller.setWheelFrictionSlip(i, this.wheels.settings.frictionSlip)
                this.controller.setWheelMaxSuspensionForce(i, this.wheels.settings.maxSuspensionForce)
                this.controller.setWheelMaxSuspensionTravel(i, this.wheels.settings.maxSuspensionTravel)
                this.controller.setWheelSideFrictionStiffness(i, this.wheels.settings.sideFrictionStiffness)
                this.controller.setWheelSuspensionCompression(i, this.wheels.settings.suspensionCompression)
                this.controller.setWheelSuspensionRelaxation(i, this.wheels.settings.suspensionRelaxation)

                i++
            }
        }

        this.wheels.updateSettings()

        // Debug
        if(this.game.debug.active)
        {
            this.debugPanel.addBlade({ view: 'separator' })
            this.debugPanel.addBinding(this.wheels.settings, 'radius', { min: 0, max: 1, step: 0.01 }).on('change', this.wheels.updateSettings)
            this.debugPanel.addBinding(this.wheels.settings, 'frictionSlip', { min: 0, max: 1, step: 0.01 }).on('change', this.wheels.updateSettings)
            this.debugPanel.addBinding(this.wheels.settings, 'maxSuspensionForce', { min: 0, max: 1000, step: 1 }).on('change', this.wheels.updateSettings)
            this.debugPanel.addBinding(this.wheels.settings, 'maxSuspensionTravel', { min: 0, max: 2, step: 0.01 }).on('change', this.wheels.updateSettings)
            this.debugPanel.addBinding(this.wheels.settings, 'sideFrictionStiffness', { min: 0, max: 10, step: 0.01 }).on('change', this.wheels.updateSettings)
            this.debugPanel.addBinding(this.wheels.settings, 'suspensionCompression', { min: 0, max: 30, step: 0.01 }).on('change', this.wheels.updateSettings)
            this.debugPanel.addBinding(this.wheels.settings, 'suspensionRelaxation', { min: 0, max: 10, step: 0.01 }).on('change', this.wheels.updateSettings)
        }
    }

    setDrift()
    {
        this.steer = 0
        this.drift = {}
        this.drift.strength = 0
        this.drift.slipAngle = 0
        this.drift.side = 0
        this.drift.against = 0
        this.drift.entrySpeed = 0

        this.drift.update = (delta) =>
        {
            const { player } = this.game
            const { drift: settings } = this.car

            // Not while going backward, unless the slide itself turned the car that far
            const slipAngle = getSlipAngle(this.forward, this.velocity)
            const canSlide = this.wheels.inContactCount >= 2 && this.xzSpeed > settings.minSpeed && Math.abs(slipAngle) < (this.drift.side ? 2.2 : 1.3)

            // From one side to the other is still the same slide
            if(this.drift.side === 0)
                this.drift.entrySpeed = this.xzSpeed

            const holding = player.drifting && canSlide
            const { side, against } = getDriftSide(this.drift, { steering: player.steering, holding, slipAngle }, delta, settings)
            this.drift.side = side
            this.drift.against = against

            const isSliding = side !== 0
            this.drift.strength += ((isSliding ? 1 : 0) - this.drift.strength) * Math.min(1, (isSliding ? settings.engage : settings.release) * delta)

            if(this.drift.strength < 0.001)
            {
                this.drift.strength = 0
                this.drift.slipAngle = 0
                return
            }

            this.drift.slipAngle = slipAngle

            // Also while the grip comes back, to leave the slide without losing speed
            if(!canSlide)
                return

            const { steering, accelerating } = player
            const { path, yaw, gain } = getDriftMotion({ side, steering, accelerating, slipAngle, speed: this.xzSpeed, entrySpeed: this.drift.entrySpeed, topSpeed: this.getTopSpeed() }, settings)
            const body = this.chassis.physical.body

            // Swing the back around
            const angularVelocity = body.angvel()
            angularVelocity.y = lerp(angularVelocity.y, yaw, this.drift.strength)
            body.setAngvel(angularVelocity)

            // Curve the path
            const amount = this.drift.strength * delta
            this.curvePath(path * amount, 1 + gain * amount / Math.max(1, this.xzSpeed))
        }
    }

    /** Where the engine alone takes the car */
    getTopSpeed()
    {
        return lerp(this.topSpeed, this.topSpeedBoost, this.game.player.boosting)
    }

    /** Turns the way the car goes, seen from above */
    curvePath(angle, growth = 1)
    {
        const body = this.chassis.physical.body
        const linearVelocity = body.linvel()
        const cos = Math.cos(angle) * growth
        const sin = Math.sin(angle) * growth
        const { x, z } = linearVelocity
        linearVelocity.x = x * cos + z * sin
        linearVelocity.z = z * cos - x * sin
        body.setLinvel(linearVelocity)
    }

    /** The car turns at once, also at top speed and on its back wheels. See getTurn */
    assistSteering(delta)
    {
        const { steering } = this.game.player
        const grip = (1 - this.drift.strength) * (1 - this.wheels.iceRatio)

        if(this.wheels.inContactCount < 2 || !this.goingForward || this.upsideDown.active || grip === 0)
            return

        const body = this.chassis.physical.body
        const angularVelocity = body.angvel()
        const { yaw, path, easing } = getTurn({
            steering,
            steer: this.steer,
            speed: this.xzSpeed,
            slipAngle: getSlipAngle(this.forward, this.velocity),
            yaw: angularVelocity.y,
        }, this.car.turn)

        if(easing === 0)
            return

        angularVelocity.y = lerp(angularVelocity.y, yaw, Math.min(1, easing * grip * delta))
        body.setAngvel(angularVelocity)
        this.curvePath(path * grip * delta)
    }

    /** Off the ground, the car gets ready to land on its wheels, unless a flip is wanted. See getAirHold */
    levelInAir(delta)
    {
        // Only the front or the back pushed up: that is how flips are made
        const { suspensions } = this.game.player
        if(suspensions.some(state => state !== suspensions[0]))
            this.flip.wanted = true
        else if(this.wheels.inContactCount === 4)
            this.flip.wanted = false

        if(this.wheels.inContactCount > 0 || this.water.soaked > 0)
            return

        const body = this.chassis.physical.body
        const angularVelocity = new THREE.Vector3().copy(body.angvel())

        if(this.flip.wanted)
        {
            // Front right and back right. Goes on turning as long as the key is held
            const direction = (suspensions[0] !== 'low') - (suspensions[2] !== 'low')
            const missing = AIR.flipRate - angularVelocity.dot(this.sideward) * direction
            if(direction !== 0 && missing > 0)
                body.setAngvel(angularVelocity.addScaledVector(this.sideward, direction * Math.min(missing, AIR.flipPush * delta)))
            return
        }

        const { pitch, roll } = getAirHold({
            climb: Math.atan2(this.velocity.y, this.xzSpeed),
            pitch: Math.asin(clamp(this.forward.y, - 1, 1)),
            roll: - Math.asin(clamp(this.sideward.y, - 1, 1)),
            pitchRate: angularVelocity.dot(this.sideward),
            rollRate: angularVelocity.dot(this.forward),
            up: this.upward.y,
        })

        angularVelocity.addScaledVector(this.sideward, pitch * delta).addScaledVector(this.forward, roll * delta)
        body.setAngvel(angularVelocity)
    }

    setNitro()
    {
        this.nitro = new Nitro()
    }

    /** The fire of the nitro pushes the car over the speed of its engine */
    burnNitro(delta)
    {
        const { accelerating, boosting } = this.game.player
        const wasBurning = this.nitro.burning
        const burning = this.nitro.update(delta, { accelerating, boosting, failed: this.flood.failed })

        if(burning !== wasBurning)
            this.events.trigger(burning ? 'nitroStart' : 'nitroEnd')

        // Needs the road to push against, or every jump would go further, and a slide only costs speed
        if(!burning || this.wheels.inContactCount < 3)
            return

        const { push, topSpeed } = this.car.nitro
        const strength = push * this.chassis.mass * remapClamp(this.speed, topSpeed * 0.75, topSpeed, 1, 0)
            * (1 - this.drift.strength) * getWadingPower(this.water.soaked, this.car.floats, this.flood.level)
        this.chassis.physical.body.applyImpulse(this.forward.clone().multiplyScalar(strength * delta), true)
    }

    /**
     * The sea is a floor under 1.2 m of water. Cars with a snorkel drive on it, the others skim, swim and sink.
     * Each corner of the car has its own share of water under it, so it pitches and rolls with the waves
     */
    setWater()
    {
        this.water = {}
        this.water.depth = 0 // Above the ground the car stands on, in metres
        this.water.soaked = 0 // Share of the car that is in it
        this.water.level = this.game.water.surfaceElevation // Height of the surface where the car is
        this.water.skim = 0 // From 0 to 1, how much it slides over the water
        this.water.isFrozen = false
        this.water.isIn = false

        this.flood = new Flood()

        this.water.update = (delta) =>
        {
            const { water, world, ticker } = this.game

            this.water.isFrozen = world.waterSurface?.iceRatio.value > 0.5
            const flow = water.getFlow(this.position.x, this.position.z)
            this.water.level = water.getLevel(this.position.x, this.position.z, flow)
            this.water.depth = this.water.isFrozen ? 0 : Math.max(0, this.water.level - (this.position.y - this.clearance))
            this.water.soaked = getSoaked(this.water.depth, this.height)
            this.water.skim = 0

            // In with a splash, whether it drives or falls
            if(this.water.depth > 0.12 && !this.water.isIn)
            {
                this.water.isIn = true
                const strength = Math.min(1, Math.max(0, - this.velocity.y) / 9 + this.xzSpeed / 26)
                if(strength > 0.12)
                    this.events.trigger('splash', [ strength ])
            }
            else if(this.water.depth < 0.03)
                this.water.isIn = false

            if(this.water.soaked > 0)
            {
                this.water.resist(delta, flow)
                this.water.carry(delta, flow)
            }

            // It is the engine that must not get wet, wherever that is on this car and however the car lies
            const wet = this.water.isFrozen ? - Infinity : getEngineDepth({
                surface: this.water.level,
                position: this.position,
                forward: this.forward,
                upward: this.upward,
            }, this.car.intake)
            const event = this.flood.update(delta / ticker.defaultScale, wet)
            if(event)
                this.events.trigger(event === 'failure' ? 'engineFailure' : 'engineWarning')
        }

        /** Water is slow to get out of the way. It takes the car along where it runs, and holds it more sideways */
        this.water.resist = (delta, flow) =>
        {
            const { body } = this.chassis.physical
            const { soaked } = this.water
            const swims = this.car.floats

            const linearVelocity = body.linvel()
            const angularVelocity = body.angvel()

            const [ x, z ] = [ linearVelocity.x - flow.x, linearVelocity.z - flow.z ]
            const speed = Math.hypot(x, z)
            const long = Math.hypot(this.forward.x, this.forward.z) || 1
            const [ frontX, frontZ ] = [ this.forward.x / long, this.forward.z / long ]
            const along = x * frontX + z * frontZ
            const across = z * frontX - x * frontZ

            if(swims)
                this.water.skim = getSkim(along, this.forward, this.upward)

            const drag = getWaterDrag(soaked, speed, delta, swims, this.water.skim)
            let front = along * drag
            const side = across * drag ** WATER.keel

            const calm = Math.exp(- soaked * WATER.damping * delta)
            angularVelocity.x *= calm
            angularVelocity.z *= calm

            if(swims)
            {
                const righting = getRighting(soaked, this.upward, this.forward, this.flood.filled)
                angularVelocity.x += righting.x * delta
                angularVelocity.z += righting.z * delta
            }

            // Wheels with nothing to stand on still turn in the water: enough to get back to the beach in time
            const paddles = 1 - this.wheels.inContactCount / 4
            if(swims && !this.flood.failed && paddles > 0)
            {
                const { accelerating, steering } = this.game.player
                front += accelerating * soaked * paddles * WATER.paddle * delta
                angularVelocity.y += (steering * Math.sign(accelerating) * WATER.rudder - angularVelocity.y) * (1 - calm) * paddles
            }

            linearVelocity.x = flow.x + frontX * front - frontZ * side
            linearVelocity.z = flow.z + frontZ * front + frontX * side

            body.setLinvel(linearVelocity, true)
            body.setAngvel(angularVelocity, true)
        }

        const corner = new THREE.Vector3()
        const arm = new THREE.Vector3()

        /** The water carries what is in it, corner by corner, and brakes how each one bobs */
        this.water.carry = (delta, flow) =>
        {
            const { water, physics } = this.game
            const { body } = this.chassis.physical
            const swims = this.car.floats
            const gravity = - physics.world.gravity.y
            const share = this.chassis.mass / 4 * delta
            const linearVelocity = body.linvel()
            const angularVelocity = body.angvel()
            const middle = body.worldCom()
            const half = this.height / 2 * Math.max(Math.abs(this.upward.y), 0.5)
            const forwardSpeed = this.velocity.dot(this.forward)

            for(const { basePosition } of this.wheels.items)
            {
                corner.set(basePosition.x, this.height / 2 - this.clearance, basePosition.z).applyQuaternion(this.quaternion).add(this.position)
                const soaked = clamp((water.getLevel(corner.x, corner.z, flow) - corner.y + half) / (half * 2), 0, 1)
                if(soaked === 0)
                    continue

                arm.copy(corner).sub(middle)
                const rising = linearVelocity.y + angularVelocity.z * arm.x - angularVelocity.x * arm.z
                const filled = getFilled(this.flood.filled, basePosition.x * this.car.intake[0] > 0)
                const lift = getLift(soaked, swims, filled) + getSkimLift(soaked, forwardSpeed, this.water.skim, gravity)
                const force = gravity * lift - WATER.damping * soaked * (rising - water.getRise(corner.x, corner.z, flow))
                body.applyImpulseAtPoint({ x: 0, y: force * share, z: 0 }, corner, true)
            }
        }
    }

    /** What kind of ground is under a wheel. Bridges and ramps stand above the land */
    getGround({ contactPoint, inContact }, weather)
    {
        const { land } = this.game

        if(!land || !inContact || contactPoint.y > land.getHeight(contactPoint.x, contactPoint.z) + 0.2)
            return HARD

        return land.underfoot.at(contactPoint.x, contactPoint.z, weather)
    }

    /** Feels the ground under each wheel, before the controller works with it */
    updateFootings(delta)
    {
        const { player, nature, atmosphere } = this.game
        const wetness = this.water.depth > 0 ? 1 : atmosphere?.wetness.value ?? 0
        const weather = { cover: nature?.cover.value ?? 0, wetness }
        const spin = Math.abs(player.accelerating) * remapClamp(this.xzSpeed, 0, 2.5, 1, 0)

        for(const wheel of this.wheels.items)
        {
            wheel.ground = this.getGround(wheel, weather)
            wheel.footing = getFooting(wheel.ground, { offRoad: this.car.offRoad, speed: this.xzSpeed, wetness, dug: wheel.dug })
            wheel.dug = wheel.inContact ? getDug(wheel.dug, { spin, sink: wheel.footing.sink, speed: this.xzSpeed }, delta) : 0
        }
    }

    /** Soft ground and puddles brake the car. If they are only under one side, they pull it over there */
    resistGround(delta)
    {
        if(this.xzSpeed < 0.01)
            return

        const { body } = this.chassis.physical
        const { x, z } = body.linvel()
        const { y } = body.worldCom()

        // Fades out with the last bit of speed, so it never pushes the car back
        const strength = this.chassis.mass / 4 * delta * Math.min(1, this.xzSpeed) / this.xzSpeed * (1 - this.drift.strength * 0.6)

        for(const { inContact, contactPoint, footing } of this.wheels.items)
        {
            if(!inContact || !footing.drag)
                continue

            const force = - footing.drag * strength
            body.applyImpulseAtPoint({ x: x * force, y: 0, z: z * force }, { x: contactPoint.x, y, z: contactPoint.z }, true)
        }
    }

    setStop()
    {
        this.stop = {}
        this.stop.active = true
        this.stop.lowThreshold = 0.04
        this.stop.highThreshold = 0.7

        this.stop.test = () =>
        {

            if(this.speed < this.stop.lowThreshold)
            {
                if(!this.stop.active)
                {
                    this.stop.active = true
                    this.events.trigger('stop')
                }
            }
            else if(this.speed > this.stop.highThreshold)
            {
                if(this.stop.active)
                {
                    this.stop.active = false
                    this.events.trigger('start')
                }
            }
        }
    }

    setUpsideDown()
    {
        this.upsideDown = {}
        this.upsideDown.active = false
        this.upsideDown.ratio = 0
        this.upsideDown.threshold = 0.3

        this.upsideDown.test = () =>
        {
            this.upsideDown.ratio = this.upward.dot(new THREE.Vector3(0, - 1, 0)) * 0.5 + 0.5

            if(this.upsideDown.ratio > this.upsideDown.threshold)
            {
                if(!this.upsideDown.active)
                {
                    this.upsideDown.active = true
                    this.events.trigger('upsideDown', [ this.upsideDown.ratio ])
                }
            }
            else
            {
                if(this.upsideDown.active)
                {
                    this.upsideDown.active = false
                    this.events.trigger('rightSideUp')
                }
            }
        }
    }

    setStuck()
    {
        this.stuck = {}
        this.stuck.durationTest = 3
        this.stuck.durationSaved = 0
        this.stuck.savedItems = []
        this.stuck.distance = 0
        this.stuck.distanceThreshold = 0.5
        this.stuck.active = false

        this.stuck.accumulate = (traveled, time) =>
        {
            this.stuck.savedItems.unshift([traveled, time])
            this.stuck.distance = 0
            this.stuck.durationSaved = 0

            for(let i = 0; i < this.stuck.savedItems.length; i++)
            {
                const item = this.stuck.savedItems[i]

                if(this.stuck.durationSaved >= this.stuck.durationTest)
                {
                    this.stuck.savedItems.splice(i)
                    break
                }
                else
                {
                    this.stuck.distance += item[0]
                    this.stuck.durationSaved += item[1]
                }
            }
        }

        this.stuck.test = () =>
        {
            if(this.stuck.durationSaved >= this.stuck.durationTest && this.stuck.distance < this.stuck.distanceThreshold)
            {
                if(!this.stuck.active)
                {
                    this.stuck.active = true
                    this.events.trigger('stuck')
                }
            }
            else
            {
                if(this.stuck.active)
                {
                    this.stuck.active = false
                    this.events.trigger('unstuck')
                }
            }
        }
    }

    // setBackWheel()
    // {
    //     this.backWheel = {}
    //     this.backWheel.active = false
    //     this.backWheel.test = () =>
    //     {
    //         if(
    //             this.zRotation > 1 && this.zRotation < 1.7 &&
    //             this.wheels.items[2].inContact && this.wheels.items[3].inContact
    //         )
    //         {
    //             if(!this.backWheel.active)
    //             {
    //                 this.backWheel.active = true
    //                 this.events.trigger('backWheel', [ this.backWheel.active ])
    //             }
    //         }
    //         else
    //         {
    //             if(this.backWheel.active)
    //             {
    //                 this.backWheel.active = false
    //                 this.events.trigger('backWheel', [ this.backWheel.active ])
    //             }
    //         }
    //     }
    // }

    setFlip()
    {
        this.flip = {}
        this.flip.force = 5
        this.flip.wanted = false
        let inAir = false
        
        let previousXAngle = 0
        let accumulatedXAngle = 0

        let previousZAngle = 0
        let accumulatedZAngle = 0

        this.flip.test = () =>
        {
            // Every wheel stop touching
            if(this.wheels.inContactCount === 0)
            {
                // Wasn't in the air => Start
                if(!inAir)
                {
                    inAir = true
                    
                    previousXAngle = this.xRotation
                    accumulatedXAngle = 0
                    
                    previousZAngle = this.zRotation
                    accumulatedZAngle = 0
                }
            }

            // 4 wheels are touching
            if(this.wheels.inContactCount >= 4)
            {
                // Was in the air => stop
                if(inAir)
                {
                    inAir = false

                    if(
                        Math.abs(accumulatedXAngle) < 1 &&
                        Math.abs(accumulatedZAngle) > 5
                    )
                    {
                        this.events.trigger('flip', [ Math.sign(accumulatedZAngle) ])
                    }
                }
            }
            else
            {
                if(inAir)
                {
                    accumulatedXAngle += smallestAngle(previousXAngle, this.xRotation)
                    previousXAngle = this.xRotation

                    accumulatedZAngle += smallestAngle(previousZAngle, this.zRotation)
                    previousZAngle = this.zRotation
                }
            }
        }

        this.flip.jump = () =>
        {
            accumulatedXAngle = 0
            accumulatedZAngle = 0

            const up = new THREE.Vector3(0, 1, 0)
            const sidewardDot = up.dot(this.sideward)
            const forwardDot = up.dot(this.forward)
            const upwarddDot = up.dot(this.upward)
            
            const sidewardAbsolute = Math.abs(sidewardDot)
            const forwardAbsolute = Math.abs(forwardDot)
            const upwarddAbsolute = Math.abs(upwarddDot)

            const impulse = new THREE.Vector3(0, 1, 0).multiplyScalar(this.flip.force * this.chassis.mass)
            this.chassis.physical.body.applyImpulse(impulse)

            // Every car rolls over as fast as the first one, however heavy and wide it is
            const inertia = getInertia(this.car)

            // Upside down
            if(upwarddAbsolute > sidewardAbsolute && upwarddAbsolute > forwardAbsolute)
            {
                const torqueX = 2 * inertia.x
                const torque = new THREE.Vector3(torqueX, 0, 0)
                torque.applyQuaternion(this.chassis.physical.body.rotation())
                this.chassis.physical.body.applyTorqueImpulse(torque)
            }
            // On the side
            else
            {
                const torqueX = sidewardDot * inertia.x
                const torqueZ = - forwardDot * 2 * inertia.z
                const torque = new THREE.Vector3(torqueX, 0, torqueZ)
                torque.applyQuaternion(this.chassis.physical.body.rotation())
                this.chassis.physical.body.applyTorqueImpulse(torque)
            }
        }

        if(this.game.debug.active)
        {
            this.debugPanel.addBinding(this.flip, 'force', { label: 'flipForce', min: 0, max: 10, step: 0.01 })
        }
    }

    moveTo(position, rotation = 0)
    {
        const quaternion = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotation)
        this.chassis.physical.body.setTranslation(position)
        this.chassis.physical.body.setRotation(quaternion)
        this.chassis.physical.body.setLinvel({ x: 0, y: 0, z: 0 })
        this.chassis.physical.body.setAngvel({ x: 0, y: 0, z: 0 })

        this.position.copy(position)
        this.flood.reset()
        this.events.trigger('move')
    }

    /** Before each step of the physics, that lasts so many seconds of game time */
    updatePrePhysics(delta)
    {
        // Drift and nitro
        this.drift.update(delta)
        this.burnNitro(delta)
        this.water.update(delta)
        this.assistSteering(delta)
        this.levelInAir(delta)
        const driftStrength = this.drift.strength

        // Engine force
        const overflowSpeed = Math.max(0, this.speed - this.getTopSpeed())
        let engineForce = (this.game.player.accelerating * (1 + this.game.player.boosting * this.boostMultiplier)) * this.engineForceAmplitude / (1 + overflowSpeed) * ENGINE_STEP

        // The slide has its own throttle
        engineForce *= 1 - driftStrength

        // Coughs before it dies
        engineForce *= getWadingPower(this.water.soaked, this.car.floats, this.flood.level)

        // All that power lifts the nose. It shouldn't stay up, wheels in the air don't steer
        const [ frontRight, frontLeft, backRight, backLeft ] = this.wheels.items
        if(!frontRight.inContact && !frontLeft.inContact)
            engineForce *= getWheelieGrip(this.getLift())

        // Brake
        let brake = this.game.player.braking

        if(!this.game.player.braking && Math.abs(this.game.player.accelerating) < 0.1)
            brake = this.idleBrake
    
        if(
            this.speed > 0.5 &&
            driftStrength < 0.5 && // Going sideways isn't going backward
            (
                (this.game.player.accelerating > 0 && !this.goingForward) ||
                (this.game.player.accelerating < 0 && this.goingForward)
            )
        )
        {
            brake = this.reverseBrake
            engineForce = 0
        }

        brake *= this.brakeAmplitude * delta

        // Brakes let go before a tall car goes over its own nose
        const [ leading, trailing ] = this.goingForward ? [ 0, 2 ] : [ 2, 0 ]
        const isTipping = !this.controller.wheelSuspensionForce(trailing) && !this.controller.wheelSuspensionForce(trailing + 1)
        if(isTipping)
        {
            // Where it is going to be in a moment, or it has too much swing by then
            const lift = this.getLift(leading) + this.sideward.dot(this.chassis.physical.body.angvel()) * 0.15
            brake *= remapClamp(this.goingForward ? - lift : lift, 0.1, 0.3, 1, 0)
        }

        // Steer
        this.steer = getDriftSteer(this.game.player.steering * this.steeringAmplitude, this.drift.slipAngle, driftStrength, this.car.drift)

        // Update wheels
        this.controller.setWheelSteering(0, this.steer)
        this.controller.setWheelSteering(1, this.steer)

        const { waterSurface } = this.game.world
        const { suspensions, twitch } = this.game.player
        this.wheels.iceRatio = 0
        this.updateFootings(delta)

        for(let i = 0; i < 4; i++)
        {
            const suspension = i === twitch && suspensions[i] === 'low' ? 'mid' : suspensions[i]
            this.controller.setWheelBrake(i, brake)
            this.controller.setWheelEngineForce(i, engineForce)
            this.controller.setWheelSuspensionStiffness(i, this.suspensionsStiffness[suspension])

            // Drift, loose ground and ice slip
            const wheel = this.wheels.items[i]
            const { grip, sink, rough } = wheel.footing
            let friction = lerp(this.wheels.settings.frictionSlip * grip, this.car.drift.friction, driftStrength)
            const groundObject = this.controller.wheelGroundObject(i)

            if(groundObject && waterSurface && groundObject.parent() === waterSurface.ice.physical.body)
            {
                this.wheels.iceRatio = waterSurface.iceRatio.value
                friction = lerp(friction, 0.04, this.wheels.iceRatio)
            }

            this.controller.setWheelFrictionSlip(i, friction)

            // A wheel that sinks in is closer to the ground, stones lift it
            const bump = rough ? rough * getBump(wheel.contactPoint.x, wheel.contactPoint.z) : 0
            this.controller.setWheelRadius(i, this.wheels.settings.radius - sink)
            this.controller.setWheelSuspensionRestLength(i, this.suspensionsHeights[suspension] + bump)

            // The controller takes this part of the sideways speed away in every step, however short that is
            this.controller.setWheelSideFrictionStiffness(i, this.wheels.settings.sideFrictionStiffness * delta / ENGINE_STEP)
        }

        this.updateController(delta)
        this.carryWeight(delta)
        this.resistGround(delta)
    }

    updateController(delta)
    {
        const { body } = this.chassis.physical
        const { y } = body.angvel()

        // The cars are tuned with a controller that runs in real time, slower than the rest of the physics
        // The wheels of a flat car on its roof would reach the ground from below, and hold it there
        const canStand = this.upward.y > - 0.3
        this.controller.updateVehicle(delta / this.game.ticker.defaultScale, undefined, canStand ? this.game.physics.categories.wheel : 0)

        // All four wheels turn the car back at once, which is more than it was off if the car turns easily
        const angularVelocity = body.angvel()
        angularVelocity.y = y + (angularVelocity.y - y) / this.car.inertia

        // Parked on uneven ground, it would come around bit by bit
        const isParked = this.wheels.inContactCount >= 3 && getParkingBrake(this.game.player.accelerating, this.xzSpeed) === 1
        if(isParked && Math.abs(angularVelocity.y) < 0.05)
            angularVelocity.y = 0

        body.setAngvel(angularVelocity, true)
    }

    /**
     * The tyres of the controller only hold what already moves, so a car would creep down any slope. And it
     * pushes at the start of a step while gravity pulls all along it, so a parked car would go up and down
     * with every frame that is a bit late. On the ground, gravity comes at once too, without what the tyres hold.
     */
    carryWeight(delta)
    {
        const { body } = this.chassis.physical
        body.resetForces(false)

        if(this.wheels.inContactCount < 3)
            return

        // The ground under the wheels, the body itself leans on its springs
        const ground = new THREE.Vector3()
        for(let i = 0; i < 4; i++)
        {
            if(this.wheels.items[i].inContact)
                ground.add(this.controller.wheelContactNormal(i))
        }
        ground.normalize()

        const front = this.forward.clone().projectOnPlane(ground).normalize()
        const side = this.sideward.clone().projectOnPlane(ground).normalize()

        const weight = - this.game.physics.world.gravity.y * this.chassis.mass
        const grip = (1 - this.drift.strength) * (1 - this.wheels.iceRatio)
        const brake = getParkingBrake(this.game.player.accelerating, this.xzSpeed)

        const pull = new THREE.Vector3(0, - 1, 0)
        pull.addScaledVector(side, getSlopeHold(side.y) * grip)
        pull.addScaledVector(front, getSlopeHold(front.y) * grip * brake)

        body.addForce({ x: 0, y: weight, z: 0 }, true)
        body.applyImpulse(pull.multiplyScalar(weight * delta), true)
    }

    /** How far the nose is up from the ground under the back wheels, as a sine. Or under the front ones, from 0 on */
    getLift(first = 2)
    {
        const wheel = this.wheels.items[first].inContact ? first : first + 1
        const normal = this.wheels.items[wheel].inContact && this.controller.wheelContactNormal(wheel)
        return normal ? this.forward.dot(normal) : this.forward.y
    }

    /** After each step of the physics: where the car is and how fast it goes, per second of game time */
    measure(delta)
    {
        const newPosition = new THREE.Vector3().copy(this.chassis.physical.body.translation())
        this.velocity.copy(newPosition).sub(this.position).divideScalar(delta)
        this.direction.copy(this.velocity).normalize()
        this.position.copy(newPosition)
        this.quaternion.copy(this.chassis.physical.body.rotation())
        this.sideward.set(0, 0, 1).applyQuaternion(this.quaternion)
        this.upward.set(0, 1, 0).applyQuaternion(this.quaternion)
        this.forward.set(1, 0, 0).applyQuaternion(this.quaternion)
        // this.speed = this.controller.currentVehicleSpeed()
        this.speed = this.velocity.length()
        this.xzSpeed = Math.hypot(this.velocity.x, this.velocity.z)
        this.forwardRatio = this.direction.dot(this.forward)
        this.goingForward = this.forwardRatio > 0.5
        this.forwardSpeed = this.speed * this.forwardRatio

        let inContactCount = 0
        for(let i = 0; i < 4; i++)
        {
            this.wheels.items[i].inContact = this.controller.wheelIsInContact(i)
            inContactCount += this.wheels.items[i].inContact ? 1 : 0
        }
        this.wheels.inContactCount = inContactCount
    }

    updatePostPhysics()
    {
        this.xRotation = new THREE.Euler().setFromQuaternion(this.quaternion, 'XYZ').x
        this.yRotation = new THREE.Euler().setFromQuaternion(this.quaternion, 'YXZ').y
        this.zRotation = new THREE.Euler().setFromQuaternion(this.quaternion, 'ZYX').z

        if(Math.abs(this.game.player.accelerating) > 0.5)
            this.stuck.accumulate(this.speed * this.game.ticker.deltaScaled, this.game.ticker.deltaScaled)

        let justTouched = false
        for(let i = 0; i < 4; i++)
        {
            const wheel = this.wheels.items[i]

            if(wheel.inContact && !wheel.wasInContact)
            {
                wheel.lastTouchTime = this.game.ticker.elapsed
                justTouched = true
            }

            wheel.wasInContact = wheel.inContact
            wheel.contactPoint = this.controller.wheelContactPoint(i)
            wheel.suspensionLength = this.controller.wheelSuspensionLength(i)
        }

        this.wheels.justTouchedCount = 0
        if(justTouched)
        {
            for(const wheel of this.wheels.items)
            {
                if(wheel.lastTouchTime > this.game.ticker.elapsed - 0.2)
                    this.wheels.justTouchedCount++
            }
        }

        this.stop.test()
        this.upsideDown.test()
        this.stuck.test()
        // this.backWheel.test()
        this.flip.test()
    }

    activate()
    {
        this.chassis.physical.body.setLinvel({ x: 0, y: 0, z: 0 })
        this.chassis.physical.body.setAngvel({ x: 0, y: 0, z: 0 })
        this.chassis.physical.body.setEnabled(true)
    }

    deactivate()
    {
        this.chassis.physical.body.setEnabled(false)
    }
}