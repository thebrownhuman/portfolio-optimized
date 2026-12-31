import * as THREE from 'three/webgpu'
import { getBody } from '../../../data/cars.js'
import { Game } from '../../Game.js'
import { getThrown } from '../../utilities/thrown.js'
import { lerp, remapClamp } from '../../utilities/maths.js'
import { Bits, DROP, EARTH, FLAKE } from './Bits.js'
import { NitroFlames } from './NitroFlames.js'
import { DUST, Puffs, SOOT, STEAM } from './Puffs.js'
import { SkidMarks } from './SkidMarks.js'

const spread = (amount) => (Math.random() - 0.5) * 2 * amount

/** Lets something happen so many times per second */
class Rhythm
{
    constructor()
    {
        this.due = 0
    }

    count(perSecond, delta)
    {
        this.due = Math.min(this.due + perSecond * delta, 6)
        const count = Math.floor(this.due)
        this.due -= count
        return count
    }
}

/**
 * Everything the car leaves behind: marks and smoke of tyres that slide, dust and clods from loose ground,
 * water, smoke from the exhausts and steam from an engine that drowned.
 */
export class CarEffects
{
    constructor()
    {
        this.game = Game.getInstance()

        this.flames = new NitroFlames()
        this.puffs = new Puffs()
        this.bits = new Bits()
        this.skidMarks = new SkidMarks()

        this.slide = 0 // From 0 to 1, how much the tyres slip
        this.water = 0 // From 0 to 1, how much of it the wheels throw
        this.loose = 0 // The same for dust and earth
        this.wheels = Array.from({ length: 4 }, () => ({ point: new THREE.Vector3(), strength: 0, smoke: new Rhythm(), dust: new Rhythm(), clods: new Rhythm(), water: new Rhythm() }))
        this.exhausts = []
        this.effort = 0
        this.steam = new Rhythm()
        this.place = new THREE.Vector3()

        this.game.physicalVehicle.events.on('splash', (strength) =>
        {
            this.splash(strength)
        })
    }

    setCar(car, chassis)
    {
        this.car = car
        this.chassis = chassis
        this.flames.setCar(car, chassis)
        this.exhausts = car.exhausts.map((mouth) => ({ mouth, rhythm: new Rhythm() }))
    }

    /** From a place on the car to one in the world */
    locate(x, y, z)
    {
        return this.place.set(x, y, z).applyQuaternion(this.game.physicalVehicle.quaternion).add(this.game.physicalVehicle.position)
    }

    update()
    {
        const { physicalVehicle, ticker } = this.game
        const delta = ticker.deltaScaled

        this.flames.update(physicalVehicle.nitro.burning)
        this.updateWheels(delta)
        this.updateExhausts(delta)
        this.updateSteam(delta)

        this.puffs.update()
        this.bits.update()
    }

    updateWheels(delta)
    {
        const { player, physicalVehicle, atmosphere } = this.game
        const { drift, velocity, xzSpeed, forward, water } = physicalVehicle

        // Back wheels slide in a drift, brakes lock all of them
        const drifting = drift.strength * remapClamp(Math.abs(drift.slipAngle), 0.05, 0.22, 0, 1)
        const locked = player.braking ? remapClamp(xzSpeed, 3, 9, 0, 0.6) : 0
        const spin = Math.abs(player.accelerating) * remapClamp(xzSpeed, 1, 9, 0.5 + player.boosting * 0.5, 0)

        this.slide = Math.max(drifting, locked) * remapClamp(xzSpeed, 2, 8, 0.3, 1)
        this.water = 0
        this.loose = 0

        this.wheels.forEach((wheel, i) =>
        {
            const { inContact, contactPoint, ground } = physicalVehicle.wheels.items[i]
            const isBack = i > 1
            wheel.strength = 0

            if(!inContact || !contactPoint)
                return

            wheel.point.copy(contactPoint)
            wheel.strength = Math.max(locked, isBack ? drifting : drifting > 0.8 ? 0.3 : 0)

            const depth = this.game.water.getLevel(contactPoint.x, contactPoint.z) - contactPoint.y
            const thrown = getThrown({ ground, depth: water.isFrozen ? 0 : depth, speed: xzSpeed, slip: wheel.strength, spin: physicalVehicle.flood.failed ? 0 : spin, wet: atmosphere.wetness.value })
            this.water = Math.max(this.water, depth > 0 ? thrown.water : ground.pool * thrown.water)
            this.loose = Math.max(this.loose, thrown.dust)

            // Tyres that slide. Their smoke is white on tarmac, dust elsewhere
            if(isBack && this.slide > 0.05 && wheel.strength > 0.05 && depth < 0)
            {
                for(let j = wheel.smoke.count(13, delta); j > 0; j--)
                    this.addPuff(wheel.point, 0.16, { size: (0.65 + Math.random() * 0.6) * (0.45 + this.slide * 0.75) })
            }

            // Dust from the back wheels stands behind the car, the front ones only stir it
            for(let j = wheel.dust.count(thrown.dust * (isBack ? 20 : 6), delta); j > 0; j--)
                this.addPuff(wheel.point, 0.3, { size: (0.7 + Math.random() * 0.8) * (0.55 + thrown.dust * 1.1), life: 1.9 + Math.random() * 1.3, rise: 1.2, density: 0.48 + thrown.dust * 0.42, tone: lerp(DUST, STEAM, ground.snow) })

            for(let j = wheel.clods.count(thrown.clods * (isBack ? 34 : 8), delta); j > 0; j--)
            {
                const back = 0.12 + Math.random() * 0.4 + (xzSpeed < 6 ? 3 / (xzSpeed + 1) : 0)
                this.bits.add(wheel.point, [
                    velocity.x * 0.55 - forward.x * back * 4 + spread(0.9),
                    1.4 + Math.random() * 2.6,
                    velocity.z * 0.55 - forward.z * back * 4 + spread(0.9),
                ], { kind: Math.random() < ground.snow ? FLAKE : EARTH, size: 0.07 + Math.random() ** 2 * 0.17, life: 0.6 + Math.random() * 0.4 })
            }

            this.addWater(wheel, thrown.water, Math.max(depth, 0), delta)
        })

        this.updateBow(delta)
        this.skidMarks.update(this.wheels, this.car.wheels.width * 0.8)
    }

    /** A car that swims or slides over the water has no wheels on the ground, its nose cuts it open */
    updateBow(delta)
    {
        const { physicalVehicle } = this.game
        const { water, wheels, xzSpeed } = physicalVehicle

        if(water.soaked === 0 || wheels.inContactCount > 1)
            return

        const amount = remapClamp(xzSpeed, 1.5, 16, 0, 1)
        this.water = Math.max(this.water, amount)

        for(const i of [ 0, 1 ])
        {
            const { x, y, z } = wheels.items[i].basePosition
            const { point } = this.wheels[i]
            point.copy(this.locate(x, y, z)).y = water.level - water.depth
            this.addWater(this.wheels[i], amount, water.depth, delta)
        }
    }

    addPuff({ x, y, z }, share, look)
    {
        const { velocity } = this.game.physicalVehicle
        this.place.set(x + spread(0.14), y + 0.12, z + spread(0.14))
        this.puffs.add(this.place, [ velocity.x * share + spread(0.55), 0.35 + Math.random() * 0.3, velocity.z * share + spread(0.55) ], { tone: DUST, ...look })
    }

    /** Two walls of water next to the wheels, and mist above */
    addWater(wheel, amount, depth, delta)
    {
        const count = wheel.water.count(amount * (depth > 0 ? 44 : 20), delta)
        if(count === 0)
            return

        const { velocity, sideward, position } = this.game.physicalVehicle
        const { x, z } = wheel.point
        const y = depth > 0 ? wheel.point.y + depth : wheel.point.y + 0.05
        const side = Math.sign((x - position.x) * sideward.x + (z - position.z) * sideward.z)

        for(let i = 0; i < count; i++)
        {
            const out = side * (0.7 + Math.random() * 2.4) * (0.4 + amount)
            this.place.set(x + spread(0.2), y, z + spread(0.2))
            this.bits.add(this.place, [
                velocity.x * 0.42 + sideward.x * out + spread(0.5),
                (1.6 + Math.random() * 3.2) * (0.35 + amount * 0.75),
                velocity.z * 0.42 + sideward.z * out + spread(0.5),
            ], { kind: DROP, size: (0.22 + Math.random() * 0.4) * (0.5 + amount * 0.6), life: 0.55 + Math.random() * 0.5 })
        }

        if(amount > 0.35 && Math.random() < 0.3)
            this.puffs.add(this.place, [ velocity.x * 0.35, 0.8, velocity.z * 0.35 ], { tone: STEAM, size: 0.7 + amount * 0.8, life: 0.9, rise: 0.4, density: 0.26 })
    }

    /** All around the car, when it falls or drives into the water */
    splash(strength)
    {
        const { position, velocity } = this.game.physicalVehicle
        const y = this.game.physicalVehicle.water.level
        const count = Math.round(18 + strength * 62)
        const reach = getBody(this.game.physicalVehicle.car).size[2] + 0.2

        for(let i = 0; i < count; i++)
        {
            const angle = Math.random() * Math.PI * 2
            const out = (1.6 + Math.random() * 3.4) * (0.5 + strength * 0.8)
            this.place.set(position.x + Math.cos(angle) * reach, y, position.z + Math.sin(angle) * reach)
            this.bits.add(this.place, [
                Math.cos(angle) * out + velocity.x * 0.35,
                (2 + Math.random() * 4.4) * (0.45 + strength * 0.75),
                Math.sin(angle) * out + velocity.z * 0.35,
            ], { kind: DROP, size: (0.25 + Math.random() * 0.55) * (0.6 + strength * 0.6), life: 0.8 + Math.random() * 0.6 })

            if(i % 8 === 0)
                this.puffs.add(this.place, [ Math.cos(angle) * out * 0.4, 1.2, Math.sin(angle) * out * 0.4 ], { tone: STEAM, size: 1 + strength, life: 1.2, rise: 0.5, density: 0.35 })
        }
    }

    /** Air out of the exhausts: a bit while the car waits, a cloud with each kick of the throttle, darker when it has to pull away */
    updateExhausts(delta)
    {
        const { player, physicalVehicle, water } = this.game
        const { velocity, forward, xzSpeed, flood } = physicalVehicle

        if(flood.failed)
            return

        const throttle = Math.abs(player.accelerating) * (0.8 + player.boosting * 0.2)
        const effort = throttle * remapClamp(xzSpeed, 0, 7 + player.boosting * 18, 1, 0.3)
        const kick = Math.max(0, throttle - this.effort)
        this.effort = lerp(this.effort, throttle, Math.min(1, delta * 4))

        // Something in there is broken after a crash
        const { size } = this.car.fumes
        const soot = Math.max(this.car.fumes.soot, this.game.world.visualVehicle.damage.level * 0.9)
        const back = Math.cos(this.car.exhaustAngle)
        const up = Math.sin(this.car.exhaustAngle)

        for(const { mouth, rhythm } of this.exhausts)
        {
            for(let i = rhythm.count(7 + effort * 11 + kick * 14, delta); i > 0; i--)
            {
                const place = this.locate(...mouth)
                const speed = 0.7 + effort + kick * 1.2

                // Bubbles up next to the car
                place.y = Math.max(place.y, water.getLevel(place.x, place.z))

                this.puffs.add(place, [
                    velocity.x * 0.25 - forward.x * speed * back + spread(0.12),
                    0.12 + speed * up,
                    velocity.z * 0.25 - forward.z * speed * back + spread(0.12),
                ], {
                    tone: lerp(lerp(STEAM, 0.45, soot), SOOT, Math.max(effort, kick) * soot * 0.9),
                    size: (0.3 + Math.random() * 0.16) * (1 + effort * 0.6) * size,
                    life: (0.95 + effort * 0.55) * Math.sqrt(size),
                    rise: 0.5,
                    density: Math.min(0.85, 0.5 + effort * 0.25),
                })
            }
        }
    }

    /** From the engine, more the longer it drinks */
    updateSteam(delta)
    {
        const { level, failed } = this.game.physicalVehicle.flood

        if(level < 0.1)
            return

        for(let i = this.steam.count(failed ? 16 : level * 11, delta); i > 0; i--)
        {
            const [ x, y ] = this.car.intake
            const place = this.locate(x + spread(0.3), y + 0.3, spread(0.45))
            place.y = Math.max(place.y, this.game.water.getLevel(place.x, place.z))
            this.puffs.add(place, [ spread(0.3), 0.9, spread(0.3) ], { tone: failed ? 0.45 : STEAM, size: 0.5 + Math.random() * 0.4, life: 1.8, rise: 1.7, density: 0.5 })
        }
    }
}
