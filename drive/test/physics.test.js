import { describe, expect, it, vi } from 'vitest'
import { cars } from '../sources/data/cars.js'
import { Player } from '../sources/Game/Player.js'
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

describe.each(cars)('$id at its limits', (car) =>
{
    const full = { accelerating: 1, boosting: 1 }

    it('takes a boosted bend about equally fast on every screen, and upright', () =>
    {
        const speeds = [ 60, 144, 240 ].map((fps) =>
        {
            const { drive } = testDrive(car)
            drive(1, {}, fps)
            drive(5, full, fps)
            const frames = drive(3, { ...full, steering: 1 }, fps)

            expect(Math.min(...frames.map(({ up }) => up))).toBeGreaterThan(0.9)
            return frames.at(- 1).speed
        })

        expect(Math.min(...speeds) / Math.max(...speeds)).toBeGreaterThan(0.87)
    })

    it('goes straight on after a quick zigzag', () =>
    {
        const { drive } = testDrive(car)
        drive(1)
        drive(4, full)
        for(let i = 0; i < 6; i++)
            drive(0.3, { ...full, steering: i % 2 ? 1 : - 1 })

        const after = drive(1.5, { ...full, steering: 0 })
        expect(span(after.slice(60), 'yaw')).toBeLessThan(0.02)
    })

    it.each([ 0, 1 ])('loses a bit of its speed in a drift and never gains any, boosting %i', (boosting) =>
    {
        const { drive, vehicle } = testDrive(car)
        drive(1)
        drive(4, { accelerating: 1, boosting })
        const entry = vehicle.xzSpeed
        const frames = drive(2.5, { drifting: true, steering: 1 })
        const speeds = frames.map(({ speed }) => speed)

        expect(Math.max(...speeds)).toBeLessThan(entry * 1.03)
        expect(speeds.at(- 1)).toBeLessThan(entry * 0.86)
        expect(speeds.at(- 1)).toBeGreaterThan(entry * 0.65)

        // The nose points into the bend, but the car doesn't go sideways
        expect(vehicle.drift.slipAngle).toBeGreaterThan(0.25)
        expect(vehicle.drift.slipAngle).toBeLessThan(0.55)

        // And it leaves the slide without a swing
        const after = drive(1.5, { drifting: false, steering: 0 })
        expect(span(after.slice(60), 'yaw')).toBeLessThan(0.05)
    })

    it('stays on its wheels when it brakes hard', () =>
    {
        for(const seconds of [ 0.7, 1, 1.5, 5 ])
        {
            const { drive } = testDrive(car)
            drive(1)
            drive(seconds, full)
            const frames = drive(2, { accelerating: 0, boosting: 0, braking: 1 })

            expect(Math.min(...frames.map(({ up }) => up)), `after ${seconds} s`).toBeGreaterThan(0.85)
            expect(frames.at(- 1).speed).toBeLessThan(1)
        }
    })

    /** Drives off a ramp and holds the suspension keys from its edge on. Returns the frames and the flips */
    const jump = (suspensions, speed = 24, honks = false) =>
    {
        const { game, vehicle, drive } = testDrive(car)
        game.achievements = { addProgress() {} }
        let wanted = false
        const heights = Array.from({ length: 11 }, (_, i) => (i / 10) ** 1.7 * 1.7 - 0.02)
        game.physics.getPhysical({
            type: 'fixed',
            friction: 0.25,
            position: { x: 30, y: 0, z: 0 },
            rotation: { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 },
            colliders: [ { shape: 'heightfield', parameters: [ 10, 1, new Float32Array([ ...heights, ...heights ]), { x: 8, y: 1, z: 6 } ], category: 'floor' } ],
        })

        const flips = []
        vehicle.events.on('flip', direction => flips.push(direction))
        vehicle.moveTo({ x: 14, y: 1.2, z: 0, clone() { return { ...this } } }, 0)
        drive(0.4, { accelerating: 0 })
        vehicle.chassis.physical.body.setLinvel({ x: speed, y: 0, z: 0 }, true)

        const frames = []
        for(let i = 0; i < 200; i++)
        {
            const air = vehicle.position.x > 33 && i < 190
            if(air && honks)
            {
                game.player.suspensions = suspensions
                Player.prototype.honk.call(Object.assign(game.player, { game }))
                honks = false
            }
            frames.push(...drive(1 / 60, { ...full, suspensions: air ? suspensions : [ 'low', 'low', 'low', 'low' ] }))
            wanted ||= vehicle.flip.wanted
        }
        return { frames, flips, wanted }
    }

    it('lands level after a ramp', () =>
    {
        const { frames, flips } = jump([ 'low', 'low', 'low', 'low' ])
        expect(Math.max(...frames.map(({ y }) => y))).toBeGreaterThan(2.5)
        expect(Math.min(...frames.map(({ up }) => up))).toBeGreaterThan(0.6)
        expect(flips).toHaveLength(0)
    })

    it('lands level when the horn sounds on the way', () =>
    {
        const { frames, wanted } = jump([ 'low', 'low', 'low', 'low' ], 24, true)
        expect(wanted).toBe(false)
        expect(Math.min(...frames.map(({ up }) => up))).toBeGreaterThan(0.6)
    })

    it('lifts one corner with the horn', () =>
    {
        const { game, vehicle, drive } = testDrive(car)
        const lean = () => Math.abs(drive(1.5, { accelerating: 0 }).at(- 1).up)
        const still = lean()
        game.player.twitch = 1
        expect(lean()).toBeLessThan(still)
        expect(vehicle.flip.wanted).toBe(false)
    })

    it('does flips for those who hold the front or the back up', () =>
    {
        // Not every try lands on four wheels, that is the fun of it
        for(const suspensions of [ [ 'low', 'low', 'mid', 'mid' ], [ 'mid', 'mid', 'low', 'low' ] ])
        {
            const landed = [ 12, 16, 20, 24, 28, 32 ].filter(speed => jump(suspensions, speed).flips.length === 1)
            expect(landed.length).toBeGreaterThan(2)
        }
    })
})

describe.each(cars)('$id on its roof', (car) =>
{
    // The springs of the flat ones used to reach the ground through the body and held them there
    it.each([ 0, 1.6, 3.1, 4.7 ])('is back on its wheels after one push at the latest, facing %f', (yaw) =>
    {
        // The island is only a surface, a wheel below it finds it too
        const { game, vehicle, drive } = testDrive(car)
        game.physics.getPhysical({
            type: 'fixed',
            friction: 0.25,
            restitution: 0,
            position: { x: 0, y: 5, z: 0 },
            colliders: [ { shape: 'heightfield', parameters: [ 20, 20, new Float32Array(21 * 21), { x: 40, y: 1, z: 40 } ], category: 'floor' } ],
        })
        vehicle.moveTo({ x: 0, y: 5.8, z: 0, clone() { return { ...this } } }, yaw)
        const { body } = vehicle.chassis.physical
        body.setRotation({ x: Math.cos(yaw / 2), y: 0, z: - Math.sin(yaw / 2), w: 0 }, true)
        drive(3)

        // Some do not even need it
        if(vehicle.upward.y < 0)
            vehicle.flip.jump()
        expect(drive(3).at(- 1).up).toBeGreaterThan(0.9)
    })
})
