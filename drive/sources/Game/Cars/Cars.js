import * as THREE from 'three/webgpu'
import { float, luminance, mix, texture } from 'three/tsl'
import { Game } from '../Game.js'
import { Events } from '../Events.js'
import { cars, getCar, getWheelY } from '../../data/cars.js'
import { fitSuspension } from './suspension.js'
import { CarPaints } from './CarPaints.js'
import { CarKit } from './carKit.js'
import { assembleCar, assembleExtras } from './assembleCar.js'
import { readTunings, tuneCar } from './tuning.js'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'
import { getWadingMaterial } from '../Materials/getWadingMaterial.js'

// Loaded models have numbers after their names
const findByName = (object, name) =>
{
    let found = null
    object.traverse((child) =>
    {
        if(!found && child.name.startsWith(name))
            found = child
    })
    return found
}

/**
 * Which car the player drives, and the bodies of all of them
 */
export class Cars
{
    constructor()
    {
        this.game = Game.getInstance()

        this.events = new Events()
        this.list = cars
        this.current = getCar(localStorage.getItem('car'))
        this.tunings = readTunings(localStorage.getItem('tuning'), cars)
        this.tuned = this.getTuned(this.current) // With the settings of the player
        this.layers = new Map()
        this.models = new Map()

        // Everything that has the body of a car. Water puts it into the scene, right after itself
        this.group = new THREE.Group()

        // Only the body of the car in use has to be there at the start
        this.promise = this.fetch(this.current)
    }

    /**
     * Once the materials are there
     */
    setPaints()
    {
        this.paints = new CarPaints()
    }

    /**
     * The function that makes the body of a car
     */
    fetch(car)
    {
        return (car.build ?? car.extras)?.()
    }

    /**
     * Makes the body of a car. Needs the model of the first one, which lends its tyres
     */
    async load(car)
    {
        const build = await this.fetch(car)
        if(!build || this.layers.has(car.id))
            return

        const kit = new CarKit()
        build(kit, { wheels: { ...car.wheels, y: getWheelY(car.wheels) }, vehicle: this.game.resources.vehicle.scene })
        this.layers.set(car.id, kit.build())
    }

    /**
     * Copy of a car that has been loaded. Geometries and materials are the same ones
     */
    getModel(car)
    {
        if(!this.models.has(car.id))
        {
            const layers = this.layers.get(car.id)
            let model = null

            if(car.build)
                model = assembleCar(layers, this.paints.getMaterial(car))
            else
            {
                model = this.game.resources.vehicle.scene.clone(true)
                assembleExtras(model, layers)
            }

            // Nothing is scratched yet, see Damage. All of them have to have it, for the same shaders
            model.traverse(({ isMesh, name, geometry }) =>
            {
                if(isMesh && /^(bodyPainted|wheelPainted)/.test(name) && !geometry.attributes.wear)
                    geometry.setAttribute('wear', new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count), 1))
            })

            this.models.set(car.id, model)
        }

        return this.models.get(car.id).clone(true)
    }

    /**
     * Gives a loaded model its materials, with darker tyres
     */
    dress(chassis, container)
    {
        const { materials } = this.game
        materials.updateObject(chassis)
        materials.updateObject(container)

        container.traverse((child) =>
        {
            if(child.isMesh && child.material === materials.list.get('palette') && !child.name.match(/^wheel(Guard|Suspension)/))
                child.material = this.getRubber()
        })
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

    /**
     * What glows with the boost, while it does not
     */
    getEnergyMaterial()
    {
        const { material } = findByName(this.game.resources.vehicle.scene, 'energy')
        return this.game.materials.getFromName(material.name, material)
    }

    /**
     * A car with the settings of the player
     */
    getTuned(car)
    {
        return tuneCar(car, this.tunings[car.id])
    }

    setTuning(car, tuning)
    {
        this.tunings[car.id] = tuning
        localStorage.setItem('tuning', JSON.stringify(this.tunings))

        this.isRefitDue ||= car === this.current
    }

    /**
     * Puts new settings on the car the player is in
     */
    refit()
    {
        if(!this.isRefitDue)
            return

        this.isRefitDue = false
        this.tuned = this.getTuned(this.current)
        this.game.physicalVehicle.setCar(this.tuned)
        this.game.world.visualVehicle.refit(this.tuned)
    }

    /**
     * Whole car that stands still, on its wheels, with the ground at y = 0
     */
    getStatue(car)
    {
        const model = this.getModel(car)
        const statue = new THREE.Group()
        const chassis = findByName(model, 'chassis')
        const container = findByName(model, 'wheelContainer')
        const { front, back, z } = car.wheels
        const wheels = []
        const suspensions = []

        if(!car.build)
            this.dress(chassis, container)

        for(const x of [ front, back ])
            for(const side of [ - 1, 1 ])
            {
                const wheel = container.clone(true)
                wheel.position.set(x, 0, side * z)
                wheel.rotation.y = side > 0 ? Math.PI : 0
                chassis.add(wheel)
                wheels.push(wheel)
            }

        const paint = this.paints.getMaterial(car)
        chassis.traverse((child) =>
        {
            if(/^(bodyPainted|wheelPainted)/.test(child.name))
                child.material = paint

            if(child.isMesh)
            {
                child.receiveShadow = true
                child.castShadow = true
                child.userData.isClean = true

                // The shaders are the ones of the car on the road, so that it can change without a stop
                child.material = getWadingMaterial(child.material)
            }

            if(/^wheelCylinder/.test(child.name))
                child.position.set(0, 0, 0)

            if(/^wheelSuspension/.test(child.name))
                suspensions.push({ suspension: child })

            if(/^wheelArms/.test(child.name))
                suspensions.push({ arms: child })

            if(/^(blinker|stopLights|backLights)/.test(child.name))
                child.visible = false
        })

        chassis.position.set(0, 0, 0)
        chassis.rotation.set(0, 0, 0)
        statue.add(chassis)

        // Its body goes up and down on the wheels, which stay on the ground
        const stance = statue.userData.stance = { y: 0 }
        statue.userData.setWheelY = (y) =>
        {
            stance.y = y
            chassis.position.y = car.wheels.radius - y
            for(const wheel of wheels)
                wheel.position.y = y
            for(const suspension of suspensions)
                fitSuspension(suspension, car, y)
        }
        statue.userData.setWheelY(getWheelY(this.getTuned(car).wheels))

        return statue
    }

    /**
     * Swaps the car the player is in
     */
    async change(car)
    {
        await this.load(car)

        if(car === this.current)
            return

        this.current = car
        this.tuned = this.getTuned(car)
        this.isRefitDue = false
        localStorage.setItem('car', car.id)

        this.game.physicalVehicle.setCar(this.tuned)
        this.game.world.visualVehicle.setCar(this.getModel(car), this.tuned)
        this.paints.dirt.wash()

        this.events.trigger('change', [ car ])
    }
}
