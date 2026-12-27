import { existsSync, readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import achievements from '../sources/data/achievements.js'
import { buildLand, heightAt } from '../sources/Game/Land/build.js'
import { ALTAR_REACH, along, PADS, RESPAWNS, road, roads } from '../sources/Game/Land/layout.js'
import { BRICKS, EXPLOSIVES, RAMPS } from '../sources/Game/Land/stunts.js'
import { buildTown } from '../sources/Game/Land/town.js'
import { STOPS } from '../sources/Game/Runs/stops.js'

const { altar } = PADS
const toAltar = ({ x, z }) => Math.hypot(x - altar.x, z - altar.z)

describe('altar', () =>
{
    let land = null
    let town = null

    beforeAll(() =>
    {
        land = buildLand()
        town = buildTown(land)
    })

    it('has its circle of stones for itself', () =>
    {
        expect(altar.radius).toBeGreaterThanOrEqual(7.5) // The stones stand up to 7 metres from the middle

        for(const thing of [ ...RAMPS, ...BRICKS, ...EXPLOSIVES, ...STOPS ])
            expect(toAltar(thing), `${thing.x} ${thing.z}`).toBeGreaterThan(altar.radius + 1)

        const inside = town.colliders.filter(({ x, z }) => x !== undefined && toAltar({ x, z }) < altar.radius)
        expect(inside).toEqual([])
    })

    it('stands on flat ground', () =>
    {
        const middle = heightAt(land.heights, altar.x, altar.z)
        for(let angle = 0; angle < Math.PI * 2; angle += 0.3)
            expect(Math.abs(heightAt(land.heights, altar.x + Math.cos(angle) * 6, altar.z + Math.sin(angle) * 6) - middle)).toBeLessThan(0.15)
    })

    it('only takes cars that go for it: every road passes by', () =>
    {
        for(const { name, samples, half } of roads)
            for(const [ x, z ] of samples)
                expect(toAltar({ x, z }) - half, name).toBeGreaterThan(ALTAR_REACH + 3)

        // But one leads right to it
        const { samples } = road('altarTrack')
        expect(Math.min(...samples.map(([ x, z ]) => toAltar({ x, z })))).toBeLessThan(altar.radius + 2)
    })

    it('can be reached from the dirt track and from the coast road', () =>
    {
        for(const [ part, name ] of [ [ 0, 'wadiTrack' ], [ 1, 'corniche' ] ])
        {
            const end = along('altarTrack', part)
            const { samples, half } = road(name)
            expect(Math.min(...samples.map(([ x, z ]) => Math.hypot(x - end.x, z - end.z))), name).toBeLessThan(half)
        }
    })

    it('has a start in front of it, that looks at it', () =>
    {
        const { x, z, angle } = RESPAWNS.altar
        const distance = toAltar({ x, z })
        expect(distance).toBeGreaterThan(ALTAR_REACH + 5)
        expect(distance).toBeLessThan(15)

        // The nose of a car points to +x at angle 0
        const ahead = (Math.cos(angle) * (altar.x - x) - Math.sin(angle) * (altar.z - z)) / distance
        expect(ahead).toBeGreaterThan(0.9)
    })

    it('has all its files', () =>
    {
        for(const file of [ 'areas/satanStar.ktx', 'sounds/bell/Death Hit.mp3', 'sounds/bell/Epic Bell Impact Hit.mp3', 'sounds/magic/Ghostly Whisper Background Loop 9.mp3' ])
            expect(existsSync(new URL(`../static/${file}`, import.meta.url)), file).toBe(true)

        const bytes = readFileSync(new URL('../static/areas/areas-compressed.glb', import.meta.url))
        const { nodes } = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)))
        expect(nodes.map(({ name }) => name)).toEqual(expect.arrayContaining([ 'altar', 'refAltar', 'refCounter' ]))
    })

    it('counts for the achievements', () =>
    {
        expect(achievements.map(([ key ]) => key)).toContain('sacrifice')
    })
})
