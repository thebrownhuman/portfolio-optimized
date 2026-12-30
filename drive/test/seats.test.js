import { describe, expect, it } from 'vitest'
import { cars } from '../sources/data/cars.js'
import { followAngle, followEither, getAhead, getClearPitch, getHeading, getLens, getNextSeat, parseSeat } from '../sources/Game/utilities/seats.js'

const facing = (angle) => ({ x: - Math.sin(angle), y: 0, z: - Math.cos(angle) })
const moving = (angle, speed) => ({ x: - Math.sin(angle) * speed, y: 0, z: - Math.cos(angle) * speed })

describe('seats', () =>
{
    it('go round and start with the view from above', () =>
    {
        expect(parseSeat(null)).toBe('top')
        expect(parseSeat('roof')).toBe('top')
        expect(parseSeat('bonnet')).toBe('bonnet')
        expect([ 'top', 'behind', 'bonnet' ].map(getNextSeat)).toEqual([ 'behind', 'bonnet', 'top' ])
    })

    it('have a place on every car', () =>
    {
        for(const car of cars)
            expect(car.eye).toHaveLength(2)
    })
})

describe('getHeading', () =>
{
    it('looks along the car', () =>
    {
        expect(getHeading({ forward: facing(1), velocity: moving(1, 20) }, 0)).toBeCloseTo(1)
    })

    it('turns to where a drift goes, but not all the way', () =>
    {
        const heading = getHeading({ forward: facing(1), velocity: moving(1.6, 20) }, 0)
        expect(heading).toBeGreaterThan(1.1)
        expect(heading).toBeLessThan(1.5)
    })

    it('does not swing round in reverse', () =>
    {
        expect(getHeading({ forward: facing(1), velocity: moving(1 + Math.PI, 10) }, 0)).toBeCloseTo(1)
    })

    it('stays when the car stands on its nose', () =>
    {
        expect(getHeading({ forward: { x: 0.1, y: - 0.99, z: 0 }, velocity: moving(0, 0) }, 2)).toBe(2)
    })
})

describe('followAngle', () =>
{
    it('takes the short way round', () =>
    {
        expect(followAngle(3, - 3, 100, 1)).toBeCloseTo(Math.PI * 2 - 3)
        expect(followAngle(3, - 3, 1, 0.1)).toBeGreaterThan(3)
    })

    it('gets as far in many small steps as in one', () =>
    {
        let angle = 0
        for(let i = 0; i < 10; i++)
            angle = followAngle(angle, 1, 5, 0.01)

        expect(angle).toBeCloseTo(followAngle(0, 1, 5, 0.1))
    })
})

describe('followEither', () =>
{
    it('goes up and down at its own pace', () =>
    {
        expect(followEither(0, 1, 5, 1, 0.1)).toBeCloseTo(1 - Math.exp(- 0.5))
        expect(followEither(1, 0, 5, 1, 0.1)).toBeCloseTo(Math.exp(- 0.1))
    })

    it('hardly moves in the bends of a lap, where the car is slow for a moment', () =>
    {
        let value = 1
        for(let i = 0; i < 60; i++)
            value = followEither(value, 0.5, 1, 0.2, 1 / 60)

        expect(value).toBeGreaterThan(0.9)
    })
})

describe('getAhead', () =>
{
    it('is full behind the car and nothing at its side, where the picture has to stay as it is', () =>
    {
        expect(getAhead(0)).toBe(1)
        expect(getAhead(0.25)).toBe(1)
        expect(getAhead(1.2)).toBe(0)
        expect(getAhead(- Math.PI / 2)).toBe(0)
        expect(getAhead(Math.PI)).toBe(0)
    })

    it('has no step on the way round', () =>
    {
        for(let look = 0; look < Math.PI; look += 0.01)
            expect(Math.abs(getAhead(look + 0.01) - getAhead(look))).toBeLessThan(0.03)
    })
})

describe('getClearPitch', () =>
{
    it('stays when nothing is in the way', () =>
    {
        expect(getClearPitch(1.3, 0.4, () => true)).toBe(1.3)
    })

    it('looks from higher up until the hill is no longer in the way', () =>
    {
        const pitch = getClearPitch(1.3, 0.4, (phi) => phi < 0.9)
        expect(pitch).toBeLessThan(0.9)
        expect(pitch).toBeGreaterThan(0.8)
    })

    it('ends at the highest place', () =>
    {
        expect(getClearPitch(1.3, 0.4, () => false)).toBe(0.4)
    })
})

describe('getLens', () =>
{
    it('opens with the speed and then stays', () =>
    {
        const edges = { slow: 50, fast: 70 }
        expect(getLens(0, edges)).toBe(50)
        expect(getLens(20, edges)).toBeGreaterThan(55)
        expect(getLens(400, edges)).toBe(70)
    })
})
