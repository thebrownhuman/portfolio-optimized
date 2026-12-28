import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { beforeAll, describe, expect, it } from 'vitest'
import * as rapier from '../node_modules/@dimforge/rapier3d/rapier_wasm3d_bg.js'
import { buildBase, buildLand, buildMaps, heightAt, heightsForPhysics, HEIGHT_CELLS, MAP_RESOLUTION, pavedAt, toHalf } from '../sources/Game/Land/build.js'
import { along, HALF, PADS, PALM, roads, SIZE, WATER_LEVEL } from '../sources/Game/Land/layout.js'
import { closest, isInside, measure, sampleCurve, smoothstep } from '../sources/Game/Land/curves.js'

let land = null

beforeAll(() =>
{
    land = buildLand()
})

const isBridge = (road, index) => land.bridges.some(bridge => bridge.road === road.name && index >= bridge.from - 3 && index <= bridge.to + 3)

describe('curves', () =>
{
    it('go through their points', () =>
    {
        const points = [ [ 0, 0 ], [ 10, 5 ], [ 20, -5 ], [ 30, 0 ] ]
        const samples = sampleCurve(points)

        for(const [ x, z ] of points)
            expect(closest(x, z, samples).distance).toBeLessThan(1e-6)
    })

    it('come back to the start when closed', () =>
    {
        const samples = sampleCurve([ [ 0, 0 ], [ 10, 0 ], [ 10, 10 ], [ 0, 10 ] ], true)
        const { total } = measure(samples, true)

        expect(isInside(5, 5, samples)).toBe(true)
        expect(isInside(15, 5, samples)).toBe(false)
        expect(total).toBeGreaterThan(38)
        expect(total).toBeLessThan(50)
    })

    it('smoothstep works in both directions', () =>
    {
        expect(smoothstep(0, 1, 0.5)).toBe(0.5)
        expect(smoothstep(5, 2, 1)).toBe(1)
        expect(smoothstep(5, 2, 6)).toBe(0)
    })
})

describe('land', () =>
{
    it('has a height for every node and a pixel for every place', () =>
    {
        expect(land.heights.length).toBe((HEIGHT_CELLS + 1) ** 2)
        expect(land.heights.every(Number.isFinite)).toBe(true)
        expect(land.relief.length).toBe((HEIGHT_CELLS + 1) ** 2 * 4)
        expect(land.surface.length).toBe(MAP_RESOLUTION ** 2 * 4)
        expect(land.ways.length).toBe(MAP_RESOLUTION ** 2 * 4)
    })

    it('has the wheels exactly on the ground: the physics engine finds the same heights', async () =>
    {
        const bytes = readFileSync(createRequire(import.meta.url).resolve('@dimforge/rapier3d/rapier_wasm3d_bg.wasm'))
        const { instance } = await WebAssembly.instantiate(bytes, { './rapier_wasm3d_bg.js': rapier })
        rapier.__wbg_set_wasm(instance.exports)

        const vector = (x, y, z) => new rapier.RawVector(x, y, z)
        const ground = rapier.RawShape.heightfield(HEIGHT_CELLS, HEIGHT_CELLS, heightsForPhysics(land.heights), vector(SIZE, 1, SIZE), 0)

        for(let i = 0; i < 200; i++)
        {
            const x = Math.sin(i * 12.9) * 120
            const z = Math.sin(i * 78.2) * 120
            const fall = ground.castRay(vector(0, 0, 0), new rapier.RawRotation(0, 0, 0, 1), vector(x, 60, z), vector(0, -1, 0), 100, true)

            expect(60 - fall).toBeCloseTo(heightAt(land.heights, x, z), 3)
        }
    })

    it('packs numbers like graphics cards do', () =>
    {
        expect([ 0, 1, -2, 0.5, 12.4 ].map(toHalf)).toEqual([ 0, 0x3c00, 0xc000, 0x3800, 0x4a33 ])
    })

    it('is the same every time', () =>
    {
        expect(buildLand().heights).toEqual(land.heights)
    }, 20000)

    it('is an island: water all around', () =>
    {
        for(let i = -HALF; i <= HALF; i += 4)
        {
            for(const [ x, z ] of [ [ i, -HALF ], [ i, HALF ], [ -HALF, i ], [ HALF, i ] ])
                expect(heightAt(land.heights, x, z)).toBeLessThan(WATER_LEVEL)
        }
    })

    it('keeps every road dry, except on bridges and at the ford', () =>
    {
        for(const road of roads)
        {
            if(road.kind === 'dirt')
                continue

            const wet = road.samples.filter(([ x, z ], index) => !isBridge(road, index) && heightAt(land.heights, x, z) < WATER_LEVEL + 0.1)
            expect([ road.name, wet ]).toEqual([ road.name, [] ])
        }
    })

    it('has two bridges and lets the dirt track cross in shallow water', () =>
    {
        expect(land.bridges.map(bridge => bridge.road).sort()).toEqual([ 'corniche', 'medinaRoad' ])

        const track = roads.find(road => road.name === 'wadiTrack')
        const lowest = Math.min(...track.samples.map(([ x, z ]) => heightAt(land.heights, x, z)))
        expect(lowest).toBeLessThan(WATER_LEVEL)
        expect(lowest).toBeGreaterThan(-0.75)
    })

    it('never makes a road too steep or too sharp to drive', () =>
    {
        for(const road of roads)
        {
            for(let i = 2; i < road.samples.length; i++)
            {
                if(isBridge(road, i) || road.name === 'wadiTrack')
                    continue

                const [ a, b ] = [ road.samples[i - 2], road.samples[i] ]
                const slope = Math.abs(heightAt(land.heights, b[0], b[1]) - heightAt(land.heights, a[0], a[1])) / Math.hypot(b[0] - a[0], b[1] - a[1])
                expect([ road.name, i, slope < 0.42 ]).toEqual([ road.name, i, true ])
            }
        }
    })

    it('has a race track that is long, wide and round enough to drive fast, over a hill', () =>
    {
        const { half, samples } = roads.find(road => road.name === 'circuit')
        const { total } = measure(samples, true)
        const count = Math.floor(total)
        const places = Array.from({ length: count }, (_, i) => along('circuit', i / count))
        const heights = places.map(({ x, z }) => heightAt(land.heights, x, z))

        expect(total).toBeGreaterThan(500)
        expect(half).toBeGreaterThanOrEqual(5)
        expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(3)

        for(let i = 0; i < count; i++)
        {
            // Turn over ten metres: no bend is tighter than the road is wide
            const turn = places[(i + 10) % count].angle - places[i].angle
            expect(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))).toBeLessThan(10 / 8)

            // Room between two parts of it for the kerbs and tyres of both
            for(let j = i + 45; j < count - Math.max(0, 45 - i); j++)
                expect(Math.hypot(places[i].x - places[j].x, places[i].z - places[j].z)).toBeGreaterThan(half * 2 + 6)
        }
    })

    it('has room for the car at the end of every frond', () =>
    {
        for(let i = 0; i < PALM.frondRoots.length * 2; i++)
        {
            const { x, z } = along(`frond${i}`, 1)
            expect(heightAt(land.heights, x, z)).toBeGreaterThan(-0.1)
        }
    })

    it('keeps the places flat', () =>
    {
        for(const [ name, pad ] of Object.entries(PADS))
        {
            for(let angle = 0; angle < Math.PI * 2; angle += 0.5)
            {
                const height = heightAt(land.heights, pad.x + Math.cos(angle) * pad.radius * 0.6, pad.z + Math.sin(angle) * pad.radius * 0.6)
                expect([ name, Math.abs(height - (pad.height ?? 0)) < 0.6 ]).toEqual([ name, true ])
            }
        }
    })
})

describe('pictures of the ground', () =>
{
    it('tell hard roads from loose ones', () =>
    {
        for(const road of roads)
        {
            const dry = road.samples.filter(([ x, z ], index) => !isBridge(road, index) && heightAt(land.heights, x, z) > 0)
            const hard = dry.filter(([ x, z ]) => pavedAt(land, x, z) > 0.5).length / dry.length

            // A loose road is only hard where it meets a place or another road
            if(road.kind === 'dirt')
                expect(hard, road.name).toBeLessThan(0.4)
            else
                expect(hard, road.name).toBeGreaterThan(0.95)
        }
    })

    it('leave the land beside the roads loose', () =>
    {
        expect(pavedAt(land, 104, 36)).toBe(0) // Dunes
        expect(pavedAt(land, 76, -70)).toBe(0) // Mountain
        expect(pavedAt(land, - 9999, 9999)).toBeLessThan(1) // Outside of the pictures
    })

    it('are the same when several workers share them', () =>
    {
        const base = buildBase()
        const middle = MAP_RESOLUTION / 2
        const [ top, bottom ] = [ buildMaps(base, 0, middle), buildMaps(base, middle, MAP_RESOLUTION) ]
        const start = middle * MAP_RESOLUTION * 4

        for(const name of [ 'surface', 'ways' ])
        {
            expect(Buffer.compare(Buffer.from(top[name].buffer), Buffer.from(land[name].slice(0, start).buffer)), name).toBe(0)
            expect(Buffer.compare(Buffer.from(bottom[name].buffer), Buffer.from(land[name].slice(start).buffer)), name).toBe(0)
        }
    })
})
