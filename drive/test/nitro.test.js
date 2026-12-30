import { describe, expect, it } from 'vitest'
import { CHARGE_RATE, Nitro } from '../sources/Game/Physics/nitro.js'

const hold = { boosting: 1, accelerating: 1, failed: false }
const run = (nitro, seconds, inputs = {}, fps = 60) =>
{
    const states = []
    for(let i = 0; i < seconds * fps; i++)
        states.push(nitro.update(1 / fps, { ...hold, ...inputs }))
    return states
}

describe('Nitro', () =>
{
    it('lights up once all the cells are in, and burns as long as the button is held', () =>
    {
        const states = run(new Nitro(), 20)
        const start = states.indexOf(true) / 60
        expect(start).toBeCloseTo(1 / CHARGE_RATE, 1)
        expect(states.slice(states.indexOf(true)).every(Boolean)).toBe(true)
    })

    it('stops at once with the button, the throttle or the engine', () =>
    {
        for(const inputs of [ { boosting: 0 }, { accelerating: 0 }, { accelerating: - 1 }, { failed: true } ])
        {
            const nitro = new Nitro()
            run(nitro, 2)
            expect(nitro.burning).toBe(true)
            expect(nitro.update(1 / 60, { ...hold, ...inputs })).toBe(false)
        }
    })

    it('does not light up for a short tap', () =>
    {
        const nitro = new Nitro()
        for(let i = 0; i < 20; i++)
        {
            expect(run(nitro, 0.2)).not.toContain(true)
            run(nitro, 0.3, { boosting: 0 })
        }
    })

    it('is ready again without pumping when only the throttle was let go', () =>
    {
        const nitro = new Nitro()
        run(nitro, 2)
        run(nitro, 1, { accelerating: 0 })
        expect(nitro.update(1 / 60, hold)).toBe(true)
    })
})
