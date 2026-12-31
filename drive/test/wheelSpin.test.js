import { describe, expect, it } from 'vitest'
import { getSpinStep, SPIN } from '../sources/Game/World/wheelSpin.js'

describe('getSpinStep', () =>
{
    it('rolls exactly as far as the car goes, forwards and backwards', () =>
    {
        for(const radius of [ 0.38, 0.82 ])
            for(const speed of [ - 5, - 1, 0.5, 2, 5 ])
                expect(getSpinStep(speed, radius, 1 / 120) * radius).toBeCloseTo(speed / 120, 10)
    })

    it('stands still with the car', () =>
    {
        expect(getSpinStep(0, 0.4, 1 / 60)).toBe(0)
    })

    it('goes up with the speed, but never so far that the spokes seem to turn back', () =>
    {
        let last = 0
        for(let speed = 1; speed < 30; speed++)
        {
            const step = getSpinStep(speed, 0.4, 1 / 30)
            expect(step).toBeGreaterThan(last)
            expect(step).toBeLessThan(SPIN.most)
            last = step
        }
    })
})
