import { describe, expect, it, vi } from 'vitest'
import { cars, getWheelY } from '../sources/data/cars.js'
import { WATER_DEPTH } from '../sources/Game/Land/layout.js'
import { Flood, FLOOD, getEngineDepth, getLift, getSoaked, getWaterDrag, getWadingPower } from '../sources/Game/Physics/wading.js'
import { getThrown } from '../sources/Game/utilities/thrown.js'
import { HARD } from '../sources/Game/Land/underfoot.js'
import { testDrive } from './helpers/testDrive.js'

vi.mock('../sources/Game/Game.js', () => ({ Game: { getInstance: () => globalThis.testGame } }))

const SEA = - 0.3 - WATER_DEPTH // Metres of water above the bottom

const getCarById = (id) => cars.find((car) => car.id === id)

/** Water above the engine of a car whose wheels stand in so much of it, with its nose up by an angle */
const standIn = (car, depth, angle = 0) => getEngineDepth({
    surface: depth,
    position: { y: car.wheels.radius - getWheelY(car.wheels) },
    forward: { y: Math.sin(angle) },
    upward: { y: Math.cos(angle) },
}, car.intake)

/** Seconds until the engine fails, with so much water above what it takes */
const last = (excess) =>
{
    const flood = new Flood()
    for(let frame = 1; frame < 60 * 60; frame++)
        if(flood.update(1 / 60, excess) === 'failure')
            return frame / 60
    return Infinity
}

describe('an engine in the water', () =>
{
    it('fails after a few seconds, sooner in deeper water', () =>
    {
        expect(last(0.01)).toBeCloseTo(FLOOD.patience, 0)
        expect(last(0.7)).toBeLessThan(last(0.1))
        expect(last(5)).toBeGreaterThan(2.5)
    })

    it('never fails above it', () =>
    {
        expect(last(0)).toBe(Infinity)
        expect(last(- Infinity)).toBe(Infinity)
    })

    it('warns once before it fails, and fails once', () =>
    {
        const flood = new Flood()
        const events = Array.from({ length: 600 }, () => flood.update(1 / 60, 0.3)).filter(Boolean)
        expect(events).toEqual([ 'warning', 'failure' ])
        expect(flood.level).toBe(1)
    })

    it('dries on land, and warns again the next time', () =>
    {
        const flood = new Flood()
        for(let i = 0; i < 120; i++)
            flood.update(1 / 60, 0.3)
        expect(flood.warned).toBe(true)

        for(let i = 0; i < 60 * FLOOD.drying; i++)
            flood.update(1 / 60, - 0.1)
        expect(flood.level).toBe(0)
        expect(flood.warned).toBe(false)
    })
})

describe('the cars in the sea', () =>
{
    it.each(cars)('the engine of $name is in its body', ({ id, intake: [ x, y ], colliders, wheels }) =>
    {
        const [ body ] = colliders
        expect(Math.abs(x)).toBeLessThan(body.size[0] + (body.x ?? 0))
        expect(y).toBeGreaterThan(getWheelY(wheels))
        expect(y, id).toBeLessThan(1)
    })

    it.each(cars)('$name drowns there if its engine is that low', (car) =>
    {
        const high = [ 'safar', 'haathi' ].includes(car.id) // A snorkel, and an engine on top of the bonnet
        expect(standIn(car, SEA) < 0).toBe(high)
        expect(car.floats).toBe(!high)
    })

    it.each(cars)('$name crosses puddles', (car) =>
    {
        expect(standIn(car, 0.35)).toBeLessThan(0)
        expect(getWheelY(car.wheels)).toBeLessThan(0)
    })

    it('asks where the engine is, not how deep the wheels are', () =>
    {
        const front = getCarById('sherni')
        const back = getCarById('bijli')

        // Down the beach
        expect(standIn(front, 0.8, - 0.3)).toBeGreaterThan(standIn(front, 0.8))
        expect(standIn(back, 0.8, - 0.3)).toBeLessThan(standIn(back, 0.8))

        // On its roof
        expect(standIn(getCarById('haathi'), SEA + 1, Math.PI)).toBeGreaterThan(0)
    })
})

describe('water that holds a car back', () =>
{
    it('takes more speed from fast cars and in deep water, and never turns them around', () =>
    {
        const slow = getWaterDrag(0.5, 3, 0.1)
        const fast = getWaterDrag(0.5, 40, 0.1)
        expect(fast).toBeLessThan(slow)
        expect(getWaterDrag(1, 40, 0.1)).toBeLessThan(fast)
        expect(getWaterDrag(1, 80, 1)).toBeGreaterThan(0)
        expect(getWaterDrag(0, 40, 0.1)).toBe(1)
        expect(getSoaked(5, 1.5)).toBe(1)
    })

    it('carries a closed car until that is full, and never one with a snorkel', () =>
    {
        expect(getLift(1, true, 0)).toBeGreaterThan(1.2)
        expect(getLift(0.4, true, 0)).toBeLessThan(1) // Wheels hold the ground in shallow water
        expect(getLift(1, true, 1)).toBeLessThan(1)
        expect(getLift(1, false, 0)).toBeLessThan(1)
        expect(getLift(0, true, 0)).toBe(0)
    })

    it('holds a closed car much more, and takes the power of its engine', () =>
    {
        expect(getWaterDrag(1, 10, 0.1, true)).toBeLessThan(getWaterDrag(1, 10, 0.1, false))
        expect(getWadingPower(1, false, 0)).toBe(1)
        expect(getWadingPower(0, true, 0)).toBe(1)
        expect(getWadingPower(1, true, 0)).toBeLessThan(0.5)
        expect(getWadingPower(0.5, true, 0.6)).toBeLessThan(getWadingPower(0.5, true, 0.2))
        expect(getWadingPower(0.5, true, 1)).toBe(0)
    })

    /** Full throttle over the edge of a sea of 1.2 m. Returns how far it got and what the frames were like */
    const dive = (car, seconds, controls = {}) =>
    {
        const { game, vehicle, drive } = testDrive(car)
        game.water.surfaceElevation = - 5
        vehicle.moveTo({ x: 0, y: 1, z: 0 }, 0)
        drive(1)
        drive(1.2, { accelerating: 1 })
        game.water.surfaceElevation = SEA
        const start = vehicle.position.x
        const frames = drive(seconds, { accelerating: 1, ...controls })
        return { vehicle, drive, frames, way: vehicle.position.x - start }
    }

    it('lets those with a dry engine drive on, and stops the others close to the beach', () =>
    {
        for(const car of cars)
        {
            const { way, vehicle } = dive(car, 7)

            if(!car.floats)
            {
                expect(way, car.id).toBeGreaterThan(50)
                expect(vehicle.flood.level, car.id).toBe(0)
            }
            else
            {
                expect(way, car.id).toBeLessThan(30)
                expect(vehicle.flood.failed, car.id).toBe(true)
            }
        }
    })

    it('neither tips a car over nor spins it', () =>
    {
        for(const car of cars)
        {
            const { frames } = dive(car, 5, { steering: 1 })
            for(let i = 6; i < frames.length; i++)
            {
                expect(frames[i].up, car.id).toBeGreaterThan(0.8)
                if(car.floats && i > 90)
                {
                    const turn = Math.atan2(Math.sin(frames[i].yaw - frames[i - 6].yaw), Math.cos(frames[i].yaw - frames[i - 6].yaw))
                    expect(Math.abs(turn) * 10, car.id).toBeLessThan(2)
                }
            }
        }
    })

    it('rolls a closed car that fell in on its roof back onto its wheels', () =>
    {
        for(const car of cars.filter(({ floats }) => floats))
        {
            for(const turn of [ 1.6, 2.6, Math.PI ])
            {
                const { game, vehicle, drive } = testDrive(car)
                game.water.surfaceElevation = 1.2

                // A bed like in the game, or wheels that point up feel the inside of the block
                game.physics.physicals[0].body.setEnabled(false)
                game.physics.getPhysical({ type: 'fixed', friction: 0.2, colliders: [ { shape: 'heightfield', parameters: [ 40, 40, new Float32Array(41 * 41), { x: 40, y: 1, z: 40 } ], category: 'floor' } ] })

                vehicle.moveTo({ x: 0, y: 2, z: 0 }, 0)
                vehicle.chassis.physical.body.setRotation({ x: Math.sin(turn / 2), y: 0, z: 0, w: Math.cos(turn / 2) }, true)
                const frames = drive(3, { accelerating: 0, steering: 0 })
                expect(frames[2].up, car.id).toBeLessThan(0.2)
                expect(frames.at(- 1).up, `${car.id} from ${turn}`).toBeGreaterThan(0.9)
            }
        }
    })

    it('pulls down the end with the engine', () =>
    {
        for(const car of cars.filter((car) => car.floats))
        {
            const { vehicle, drive } = dive(car, 1.5)
            let slope = 0 // Of that end, while it sinks and until all of the car lies on the bottom
            while(!vehicle.flood.failed)
            {
                drive(0.1, { accelerating: 0 })
                slope = Math.min(slope, vehicle.forward.y * Math.sign(car.intake[0]))
            }
            expect(slope, car.id).toBeLessThan(- 0.08)
        }
    })

    it('leaves a car enough time to turn back', () =>
    {
        for(const car of cars.filter((car) => car.floats))
        {
            const { vehicle, drive } = dive(car, 1.2)
            const far = vehicle.position.x
            drive(2.4, { accelerating: - 1 })
            expect(vehicle.flood.failed, car.id).toBe(false)
            expect(far - vehicle.position.x, car.id).toBeGreaterThan(1.5)
        }
    })
})

describe('what wheels throw', () =>
{
    const SAND = { ...HARD, hard: 0, sand: 1 }

    it('is dust on sand, water in water and nothing on a dry road', () =>
    {
        const road = getThrown({ speed: 20 })
        const sand = getThrown({ ground: SAND, speed: 20 })
        const ford = getThrown({ ground: SAND, speed: 20, depth: 0.3 })

        expect(road).toEqual({ dust: 0, clods: 0, water: 0 })
        expect(sand.dust).toBeGreaterThan(0.5)
        expect(sand.clods).toBeGreaterThan(0.3)
        expect(ford.water).toBe(1)
        expect(ford.dust).toBe(0)
    })

    it('is clods instead of dust in the rain, and spray on the road', () =>
    {
        const dry = getThrown({ ground: SAND, speed: 12 })
        const wet = getThrown({ ground: SAND, speed: 12, wet: 1 })
        expect(wet.dust).toBeLessThan(dry.dust * 0.3)
        expect(wet.clods).toBeGreaterThan(dry.clods)
        expect(getThrown({ speed: 12, wet: 1 }).water).toBeGreaterThan(0.1)
    })

    it('stops with the car, unless its wheels spin', () =>
    {
        expect(getThrown({ ground: SAND, speed: 0 })).toEqual({ dust: 0, clods: 0, water: 0 })
        expect(getThrown({ ground: SAND, speed: 0, spin: 1 }).clods).toBeGreaterThan(0.5)
    })

    it('is water out of a puddle, powder out of snow and little from grass', () =>
    {
        const [ dry, puddle ] = [ 0, 1 ].map((pool) => getThrown({ ground: { ...SAND, pool }, speed: 12, wet: 1 }))
        expect(puddle.water).toBeGreaterThan(0.8)
        expect(puddle.clods).toBeLessThan(dry.clods)
        expect(getThrown({ ground: { ...HARD, snow: 1 }, speed: 12, wet: 1 }).dust).toBeGreaterThan(0.5)
        expect(getThrown({ ground: { ...HARD, hard: 0, grass: 1 }, speed: 12 }).dust).toBeLessThan(getThrown({ ground: SAND, speed: 12 }).dust * 0.6)
    })
})
