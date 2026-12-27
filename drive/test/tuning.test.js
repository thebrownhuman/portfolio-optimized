import { describe, expect, it, vi } from 'vitest'
import { cars, getWheelY } from '../sources/data/cars.js'
import { FACTORY, STEPS, cleanTuning, getRaise, isFactory, readTunings, tuneCar, tuneStats } from '../sources/Game/Cars/tuning.js'
import { testDrive } from './helpers/testDrive.js'

vi.mock('../sources/Game/Game.js', () => ({ Game: { getInstance: () => globalThis.testGame } }))

const tune = (car, tuning) => tuneCar(car, { ...FACTORY, ...tuning })
const span = (frames, key) => Math.max(...frames.map((frame) => frame[key])) - Math.min(...frames.map((frame) => frame[key]))
const lowest = (frames) => Math.min(...frames.map(({ up }) => up))

/** Height of the chassis above the ground, at rest */
const rest = (car) =>
{
    const { drive, vehicle } = testDrive(car)
    drive(3)
    return vehicle.position.y
}

/** Speed after some seconds of full throttle */
const sprint = (car, seconds, controls = {}) =>
{
    const { drive } = testDrive(car)
    drive(2)
    return drive(seconds, { accelerating: 1, boosting: 1, ...controls }).at(- 1).speed
}

describe('settings', () =>
{
    it('are clean, whatever was saved', () =>
    {
        expect(cleanTuning(null)).toEqual(FACTORY)
        expect(cleanTuning('fast')).toEqual(FACTORY)
        expect(cleanTuning({ height: 99, stiffness: - 99, grip: 'x', power: 2.4, wings: 3 })).toEqual({ height: STEPS, stiffness: - STEPS, grip: 0, power: 2 })
    })

    it('come back for every car, also out of a broken storage', () =>
    {
        const factory = Object.fromEntries(cars.map(({ id }) => [ id, FACTORY ]))
        for(const text of [ null, '', '{', '3', '[]', 'null' ])
            expect(readTunings(text, cars), String(text)).toEqual(factory)

        const [ first, second ] = cars
        expect(readTunings(JSON.stringify({ [second.id]: { height: 3 }, bicycle: { height: 1 } }), cars)).toEqual({ ...factory, [second.id]: { ...FACTORY, height: 3 } })
        expect(readTunings(null, cars)[first.id]).toEqual(FACTORY)
    })

    it('move the bars of the garage, but never out of them', () =>
    {
        for(const { stats } of cars)
        {
            expect(tuneStats(stats, FACTORY)).toEqual(stats)

            const [ calm, wild ] = [ - STEPS, STEPS ].map((value) => tuneStats(stats, { ...FACTORY, grip: value, power: value }))
            for(const name of [ 'speed', 'power', 'grip' ])
            {
                expect(calm[name]).toBeLessThan(stats[name])
                expect(wild[name]).toBeGreaterThanOrEqual(stats[name])
            }
            for(const value of [ ...Object.values(calm), ...Object.values(wild) ])
            {
                expect(value).toBeGreaterThan(0)
                expect(value).toBeLessThanOrEqual(1)
            }
        }
    })

    it('leave a car alone that nobody touched', () =>
    {
        expect(isFactory(FACTORY)).toBe(true)
        expect(isFactory({ ...FACTORY, grip: 1 })).toBe(false)
        expect(tuneCar(cars[0], FACTORY)).toBe(cars[0])
    })

    it('do not change the car in the list', () =>
    {
        const before = structuredClone(cars[1].wheels)
        tune(cars[1], { height: 5, stiffness: 5, grip: 5, power: 5 })
        expect(cars[1].wheels).toEqual(before)
    })
})

describe.each(cars)('$id', (car) =>
{
    it('goes up and down with its height', () =>
    {
        const [ low, factory, high ] = [ - STEPS, 0, STEPS ].map((height) => rest(tune(car, { height })))

        expect(high - factory).toBeCloseTo(0.25, 2)
        expect(factory - low).toBeGreaterThan(0.02)
        expect(low - factory).toBeCloseTo(getRaise(car, { height: - STEPS }), 2)
    })

    it('stays as high with other springs', () =>
    {
        for(const stiffness of [ - STEPS, STEPS ])
            expect(rest(tune(car, { stiffness }))).toBeCloseTo(rest(car), 2)
    })

    it('keeps its wheels in their arches and its belly off the ground', () =>
    {
        const { wheels, colliders } = tune(car, { height: - STEPS })
        const { drive, vehicle } = testDrive(tune(car, { height: - STEPS }))
        drive(3)

        const wheelY = wheels.radius - vehicle.position.y
        expect(wheelY).toBeLessThan(wheels.top + 0.005)
        for(const { size, y } of colliders.filter(({ bumper }) => !bumper))
            expect(vehicle.position.y + y - size[1]).toBeGreaterThan(0.05)
    })

    it('knows where its wheels are', () =>
    {
        const tuned = tune(car, { height: STEPS, stiffness: STEPS })
        expect(getWheelY(tuned.wheels)).toBeCloseTo(getWheelY(car.wheels) - 0.25, 5)
    })

    it('swings longer on soft springs than on stiff ones', () =>
    {
        const [ soft, stiff ] = [ - STEPS, STEPS ].map((stiffness) =>
        {
            const { drive, vehicle } = testDrive(tune(car, { stiffness }))
            drive(3)
            const { y } = vehicle.position
            vehicle.moveTo({ x: 0, y: y + 1.5, z: 0 })
            return drive(3).findLastIndex((frame) => Math.abs(frame.y - y) > 0.01)
        })

        expect(soft).toBeGreaterThan(stiff)
    })

    it('is faster with more power, also on nitro', () =>
    {
        const tuned = [ - STEPS, 0, STEPS ].map((power) => tune(car, { power }))

        const [ calm, factory, wild ] = tuned.map((each) => sprint(each, 4))
        expect(calm).toBeLessThan(factory * 0.95)
        expect(wild).toBeGreaterThan(factory * 1.05)

        const [ calmNitro, factoryNitro, wildNitro ] = tuned.map((each) => sprint(each, 4, { nitro: true }))
        expect(calmNitro).toBeLessThan(factoryNitro)
        expect(wildNitro).toBeGreaterThan(factoryNitro)
    })

    it('takes a tighter turn with more grip', () =>
    {
        const [ loose, factory, sticky ] = [ - STEPS, 0, STEPS ].map((grip) =>
        {
            const { drive } = testDrive(tune(car, { grip }))
            drive(2)
            drive(3, { accelerating: 1, boosting: 1 })
            const frames = drive(0.7, { steering: 1 })
            return frames.at(- 1).yaw - frames[0].yaw
        })

        expect(factory).toBeGreaterThan(loose)
        expect(sticky).toBeGreaterThan(factory)
    })

    // Every corner of what can be set, at the slowest and the fastest steps
    const corners = Array.from({ length: 16 }, (_, i) => Object.fromEntries(Object.keys(FACTORY).map((name, j) => [ name, i >> j & 1 ? STEPS : - STEPS ])))

    it.each([ 48, 144 ])('stands still whatever is set, at %i frames a second', (fps) =>
    {
        for(const tuning of corners)
        {
            const { drive } = testDrive(tuneCar(car, tuning))
            drive(3, {}, fps)
            const frames = drive(2, {}, fps)
            const name = JSON.stringify(tuning)

            expect(span(frames, 'y'), name).toBeLessThan(0.003)
            expect(span(frames, 'yaw'), name).toBeLessThan(0.001)
            expect(Math.max(...frames.map(({ speed }) => speed)), name).toBeLessThan(0.01)
        }
    })

    it.each([ 48, 60, 144 ])('stays on its wheels whatever is set, at %i frames a second', (fps) =>
    {
        for(const tuning of corners)
        {
            const { drive } = testDrive(tuneCar(car, tuning))
            drive(2, {}, fps)
            const frames = [
                ...drive(3, { accelerating: 1, boosting: 1 }, fps),
                ...drive(1.5, { steering: 1 }, fps),
                ...drive(1.5, { steering: - 1 }, fps),
                ...drive(2, { steering: 0, nitro: true }, fps),
                ...drive(1.5, { accelerating: - 1, boosting: 0, nitro: false }, fps),
            ]

            expect(lowest(frames), JSON.stringify(tuning)).toBeGreaterThan(0.6)
        }
    })
})
