import { describe, expect, it, vi } from 'vitest'
import { cars } from '../sources/data/cars.js'
import { CALM, CURRENT, flowAt, getReach, getSwell, getWave, getWaveRise, WAVES } from '../sources/Game/Land/waves.js'
import { testDrive } from './helpers/testDrive.js'

vi.mock('../sources/Game/Game.js', () => ({ Game: { getInstance: () => globalThis.testGame } }))

const swimming = cars.filter(({ floats }) => floats)

/** A car in the open sea, 1.2 metres deep */
function swim(car, { flow = { x: 0, z: 0, reach: 1 }, speed = 0, fps = 60 } = {})
{
    const { game, vehicle, drive } = testDrive(car)
    game.water.surfaceElevation = 1.2
    game.water.getFlow = () => flow
    vehicle.moveTo({ x: 0, y: 2.4, z: 0 }, 0)
    vehicle.chassis.physical.body.setLinvel({ x: speed, y: 0, z: 0 }, true)
    return { game, vehicle, drive: (seconds, controls = {}) => drive(seconds, { accelerating: 0, steering: 0, ...controls }, fps) }
}

describe('waves', () =>
{
    it('never go higher than all of them together', () =>
    {
        const most = WAVES.reduce((sum, { height }) => sum + height, 0)
        for(let i = 0; i < 400; i++)
            expect(Math.abs(getWave(i * 3.1, i * - 1.7, i * 0.37))).toBeLessThanOrEqual(most)
    })

    it('rise as fast as they say', () =>
    {
        for(const [ x, z, seconds ] of [ [ 0, 0, 0 ], [ 12, - 40, 3.3 ], [ - 75, 18, 120.7 ] ])
        {
            const step = 1e-4
            const slope = (getWave(x, z, seconds + step) - getWave(x, z, seconds - step)) / (step * 2)
            expect(getWaveRise(x, z, seconds)).toBeCloseTo(slope, 5)
        }
    })

    it('lie down at the shore and in the river, and grow with the wind', () =>
    {
        expect(getReach(CALM[0], 0)).toBe(0)
        expect(getReach(CALM[1], 0)).toBe(1)
        expect(getReach(20, 1)).toBe(0)
        expect(getSwell(1)).toBeGreaterThan(getSwell(0))
        expect(getSwell(5)).toBe(getSwell(1))
    })

    it('are read from the map with the way of the river', () =>
    {
        // Two by two pixels, a river that runs to where x grows
        const flow = Uint8Array.from(Array.from({ length: 4 }, () => [ 255, 128, 255, 0 ]).flat())
        const { x, z, reach } = flowAt(flow, 3, - 8)
        expect(x).toBeCloseTo(CURRENT)
        expect(z).toBeCloseTo(0)
        expect(reach).toBe(0)
    })
})

describe.each(swimming.map(car => [ car.id, car ]))('%s in the waves', (id, car) =>
{
    it('goes up and down with them and stays level', () =>
    {
        const { drive } = swim(car)
        drive(1.5)
        const frames = drive(3)
        const heights = frames.map(({ y }) => y)
        expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.05)
        expect(Math.min(...frames.map(({ up }) => up))).toBeGreaterThan(0.95)
    })

    it('goes where the river goes', () =>
    {
        const { vehicle, drive } = swim(car, { flow: { x: 0, z: 1.4, reach: 0 } })
        drive(3)
        expect(vehicle.velocity.z).toBeGreaterThan(0.7)
        expect(vehicle.velocity.z).toBeLessThan(1.5)
    })

    it('skims while it is fast and swims once it is slow', () =>
    {
        const { vehicle, drive } = swim(car, { speed: 34 })
        drive(0.3)
        expect(vehicle.water.skim).toBeGreaterThan(0.8)
        drive(3)
        expect(vehicle.water.skim).toBe(0)
        expect(vehicle.xzSpeed).toBeLessThan(3)
    })

    it('gets as far with a slow screen as with a fast one', () =>
    {
        const ways = [ 30, 60, 144 ].map(fps => swim(car, { speed: 30, fps }).drive(2).at(- 1).x)
        expect(Math.max(...ways) / Math.min(...ways)).toBeLessThan(1.2)
    })
})
