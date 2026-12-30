import { describe, expect, it } from 'vitest'
import { MAX_DENT, SheetMetal, splitFaces, weld } from '../sources/Game/Cars/damage/sheetMetal.js'
import { LOOSE_PARTS, sortPieces } from '../sources/Game/Cars/damage/looseParts.js'
import { CRASH, getBoxDistance, getDent, getPull, getStrength, isLanding } from '../sources/Game/Cars/damage/crash.js'
import { cars } from '../sources/data/cars.js'

/** A flat square of two faces that looks up, from - half to half */
function plate(half = 1, [ x, y, z ] = [ 0, 0, 0 ])
{
    const [ a, b, c, d ] = [ [ - half, - half ], [ - half, half ], [ half, half ], [ half, - half ] ].map(([ i, j ]) => [ x + i, y, z + j ])
    return new Float32Array([ a, b, c, a, c, d ].flat())
}

const up = (count) => new Float32Array(count * 3).map((_, i) => i % 3 === 1 ? 1 : 0)

function sheet(longest = 0.2)
{
    const position = plate()
    const split = splitFaces({ position: { array: position, itemSize: 3 }, normal: { array: up(6), itemSize: 3 } }, longest)
    return new SheetMetal(split.position.array, split.normal.array)
}

describe('splitFaces', () =>
{
    it('leaves no long edge and the same area', () =>
    {
        const { position } = splitFaces({ position: { array: plate(), itemSize: 3 } }, 0.25)
        const p = position.array
        let area = 0
        for(let i = 0; i < p.length; i += 9)
        {
            const [ a, b, c ] = [ 0, 3, 6 ].map((k) => [ p[i + k], p[i + k + 2] ])
            for(const [ m, n ] of [ [ a, b ], [ b, c ], [ c, a ] ])
                expect(Math.hypot(m[0] - n[0], m[1] - n[1])).toBeLessThanOrEqual(0.25 + 1e-6)
            area += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2
        }
        expect(area).toBeCloseTo(4, 4)
    })

    it('keeps the other attributes in step with the places', () =>
    {
        const position = plate()
        const uv = new Float32Array(12)
        for(let i = 0; i < 6; i++)
            uv.set([ position[i * 3] * 2, position[i * 3 + 2] * 3 ], i * 2)
        const split = splitFaces({ uv: { array: uv, itemSize: 2 }, position: { array: position, itemSize: 3 } }, 0.3)
        for(let i = 0; i < split.uv.array.length / 2; i++)
        {
            expect(split.uv.array[i * 2]).toBeCloseTo(split.position.array[i * 3] * 2, 5)
            expect(split.uv.array[i * 2 + 1]).toBeCloseTo(split.position.array[i * 3 + 2] * 3, 5)
        }
    })

    it('leaves small faces alone', () =>
    {
        expect(splitFaces({ position: { array: plate(0.05), itemSize: 3 } }, 0.2).position.array).toHaveLength(18)
    })
})

describe('SheetMetal', () =>
{
    it('bends where it is hit and nowhere else', () =>
    {
        const metal = sheet()
        expect(metal.dent([ 0, 0, 0 ], [ 0, - 1, 0 ], 0.2, 0.5)).toBe(true)

        let deepest = 0
        for(let i = 0; i < metal.position.length; i += 3)
        {
            const moved = Math.hypot(...[ 0, 1, 2 ].map((k) => metal.position[i + k] - metal.made.position[i + k]))
            deepest = Math.min(deepest, metal.position[i + 1])
            if(Math.hypot(metal.made.position[i], metal.made.position[i + 2]) > 0.5)
            {
                expect(moved).toBe(0)
                expect(metal.wear[i / 3]).toBe(0)
            }
        }
        expect(deepest).toBeLessThan(- 0.1)
        expect(Math.max(...metal.wear)).toBeGreaterThan(0.3)
    })

    it('never bends further than it can, however often it is hit', () =>
    {
        const metal = sheet()
        for(let i = 0; i < 30; i++)
            metal.dent([ 0, - 0.2, 0 ], [ 0.2, - 1, 0 ], 0.25, 0.9)
        for(let i = 0; i < metal.position.length; i += 3)
            expect(Math.hypot(...[ 0, 1, 2 ].map((k) => metal.position[i + k] - metal.made.position[i + k]))).toBeLessThanOrEqual(MAX_DENT + 1e-5)
        expect(Math.max(...metal.wear)).toBeLessThanOrEqual(1)
    })

    it('opens no gaps and keeps normals of length one', () =>
    {
        const metal = sheet()
        metal.dent([ 0.2, 0, 0.1 ], [ 0.3, - 1, 0 ], 0.25, 0.8)
        const places = new Map()
        weld(metal.made.position).forEach((spot, i) =>
        {
            const place = Array.from(metal.position.subarray(i * 3, i * 3 + 3))
            if(places.has(spot))
                places.get(spot).forEach((value, k) => expect(place[k]).toBeCloseTo(value, 5))
            places.set(spot, place)
        })
        for(let i = 0; i < metal.normal.length; i += 3)
            expect(Math.hypot(...metal.normal.subarray(i, i + 3))).toBeCloseTo(1, 4)
    })

    it('leaves what is far away alone', () =>
    {
        const metal = sheet()
        expect(metal.dent([ 5, 0, 0 ], [ - 1, 0, 0 ], 0.2, 0.5)).toBe(false)
        expect(metal.position).toEqual(metal.made.position)
    })

    it('finds the metal next to a place', () =>
    {
        const { distance, point } = sheet().getNearest([ 1, 1, 1 ])
        expect(distance).toBeCloseTo(1)
        expect(point).toEqual([ 1, 0, 1 ])
    })

    it('loses paint where something scratches along it, without being bent much', () =>
    {
        const metal = sheet()
        metal.dent([ 0, 0, 0 ], [ 0, - 1, 0 ], 0.012, 0.5, 0.75)
        expect(Math.max(...metal.wear)).toBeGreaterThan(0.6)
        expect(Math.max(...metal.wear)).toBeLessThanOrEqual(0.75)
        for(let i = 0; i < metal.position.length; i += 3)
            expect(Math.hypot(...[ 0, 1, 2 ].map((k) => metal.position[i + k] - metal.made.position[i + k]))).toBeLessThan(0.03)
    })

    it('is like new after a repair', () =>
    {
        const metal = sheet()
        const [ position, normal ] = [ metal.position.slice(), metal.normal.slice() ]
        metal.dent([ 0, 0, 0 ], [ 0, - 1, 0 ], 0.2, 0.5)
        metal.repair()
        expect(metal.position).toEqual(position)
        expect(metal.normal).toEqual(normal)
        expect(Math.max(...metal.wear)).toBe(0)
    })
})

describe('loose parts', () =>
{
    it('sorts whole pieces into the part they lie in', () =>
    {
        const position = new Float32Array([ ...plate(0.1, [ 0, 0, 1 ]), ...plate(0.1, [ 0, 0, - 1 ]), ...plate(2) ])
        const parts = [ { name: 'left', boxes: [ [ - 0.2, - 0.1, 0.8, 0.2, 0.1, 1.2 ] ] } ]
        const pieces = sortPieces(position, weld(position), parts)
        expect(pieces).toHaveLength(3)
        expect(pieces.map(({ part }) => part?.name)).toEqual([ 'left', undefined, undefined ])
        expect(pieces[0].faces).toEqual([ 0, 1 ])
    })

    it.each(cars.map(({ id }) => [ id ]))('has boxes the right way round for %s', (id) =>
    {
        expect(LOOSE_PARTS[id].length).toBeGreaterThan(1)
        for(const { boxes } of LOOSE_PARTS[id])
            for(const box of boxes)
                for(const axis of [ 0, 1, 2 ])
                    expect(box[axis]).toBeLessThan(box[axis + 3])
    })
})

describe('crash', () =>
{
    it('does nothing for a touch and the worst for a wall at full speed', () =>
    {
        expect(getStrength(1)).toBe(0)
        expect(getStrength(CRASH.softest)).toBe(0)
        expect(getStrength(7)).toBeGreaterThan(0.3)
        expect(getStrength(30)).toBe(1)
        expect(getDent(1).depth).toBeLessThanOrEqual(MAX_DENT)
    })

    it('tells a landing from a wall', () =>
    {
        expect(isLanding([ 0.2, 1, 0 ])).toBe(true)
        expect(isLanding([ - 1, 0.3, 0 ])).toBe(false)
        expect(isLanding([ 0, - 1, 0 ])).toBe(false) // On its roof
    })

    it('pulls at parts that are near, and one hard hit is enough', () =>
    {
        expect(getPull(1, 0)).toBeGreaterThan(1)
        expect(getPull(0.2, 0)).toBeLessThan(1)
        expect(getPull(1, 3)).toBe(0)
        expect(getBoxDistance([ 0, 0, 0 ], [ - 1, - 1, - 1, 1, 1, 1 ])).toBe(0)
        expect(getBoxDistance([ 3, 0, 0 ], [ - 1, - 1, - 1, 1, 1, 1 ])).toBe(2)
    })
})
