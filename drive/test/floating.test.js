import { describe, expect, it, vi } from 'vitest'
import { getFloats, getSoaked } from '../sources/Game/Physics/floating.js'
import { cars } from '../sources/data/cars.js'
import { testDrive } from './helpers/testDrive.js'

vi.mock('../sources/Game/Game.js', () => ({ Game: { getInstance: () => globalThis.testGame } }))

const CRATE = [ { shape: 'cuboid', parameters: [ 0.5, 0.5, 0.5 ], category: 'object' } ]

/** Loose things in water that is two metres deep, the car far away on the same floor */
function throwIn(things, { flow = { x: 0, z: 0, reach: 1 }, seconds = 8, fps = 60 } = {})
{
    const { game, drive } = testDrive(cars[0])
    game.water.surfaceElevation = 2
    game.water.getFlow = () => flow

    const bodies = things.map(({ y = 3, ...thing }, i) => game.physics.getPhysical({
        type: 'dynamic',
        mass: 0.05,
        colliders: CRATE,
        position: { x: 40 + i * 5, y, z: 0 },
        ...thing,
    }).body)
    drive(seconds, {}, fps)

    return { game, bodies, drive }
}

describe('floats', () =>
{
    it('are inside of the box around all shapes', () =>
    {
        const { points, size, radius } = getFloats([
            { shape: 'cuboid', parameters: [ 1, 0.5, 2 ] },
            { shape: 'cylinder', parameters: [ 0.25, 0.5 ], position: { x: 2, y: 0, z: 0 } },
        ])

        expect(points).toHaveLength(8)
        expect(Math.max(...points.map(([ x ]) => x))).toBeCloseTo(0.75 + 1.75 / 2)
        expect(Math.max(...points.map(([ , , z ]) => z))).toBeCloseTo(1)
        expect(size).toBeCloseTo(1)
        expect(radius).toBeGreaterThanOrEqual(Math.hypot(2.5, 0.5, 2))
    })

    it('go from dry to wet', () =>
    {
        expect(getSoaked(- 1, 0.5)).toBe(0)
        expect(getSoaked(0, 0.5)).toBe(0.5)
        expect(getSoaked(1, 0.5)).toBe(1)
    })
})

describe('loose things', () =>
{
    it('float in the water with a part above it', () =>
    {
        for(const fps of [ 30, 60, 144 ])
        {
            const { bodies: [ crate ] } = throwIn([ {} ], { flow: { x: 0, z: 0, reach: 0 }, fps })
            expect(crate.translation().y, fps).toBeGreaterThan(1.75)
            expect(crate.translation().y, fps).toBeLessThan(2.25)
        }
    })

    it('float level, however they fell in', () =>
    {
        const { bodies } = throwIn([ 0.6, 1.2, 2.4 ].map((angle) => ({ rotation: { x: Math.sin(angle / 2) * 0.8, y: 0, z: Math.sin(angle / 2) * 0.6, w: Math.cos(angle / 2) } })), { flow: { x: 0, z: 0, reach: 0 }, seconds: 14 })
        for(const body of bodies)
        {
            const { x, z } = body.rotation()
            expect(1 - 2 * (x * x + z * z)).toBeGreaterThan(0.97)
        }
    })

    it('go up and down with the waves and never lie still there', () =>
    {
        const { game, bodies: [ crate ], drive } = throwIn([ {} ], { seconds: 4 })
        const heights = []
        for(let i = 0; i < 60; i++)
        {
            drive(0.1)
            const { x, y, z } = crate.translation()
            heights.push(y)
            expect(Math.abs(y - game.water.getLevel(x, z))).toBeLessThan(0.25)
        }

        expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.08)
        expect(crate.isSleeping()).toBe(false)
    })

    it('sink when they are of stone', () =>
    {
        const { bodies: [ brick ] } = throwIn([ { lift: 0.7 } ])
        expect(brick.translation().y).toBeLessThan(0.6)
    })

    it('go where the river goes', () =>
    {
        const { bodies: [ crate ] } = throwIn([ {} ], { flow: { x: 0, z: 1.2, reach: 0 } })
        expect(crate.linvel().z).toBeGreaterThan(1)
        expect(crate.linvel().z).toBeLessThan(1.3)
        expect(crate.translation().z).toBeGreaterThan(8)
    })

    it('fall asleep where the water is still', () =>
    {
        const { bodies: [ crate ] } = throwIn([ {} ], { flow: { x: 0, z: 0, reach: 0 }, seconds: 12 })
        expect(crate.isSleeping()).toBe(true)
    })

    it('stay whole when a frame takes very long', () =>
    {
        const { bodies: [ crate ] } = throwIn([ { y: 8 } ], { fps: 20 })
        expect(Math.hypot(crate.linvel().x, crate.linvel().y, crate.linvel().z)).toBeLessThan(1)
    })
})
