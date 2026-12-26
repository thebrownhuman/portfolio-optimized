import { describe, expect, it } from 'vitest'
import { getRadiusLimit, parseViewAngle, wrapAngle } from '../sources/Game/utilities/viewAngle.js'

const edges = { min: 0.3, max: 1.1 }

describe('parseViewAngle', () =>
{
    it('gives back a saved angle', () =>
    {
        expect(parseViewAngle(JSON.stringify({ theta: 1, phi: 0.8 }), edges)).toEqual({ theta: 1, phi: 0.8 })
    })

    it('refuses what is missing or broken', () =>
    {
        for(const text of [ null, '', 'nope', '{}', '[]', 'null', '{"theta":"a","phi":1}', '{"theta":1}' ])
            expect(parseViewAngle(text, edges)).toBeNull()
    })

    it('refuses an angle from below the ground or straight above', () =>
    {
        expect(parseViewAngle('{"theta":0,"phi":9}', edges)).toBeNull()
        expect(parseViewAngle('{"theta":0,"phi":-9}', edges)).toBeNull()
    })
})

describe('wrapAngle', () =>
{
    it('keeps the direction within one turn', () =>
    {
        for(const angle of [ -20, -3, 0, 3, 20 ])
        {
            const wrapped = wrapAngle(angle)
            expect(Math.abs(wrapped)).toBeLessThanOrEqual(Math.PI + 1e-9)
            expect(Math.sin(wrapped)).toBeCloseTo(Math.sin(angle))
            expect(Math.cos(wrapped)).toBeCloseTo(Math.cos(angle))
        }
    })
})

describe('getRadiusLimit', () =>
{
    it('comes closer the lower the camera looks', () =>
    {
        const high = getRadiusLimit(0.9, 0.9, 30, 0.2)
        const low = getRadiusLimit(1.13, 0.9, 30, 0.2)
        expect(low).toBeLessThan(high)
        expect(low).toBeGreaterThan(0)
    })
})
