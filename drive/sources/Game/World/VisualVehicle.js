import * as THREE from 'three/webgpu'
import { Game } from '../Game.js'
import { Track } from '../Tracks.js'
import { Trails } from '../Trails.js'
import { remapClamp } from '../utilities/maths.js'
import { getWheelY } from '../../data/cars.js'
import { NitroFlames } from '../Cars/effects/NitroFlames.js'
import { SkidMarks } from '../Cars/effects/SkidMarks.js'
import { TyreSmoke } from '../Cars/effects/TyreSmoke.js'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'
import { float, luminance, mix, texture, uniform, vec3 } from 'three/tsl'
import { clamp } from 'three/src/math/MathUtils.js'
import gsap from 'gsap'

export class VisualVehicle
{
    constructor(model, car)
    {
        this.game = Game.getInstance()

        // Lights and effects stay when the car changes
        this.setMainGroundTrack()
        this.setBlinkers()
        this.setBackLights()
        this.setBoostTrails()
        this.setBoostAnimation()
        this.setEffects()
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

        const [ x, y, z ] = car.trails
        this.boostTrails.leftReference.position.set(x, y, - z)
        this.boostTrails.rightReference.position.set(x, y, z)
        this.parts.chassis.add(this.boostTrails.leftReference, this.boostTrails.rightReference)
        this.flames.setCar(car, this.parts.chassis)
        this.game.lighting.headLights.setCar(car, this.parts.chassis)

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
        this.game.scene.add(this.parts.chassis)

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
        {
            this.game.materials.updateObject(this.parts.chassis)
            this.game.materials.updateObject(this.parts.wheelContainer)

            this.parts.wheelContainer.traverse((child) =>
            {
                if(child.isMesh && child.material === this.game.materials.list.get('palette') && !child.name.match(/^wheel(Guard|Suspension)/))
                    child.material = this.getRubber()
            })
        }
    }

    /** The dark parts of the palette, a lot darker */
    getRubber()
    {
        const { list } = this.game.materials

        if(!list.has('carRubber'))
        {
            const { rgb } = texture(this.game.resources.paletteTexture)
            this.game.materials.save('carRubber', new MeshDefaultMaterial({ colorNode: mix(rgb.mul(0.16), rgb, luminance(rgb).smoothstep(0.06, 0.2)), roughnessNode: float(0.95) }))
        }

        return list.get('carRubber')
    }

    setPaint()
    {
        const material = this.game.cars.paints.getMaterial(this.car, this.game.achievements.rewards.current.name)

        for(const mesh of [ this.parts.bodyPainted, ...this.wheels.items.map((wheel) => wheel.painted) ])
        {
            if(mesh)
                mesh.material = material
        }
    }

    setMainGroundTrack()
    {
        this.mainGroundTrack = this.game.tracks.add(new Track(1.5, 'g'))
    }

    setWheels()
    {
        // Tracks on the ground stay
        const groundTracks = this.wheels?.items.map((wheel) => wheel.groundTrack)

        // Setup
        this.wheels = {}
        this.wheels.items = []
        this.wheels.steering = 0
        this.wheels.restY = getWheelY(this.car.wheels)

        // Create wheels
        for(let i = 0; i < 4; i++)
        {
            const wheel = {}

            // Clone group
            wheel.container = this.parts.wheelContainer.clone(true)
            wheel.container.position.y = this.wheels.restY
            this.parts.chassis.add(wheel.container)

            wheel.container.traverse((child) =>
            {
                if(child.name.match(/^wheelSuspension/))
                    wheel.suspension = child
                if(child.name.match(/^wheelCylinder/))
                    wheel.cylinder = child
                if(child.name.match(/^wheelPainted/))
                    wheel.painted = child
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
        this.backLights = {}
        this.backLights.material = new THREE.MeshBasicNodeMaterial({ colorNode: vec3(2.2) })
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
        this.boostAnimation.speed = 1.2
        this.boostAnimation.mixUniform = uniform(0)
        this.boostAnimation.material = null
    }

    setEffects()
    {
        this.flames = new NitroFlames()
        this.smoke = new TyreSmoke()
        this.skidMarks = new SkidMarks()
        this.slide = 0 // From 0 to 1, how much the tyres slip
        this.sliding = Array.from({ length: 4 }, () => ({ point: new THREE.Vector3(), strength: 0 }))
    }

    updateEffects()
    {
        const { player, physicalVehicle } = this.game
        const { drift, wheels, velocity, xzSpeed } = physicalVehicle

        this.flames.update(physicalVehicle.nitro.burning)

        // Back wheels slide in a drift, brakes lock all of them
        const drifting = drift.strength * remapClamp(Math.abs(drift.slipAngle), 0.12, 0.45, 0, 1)
        const locked = player.braking ? remapClamp(xzSpeed, 3, 9, 0, 0.6) : 0

        this.sliding.forEach((sliding, i) =>
        {
            const { inContact, contactPoint } = wheels.items[i]
            sliding.strength = 0

            if(inContact && contactPoint)
            {
                sliding.point.copy(contactPoint)
                sliding.strength = Math.max(locked, i > 1 ? drifting : drifting > 0.8 ? 0.3 : 0)
            }
        })

        this.slide = Math.max(drifting, locked) * remapClamp(xzSpeed, 2, 8, 0.3, 1)
        this.skidMarks.update(this.sliding, this.car.wheels.width * 0.8)

        const smoking = this.sliding.slice(2).filter(({ strength }) => strength > 0.05)
        this.smoke.update(smoking.map(({ point }) => point), this.slide, velocity)
    }

    setEnergy()
    {
        if(!this.parts.energy)
            return

        if(!this.boostAnimation.material)
        {
            const emissiveOuput = this.game.materials.getFromName('emissivePurpleRadialGradient').outputNode
            const defaultOutput = this.parts.energy.material.outputNode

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

        const wheelsRotation = (physicalVehicle.forwardSpeed) / physicalVehicle.wheels.settings.radius * this.game.ticker.deltaScaled * 0.18

        for(let i = 0; i < 4; i++)
        {
            const visualWheel = this.wheels.items[i]
            const physicalWheel = physicalVehicle.wheels.items[i]

            // visualWheel.container.position.copy(physicalWheel.basePosition)

            if(!this.game.inputs.actions.get('brake').active || this.game.inputs.actions.get('forward').active || this.game.inputs.actions.get('backward').active)
            {
                if(i === 0 || i === 2)
                    visualWheel.cylinder.rotation.z += wheelsRotation
                else
                    visualWheel.cylinder.rotation.z -= wheelsRotation
            }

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

            if(visualWheel.suspension)
            {
                const { y } = visualWheel.container.position
                visualWheel.suspension.scale.y = this.car.build ? y / this.wheels.restY : Math.abs(y) - 0.5
            }

            // Ground tracks
            visualWheel.groundTrack.update(physicalWheel.contactPoint, physicalWheel.inContact)
        }

        // Main ground track
        this.mainGroundTrack.update(physicalVehicle.position, physicalVehicle.position.y < 1.5)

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
                this.parts.backLights.material = this.game.materials.getFromName('emissiveOrangeRadialGradient')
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
                    this.parts.backLights.material = this.backLights.material
                }
                // Backward
                else
                {
                    this.parts.backLights.visible = false
                }
            }
        }

        this.game.lighting.headLights.update()
        this.updateEffects()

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
        if(this.parts.energy)
        {
            this.parts.cell1.position.y = remapClamp(this.boostAnimation.mix, 0, 0.6, 0.2, 0)
            this.parts.cell3.position.y = remapClamp(this.boostAnimation.mix, 0.2, 0.8, 0.2, 0)
            this.parts.cell2.position.y = remapClamp(this.boostAnimation.mix, 0.4, 1, 0.2, 0)
        }

        // Screen position
        const vector = new THREE.Vector3()
        vector.setFromMatrixPosition(this.parts.chassis.matrixWorld)
        vector.project(this.game.view.camera)

        this.screenPosition.x = (vector.x * 0.5 + 0.5)
        this.screenPosition.y = (vector.y * -0.5 + 0.5)
    }
}