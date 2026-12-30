import { describe, expect, it } from 'vitest'
import { AIR, ASSIST, getAirHold, getInertia, getParkingBrake, getSlopeHold, getStepsCount, getTurn, getWheelieGrip } from '../sources/Game/Physics/driving.js'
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
        expect(getTurn(at({ speed: 3, steering: 0 }), 20)).toEqual({ yaw: 0, path: 0, easing: 0 })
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

    it('straightens a car that nobody steers, but not one that was hit', () =>
    {
        const free = { steering: 0, steer: 0, speed: 30, slipAngle: 0.3, yaw: 1 }
        const { yaw, path, easing } = getTurn(free, 1.5)
        expect(yaw).toBe(0)
        expect(path).toBeGreaterThan(0)
        expect(easing).toBe(ASSIST.easing)

        expect(getTurn({ ...free, speed: 3 }, 1.5).easing).toBe(0)
        expect(getTurn({ ...free, slipAngle: 1.2 }, 1.5).easing).toBe(0)
        expect(getTurn({ ...free, yaw: 6 }, 1.5).easing).toBe(0)
    })

    it('does not let a boosted car slide further and further', () =>
    {
        const turn = 1.5
        const sliding = { steering: 1, steer: 0.4, speed: 40, slipAngle: ASSIST.slide[1], yaw: 3 }
        expect(getTurn(sliding, turn).yaw).toBeCloseTo(turn / 40)
        expect(getTurn({ ...sliding, slipAngle: 0 }, turn).yaw).toBe(3)
    })
})

describe('getInertia', () =>
{
    it('is one for the car that all others are tuned to', () =>
    {
        const { x, y, z } = getInertia(cars[0])
        expect(x).toBeCloseTo(1)
        expect(y).toBe(1)
        expect(z).toBeCloseTo(1)
    })

    it('is higher for heavy and wide cars', () =>
    {
        const [ car ] = cars
        const base = getInertia(car)
        expect(getInertia({ ...car, mass: car.mass * 2 }).x).toBeCloseTo(base.x * 2)
        expect(getInertia({ ...car, wheels: { ...car.wheels, z: car.wheels.z * 2 } }).x).toBeCloseTo(base.x * 4)
    })
})

describe('getAirHold', () =>
{
    const level = { climb: 0, pitch: 0, roll: 0, pitchRate: 0, rollRate: 0, up: 1 }

    it('leaves a level car alone', () =>
    {
        const { pitch, roll } = getAirHold(level)
        expect(pitch).toBeCloseTo(0)
        expect(roll).toBeCloseTo(0)
    })

    it('turns it back, from every side', () =>
    {
        expect(getAirHold({ ...level, pitch: 0.4 }).pitch).toBeLessThan(0)
        expect(getAirHold({ ...level, pitch: - 0.4 }).pitch).toBeGreaterThan(0)
        expect(getAirHold({ ...level, roll: 0.4 }).roll).toBeLessThan(0)
        expect(getAirHold({ ...level, roll: - 0.4 }).roll).toBeGreaterThan(0)
    })

    it('lets the nose go along with the flight', () =>
    {
        expect(getAirHold({ ...level, climb: 0.3 }).pitch).toBeGreaterThan(0)
        expect(getAirHold({ ...level, climb: - 0.3 }).pitch).toBeLessThan(0)
        expect(getAirHold({ ...level, climb: 1.5, pitch: AIR.highest }).pitch).toBeCloseTo(0)
    })

    it('catches a car that a dune kicked', () =>
    {
        expect(getAirHold({ ...level, pitchRate: - 4 }).pitch).toBeGreaterThan(20)
        expect(getAirHold({ ...level, rollRate: 3.5 }).roll).toBeLessThan(- 15)
    })

    it('has no say in flips or for a car on its roof', () =>
    {
        expect(Math.abs(getAirHold({ ...level, pitch: 0.4, pitchRate: AIR.rates[1] }).pitch)).toBe(0)
        expect(Math.abs(getAirHold({ ...level, roll: 0.4, up: - 1 }).roll)).toBe(0)
    })
})
