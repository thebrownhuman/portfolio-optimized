import { describe, expect, it } from 'vitest'
import { getMud } from '../sources/Game/utilities/climate.js'

/** Drives that far, in steps of a frame */
const drive = (distance, situation = {}, mud = 0) =>
{
    for(let i = 0; i < distance; i++)
        mud = getMud(mud, { distance: 1, ...situation }, 1 / 30)

    return mud
}

describe('mud on the car', () =>
{
    it('is only some dust on dry ground', () =>
    {
        expect(drive(300)).toBeLessThan(0.15)
        expect(drive(10_000)).toBeLessThan(0.5)
    })

    it('covers the car on wet ground', () =>
    {
        expect(drive(1000, { wetness: 1 })).toBeCloseTo(1, 1)
    })

    it('stays on when the ground dries, until water takes it off', () =>
    {
        expect(drive(100, {}, 0.9)).toBeCloseTo(0.9)
        expect(drive(100, { inWater: true }, 0.9)).toBe(0)
        expect(drive(100, { rain: 1 }, 0.9)).toBeLessThan(0.9)
    })
})
