import { beforeAll, describe, expect, it, vi } from 'vitest'
import { cars } from '../sources/data/cars.js'
import { buildLand, HEIGHT_CELLS, heightsForPhysics } from '../sources/Game/Land/build.js'
import { SIZE } from '../sources/Game/Land/layout.js'
import { RAMPS } from '../sources/Game/Land/stunts.js'
import { buildTown, Site } from '../sources/Game/Land/town.js'
import { Town } from '../sources/Game/World/Town.js'
import { testDrive } from './helpers/testDrive.js'

vi.mock('../sources/Game/Game.js', () => ({ Game: { getInstance: () => globalThis.testGame } }))

let land = null
let town = null
let site = null

beforeAll(() =>
{
    land = buildLand()
    town = buildTown(land)
    site = new Site({}, land.heights, land.bridges)
})

/** A car on the real island, in place of the flat floor */
function onIsland(car)
{
    const test = testDrive(car)
    const { game, vehicle } = test

    game.physics.physicals[0].body.setEnabled(false)
    game.physics.getPhysical({
        type: 'fixed',
        friction: 0.2,
        colliders: [ { shape: 'heightfield', parameters: [ HEIGHT_CELLS, HEIGHT_CELLS, heightsForPhysics(land.heights), { x: SIZE, y: 1, z: SIZE } ], category: 'floor' } ],
    })
    Town.prototype.setPhysical.call({ game, data: town })

    /** Puts the car somewhere with a speed, and `steer` says for each frame where to steer to */
    const run = ({ x, y, z, dx, dz, speed, seconds, steer = () => 0 }) =>
    {
        const { body } = vehicle.chassis.physical
        const position = { x, y: y + 1.2, z, clone() { return { ...this } } }
        body.setLinvel({ x: 0, y: 0, z: 0 }, true)
        body.setAngvel({ x: 0, y: 0, z: 0 }, true)
        vehicle.moveTo(position, Math.atan2(- dz, dx))
        test.drive(0.4, { accelerating: 0, boosting: 0, steering: 0 })
        body.setLinvel({ x: dx * speed, y: 0, z: dz * speed }, true)

        const frames = []
        while(frames.length < seconds * 60)
        {
            const steering = steer(vehicle)
            if(steering === null)
                break
            frames.push(...test.drive(1 / 60, { accelerating: 1, boosting: 1, steering }))
        }

        // How much of its speed the car lost in the worst frame
        return Math.max(...frames.slice(3).map(({ speed }, i) => 1 - speed / frames[i + 2].speed))
    }

    return { ...test, run }
}

describe.each(cars)('surfaces under $id', (car) =>
{
    it('lets it up every ramp without catching on it', () =>
    {
        const { run } = onIsland(car)

        for(const { x, z, angle, length } of RAMPS)
        {
            const [ dx, dz ] = [ Math.sin(angle), Math.cos(angle) ]
            const start = length / 2 + 6
            const from = { x: x - dx * start, z: z - dz * start, dx, dz }

            for(const speed of [ 10, 20, 35 ])
                for(const aside of [ - 1, 0, 1 ])
                {
                    const [ sx, sz ] = [ from.x + dz * aside, from.z - dx * aside ]
                    const lost = run({ ...from, x: sx, z: sz, y: site.height(sx, sz), speed, seconds: (start + length / 2) / speed / 2 })
                    expect(lost, `ramp ${x} ${z} at ${speed}, ${aside} aside`).toBeLessThan(0.2)
                }
        }
    })

    it('carries it over both bridges at any speed', () =>
    {
        const { run } = onIsland(car)
        const decks = town.colliders.filter(({ category }) => category === 'deck')
        expect(decks).toHaveLength(2)

        for(const { parameters: [ corners ] } of decks)
        {
            const count = corners.length / 6
            const middles = Array.from({ length: count }, (_, i) => [ 0, 1, 2 ].map(k => (corners[i * 6 + k] + corners[i * 6 + 3 + k]) / 2))

            for(const line of [ middles, middles.toReversed() ])
                for(const speed of [ 10, 25, 40 ])
                {
                    const size = Math.hypot(line[4][0] - line[1][0], line[4][2] - line[1][2])
                    const [ x, y, z ] = line[1]
                    const steer = ({ position, yRotation }) =>
                    {
                        const near = line.reduce((best, [ px, , pz ], i) =>
                        {
                            const distance = Math.hypot(px - position.x, pz - position.z)
                            return distance < best.distance ? { distance, i } : best
                        }, { distance: Infinity, i: 0 }).i
                        if(near + 6 >= count)
                            return null

                        const [ tx, , tz ] = line[near + 6]
                        const off = Math.atan2(- (tz - position.z), tx - position.x) - yRotation
                        return Math.min(1, Math.max(- 1, Math.atan2(Math.sin(off), Math.cos(off)) * 2))
                    }
                    const lost = run({ x, y, z, dx: (line[4][0] - x) / size, dz: (line[4][2] - z) / size, speed, seconds: 6, steer })
                    expect(lost, `at ${speed}`).toBeLessThan(0.2)
                }
        }
    })
})
