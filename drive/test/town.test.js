import { beforeAll, describe, expect, it } from 'vitest'
import { buildLand } from '../sources/Game/Land/build.js'
import { buildChart, INKS } from '../sources/Game/Land/chart.js'
import { BOARDS, placeBoards } from '../sources/Game/Land/content.js'
import { along, RESPAWNS, roads, WATER_LEVEL } from '../sources/Game/Land/layout.js'
import { BRICKS, CRATE_SIZE, EXPLOSIVES, RAMPS } from '../sources/Game/Land/stunts.js'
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

describe('roads', () =>
{
    it('have nothing solid standing in them', () =>
    {
        const KERB = 0.8 // This much of the edge may be taken
        const solids = town.colliders.filter(({ size, category }) => size && category !== 'floor')
        const found = []

        // The drift park is a field with posts to go around
        for(const { name, half, total } of roads.filter(road => road.name !== 'driftPark'))
            for(let part = 0; part < 1; part += 0.5 / total)
            {
                const { x, z } = along(name, part)
                const ground = height(x, z)

                for(const solid of solids)
                {
                    const [ wide, tall, deep ] = solid.shape === 'cuboid' ? solid.size : [ solid.size[1], solid.size[0], solid.size[1] ]
                    if(solid.y + tall < ground + 0.3 || solid.y - tall > ground + 2)
                        continue

                    // From the middle of the road to its nearest side
                    const [ dx, dz, sin, cos ] = [ x - solid.x, z - solid.z, Math.sin(solid.ry), Math.cos(solid.ry) ]
                    const away = Math.hypot(Math.max(Math.abs(dx * cos - dz * sin) - wide, 0), Math.max(Math.abs(dx * sin + dz * cos) - deep, 0))
                    if(away < half - KERB)
                        found.push(`${name} at ${part.toFixed(2)}: ${solid.shape} ${solid.x.toFixed(1)} ${solid.z.toFixed(1)}, ${away.toFixed(1)} of ${half}`)
                }
            }

        expect(found).toEqual([])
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
        for(const { x, z } of [ ...RAMPS, ...BRICKS, ...EXPLOSIVES.filter(({ isAdrift }) => !isAdrift) ])
            expect(height(x, z), `${x} ${z}`).toBeGreaterThan(WATER_LEVEL)
    })

    it('float where the water is deep enough', () =>
    {
        const adrift = EXPLOSIVES.filter(({ isAdrift }) => isAdrift)

        expect(adrift.length).toBeGreaterThan(0)
        for(const { x, z } of adrift)
            expect(height(x, z), `${x} ${z}`).toBeLessThan(WATER_LEVEL - CRATE_SIZE)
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
