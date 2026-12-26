import { DRIFT, STRIP } from '../content.js'
import { along, road } from '../layout.js'
import { floodLight } from './lamps.js'
import { putBillboard } from './places.js'
import { flag, gantry, tyres } from './race.js'

const WHITE = '#f2f2ee'
const RED = '#c4281f'
const TILE = 0.45 // Checkered lines

/** The straight to measure cars on, and the open place to drift on */
export function buildProving(site)
{
    paintStrip(site)
    buildFinish(site)
    buildLights(site)
    buildIslands(site)
    fence(site)

    putBillboard(site, STRIP.board)
    putBillboard(site, DRIFT.board)
}

/** Rectangle on the ground, from one corner to the other */
function paint({ kit, height }, x0, z0, x1, z1, color = WHITE)
{
    const [ columns, rows ] = [ x1 - x0, z1 - z0 ].map(size => Math.max(1, Math.ceil(size)))
    kit.surface(columns, rows, (u, v) =>
    {
        const [ x, z ] = [ x1 + (x0 - x1) * u, z0 + (z1 - z0) * v ]
        return [ x, height(x, z) + 0.025, z ]
    }, color, 'plain')
}

function paintStrip(site)
{
    const { start, finish, box, z, half } = STRIP
    const rows = Math.floor((half - 1.15) * 2 / TILE)

    for(const [ x, columns ] of [ [ start, 2 ], [ finish, 3 ] ])
        for(let i = 0; i < columns; i++)
            for(let j = i % 2; j < rows; j += 2)
                paint(site, x + i * TILE, z + (j - rows / 2) * TILE, x + (i + 1) * TILE, z + (j + 1 - rows / 2) * TILE)

    // The box to stand in, open towards the start
    const [ wide, line ] = [ 1.9, 0.14 ]
    paint(site, start - box, z - wide, start - box + line, z + wide)
    for(const side of [ - 1, 1 ])
        paint(site, start - box, z + side * wide - line / 2, start - 0.4, z + side * wide + line / 2)

    // Arrow in front of it, and a mark every ten metres
    for(let i = 0; i < 3; i++)
        paint(site, start + 1.6 + i * 0.8, z - 0.55 + i * 0.18, start + 2 + i * 0.8, z + 0.55 - i * 0.18, '#ffc46b')
    for(let x = start + 10; x < finish; x += 10)
        for(const side of [ - 1, 1 ])
            paint(site, x, z + side * (half - 1.9) - 0.55, x + 0.16, z + side * (half - 1.9) + 0.55)
}

function buildFinish(site)
{
    const { kit, height } = site
    const { finish, start, z, half } = STRIP

    // Nothing tall between the camera and a car that waits at the start
    site.take(start + 2, z + half + 5.5, 0, 24, 8)

    kit.at(finish + TILE * 1.5, height(finish, z), z, Math.PI / 2, () => gantry(kit, half, false))
    for(const side of [ - 1, 1 ])
    {
        site.take(finish + TILE * 1.5, z + side * (half + 1.1), 0, 1.2, 1.2)

        for(const x of [ start + 12, start + 24 ])
        {
            const at = z + side * (half + 0.7)
            if(!site.fits(x, at, 0, 0.4, 0.4, 0.2))
                continue

            site.take(x, at, 0, 0.6, 0.6)
            kit.at(x, height(x, at), at, 0, () => flag(kit, side > 0 ? '#1f5fa8' : '#e0a02a'))
        }
    }
}

/** Post for the two lamps that say when to go, World/Places/ProvingGround has the lamps */
function buildLights(site)
{
    const { kit, height } = site
    const { x, z, heights, radius } = STRIP.lights

    site.take(x, z, 0, 1, 1)
    kit.at(x, height(x, z), z, 0, () =>
    {
        const top = Math.max(...heights) + radius
        kit.cylinder(0, - 0.3, 0, 0.09, 0.12, top + 0.3, '#59616a', 'metal', { sides: 8 })
        kit.cylinder(0, - 0.2, 0, 0.34, 0.4, 0.5, '#8f8a80', 'plain', { sides: 10 })
        for(const y of heights)
            kit.cylinder(0, y - radius - 0.07, 0, radius + 0.1, radius + 0.1, 0.09, '#15181b', 'plain', { sides: 14 })
        kit.cylinder(0, top, 0, radius + 0.1, radius + 0.1, 0.09, '#15181b', 'plain', { sides: 14 })
        kit.post(0, 0, 0, 0.35, top)
    })
}

/** Tyres around a mast with light to all sides, on a round kerb */
function buildIslands(site)
{
    const { kit, height } = site
    const { islands, island } = DRIFT

    for(const { x, z } of islands)
    {
        site.take(x, z, 0, island * 2, island * 2)
        kit.at(x, height(x, z), z, 0, () =>
        {
            kit.cylinder(0, - 0.3, 0, island - 0.2, island - 0.2, 0.42, '#8f8a80', 'stone', { sides: 28 })
            const parts = 16
            for(let i = 0; i < parts; i++)
            {
                const angle = i / parts * Math.PI * 2
                kit.box(Math.sin(angle) * (island - 0.2), - 0.2, Math.cos(angle) * (island - 0.2), island * 6.6 / parts, 0.36, 0.42, i % 2 ? WHITE : RED, 'plain', { ry: angle, taper: 0.92 })
            }

            const count = 6
            for(let i = 0; i < count; i++)
            {
                const angle = i / count * Math.PI * 2
                tyres(kit, Math.cos(angle) * 1.02, 0.15, Math.sin(angle) * 1.02, i % 2 ? '#c9c7c1' : '#b3221c')
            }

            mast(kit)
            kit.post(0, 0, 0, island - 0.25, 1.1)
        })
    }
}

function mast(kit)
{
    kit.cylinder(0, 0, 0, 0.1, 0.18, 7.6, '#9aa0a6', 'metal', { sides: 8 })
    for(let i = 0; i < 4; i++)
    {
        kit.at(0, 0, 0, i * Math.PI / 2, () =>
        {
            kit.box(0.3, 7.1, 0, 0.22, 0.5, 0.9, '#33383d', 'metal', { rz: - 0.6 })
            kit.box(0.44, 7.08, 0, 0.02, 0.4, 0.8, '#eaf4ff', 'glow', { rz: - 0.6 })
        })
    }
    kit.post(0, 0, 0, 0.18, 7)
    kit.lamp(0, 5.5, 0, 15, '#dcebff', 1.4)
}

/** Floodlights and heaps of tyres around the open place, with room between them to get away */
function fence(site)
{
    const { kit, height } = site
    const { half, total } = road('driftPark')
    const outside = Math.hypot(along('driftPark', 0, 1).x - 19, along('driftPark', 0, 1).z - DRIFT.z) > Math.hypot(along('driftPark', 0).x - 19, along('driftPark', 0).z - DRIFT.z) ? 1 : - 1

    for(const part of DRIFT.masts)
    {
        const { x, z, angle } = along('driftPark', part, (half + 0.9) * outside)
        if(!site.fits(x, z, angle, 0.6, 0.6, 0.3))
            continue

        site.take(x, z, angle, 0.7, 0.7)
        kit.at(x, height(x, z), z, angle + (outside > 0 ? 0 : Math.PI), () => floodLight(kit))
    }

    // The line in the middle is shorter than the edge
    const count = Math.floor(total * 1.9 / 1.25)
    for(let i = 0; i < count; i++)
    {
        if(i % 9 > 5)
            continue

        const { x, z, angle } = along('driftPark', i / count, (half + 1) * outside)
        if(!site.fits(x, z, angle, 0.9, 0.9, 0.2))
            continue

        site.take(x, z, angle, 0.9, 0.9)
        kit.at(x, height(x, z), z, angle, () =>
        {
            tyres(kit, 0, 0, 0, Math.floor(i / 3) % 2 ? '#c9c7c1' : '#b3221c')
            kit.post(0, 0, 0, 0.5, 0.95)
        })
    }
}
