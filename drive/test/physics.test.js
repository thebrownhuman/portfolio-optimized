import { describe, expect, it, vi } from 'vitest'
import { cars } from '../sources/data/cars.js'
import { testDrive } from './helpers/testDrive.js'

vi.mock('../sources/Game/Game.js', () => ({ Game: { getInstance: () => globalThis.testGame } }))

const span = (frames, key) => Math.max(...frames.map(frame => frame[key])) - Math.min(...frames.map(frame => frame[key]))

/** Metres a car moved and radians it turned */
const getMotion = (frames) => ({
    ground: Math.hypot(span(frames, 'x'), span(frames, 'z')),
    height: span(frames, 'y'),
    yaw: span(frames, 'yaw'),
    speed: Math.max(...frames.map(frame => frame.speed)),
})

// 48 is the longest step there is, see getStepsCount
describe.each([ 48, 60, 144 ])('at %i frames a second', (fps) =>
{
    describe.each(cars)('$id', (car) =>
    {
        it('stands still', () =>
        {
            const { drive } = testDrive(car)
            drive(3, {}, fps)
            const { ground, height, yaw, speed } = getMotion(drive(3, {}, fps))

            expect(ground).toBeLessThan(0.001)
            expect(height).toBeLessThan(0.003)
            expect(yaw).toBeLessThan(0.001)
            expect(speed).toBeLessThan(0.01)
        })

        it.each([ 0, Math.PI / 4, Math.PI / 2 ])('stays on a slope, turned by %f', (rotation) =>
        {
            const { drive, vehicle } = testDrive(car, { slope: 0.25 })
            vehicle.moveTo({ x: 0, y: 1.5, z: 0 }, rotation)
            drive(3, {}, fps)
            const { ground, yaw, speed } = getMotion(drive(3, {}, fps))

            expect(ground).toBeLessThan(0.01)
            expect(yaw).toBeLessThan(0.005)
            expect(speed).toBeLessThan(0.02)
        })

        it('stops swinging at once when something turned it', () =>
        {
            const { drive, vehicle } = testDrive(car)
            drive(3, {}, fps)
            vehicle.chassis.physical.body.setAngvel({ x: 0, y: 1, z: 0 })
            drive(0.5, {}, fps)

            expect(getMotion(drive(1, {}, fps)).yaw).toBeLessThan(0.001)
        })

        it('drives straight', () =>
        {
            const { drive } = testDrive(car)
            drive(2, {}, fps)
            const frames = drive(4, { accelerating: 1 }, fps)

            expect(frames.at(- 1).speed).toBeGreaterThan(9)
            expect(getMotion(frames).yaw).toBeLessThan(0.002)
        })

        it('takes a turn without sliding away', () =>
        {
            const { drive } = testDrive(car)
            drive(2, {}, fps)
            drive(4, { accelerating: 1 }, fps)
            const frames = drive(0.7, { steering: 1 }, fps)

            expect(frames.at(- 1).yaw - frames[0].yaw).toBeGreaterThan(0.6)
            expect(frames.at(- 1).up).toBeGreaterThan(0.9)
        })
    })
})
