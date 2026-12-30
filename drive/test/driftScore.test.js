import { describe, expect, it } from 'vitest'
import { DRIFT_SCORE, DriftScore } from '../sources/Game/Physics/DriftScore.js'

const slide = { strength: 1, slipAngle: 0.35, speed: 12 }
const straight = { strength: 0, slipAngle: 0, speed: 12 }
const run = (score, inputs, time, delta = 1 / 30) =>
{
    let points = 0
    for(let t = 0; t < time; t += delta)
        points = Math.max(points, score.update(delta, inputs))
    return points
}

describe('drift score', () =>
{
    it('counts nothing on a straight line', () =>
    {
        const score = new DriftScore()
        expect(run(score, straight, 10)).toBe(0)
        expect(score.points).toBe(0)
    })

    it('gives the points once the slide is over', () =>
    {
        const score = new DriftScore()
        expect(run(score, slide, 3)).toBe(0)
        const shown = score.points
        expect(shown).toBeGreaterThan(DRIFT_SCORE.minimum)
        expect(run(score, straight, 2)).toBe(Math.round(shown))
        expect(score.points).toBe(0)
        expect(score.best).toBe(Math.round(shown))
    })

    it('gives the same points for the left and the right side', () =>
    {
        const [ left, right ] = [ new DriftScore(), new DriftScore() ]
        run(left, slide, 3)
        run(right, { ...slide, slipAngle: - slide.slipAngle }, 3)
        expect(right.points).toBeCloseTo(left.points)
    })

    it('chains slides with a short gap', () =>
    {
        const score = new DriftScore()
        run(score, slide, 3)
        expect(run(score, straight, DRIFT_SCORE.patience * 0.5)).toBe(0)
        const before = score.points
        run(score, slide, 1)
        expect(score.points).toBeGreaterThan(before)
    })

    it('multiplies long slides, up to a limit', () =>
    {
        const score = new DriftScore()
        expect(score.multiplier).toBe(1)
        run(score, slide, DRIFT_SCORE.chain + 0.5)
        expect(score.multiplier).toBe(2)
        run(score, slide, DRIFT_SCORE.chain * 20)
        expect(score.multiplier).toBe(DRIFT_SCORE.maxMultiplier)
    })

    it('forgets the very small ones', () =>
    {
        const score = new DriftScore()
        run(score, slide, 0.2)
        expect(run(score, straight, 2)).toBe(0)
        expect(score.best).toBe(0)
    })
})
