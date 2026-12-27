import { describe, expect, it } from 'vitest'
import { getParkingBrake, getSlopeHold, getStepsCount, getTurn, getWheelieGrip } from '../sources/Game/Physics/driving.js'
import { cars } from '../sources/data/cars.js'

describe('getStepsCount', () =>
{
    it('works out the physics at least about 60 times a second', () =>
    {
        expect(getStepsCount(1 / 144)).toBe(1)
        expect(getStepsCount(1 / 60)).toBe(1)
        expect(getStepsCount(1 / 30)).toBe(2)
        expect(getStepsCount(1 / 20)).toBe(3)
    })

    it('does not double the work for a frame that is a little late', () =>
    {
        expect(getStepsCount(0.018)).toBe(1)
    })
})

describe('getWheelieGrip', () =>
{
    it('lets the nose rise a little and then takes the power away', () =>
    {
        expect(getWheelieGrip(0)).toBe(1)
        expect(getWheelieGrip(0.2)).toBeGreaterThan(0.3)
        expect(getWheelieGrip(0.5)).toBe(0)
    })
})

describe('getSlopeHold', () =>
{
    it('carries the weight of the car on a road, up and down alike', () =>
    {
        expect(getSlopeHold(0)).toBe(0)
        expect(getSlopeHold(0.3)).toBeCloseTo(0.3)
        expect(getSlopeHold(- 0.3)).toBeCloseTo(- 0.3)
    })

    it('lets it slide down a cliff', () =>
    {
        expect(getSlopeHold(0.6)).toBeCloseTo(0)
        expect(getSlopeHold(- 0.6)).toBeCloseTo(0)
    })
})

describe('getParkingBrake', () =>
{
    it('only holds a car that nobody drives and that has nearly stopped', () =>
    {
        expect(getParkingBrake(0, 0)).toBe(1)
        expect(getParkingBrake(0, 5)).toBe(0)
        expect(getParkingBrake(1, 0)).toBe(0)
        expect(getParkingBrake(- 1, 0)).toBe(0)
    })
})

describe('getTurn', () =>
{
    const at = (state) => ({ steering: 1, steer: 0.5, speed: 40, slipAngle: 0, yaw: 0, ...state })

    it('leaves slow driving to the tyres', () =>
    {
        expect(getTurn(at({ speed: 7 }), 20)).toEqual({ yaw: 0, path: 0, easing: 0 })
        expect(getTurn(at({ steering: 0 }), 20).easing).toBe(0)
    })

    it('turns the car at top speed, to both sides alike', () =>
    {
        const left = getTurn(at({}), 20)
        const right = getTurn(at({ steering: - 1, steer: - 0.5 }), 20)
        expect(left.yaw).toBeCloseTo(0.5)
        expect(right.yaw).toBeCloseTo(- 0.5)
    })

    it('never slows down a turn that is already faster', () =>
    {
        expect(getTurn(at({ yaw: 1.4 }), 20).yaw).toBe(1.4)
    })

    it('pulls the path after the nose, never away from the turn', () =>
    {
        expect(getTurn(at({ slipAngle: 0.1 }), 20).path).toBeGreaterThan(0)
        expect(getTurn(at({ slipAngle: - 0.1 }), 20).path).toBe(0)
        expect(getTurn(at({ steering: - 1, slipAngle: - 0.1 }), 20).path).toBeLessThan(0)
    })

    it('makes every car turn within a second or two at its boost speed', () =>
    {
        for(const { id, engine, turn, steering } of cars)
        {
            const { yaw } = getTurn(at({ speed: engine.topSpeedBoost, steer: steering }), turn)
            expect(Math.PI / 2 / (yaw * 2), id).toBeLessThan(2.2) // Game time runs twice as fast
        }
    })
})
