import { describe, expect, it } from 'vitest'
import { getPixelRatio, Pacer, parseStep, STEPS } from '../sources/Game/utilities/performance.js'

/** Plays so many seconds. `getWork` gives the milliseconds of the graphics card for a step */
const play = (pacer, seconds, getWork, { isMeasured = true, screen = 1000 / 60 } = {}) =>
{
    let time = 0
    while(time < seconds * 1000)
    {
        const work = getWork(STEPS[pacer.step])
        const interval = Math.max(1, Math.ceil(work / screen)) * screen
        pacer.add(interval, isMeasured ? work : null)
        time += interval
    }

    return pacer.step
}

/** Most of the work grows with the number of pixels */
const card = (full) => ({ scale, level }) => full * (0.15 + 0.85 * scale * scale) * (level === 1 ? 0.8 : 1)

describe('Pacer', () =>
{
    it('leaves a fast machine alone', () =>
    {
        expect(play(new Pacer(), 30, card(6))).toBe(0)
    })

    it('finds a smooth picture on a slow one within seconds', () =>
    {
        const pacer = new Pacer()
        const step = play(pacer, 10, card(35))
        expect(step).toBeGreaterThan(2)
        expect(card(35)(STEPS[step])).toBeLessThan(16.7)
    })

    it('settles instead of going up and down', () =>
    {
        const pacer = new Pacer()
        play(pacer, 20, card(19))
        const step = pacer.step
        expect(step).toBeGreaterThan(0)
        for(let i = 0; i < 10; i++)
            expect(play(pacer, 10, card(19))).toBe(step)
    })

    it('goes back up when it began too low', () =>
    {
        expect(play(new Pacer(4), 60, card(4))).toBe(0)
    })

    it('tries the better picture again after a while', () =>
    {
        const pacer = new Pacer()
        let isBusy = true
        const work = () => isBusy ? 24 : 5
        play(pacer, 5, work)
        expect(pacer.step).toBeGreaterThan(0)
        isBusy = false
        play(pacer, 20, work)
        expect(pacer.step).toBeGreaterThan(0)
        play(pacer, 180, work)
        expect(pacer.step).toBe(0)
    })

    it('keeps the picture when only the processor is slow', () =>
    {
        const pacer = new Pacer()
        for(let i = 0; i < 20 * 25; i++)
            pacer.add(40, i % 3 === 0 ? 5 : null) // The card answers every now and then
        expect(pacer.step).toBe(0)
    })

    it('keeps the picture when the card has so little to do that it slows itself down', () =>
    {
        const pacer = new Pacer()
        for(let i = 0; i < 20 * 8; i++)
            pacer.add(120, i % 2 === 0 ? 20 : null) // Measured with a processor that is 16 times slower
        expect(pacer.step).toBe(0)
    })

    it('still helps a slow card on a screen that makes it wait for the next picture', () =>
    {
        const pacer = new Pacer()
        for(let i = 0; i < 5 * 30; i++)
            pacer.add(1000 / 30, i % 3 === 0 ? 17 : null)
        expect(pacer.step).toBeGreaterThan(0)
    })

    it('watches the time between frames when the card does not tell', () =>
    {
        expect(play(new Pacer(), 10, card(30), { isMeasured: false })).toBeGreaterThan(1)
        expect(play(new Pacer(), 10, card(6), { isMeasured: false })).toBe(0)
    })

    it('ignores a tab that was hidden', () =>
    {
        const pacer = new Pacer()
        for(let i = 0; i < 60; i++)
            pacer.add(1000, 400)
        expect(pacer.step).toBe(0)
    })
})

describe('getPixelRatio', () =>
{
    it('never gets too coarse to read, nor finer than the screen', () =>
    {
        expect(getPixelRatio(2, 0.5)).toBe(1)
        expect(getPixelRatio(1, 0.5)).toBe(0.6)
        expect(getPixelRatio(0.5, 1)).toBe(0.5)
    })
})

describe('parseStep', () =>
{
    it('only takes steps that exist', () =>
    {
        expect(parseStep('2', 0)).toBe(2)
        for(const saved of [ null, 'x', '-1', '99', '1.5' ])
            expect(parseStep(saved, 3)).toBe(3)
    })
})
