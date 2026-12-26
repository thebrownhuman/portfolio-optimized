import { describe, expect, it } from 'vitest'
import { getEasing, getHeadLights, getMud, getShortestTurn, getWetness, wrapProgress } from '../sources/Game/utilities/climate.js'
import { timeChoices, weatherChoices } from '../sources/data/climate.js'

describe('getHeadLights', () =>
{
    it('are off on a dry day and on in the dark', () =>
    {
        expect(getHeadLights({})).toBe(0)
        expect(getHeadLights({ lamps: 0, rain: 0 })).toBe(0)
        expect(getHeadLights({ lamps: 1 })).toBe(1)
    })

    it('come on before it is night, and in the rain', () =>
    {
        expect(getHeadLights({ lamps: 0.55 })).toBeGreaterThan(0.7)
        expect(getHeadLights({ rain: 1 })).toBeGreaterThan(0.5)
    })
})

describe('getEasing', () =>
{
    it('covers the same way whatever the frame rate', () =>
    {
        const run = (frames) =>
        {
            let value = 0
            for(let i = 0; i < frames; i++)
                value += (1 - value) * getEasing(1 / frames, 2)
            return value
        }

        expect(run(30)).toBeCloseTo(run(144), 6)
    })
})

describe('getShortestTurn', () =>
{
    it('goes over midnight when that is shorter', () =>
    {
        expect(getShortestTurn(0.9, 0.1)).toBeCloseTo(0.2)
        expect(getShortestTurn(0.1, 0.9)).toBeCloseTo(-0.2)
    })

    it('goes straight otherwise and stays when already there', () =>
    {
        expect(getShortestTurn(0.2, 0.5)).toBeCloseTo(0.3)
        expect(getShortestTurn(0.4, 0.4)).toBe(0)
    })
})

describe('wrapProgress', () =>
{
    it('keeps any time between 0 and 1', () =>
    {
        expect(wrapProgress(1.25)).toBeCloseTo(0.25)
        expect(wrapProgress(-0.25)).toBeCloseTo(0.75)
        expect(wrapProgress(-3)).toBeCloseTo(0)
    })
})

describe('getWetness', () =>
{
    it('gets wet much faster than it dries', () =>
    {
        const wetting = getWetness(0, 1, 1)
        const drying = 1 - getWetness(1, 0, 1)
        expect(wetting).toBeGreaterThan(drying * 5)
    })

    it('stops at what the sky gives', () =>
    {
        expect(getWetness(0.49, 0.5, 10)).toBe(0.5)
        expect(getWetness(0.01, 0, 10)).toBe(0)
    })
})

describe('getMud', () =>
{
    it('collects more on wet ground', () =>
    {
        const dry = getMud(0, { distance: 10 }, 1)
        const wet = getMud(0, { distance: 10, wetness: 1 }, 1)
        expect(wet).toBeGreaterThan(dry * 3)
    })

    it('comes off in water and stays between 0 and 1', () =>
    {
        expect(getMud(0.5, { inWater: true, distance: 10 }, 1)).toBe(0)
        expect(getMud(0.99, { distance: 1000, wetness: 1 }, 0.016)).toBe(1)
    })

    it('never fills up from standing still', () =>
    {
        expect(getMud(0.3, { wetness: 1 }, 1)).toBe(0.3)
    })
})

describe('choices of the options menu', () =>
{
    it('start with following the course of the game', () =>
    {
        expect(weatherChoices[0].values).toEqual({})
        expect(timeChoices[0].progress).toBeNull()
    })

    it('set the same properties in every weather, so none of the last one is left', () =>
    {
        const names = weatherChoices.slice(1).map((choice) => Object.keys(choice.values).sort().join())
        expect(new Set(names).size).toBe(1)
    })
})
