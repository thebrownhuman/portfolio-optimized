import * as THREE from 'three/webgpu'
import { Game } from '../Game.js'
import { Events } from '../Events.js'
import { lerp, remap, remapClamp, smallestAngle } from '../utilities/maths.js'
import { getDriftMotion, getDriftSide, getDriftSteer, getSlipAngle } from './drift.js'
import { NitroTank } from './nitro.js'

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

        this.readCar(this.game.cars.current)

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
        this.setStop()
        this.setUpsideDown()
        this.setStuck()
        // this.setBackWheel()
        this.setFlip()

        this.game.ticker.events.on('tick', () =>
        {
            this.updatePrePhysics()
        }, 2)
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

        this.nitro.tank = new NitroTank(car.nitro.capacity)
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
                ...(i === 0 && { centerOfMass: { x: 0, y: this.car.centerOfMass, z: 0 } }),
                ...(bumper && { category: 'bumper' }),
            }))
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
            waterGravityMultiplier: 0,
            onCollision: (force, position) =>
            {
                this.game.audio.groups.get('hitDefault').playRandomNext(force, position)
            }
        })
        this.chassis.physical = object.physical
        this.chassis.physical.body.enableCcd(true)
        this.chassis.mass = this.chassis.physical.body.mass()
    }

    setWheels()
    {
        // Setup
        this.wheels = {}
        this.wheels.inContactCount = 0
        this.wheels.justTouchedCount = 0
        this.wheels.items = []

        // Create wheels
        for(let i = 0; i < 4; i++)
        {
            const wheel = {}

            wheel.inContact = false
            wheel.contactPoint = null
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

        this.drift.update = () =>
        {
            const { player, ticker } = this.game
            const { drift: settings } = this.car
            const delta = ticker.deltaScaled

            // Not while going backward, unless the slide itself turned the car that far
            const slipAngle = getSlipAngle(this.forward, this.velocity)
            const canSlide = this.wheels.inContactCount >= 2 && this.xzSpeed > settings.minSpeed && Math.abs(slipAngle) < (this.drift.side ? 2.2 : 1.3)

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

            const { steering, accelerating, boosting } = player
            const { path, yaw, gain } = getDriftMotion({ side, steering, accelerating, boosting, slipAngle, speed: this.xzSpeed }, settings)
            const body = this.chassis.physical.body

            // Swing the back around
            const angularVelocity = body.angvel()
            angularVelocity.y = lerp(angularVelocity.y, yaw, this.drift.strength)
            body.setAngvel(angularVelocity)

            // Curve the path
            const linearVelocity = body.linvel()
            const amount = this.drift.strength * delta
            const growth = 1 + gain * amount / Math.max(1, this.xzSpeed)
            const cos = Math.cos(path * amount) * growth
            const sin = Math.sin(path * amount) * growth
            const { x, z } = linearVelocity
            linearVelocity.x = x * cos + z * sin
            linearVelocity.z = z * cos - x * sin
            body.setLinvel(linearVelocity)
        }
    }

    setNitro()
    {
        this.nitro = {}
        this.nitro.tank = new NitroTank(this.car.nitro.capacity)
        this.nitro.burning = false

        this.nitro.update = () =>
        {
            const { player, ticker } = this.game
            const { push, topSpeed } = this.car.nitro
            const delta = ticker.deltaScaled

            const burning = this.nitro.tank.update(delta, {
                wanted: player.nitro,
                drift: this.drift.strength * Math.min(1, Math.abs(this.drift.slipAngle) / this.car.drift.slipAngles[1]),
                inAir: this.wheels.inContactCount === 0 && ! this.upsideDown.active,
            })

            if(burning !== this.nitro.burning)
            {
                this.nitro.burning = burning
                this.events.trigger(burning ? 'nitroStart' : 'nitroEnd')
            }

            if(!burning)
                return

            // Pushes where the car goes in a slide, where it points otherwise
            const direction = this.forward.clone()
            if(this.xzSpeed > 1)
                direction.lerp(this.direction, this.drift.strength * 0.7).normalize()

            const strength = push * this.chassis.mass * remapClamp(this.speed, topSpeed * 0.75, topSpeed, 1, 0) * delta
            this.chassis.physical.body.applyImpulse(direction.multiplyScalar(strength), true)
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

            // Upside down
            if(upwarddAbsolute > sidewardAbsolute && upwarddAbsolute > forwardAbsolute)
            {
                const torqueX = 0.8 * this.chassis.mass
                const torque = new THREE.Vector3(torqueX, 0, 0)
                torque.applyQuaternion(this.chassis.physical.body.rotation())
                this.chassis.physical.body.applyTorqueImpulse(torque)
            }
            // On the side
            else
            {
                const torqueX = sidewardDot * 0.4 * this.chassis.mass
                const torqueZ = - forwardDot * 0.8 * this.chassis.mass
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
    }

    updatePrePhysics()
    {
        // Drift and nitro
        this.drift.update()
        this.nitro.update()
        const driftStrength = this.drift.strength

        // Engine force
        const topSpeed = lerp(this.topSpeed, this.topSpeedBoost, this.game.player.boosting)
        const overflowSpeed = Math.max(0, this.speed - topSpeed)
        let engineForce = (this.game.player.accelerating * (1 + this.game.player.boosting * this.boostMultiplier)) * this.engineForceAmplitude / (1 + overflowSpeed) * this.game.ticker.deltaScaled

        // The slide has its own throttle
        engineForce *= 1 - driftStrength * 0.9

        // Nitro lifts the nose, it shouldn't throw the car on its back
        const [ frontRight, frontLeft, backRight, backLeft ] = this.wheels.items
        if(this.nitro.burning && !frontRight.inContact && !frontLeft.inContact)
            engineForce *= remapClamp(this.forward.y, 0.05, 0.3, 1, 0)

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

        brake *= this.brakeAmplitude * this.game.ticker.deltaScaled

        // Brakes let go before a tall car goes over its own nose
        const dive = this.goingForward ? - this.forward.y : this.forward.y
        const isRearLifted = this.goingForward ? !backRight.inContact && !backLeft.inContact : !frontRight.inContact && !frontLeft.inContact
        if(isRearLifted)
            brake *= remapClamp(dive, 0.1, 0.3, 1, 0)

        // Steer
        this.steer = getDriftSteer(this.game.player.steering * this.steeringAmplitude, this.drift.slipAngle, driftStrength, this.car.drift)

        // Update wheels
        this.controller.setWheelSteering(0, this.steer)
        this.controller.setWheelSteering(1, this.steer)

        for(let i = 0; i < 4; i++)
        {
            this.controller.setWheelBrake(i, brake)
            this.controller.setWheelEngineForce(i, engineForce)
            this.controller.setWheelSuspensionRestLength(i, this.suspensionsHeights[this.game.player.suspensions[i]])
            this.controller.setWheelSuspensionStiffness(i, this.suspensionsStiffness[this.game.player.suspensions[i]])

            // Drift and ice slip
            let friction = lerp(this.wheels.settings.frictionSlip, this.car.drift.friction, driftStrength)
            const groundObject = this.controller.wheelGroundObject(i)

            if(groundObject && this.game.world.waterSurface)
            {
                const onIce = groundObject.parent() === this.game.world.waterSurface.ice.physical.body

                if(onIce)
                    friction = lerp(friction, 0.04, this.game.world.waterSurface.iceRatio.value)
            }

            this.controller.setWheelFrictionSlip(i, friction)
        }

        // Update controller
        const delta = this.game.quality.level === 1 ? 1/60 : Math.min(1/60, this.game.ticker.deltaAverage)
        this.controller.updateVehicle(delta)
    }

    updatePostPhysics()
    {
        // Various measures
        const newPosition = new THREE.Vector3().copy(this.chassis.physical.body.translation())
        this.velocity = newPosition.clone().sub(this.position)
        this.direction = this.velocity.clone().normalize()
        this.position.copy(newPosition)
        this.quaternion.copy(this.chassis.physical.body.rotation())
        this.sideward.set(0, 0, 1).applyQuaternion(this.quaternion)
        this.upward.set(0, 1, 0).applyQuaternion(this.quaternion)
        this.forward.set(1, 0, 0).applyQuaternion(this.quaternion)
        // this.speed = this.controller.currentVehicleSpeed()
        this.speed = this.velocity.length() / this.game.ticker.deltaScaled
        this.xzSpeed = Math.hypot(this.velocity.x, this.velocity.z) / this.game.ticker.deltaScaled
        this.forwardRatio = this.direction.dot(this.forward)
        this.goingForward = this.forwardRatio > 0.5
        this.forwardSpeed = this.speed * this.forwardRatio

        this.xRotation = new THREE.Euler().setFromQuaternion(this.quaternion, 'XYZ').x
        this.yRotation = new THREE.Euler().setFromQuaternion(this.quaternion, 'YXZ').y
        this.zRotation = new THREE.Euler().setFromQuaternion(this.quaternion, 'ZYX').z

        if(Math.abs(this.game.player.accelerating) > 0.5)
            this.stuck.accumulate(this.velocity.length(), this.game.ticker.deltaScaled)

        let inContactCount = 0
        for(let i = 0; i < 4; i++)
        {
            const wheel = this.wheels.items[i]

            const inContact = this.controller.wheelIsInContact(i)

            if(inContact && !wheel.inContact)
            {
                wheel.lastTouchTime = this.game.ticker.elapsed
            }

            wheel.inContact = inContact
            wheel.contactPoint = this.controller.wheelContactPoint(i)
            wheel.suspensionLength = this.controller.wheelSuspensionLength(i)

            if(wheel.inContact)
                inContactCount++
        }

        let justTouchedCount = 0
        if(inContactCount > this.wheels.inContactCount)
        {
            for(const wheel of this.wheels.items)
            {
                if(wheel.lastTouchTime > this.game.ticker.elapsed - 0.2)
                    justTouchedCount++
            }
        }

        this.wheels.inContactCount = inContactCount
        this.wheels.justTouchedCount = justTouchedCount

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