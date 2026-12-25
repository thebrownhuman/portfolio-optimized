import { describe, expect, it } from 'vitest'
import { DRIFT, getDriftMotion, getDriftSteer, getSlipAngle } from '../sources/Game/Physics/drift.js'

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

describe('getDriftMotion', () =>
{
    it('is the same to both sides', () =>
    {
        const left = getDriftMotion(1, 1, 0.2, DRIFT)
        const right = getDriftMotion(-1, 1, -0.2, DRIFT)
        expect(left.path).toBeCloseTo(- right.path)
        expect(left.yaw).toBeCloseTo(- right.yaw)
        expect(left.push).toBeCloseTo(right.push)
    })

    it('never spins faster than allowed', () =>
    {
        for(const slip of [ -3, -1, 0, 1, 3 ])
            for(const steering of [ -1, 0, 1 ])
                expect(Math.abs(getDriftMotion(steering, 1, slip, DRIFT).yaw)).toBeLessThanOrEqual(DRIFT.maxYawRate + 1e-9)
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
