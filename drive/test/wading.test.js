import { describe, expect, it } from 'vitest'
import { cars, getWheelY } from '../sources/data/cars.js'
import { WATER_DEPTH } from '../sources/Game/Land/layout.js'
import { Flood, FLOOD, getLooseGrip, getLift, getSoaked, getWaterDrag } from '../sources/Game/Physics/wading.js'
import { getThrown } from '../sources/Game/utilities/thrown.js'

const SEA = - 0.3 - WATER_DEPTH // Metres of water above the bottom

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
    it.each(cars)('$name drowns there unless it has a snorkel', (car) =>
    {
        const excess = SEA - (car.wade ?? Infinity)
        expect(last(excess)).toSatisfy((seconds) => car.id === 'safar' ? seconds === Infinity : seconds < 6)
    })

    it.each(cars)('$name crosses puddles', (car) =>
    {
        expect(car.wade ?? Infinity).toBeGreaterThan(0.35)
        expect(getWheelY(car.wheels)).toBeLessThan(0)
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
})

describe('what wheels throw', () =>
{
    it('is dust on sand, water in water and nothing on a dry road', () =>
    {
        const road = getThrown({ paved: 1, speed: 20 })
        const sand = getThrown({ paved: 0, speed: 20 })
        const ford = getThrown({ paved: 0, speed: 20, depth: 0.3 })

        expect(road).toEqual({ dust: 0, clods: 0, water: 0 })
        expect(sand.dust).toBeGreaterThan(0.5)
        expect(sand.clods).toBeGreaterThan(0.3)
        expect(ford.water).toBe(1)
        expect(ford.dust).toBe(0)
    })

    it('is clods instead of dust in the rain, and spray on the road', () =>
    {
        const dry = getThrown({ paved: 0, speed: 12 })
        const wet = getThrown({ paved: 0, speed: 12, wet: 1 })
        expect(wet.dust).toBeLessThan(dry.dust * 0.3)
        expect(wet.clods).toBeGreaterThan(dry.clods)
        expect(getThrown({ paved: 1, speed: 12, wet: 1 }).water).toBeGreaterThan(0.1)
    })

    it('stops with the car, unless its wheels spin', () =>
    {
        expect(getThrown({ paved: 0, speed: 0 })).toEqual({ dust: 0, clods: 0, water: 0 })
        expect(getThrown({ paved: 0, speed: 0, spin: 1 }).clods).toBeGreaterThan(0.5)
    })

    it('takes a little grip from cars that are not made for it', () =>
    {
        expect(getLooseGrip(1, 0.8)).toBe(1)
        expect(getLooseGrip(0, 0.8)).toBeCloseTo(0.8)
        for(const car of cars)
            expect(car.offRoad).toBeGreaterThan(0.7)
    })
})
