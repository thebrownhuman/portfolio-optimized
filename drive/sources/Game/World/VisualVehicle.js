import * as THREE from 'three/webgpu'
import { Game } from '../Game.js'
import { Track } from '../Tracks.js'
import { Trails } from '../Trails.js'
import { lerp, remapClamp } from '../utilities/maths.js'
import { getSuspensionScale, getWheelY } from '../../data/cars.js'
import { CELL_REST, CELL_RISE } from '../Cars/carKit.js'
import { CarEffects } from '../Cars/effects/CarEffects.js'
import { Damage } from '../Cars/damage/Damage.js'
import { getWadingMaterial } from '../Materials/getWadingMaterial.js'
import { mix, uniform, vec4 } from 'three/tsl'
import { clamp } from 'three/src/math/MathUtils.js'
import { CHARGE_RATE } from '../Physics/nitro.js'
import { getSpinStep, getTreadSpeed, SPIN } from './wheelSpin.js'
import gsap from 'gsap'

export class VisualVehicle
{
    constructor(model, car)
    {
        this.game = Game.getInstance()

        // Lights and effects stay when the car changes
        this.setWake()
        this.setBlinkers()
        this.setBackLights()
        this.setBoostTrails()
        this.setBoostAnimation()
        this.effects = new CarEffects()
        this.damage = new Damage()
        this.setScreenPosition()

        this.setCar(model, car)

        this.game.achievements.events.on('rewardActiveChange', () =>
        {
            this.setPaint()
        })

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 8)
    }

    /**
     * @param {THREE.Object3D} model Is taken apart, so it has to be a copy
     * @param {object} car One of data/cars.js
     */
    setCar(model, car)
    {
        // Previous car
        this.parts?.chassis.removeFromParent()
        this.antenna?.head.removeFromParent()

        this.model = model
        this.car = car

        this.setParts()
        this.setWheels()
        this.setAntenna()
        this.setEnergy()
        this.setPaint()

        this.parts.chassis.traverse((child) =>
        {
            if(child.isMesh)
                child.material = getWadingMaterial(child.material)
        })

        // Before lights and flames come on top of it
        this.damage.setCar(car, this.parts.chassis)

        const [ x, y, z ] = car.trails
        this.boostTrails.leftReference.position.set(x, y, - z)
        this.boostTrails.rightReference.position.set(x, y, z)
        this.parts.chassis.add(this.boostTrails.leftReference, this.boostTrails.rightReference)
        this.effects.setCar(car, this.parts.chassis)
        this.game.lighting.headLights.setCar(car, this.parts.chassis)

        this.game.cars.paints.dirt.setHeights(car)
    }

    /**
     * The same body with other settings
     */
    refit(car)
    {
        this.car = car
        this.game.cars.paints.dirt.setHeights(car)
    }

    setParts()
    {
        this.parts = {}

        const searchList = [
            'bodyPainted',
            'chassis',
            'blinkerLeft',
            'blinkerRight',
            'stopLights',
            'backLights',
            'wheelContainer',
            'antenna',
            'cell1',
            'cell2',
            'cell3',
            'energy',
        ]
        for(let i = 0; i < searchList.length; i++)
        {
            searchList[i] = new RegExp(`^(${searchList[i]})`, 'i')
        }

        this.model.traverse((child) =>
        {
            if(child.isMesh)
            {
                child.receiveShadow = true
                child.castShadow = true
                child.material.shadowSide = THREE.BackSide
            }

            for(const search of searchList)
            {
                const match = child.name.match(search)

                if(match)
                {
                    this.parts[match[0]] = child
                }
            }
        })

        // Chassis
        this.parts.chassis.rotation.reorder('YXZ')
        this.game.cars.group.add(this.parts.chassis)

        // Blinker left
        if(this.parts.blinkerLeft)
            this.parts.blinkerLeft.visible = false

        // Blinker right
        if(this.parts.blinkerRight)
            this.parts.blinkerRight.visible = false

        // Stop lights
        if(this.parts.stopLights)
            this.parts.stopLights.visible = false

        // Back lights
        if(this.parts.backLights)
            this.parts.backLights.visible = false

        // Loaded models come with names in place of materials
        if(!this.car.build)
            this.game.cars.dress(this.parts.chassis, this.parts.wheelContainer)
    }

    setPaint()
    {
        const { paints } = this.game.cars
        const { name } = this.game.achievements.rewards.current
        const material = getWadingMaterial(paints.getMaterial(this.car, name))
        this.effects.bits.paint.value.set(paints.getColor(this.car, name))

        for(const mesh of [ this.parts.bodyPainted, ...this.wheels.items.map((wheel) => wheel.painted) ])
        {
            if(mesh)
                mesh.material = material
        }
    }

    setWake()
    {
        this.wake = this.game.tracks.add(new Track(1, 'g', { spread: 4, fade: 1.6 }))
    }

    setWheels()
    {
        // Tracks on the ground stay
        const groundTracks = this.wheels?.items.map((wheel) => wheel.groundTrack)

        // Setup
        this.wheels = {}
        this.wheels.items = []
        this.wheels.steering = 0

        // Create wheels
        for(let i = 0; i < 4; i++)
        {
            const wheel = { treadSpeed: 0 }

            // Clone group
            wheel.container = this.parts.wheelContainer.clone(true)
            wheel.container.position.y = getWheelY(this.car.wheels)
            this.parts.chassis.add(wheel.container)

            wheel.container.traverse((child) =>
            {
                if(child.name.match(/^wheelSuspension/))
                    wheel.suspension = child
                if(child.name.match(/^wheelCylinder/))
                    wheel.cylinder = child
                if(child.name.match(/^wheelPainted/))
                    wheel.painted = child
                if(child.name.match(/^wheelAxle/))
                    wheel.axle = child
            })
            
            // Cylinder (actual wheel)
            wheel.cylinder.position.set(0, 0, 0)
            
            if(i === 0 || i === 2)
                wheel.container.rotation.y = Math.PI

            // Add new track
            wheel.groundTrack = groundTracks?.[i] ?? this.game.tracks.add(new Track(0.5, 'r'))

            this.wheels.items.push(wheel)
        }
    }

    spinWheel(wheel, { inContact }, i)
    {
        const { player, physicalVehicle, ticker } = this.game
        const { forwardSpeed, drift, flood } = physicalVehicle

        const treadSpeed = getTreadSpeed({
            forwardSpeed,
            accelerating: flood.failed ? 0 : player.accelerating,
            boosting: player.boosting,
            topSpeed: physicalVehicle.getTopSpeed(),
            drift: drift.strength,
            inContact,
            isBack: i > 1,
            locked: player.braking > 0,
        })

        const easing = Math.abs(treadSpeed) > Math.abs(wheel.treadSpeed) ? SPIN.easing : SPIN.fall
        wheel.treadSpeed = lerp(wheel.treadSpeed, treadSpeed, 1 - Math.exp(- easing * ticker.deltaScaled))

        // The ones on the right are turned around
        const side = i === 0 || i === 2 ? 1 : - 1
        wheel.cylinder.rotation.z += side * getSpinStep(wheel.treadSpeed, physicalVehicle.wheels.settings.radius, ticker.deltaScaled)
    }

    setBlinkers()
    {
        let running = false
        let on = false

        const show = () =>
        {
            for(const side of [ 'Left', 'Right' ])
            {
                const part = this.parts[`blinker${side}`]

                if(part)
                    part.visible = on && this.game.inputs.actions.get(side.toLowerCase()).active
            }
        }

        const start = () =>
        {
            if(running)
                return

            running = true
            on = true

            show()

            gsap.delayedCall(0.8, blink)
        }

        const blink = () =>
        {
            on = !on

            show()

            if(!this.game.inputs.actions.get('left').active && !this.game.inputs.actions.get('right').active && !on)
            {
                running = false
            }
            else
            {
                gsap.delayedCall(0.8, blink)
            }
        }

        for(const name of [ 'left', 'right' ])
        {
            this.game.inputs.events.on(name, (action) =>
            {
                if(action.active)
                    start()
            })
        }
    }

    setBackLights()
    {
        const white = new THREE.MeshBasicNodeMaterial()
        white.outputNode = vec4(2.2, 2.2, 2.2, 1)

        this.backLights = {}
        this.backLights.backward = getWadingMaterial(white)
        this.backLights.braking = getWadingMaterial(this.game.materials.getFromName('emissiveOrangeRadialGradient'))
    }

    setAntenna()
    {
        this.antenna = null

        if(!this.parts.antenna)
            return

        this.antenna = {}
        this.antenna.target = new THREE.Vector3(0, 2, 0)
        this.antenna.object = this.parts.antenna
        this.antenna.head = this.model.getObjectByName('antennaHead')
        this.antenna.headAxle = this.antenna.head.children[0]
        this.antenna.headReference = this.antenna.object.getObjectByName('antennaHeadReference')

        this.game.materials.updateObject(this.antenna.head)
        this.game.scene.add(this.antenna.head)
    }

    setBoostTrails()
    {
        this.boostTrails = {}
        this.boostTrails.instance = new Trails()

        this.boostTrails.leftReference = new THREE.Object3D()

        this.boostTrails.left = this.boostTrails.instance.create()
        this.boostTrails.leftReference.getWorldPosition(this.boostTrails.left.position)
    
        this.boostTrails.rightReference = new THREE.Object3D()

        this.boostTrails.right = this.boostTrails.instance.create()
        this.boostTrails.rightReference.getWorldPosition(this.boostTrails.right.position)
    }

    setBoostAnimation()
    {
        this.boostAnimation = {}
        this.boostAnimation.mix = 0
        this.boostAnimation.speed = CHARGE_RATE
        this.boostAnimation.mixUniform = uniform(0)
        this.boostAnimation.material = null
    }

    setEnergy()
    {
        if(!this.parts.energy)
            return

        // Grey as long as it is off, on every car
        if(!this.boostAnimation.material)
        {
            const emissiveOuput = this.game.materials.list.get('carEnergy').outputNode
            const defaultOutput = this.game.cars.getEnergyMaterial().outputNode

            this.boostAnimation.material = new THREE.MeshLambertNodeMaterial()
            this.boostAnimation.material.outputNode = mix(defaultOutput, emissiveOuput, this.boostAnimation.mixUniform)
        }

        this.parts.energy.material = this.boostAnimation.material
    }

    setScreenPosition()
    {
        this.screenPosition = new THREE.Vector2(0, 0)
    }

    update()
    {
        const physicalVehicle = this.game.physicalVehicle
        
        // Chassis
        this.parts.chassis.position.copy(physicalVehicle.position)
        this.parts.chassis.quaternion.copy(physicalVehicle.quaternion)
        
        // Wheels
        this.wheels.steering += (physicalVehicle.steer - this.wheels.steering) * Math.min(1, this.game.ticker.deltaScaled * 16)

        for(let i = 0; i < 4; i++)
        {
            const visualWheel = this.wheels.items[i]
            const physicalWheel = physicalVehicle.wheels.items[i]

            // visualWheel.container.position.copy(physicalWheel.basePosition)

            this.spinWheel(visualWheel, physicalWheel, i)

            if(i === 0)
                visualWheel.container.rotation.y = Math.PI + this.wheels.steering

            if(i === 1)
                visualWheel.container.rotation.y = this.wheels.steering
  
            const suspensionLength = physicalWheel.suspensionLength
            let wheelY = physicalWheel.basePosition.y - suspensionLength
            wheelY = Math.min(wheelY, this.car.wheels.top)

            visualWheel.container.position.x = physicalWheel.basePosition.x
            visualWheel.container.position.y += (wheelY - visualWheel.container.position.y) * Math.min(1, 25 * this.game.ticker.deltaScaled)
            visualWheel.container.position.z = physicalWheel.basePosition.z

            // An axle stays under the car, and its two halves meet in the middle
            if(visualWheel.axle)
            {
                const other = this.wheels.items[i ^ 1].container.position.y
                visualWheel.axle.rotation.y = i < 2 ? - this.wheels.steering : 0
                visualWheel.axle.rotation.x = Math.atan2(visualWheel.container.position.y - other, Math.abs(physicalWheel.basePosition.z) * 2)
            }

            if(visualWheel.suspension)
                visualWheel.suspension.scale.y = getSuspensionScale(this.car, visualWheel.container.position.y)

            // Ground tracks
            visualWheel.groundTrack.update(physicalWheel.contactPoint, physicalWheel.inContact)
        }

        // Wake
        this.wake.update(physicalVehicle.position, physicalVehicle.water.isFrozen ? 0 : remapClamp(physicalVehicle.water.depth, 0.05, 0.3, 0, 1) * remapClamp(physicalVehicle.xzSpeed, 1, 8, 0, 1))

        // Antenna
        if(this.antenna)
        {
            const angle = Math.atan2(this.antenna.target.x - physicalVehicle.position.x, this.antenna.target.z - physicalVehicle.position.z)
            this.antenna.object.rotation.y = angle - this.parts.chassis.rotation.y
            this.antenna.headReference.getWorldPosition(this.antenna.head.position)
            this.antenna.head.lookAt(this.antenna.target)

            const antennaTargetDistance = this.antenna.target.distanceTo(physicalVehicle.position)
            
            const antennaRotationSpeed = remapClamp(antennaTargetDistance, 50, 5, 1, 10)
            this.antenna.headAxle.rotation.z += this.game.ticker.deltaScaled * antennaRotationSpeed
        }

        // Stop/back lights
        if(this.game.player.braking)
        {
            if(this.parts.stopLights)
                this.parts.stopLights.visible = true

            if(this.parts.backLights)
            {
                this.parts.backLights.visible = true
                this.parts.backLights.material = this.backLights.braking
            }
        }
        else
        {
            if(this.parts.stopLights)
                this.parts.stopLights.visible = false

            if(this.parts.backLights)
            {
                // Backward
                if(this.game.player.accelerating < 0)
                {
                    this.parts.backLights.visible = true
                    this.parts.backLights.material = this.backLights.backward
                }
                // Backward
                else
                {
                    this.parts.backLights.visible = false
                }
            }
        }

        this.game.lighting.headLights.update()
        this.effects.update()
        this.damage.update(this.effects, this.game.ticker.deltaScaled)

        // Boost trails
        const trailAlpha = physicalVehicle.goingForward && this.game.player.boosting && this.game.player.accelerating > 0 ? 1 : 0
        this.boostTrails.leftReference.getWorldPosition(this.boostTrails.left.position)
        this.boostTrails.left.alpha = trailAlpha
        this.boostTrails.rightReference.getWorldPosition(this.boostTrails.right.position)
        this.boostTrails.right.alpha = trailAlpha

        // Boost animation
        this.boostAnimation.mix += (this.game.player.boosting ? 1 : - 1) * this.game.ticker.deltaScaled * this.boostAnimation.speed
        this.boostAnimation.mix = clamp(this.boostAnimation.mix, 0, 1)
        // this.boostAnimation.mixUniform.value = remapClamp(this.boostAnimation.mix, 0, 0.2, 0, 1)
        this.boostAnimation.mixUniform.value = 1 - Math.pow(1 - this.boostAnimation.mix, 7)
        if(this.parts.cell1)
        {
            this.parts.cell1.position.y = remapClamp(this.boostAnimation.mix, 0, 0.6, CELL_RISE, CELL_REST)
            this.parts.cell3.position.y = remapClamp(this.boostAnimation.mix, 0.2, 0.8, CELL_RISE, CELL_REST)
            this.parts.cell2.position.y = remapClamp(this.boostAnimation.mix, 0.4, 1, CELL_RISE, CELL_REST)
        }

        // Screen position
        const vector = new THREE.Vector3()
        vector.setFromMatrixPosition(this.parts.chassis.matrixWorld)
        vector.project(this.game.view.camera)

        this.screenPosition.x = (vector.x * 0.5 + 0.5)
        this.screenPosition.y = (vector.y * -0.5 + 0.5)
    }
}