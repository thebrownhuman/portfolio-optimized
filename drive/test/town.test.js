import { beforeAll, describe, expect, it } from 'vitest'
import { buildLand } from '../sources/Game/Land/build.js'
import { buildChart, INKS } from '../sources/Game/Land/chart.js'
import { BOARDS, placeBoards } from '../sources/Game/Land/content.js'
import { RESPAWNS, WATER_LEVEL } from '../sources/Game/Land/layout.js'
import { BRICKS, EXPLOSIVES, RAMPS } from '../sources/Game/Land/stunts.js'
import { buildTown, Site } from '../sources/Game/Land/town.js'

let site = null
let town = null
let height = null

beforeAll(() =>
{
    const land = buildLand()
    site = new Site({}, land.heights, land.bridges)
    town = buildTown(land)
    height = (x, z) => site.height(x, z)
})

/** Numbers of everything typed or plain in there, however deep */
function* numbers(value)
{
    if(typeof value === 'number')
        yield value
    else if(ArrayBuffer.isView(value))
        yield* value
    else if(value && typeof value === 'object')
        for(const child of Object.values(value))
            yield* numbers(child)
}

/** Solid parts of the town that a car at this place would stand in */
const solidAround = (x, z, radius) => town.colliders.filter(({ shape, size, ...part }) =>
{
    if(part.x === undefined || !size)
        return false

    const reach = shape === 'cylinder' ? Math.max(...size) : Math.min(size[0], size[2] ?? size[0])
    const ground = height(x, z)
    const tall = shape === 'cylinder' ? Math.min(...size) : size[1]
    return Math.hypot(part.x - x, part.z - z) < reach + radius && part.y + tall > ground + 0.4 && part.y - tall < ground + 2
})

describe('town', () =>
{
    it('has no broken numbers', () =>
    {
        let broken = 0
        for(const number of numbers(town))
            broken += Number.isFinite(number) ? 0 : 1
        expect(broken).toBe(0)
    })

    it('has a direction for every corner, or it would stay black', () =>
    {
        let lost = 0
        for(const { position, normal } of town.chunks)
        {
            const size = normal.length / (position.length / 3)
            for(let i = 0; i < normal.length; i += size)
                lost += normal[i] || normal[i + 1] || normal[i + 2] ? 0 : 1
        }
        expect(lost).toBe(0)
    })

    it('comes out the same every time', () =>
    {
        const again = buildTown(buildLand())
        expect(again.colliders).toEqual(town.colliders)
    })
})

describe('places to arrive at', () =>
{
    it('are dry', () =>
    {
        for(const [ name, { x, z } ] of Object.entries(RESPAWNS))
            expect(height(x, z), name).toBeGreaterThan(WATER_LEVEL + 0.2)
    })

    it('have room for the car', () =>
    {
        for(const [ name, { x, z } ] of Object.entries(RESPAWNS))
            expect(solidAround(x, z, 0.9), name).toEqual([])
    })
})

describe('boards', () =>
{
    it('stand on dry ground and do not sink into it', () =>
    {
        for(const kind of Object.keys(BOARDS))
            for(const { x, y, z, low } of placeBoards(kind, height))
            {
                expect(low, `${kind} ${x} ${z}`).toBeGreaterThan(WATER_LEVEL)
                expect(y, `${kind} ${x} ${z}`).toBeGreaterThan(height(x, z))
            }
    })
})

describe('stunts', () =>
{
    it('stand on dry ground', () =>
    {
        for(const { x, z } of [ ...RAMPS, ...BRICKS, ...EXPLOSIVES ])
            expect(height(x, z), `${x} ${z}`).toBeGreaterThan(WATER_LEVEL)
    })
})

describe('chart of the entry', () =>
{
    it('is complete: every corner has a place and a moment', () =>
    {
        const { position, stroke, index } = buildChart()
        const count = position.length / 2

        expect(position.every(Number.isFinite)).toBe(true)
        expect(stroke.every(Number.isFinite)).toBe(true)
        expect(stroke.length).toBe(count * 3)
        expect(index.length % 3).toBe(0)
        expect(Math.max(...new Set(index))).toBeLessThan(count)
    })

    it('draws all kinds of lines, from the first moment to the last', () =>
    {
        const { stroke } = buildChart()
        const inks = new Set()
        let [ first, last ] = [ Infinity, - Infinity ]
        for(let i = 0; i < stroke.length; i += 3)
        {
            first = Math.min(first, stroke[i])
            last = Math.max(last, stroke[i])
            inks.add(stroke[i + 2])
        }

        expect([ ...inks ].sort()).toEqual(Object.values(INKS).sort())
        expect(first).toBeGreaterThanOrEqual(0)
        expect(first).toBeLessThan(0.1)
        expect(last).toBeGreaterThan(0.8)
        expect(last).toBeLessThanOrEqual(1.01)
    })
})
