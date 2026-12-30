import { describe, expect, it } from 'vitest'
import { getSpinStep, getTreadSpeed, SPIN } from '../sources/Game/World/wheelSpin.js'

const rolling = { forwardSpeed: 0, accelerating: 0, boosting: 0, topSpeed: 5, drift: 0, inContact: true, isBack: true, locked: false }
const get = (inputs) => getTreadSpeed({ ...rolling, ...inputs })

describe('getTreadSpeed', () =>
{
    it('stands still with the car and rolls with it', () =>
    {
        expect(get({})).toBe(0)
        expect(get({ forwardSpeed: 12 })).toBe(12)
        expect(get({ forwardSpeed: - 3 })).toBe(- 3)
    })

    it('spins at once with the throttle, faster with the boost', () =>
    {
        expect(get({ accelerating: 1 })).toBe(SPIN.start)
        expect(get({ accelerating: 1, boosting: 1, topSpeed: 40 })).toBe(SPIN.boosted)
        expect(get({ accelerating: - 1 })).toBe(- SPIN.start)
    })

    it('rolls once the car goes as fast as its engine can', () =>
    {
        expect(get({ accelerating: 1, forwardSpeed: 5 })).toBe(5)
        expect(get({ accelerating: 1, boosting: 1, topSpeed: 40, forwardSpeed: 40 })).toBe(40)
    })

    it('is never slower than the road while the car speeds up', () =>
    {
        for(const boosting of [ 0, 1 ])
            for(let forwardSpeed = 0; forwardSpeed < 60; forwardSpeed++)
                expect(get({ accelerating: 1, boosting, topSpeed: boosting ? 40 : 5, forwardSpeed })).toBeGreaterThanOrEqual(forwardSpeed)
    })

    it('spins the back wheels in a drift, and all of them in the air', () =>
    {
        expect(get({ forwardSpeed: 20, drift: 1 })).toBeGreaterThan(25)
        expect(get({ forwardSpeed: 20, drift: 1, isBack: false })).toBe(20)
        expect(get({ forwardSpeed: 5, accelerating: 1, inContact: false })).toBeGreaterThan(SPIN.start)
    })

    it('stops with the brakes', () =>
    {
        expect(get({ forwardSpeed: 20, locked: true })).toBe(0)
    })
})

describe('getSpinStep', () =>
{
    it('is what the wheel really does when it is slow', () =>
    {
        expect(getSpinStep(2, 0.4, 1 / 60)).toBeCloseTo(2 / 0.4 / 60, 2)
        expect(getSpinStep(- 2, 0.4, 1 / 60)).toBeCloseTo(- 2 / 0.4 / 60, 2)
    })

    it('goes up with the speed, but never so far that the spokes seem to turn back', () =>
    {
        let last = 0
        for(let speed = 1; speed < 70; speed += 3)
        {
            const step = getSpinStep(speed, 0.4, 1 / 30)
            expect(step).toBeGreaterThan(last)
            expect(step).toBeLessThan(SPIN.maxStep)
            last = step
        }
    })
})
