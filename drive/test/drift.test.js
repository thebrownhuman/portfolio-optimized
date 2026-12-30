import { describe, expect, it } from 'vitest'
import { DRIFT, getDriftMotion, getDriftSide, getDriftSteer, getSlipAngle } from '../sources/Game/Physics/drift.js'

/**
 * Turns the nose and the path like the physics does, without any tyre
 */
const slide = (steps, inputs, start = {}) =>
{
    const state = { side: 0, against: 0, nose: 0, path: 0, speed: 10, ...start }
    const entrySpeed = state.speed
    const delta = 1 / 30

    for(let i = 0; i < steps; i++)
    {
        const { steering, holding = true, accelerating = 1 } = typeof inputs === 'function' ? inputs(i) : inputs
        const slip = state.nose - state.path

        Object.assign(state, getDriftSide(state, { steering, holding, slipAngle: slip }, delta))
        const motion = getDriftMotion({ side: state.side, steering, accelerating, slipAngle: slip, speed: state.speed, entrySpeed, topSpeed: 40 })
        state.nose += motion.yaw * delta
        state.path += motion.path * delta
        state.speed += motion.gain * delta
    }

    return { ...state, slip: state.nose - state.path }
}

describe('getSlipAngle', () =>
{
    it('is zero when the nose points where the car goes', () =>
    {
        expect(getSlipAngle({ x: 1, z: 0 }, { x: 5, z: 0 })).toBeCloseTo(0)
    })

    it('changes sign with the side', () =>
    {
        const left = getSlipAngle({ x: 1, z: 0 }, { x: 5, z: 2 })
        const right = getSlipAngle({ x: 1, z: 0 }, { x: 5, z: -2 })
        expect(left).toBeCloseTo(- right)
        expect(Math.abs(left)).toBeGreaterThan(0.1)
    })
})

describe('getDriftSide', () =>
{
    it('takes the side of the steering and keeps it without steering', () =>
    {
        const entry = getDriftSide({ side: 0, against: 0 }, { steering: 1, holding: true, slipAngle: 0 }, 0.03)
        expect(entry.side).toBe(1)
        const later = getDriftSide(entry, { steering: 0, holding: true, slipAngle: 0.5 }, 0.03)
        expect(later.side).toBe(1)
    })

    it('has no side before the player steers', () =>
    {
        expect(getDriftSide({ side: 0, against: 0 }, { steering: 0, holding: true, slipAngle: 0 }, 0.03).side).toBe(0)
    })

    it('forgets the side with the button', () =>
    {
        expect(getDriftSide({ side: 1, against: 0 }, { steering: 1, holding: false, slipAngle: 0.5 }, 0.03).side).toBe(0)
    })

    it('swings to the other side after steering against it for a while, not at once', () =>
    {
        let state = { side: 1, against: 0 }
        state = getDriftSide(state, { steering: - 1, holding: true, slipAngle: 0.5 }, DRIFT.flipTime * 0.5)
        expect(state.side).toBe(1)
        state = getDriftSide(state, { steering: - 1, holding: true, slipAngle: 0.5 }, DRIFT.flipTime * 0.6)
        expect(state.side).toBe(- 1)
    })
})

describe('getDriftMotion', () =>
{
    it('is the same to both sides', () =>
    {
        const left = getDriftMotion({ side: 1, steering: 1, accelerating: 1, slipAngle: 0.2, speed: 10 })
        const right = getDriftMotion({ side: - 1, steering: - 1, accelerating: 1, slipAngle: - 0.2, speed: 10 })
        expect(left.path).toBeCloseTo(- right.path)
        expect(left.yaw).toBeCloseTo(- right.yaw)
        expect(left.gain).toBeCloseTo(right.gain)
    })

    it('never spins faster than allowed', () =>
    {
        for(const slipAngle of [ - 3, - 1, 0, 1, 3 ])
            for(const side of [ - 1, 0, 1 ])
                for(const speed of [ 0, 2, 10, 30 ])
                    expect(Math.abs(getDriftMotion({ side, steering: side, accelerating: 1, slipAngle, speed }).yaw)).toBeLessThanOrEqual(DRIFT.maxYawRate + 1e-9)
    })

    it('holds a long slide with only the first tap of steering', () =>
    {
        const end = slide(150, (i) => ({ steering: i < 5 ? 1 : 0 }))
        expect(end.slip).toBeGreaterThan(0.15)
        expect(end.slip).toBeLessThan(0.45)
        expect(end.path).toBeGreaterThan(1.5)
    })

    it('goes tighter with the steering and wider against it', () =>
    {
        const turn = (steering) => getDriftMotion({ side: 1, steering, accelerating: 1, slipAngle: 0.6, speed: 10 }).path
        expect(turn(1)).toBeGreaterThan(turn(0) * 1.4)
        expect(turn(- 1)).toBeLessThan(turn(0) * 0.5)
        expect(turn(- 1)).toBeGreaterThanOrEqual(0)
    })

    it('can go around a full circle without a spin', () =>
    {
        const end = slide(400, { steering: 1 })
        expect(end.path).toBeGreaterThan(Math.PI * 2)
        expect(Math.abs(end.slip)).toBeLessThan(0.6)
    })

    it('links one side to the other', () =>
    {
        const end = slide(120, (i) => ({ steering: i < 50 ? 1 : - 1 }))
        expect(end.side).toBe(- 1)
        expect(end.slip).toBeLessThan(- 0.3)
    })

    it('turns around itself when slow', () =>
    {
        const slow = getDriftMotion({ side: 1, steering: 1, accelerating: 1, slipAngle: 0.8, speed: 2 })
        const fast = getDriftMotion({ side: 1, steering: 1, accelerating: 1, slipAngle: 0.8, speed: 14 })
        expect(slow.path).toBeGreaterThan(fast.path)
        expect(2 / slow.path).toBeLessThan(3)
    })

    it('costs a bit of the speed, more the tighter it is', () =>
    {
        for(const speed of [ 12, 25, 45 ])
        {
            const [ wide, tight ] = [ - 0.4, 1 ].map((steering) => slide(300, { steering, holding: true }, { speed, side: 1 }).speed / speed)
            expect(tight).toBeCloseTo(DRIFT.keeps[2], 1)
            expect(wide).toBeGreaterThan(tight + 0.05)
            expect(wide).toBeLessThan(0.95)
        }
    })

    it('never makes the car faster than it came in, at any moment', () =>
    {
        for(const speed of [ 9, 15, 25, 45 ])
            for(let steps = 1; steps < 200; steps += 7)
                expect(slide(steps, { steering: 1 }, { speed }).speed).toBeLessThan(speed)
    })

    it('has enough left for donuts, but only with an engine that gets there', () =>
    {
        const spin = (topSpeed) => getDriftMotion({ side: 1, steering: 1, accelerating: 1, slipAngle: 0.4, speed: 3, entrySpeed: 3, topSpeed }).gain
        expect(spin(40)).toBeGreaterThan(0)
        expect(spin(3)).toBeLessThan(0)
    })

    it('adds no speed without the throttle', () =>
    {
        expect(getDriftMotion({ side: 1, steering: 1, accelerating: 0, slipAngle: 0.8, speed: 5 }).gain).toBe(0)
    })

    it('leaves the slide toward the nose', () =>
    {
        const end = slide(40, { steering: 0, holding: false }, { nose: 0.8 })
        expect(Math.abs(end.slip)).toBeLessThan(0.1)
        expect(end.path).toBeGreaterThan(0.6)
    })
})

describe('getDriftSteer', () =>
{
    it('leaves the wheels alone without a drift', () =>
    {
        expect(getDriftSteer(0.3, 0.7, 0, DRIFT)).toBeCloseTo(0.3)
    })

    it('stays within what the wheels can do', () =>
    {
        expect(Math.abs(getDriftSteer(0.5, -3, 1, DRIFT))).toBeLessThanOrEqual(DRIFT.maxSteer + 1e-9)
        expect(Math.abs(getDriftSteer(-0.5, 3, 1, DRIFT))).toBeLessThanOrEqual(DRIFT.maxSteer + 1e-9)
    })
})
