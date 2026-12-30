import { describe, expect, it, vi } from 'vitest'
import { cars } from '../sources/data/cars.js'
import { buildLand, heightAt } from '../sources/Game/Land/build.js'
import { cloudPicture } from '../sources/Game/Land/pictures.js'
import { HARD, SNOW_LINE, Underfoot } from '../sources/Game/Land/underfoot.js'
import { getBump, getDug, getFooting, SURFACES } from '../sources/Game/Physics/surfaces.js'
import { testDrive } from './helpers/testDrive.js'

vi.mock('../sources/Game/Game.js', () => ({ Game: { getInstance: () => globalThis.testGame } }))

const only = (kind) => ({ ...HARD, hard: 0, ...(kind && { [kind]: 1 }) })
const KINDS = { road: HARD, earth: only(), track: only('track'), grass: only('grass'), rock: only('rock'), sand: only('sand'), snow: only('snow') }
const OFF = { accelerating: 0, steering: 0, braking: 0, boosting: 0 }
const YAW = 0.35 // At exactly 0, Rapier forgets the limit of the brakes

/** A car on a floor where `at` tells the ground, already on its wheels */
function driveOn(car, at, { wetness = 0, speed = 0 } = {})
{
    const { game, vehicle, drive } = testDrive(car)
    game.land = { getHeight: () => 0, underfoot: { at } }
    game.atmosphere = { wetness: { value: wetness } }
    const start = { x: 0, y: 1.5, z: 0 }
    vehicle.moveTo({ ...start, clone: () => ({ ...start }) }, YAW)
    drive(1.2, OFF)
    vehicle.chassis.physical.body.setLinvel({ x: speed * Math.cos(YAW), y: 0, z: - speed * Math.sin(YAW) }, true)
    return { game, vehicle, drive }
}

const getWay = (frames) => Math.hypot(frames.at(- 1).x - frames[0].x, frames.at(- 1).z - frames[0].z)

describe('the footing of a tyre', () =>
{
    it('is that of a road without anything else', () =>
    {
        expect(getFooting(HARD, { offRoad: 0.8, speed: 20 })).toEqual({ grip: 1, drag: 0, sink: 0, rough: 0 })
    })

    it('is worst in snow, deep in sand, and never better than on a road', () =>
    {
        const footings = Object.fromEntries(Object.entries(KINDS).map(([ name, ground ]) => [ name, getFooting(ground) ]))

        for(const [ name, footing ] of Object.entries(footings))
        {
            expect(footing.grip, name).toBeLessThanOrEqual(1)
            expect(footing.grip, name).toBeGreaterThanOrEqual(footings.snow.grip)
            if(name !== 'road')
                expect(footing.drag, name).toBeGreaterThan(0)
        }
        expect(footings.sand.sink).toBeGreaterThan(footings.grass.sink * 3)
        expect(footings.sand.drag).toBeGreaterThan(footings.track.drag * 5)
    })

    it('is mud in the rain, but firm sand', () =>
    {
        const [ dry, wet ] = [ 0, 1 ].map(wetness => getFooting(KINDS.earth, { wetness }))
        expect(wet.grip).toBeLessThan(dry.grip)
        expect(wet.drag).toBeGreaterThan(dry.drag * 2)
        expect(wet.sink).toBeGreaterThan(dry.sink)

        const [ loose, firm ] = [ 0, 1 ].map(wetness => getFooting(KINDS.sand, { wetness }))
        expect(firm.sink).toBeLessThan(loose.sink)
        expect(firm.drag).toBeLessThan(loose.drag)
    })

    it('goes when a fast car hits a puddle, and never brakes it like a wall', () =>
    {
        const pool = { ...HARD, pool: 1 }
        const [ slow, fast ] = [ 5, 30 ].map(speed => getFooting(pool, { speed, wetness: 1 }))
        expect(fast.grip).toBeLessThan(slow.grip * 0.6)
        expect(fast.drag).toBeLessThan(3)
    })

    it('stays a sum of parts where one ground turns into the other', () =>
    {
        for(let part = 0; part <= 1; part += 0.1)
        {
            const { grip, sink } = getFooting({ ...HARD, hard: part, sand: 1 - part })
            expect(grip).toBeCloseTo(SURFACES.sand.grip + (1 - SURFACES.sand.grip) * part)
            expect(sink).toBeGreaterThanOrEqual(0)
        }
    })

    it('gets worse for a wheel that spins on the spot in the sand, and good again once it rolls', () =>
    {
        const { sink } = getFooting(KINDS.sand)
        let dug = 0
        for(let i = 0; i < 90; i++)
            dug = getDug(dug, { spin: 1, sink, speed: 0.5 }, 1 / 60)
        expect(dug).toBeGreaterThan(0.9)
        expect(getFooting(KINDS.sand, { dug }).sink).toBeGreaterThan(sink * 1.4)

        for(let i = 0; i < 60; i++)
            dug = getDug(dug, { spin: 1, sink, speed: 8 }, 1 / 60)
        expect(dug).toBe(0)
        expect(getDug(0, { spin: 1, sink: 0, speed: 0 }, 1)).toBe(0) // Not on a road
    })

    it('has its stones where they lie, never more than one up or down', () =>
    {
        for(let i = 0; i < 500; i++)
            expect(Math.abs(getBump(i * 1.37 - 200, i * 0.71 - 90))).toBeLessThanOrEqual(1)
        expect(getBump(12.3, - 4.5)).toBe(getBump(12.3, - 4.5))
    })
})

describe('the ground of the island', () =>
{
    const data = buildLand()
    const underfoot = new Underfoot({ ...data, clouds: cloudPicture() })

    it('is what the eye sees there', () =>
    {
        const places = [ [ - 60, 4, 'hard' ], [ - 20, 32, 'sand' ], [ 10, - 50, 'grass' ] ]
        for(const [ x, z, kind ] of places)
        {
            const ground = underfoot.at(x, z)
            for(const other of [ 'hard', 'sand', 'grass', 'rock' ])
                if(other !== kind)
                    expect(ground[kind], `${kind} against ${other} at ${x} ${z}`).toBeGreaterThan(ground[other])
        }
    })

    it('has parts between 0 and 1 everywhere, snow only up high and puddles only after rain', () =>
    {
        let snowy = 0
        let pools = 0

        for(let x = - 120; x <= 120; x += 6)
        {
            for(let z = - 120; z <= 120; z += 6)
            {
                const dry = underfoot.at(x, z)
                const wet = underfoot.at(x, z, { wetness: 1 })
                for(const value of [ ...Object.values(dry), ...Object.values(wet) ])
                {
                    expect(value).toBeGreaterThanOrEqual(0)
                    expect(value).toBeLessThanOrEqual(1)
                }
                expect(dry.pool).toBe(0)
                pools += wet.pool > 0.5
                if(dry.snow > 0.5)
                {
                    snowy++
                    expect(heightAt(data.heights, x, z)).toBeGreaterThan(SNOW_LINE - 3)
                }
            }
        }

        expect(snowy).toBeGreaterThan(5)
        expect(pools).toBeGreaterThan(20)
    })

    it('gets white all over when it snows', () =>
    {
        expect(underfoot.at(- 20, 32, { cover: 0 }).snow).toBe(0)
        expect(underfoot.at(- 20, 32, { cover: 1 }).snow).toBeGreaterThan(0.5)
    })
})

describe.each(cars.map(car => [ car.id, car ]))('%s', (id, car) =>
{
    it('stands still on every ground', () =>
    {
        for(const [ name, ground ] of Object.entries(KINDS))
        {
            const { drive } = driveOn(car, () => ground, { wetness: 0.5 })
            drive(1.5, OFF)
            const frames = drive(2, OFF)
            expect(Math.max(...frames.map(({ speed }) => speed)), name).toBeLessThan(0.002)
            expect(Math.abs(frames.at(- 1).yaw - frames[0].yaw), name).toBeLessThan(0.0005)
        }
    })

    it('rolls less far in sand than on a road, and needs more way to stop in snow', () =>
    {
        const roll = (ground) => driveOn(car, () => ground, { speed: 20 }).drive(0.6, OFF).at(- 1).speed
        expect(roll(KINDS.sand)).toBeLessThan(roll(KINDS.road) - 0.5)

        const stop = (ground) => getWay(driveOn(car, () => ground, { speed: 20 }).drive(3, { ...OFF, braking: 1 }))
        expect(stop(KINDS.snow)).toBeGreaterThan(stop(KINDS.road) * 1.08)
    })

    it('sinks into sand but not into a road', () =>
    {
        const getHeight = (ground) => driveOn(car, () => ground).drive(1, OFF).at(- 1).y
        const deep = getHeight(KINDS.road) - getHeight(KINDS.sand)
        expect(deep).toBeGreaterThan(0.03)
        expect(deep).toBeLessThan(0.2)
    })

    it('is pulled to the side where the sand is, and stays on its wheels', () =>
    {
        // Sand on the right of the way it goes
        const { drive } = driveOn(car, (x, z) => (z * Math.cos(YAW) + x * Math.sin(YAW) > 0 ? KINDS.sand : KINDS.road), { speed: 20 })
        const frames = drive(1.2, OFF)
        expect(frames.at(- 1).yaw).toBeLessThan(YAW - 0.01)
        expect(Math.min(...frames.map(({ up }) => up))).toBeGreaterThan(0.95)
    })
})
