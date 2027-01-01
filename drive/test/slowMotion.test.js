import { beforeEach, describe, expect, it, vi } from 'vitest'

const game = {
    ticker: { defaultScale: 2, scale: 2, delta: 1 / 60, events: { on: () => {} } },
    debug: { active: false },
}
vi.mock('../sources/Game/Game.js', () => ({ Game: { getInstance: () => game } }))

const { Time } = await import('../sources/Game/Time.js')

describe('slow motion', () =>
{
    let time = null

    beforeEach(() =>
    {
        vi.useFakeTimers({ toFake: [ 'Date' ] })
        time = new Time()
    })

    /** Plays on and tells how long until the world is back at its own speed */
    const play = (seconds) =>
    {
        let back = 0
        for(let t = 0; t < seconds; t += game.ticker.delta)
        {
            vi.advanceTimersByTime(game.ticker.delta * 1000)
            time.update()
            if(time.scale < 1.99)
                back = t
        }
        return back
    }

    it('takes its time after a bomb', () =>
    {
        time.bulletTime.activate()
        play(1)
        expect(time.scale).toBeCloseTo(0.5)
        expect(play(6)).toBeGreaterThan(3)
        expect(time.scale).toBe(2)
    })

    it('is over quickly after a crash', () =>
    {
        time.bulletTime.activate(0.2, 2.5)
        expect(play(3)).toBeLessThan(0.6)
        expect(time.scale).toBe(2)
    })

    it('doesn\'t let a crash cut the one of a bomb short', () =>
    {
        time.bulletTime.activate()
        play(1)
        time.bulletTime.activate(0.2, 2.5)
        expect(play(6)).toBeGreaterThan(3)
    })

    it('takes its time again when a bomb follows a crash', () =>
    {
        time.bulletTime.activate(0.2, 2.5)
        play(0.1)
        time.bulletTime.activate()
        expect(play(8)).toBeGreaterThan(4)
        time.bulletTime.activate(0.2, 2.5)
        expect(play(3)).toBeLessThan(0.6)
    })
})
