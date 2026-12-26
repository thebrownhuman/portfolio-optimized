import { describe, expect, it } from 'vitest'
import { cars, getCar, getWheelY } from '../sources/data/cars.js'
import { GARAGE } from '../sources/Game/Land/content.js'
import { PADS, RESPAWNS } from '../sources/Game/Land/layout.js'

const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

describe('cars', () =>
{
    it('have a name of their own and something to say', () =>
    {
        expect(new Set(cars.map(({ id }) => id)).size).toBe(cars.length)
        expect(new Set(cars.map(({ name }) => name)).size).toBe(cars.length)
        for(const { kind, text } of cars)
        {
            expect(kind.length).toBeGreaterThan(3)
            expect(text.length).toBeGreaterThan(20)
        }
    })

    it('have stats that fit in their bars', () =>
    {
        for(const { id, stats } of cars)
            for(const value of Object.values(stats))
            {
                expect(value, id).toBeGreaterThan(0)
                expect(value, id).toBeLessThanOrEqual(1)
            }
    })

    it('stand on their wheels and not on their belly', () =>
    {
        for(const { id, wheels, colliders } of cars)
        {
            const ground = getWheelY(wheels) - wheels.radius
            for(const { size, y } of colliders.filter(({ bumper }) => !bumper))
                expect(y - size[1] - ground, id).toBeGreaterThan(0.05)
        }
    })

    it('get faster from the engine to the boost to the nitro', () =>
    {
        for(const { id, engine, nitro } of cars)
        {
            expect(engine.topSpeedBoost, id).toBeGreaterThan(engine.topSpeed)
            expect(nitro.topSpeed, id).toBeGreaterThan(engine.topSpeedBoost)
        }
    })

    it('slide slower the tighter the turn is', () =>
    {
        for(const { id, drift } of cars)
        {
            const [ wide, medium, tight ] = drift.speeds
            expect(wide, id).toBeGreaterThan(medium)
            expect(medium, id).toBeGreaterThan(tight)
        }
    })

    it('fall back to the first one', () =>
    {
        expect(getCar('bijli').id).toBe('bijli')
        expect(getCar('spaceship')).toBe(cars[0])
        expect(getCar(null)).toBe(cars[0])
    })
})

describe('garage', () =>
{
    it('has a bay for each car, with room between them', () =>
    {
        expect(GARAGE.bays).toHaveLength(cars.length)
        for(let i = 1; i < GARAGE.bays.length; i++)
            expect(between(GARAGE.bays[i - 1], GARAGE.bays[i])).toBeGreaterThan(3.4)
    })

    it('has the noses of the cars in the middle', () =>
    {
        for(const { x, z, angle } of GARAGE.bays)
        {
            const far = between({ x, z }, GARAGE.middle)
            const nose = { x: x + Math.sin(angle) * far, z: z + Math.cos(angle) * far }
            expect(between(nose, GARAGE.middle)).toBeLessThan(1e-6)
        }
    })

    it('stays on its pad, and so does the car of the player', () =>
    {
        for(const bay of GARAGE.bays)
            expect(between(bay, PADS.garage) + 2.2).toBeLessThan(PADS.garage.radius)

        expect(between(RESPAWNS.garage, GARAGE.stand)).toBeLessThan(0.1)
        expect(between(RESPAWNS.garage, PADS.garage)).toBeLessThan(PADS.garage.radius - 2)
    })
})
