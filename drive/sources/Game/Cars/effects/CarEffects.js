import * as THREE from 'three/webgpu'
import { Game } from '../../Game.js'
import { getThrown } from '../../utilities/thrown.js'
import { remapClamp } from '../../utilities/maths.js'
import { Bits, DROP, EARTH } from './Bits.js'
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
        this.stacks = []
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
        this.stacks = (car.stacks ?? []).map((mouth) => ({ mouth: new THREE.Vector3(...mouth), rhythm: new Rhythm() }))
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
        this.updateStacks(delta)
        this.updateSteam(delta)

        this.puffs.update()
        this.bits.update()
    }

    updateWheels(delta)
    {
        const { player, physicalVehicle, atmosphere } = this.game
        const { drift, velocity, xzSpeed, forward, water } = physicalVehicle

        // Back wheels slide in a drift, brakes lock all of them
        const drifting = drift.strength * remapClamp(Math.abs(drift.slipAngle), 0.12, 0.45, 0, 1)
        const locked = player.braking ? remapClamp(xzSpeed, 3, 9, 0, 0.6) : 0
        const spin = Math.abs(player.accelerating) * remapClamp(xzSpeed, 1, 9, 0.5 + player.boosting * 0.5, 0)

        this.slide = Math.max(drifting, locked) * remapClamp(xzSpeed, 2, 8, 0.3, 1)
        this.water = 0
        this.loose = 0

        this.wheels.forEach((wheel, i) =>
        {
            const { inContact, contactPoint, paved } = physicalVehicle.wheels.items[i]
            const isBack = i > 1
            wheel.strength = 0

            if(!inContact || !contactPoint)
                return

            wheel.point.copy(contactPoint)
            wheel.strength = Math.max(locked, isBack ? drifting : drifting > 0.8 ? 0.3 : 0)

            const depth = this.game.water.surfaceElevation - contactPoint.y
            const thrown = getThrown({ paved, depth: water.isFrozen ? 0 : depth, speed: xzSpeed, slip: wheel.strength, spin: physicalVehicle.flood.failed ? 0 : spin, wet: atmosphere.wetness.value })
            this.water = Math.max(this.water, depth > 0 ? thrown.water : 0)
            this.loose = Math.max(this.loose, thrown.dust)

            // Tyres that slide. Their smoke is white on tarmac, dust elsewhere
            if(isBack && this.slide > 0.05 && wheel.strength > 0.05 && depth < 0)
            {
                for(let j = wheel.smoke.count(13, delta); j > 0; j--)
                    this.addPuff(wheel.point, 0.16, { size: (0.65 + Math.random() * 0.6) * (0.45 + this.slide * 0.75) })
            }

            // Dust from the back wheels stands behind the car, the front ones only stir it
            for(let j = wheel.dust.count(thrown.dust * (isBack ? 20 : 6), delta); j > 0; j--)
                this.addPuff(wheel.point, 0.3, { size: (0.7 + Math.random() * 0.8) * (0.55 + thrown.dust * 1.1), life: 1.9 + Math.random() * 1.3, rise: 1.2, density: 0.48 + thrown.dust * 0.42 })

            for(let j = wheel.clods.count(thrown.clods * (isBack ? 34 : 8), delta); j > 0; j--)
            {
                const back = 0.12 + Math.random() * 0.4 + (xzSpeed < 6 ? 3 / (xzSpeed + 1) : 0)
                this.bits.add(wheel.point, [
                    velocity.x * 0.55 - forward.x * back * 4 + spread(0.9),
                    1.4 + Math.random() * 2.6,
                    velocity.z * 0.55 - forward.z * back * 4 + spread(0.9),
                ], { kind: EARTH, size: 0.07 + Math.random() ** 2 * 0.17, life: 0.6 + Math.random() * 0.4 })
            }

            this.addWater(wheel, thrown.water, Math.max(depth, 0), delta)
        })

        this.skidMarks.update(this.wheels, this.car.wheels.width * 0.8)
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
        const y = depth > 0 ? this.game.water.surfaceElevation : wheel.point.y + 0.05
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
        const y = this.game.water.surfaceElevation
        const count = Math.round(18 + strength * 62)

        for(let i = 0; i < count; i++)
        {
            const angle = Math.random() * Math.PI * 2
            const out = (1.6 + Math.random() * 3.4) * (0.5 + strength * 0.8)
            this.place.set(position.x + Math.cos(angle) * 1.1, y, position.z + Math.sin(angle) * 1.1)
            this.bits.add(this.place, [
                Math.cos(angle) * out + velocity.x * 0.35,
                (2 + Math.random() * 4.4) * (0.45 + strength * 0.75),
                Math.sin(angle) * out + velocity.z * 0.35,
            ], { kind: DROP, size: (0.25 + Math.random() * 0.55) * (0.6 + strength * 0.6), life: 0.8 + Math.random() * 0.6 })

            if(i % 8 === 0)
                this.puffs.add(this.place, [ Math.cos(angle) * out * 0.4, 1.2, Math.sin(angle) * out * 0.4 ], { tone: STEAM, size: 1 + strength, life: 1.2, rise: 0.5, density: 0.35 })
        }
    }

    /** Pipes behind the cabin: thin smoke while it waits, black when it works */
    updateStacks(delta)
    {
        const { player, physicalVehicle } = this.game

        if(physicalVehicle.flood.failed)
            return

        const work = Math.min(1, Math.abs(player.accelerating) * (0.45 + player.boosting * 0.55))
        const { velocity, nitro, sideward } = physicalVehicle
        const effort = nitro.burning ? 1.35 : work

        for(const { mouth, rhythm } of this.stacks)
        {
            for(let i = rhythm.count(9 + effort * 15, delta); i > 0; i--)
            {
                const place = this.locate(mouth.x, mouth.y, mouth.z)
                const out = Math.sign(mouth.z) * (0.25 + effort * 0.9) // To both sides, the road ahead stays free
                this.puffs.add(place, [
                    velocity.x * 0.3 + sideward.x * out + spread(0.16),
                    0.55 + effort * 1.1,
                    velocity.z * 0.3 + sideward.z * out + spread(0.16),
                ], {
                    tone: 0.24 - (0.24 - SOOT) * Math.min(1, effort * 1.4),
                    size: (0.42 + Math.random() * 0.24) * (1 + effort * 0.85),
                    life: 1.5 + effort * 0.8,
                    rise: 1.5,
                    density: Math.min(0.96, 0.62 + effort * 0.32),
                })
            }
        }
    }

    /** From the bonnet, more the longer the engine drinks */
    updateSteam(delta)
    {
        const { level, failed } = this.game.physicalVehicle.flood

        if(level < 0.1)
            return

        for(let i = this.steam.count(failed ? 16 : level * 11, delta); i > 0; i--)
        {
            const [ x, y ] = this.car.eye
            const place = this.locate(x + 0.35 + spread(0.3), y - 0.15, spread(0.45))
            this.puffs.add(place, [ spread(0.3), 0.9, spread(0.3) ], { tone: failed ? 0.45 : STEAM, size: 0.5 + Math.random() * 0.4, life: 1.8, rise: 1.7, density: 0.5 })
        }
    }
}
