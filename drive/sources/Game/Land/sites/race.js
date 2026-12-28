import { FACING, TRACK } from '../content.js'
import { along, PADS, road } from '../layout.js'
import { billboard } from './places.js'

const STANDS = 6

/** Everything around the race track */
export function buildRace(site)
{
    const { kit, height } = site
    const { half, total } = road('circuit')

    // Start and finish
    const start = along('circuit', TRACK.line)
    kit.at(start.x, height(start.x, start.z), start.z, start.angle, () => gantry(kit, half))
    for(const side of [ - 1, 1 ])
        site.take(start.x + Math.cos(start.angle) * (half + 1.1) * side, start.z - Math.sin(start.angle) * (half + 1.1) * side, start.angle, 1.2, 1.2)

    // Leaderboard, podium and what else stands at the paddock
    const { leaderboard, podium } = TRACK
    const low = height(leaderboard.x, leaderboard.z)
    site.take(leaderboard.x, leaderboard.z, FACING, leaderboard.width + 1, 3)
    kit.at(leaderboard.x, low + leaderboard.clearance, leaderboard.z, FACING, () => billboard(kit, { ...leaderboard, y: low + leaderboard.clearance, low }))

    site.take(podium.x, podium.z, FACING, podium.width * 3 + 1, podium.depth + 2)
    kit.at(podium.x, height(podium.x, podium.z), podium.z, FACING, () => winners(kit, podium))

    for(const { x, z } of [ ...TRACK.dancers, TRACK.button ])
        site.take(x, z, FACING, 2, 2)

    for(const part of TRACK.arches)
        arch(site, part)

    paintGrid(site)

    const { pits: pit } = TRACK
    site.take(pit.x, pit.z, 0, pit.bays * pit.bay + 1.4, pit.depth + 2)
    kit.at(pit.x, height(pit.x, pit.z), pit.z, Math.PI, () => pits(kit, pit))

    // Stands wherever a straight leaves room for them, the first ones look at the start
    let stands = 0
    for(let part = TRACK.line - 0.03; part < TRACK.line + 0.97 && stands < STANDS; part += 3 / total)
    {
        const middle = along('circuit', part)
        for(const side of [ - 1, 1 ])
        {
            const { x, z, angle } = along('circuit', part, (half + 4.6) * side)
            const ry = angle + side * Math.PI / 2
            // The camera looks from +x and +z: a stand on that side would hide the cars
            const isBetween = x - middle.x + z - middle.z > 2
            if(stands < STANDS && !isBetween && site.fits(x, z, ry, 12, 5.4, 0.9))
            {
                site.take(x, z, ry, 12, 5.4)
                kit.at(x, height(x, z), z, ry, () => stand(kit))
                stands++
                part += 13 / total
            }
        }
    }

    protectBends(site)

    // Flags at the paddock
    const { x, z, radius } = PADS.paddock
    for(let i = 0; i < 6; i++)
    {
        const angle = 2.2 + i * 0.42
        const [ fx, fz ] = [ x + Math.cos(angle) * (radius - 0.6), z + Math.sin(angle) * (radius - 0.6) ]
        kit.at(fx, height(fx, fz), fz, 0.6, () => flag(kit, [ '#1f7a4d', '#c0392b', '#1f5fa8', '#e0a02a' ][i % 4]))
    }
}

/** Start and finish are not the only arches */
function arch(site, part)
{
    const { half } = road('circuit')
    const { x, z, angle } = along('circuit', part)
    const pillars = [ - 1, 1 ].map(side => along('circuit', part, (half + 1.1) * side))
    if(!pillars.every(pillar => site.clear(pillar.x, pillar.z, 1.2)))
        return

    for(const pillar of pillars)
        site.take(pillar.x, pillar.z, angle, 1.2, 1.2)
    site.kit.at(x, site.height(x, z), z, angle, () => gantry(site.kit, half, false))
}

/** How much the track turns around a place, to the left above 0 */
const getBend = (part) =>
{
    const reach = 6 / road('circuit').total
    const [ before, after ] = [ part - reach, part + reach ].map(at => along('circuit', at).angle)
    return Math.atan2(Math.sin(after - before), Math.cos(after - before))
}

/** Stacks of tyres on the outside of the bends, boards with arrows behind them */
function protectBends(site)
{
    const { kit, height } = site
    const { half, total } = road('circuit')
    const count = Math.floor(total / 1.25)

    for(let i = 0; i < count; i++)
    {
        const part = i / count
        const bend = getBend(part)
        if(Math.abs(bend) < 0.42)
            continue

        const side = Math.sign(bend)
        const { x, z, angle } = along('circuit', part, (half + 1.5) * side)
        if(site.fits(x, z, angle, 0.9, 0.9, 0.2))
        {
            site.take(x, z, angle, 0.9, 0.9)
            kit.at(x, height(x, z), z, angle, () =>
            {
                tyres(kit, 0, 0, 0, Math.floor(i / 3) % 2 ? '#c9c7c1' : '#b3221c')
                kit.post(0, 0, 0, 0.5, 0.95)
            })
        }

        // Every fourth stack or so has a board behind it
        const board = along('circuit', part, (half + 2.8) * side)
        const ry = board.angle + side * Math.PI / 2
        if(i % 4 === 0 && site.fits(board.x, board.z, ry, 2.9, 0.5, 0.3))
        {
            site.take(board.x, board.z, ry, 2.9, 0.7)
            kit.at(board.x, height(board.x, board.z), board.z, ry, () => arrows(kit, - side))
        }
    }
}

/** Board that says where the bend goes, `way`: 1 to its right, - 1 to its left. Its front, to local +z, looks at the track */
function arrows(kit, way)
{
    kit.box(0, 0.75, 0, 2.7, 1, 0.1, '#15181b', 'plain', { bottom: true })
    for(const x of [ - 1, 1 ])
        kit.cylinder(x, - 0.4, - 0.1, 0.05, 0.05, 1.9, '#9aa0a6', 'metal', { sides: 6 })
    for(let i = - 1; i <= 1; i++)
    {
        // Two strokes that meet at the tip
        const [ tip, tail, wide ] = [ (i * 0.85 + 0.24) * way, (i * 0.85 - 0.2) * way, 0.3 * way ]
        for(const up of [ 0.42, - 0.42 ])
        {
            const corners = [ [ tail - wide / 2, 1.25 + up, 0.06 ], [ tail + wide / 2, 1.25 + up, 0.06 ], [ tip + wide / 2, 1.25, 0.06 ], [ tip - wide / 2, 1.25, 0.06 ] ]
            kit.start(i === 0 ? '#f2f2ee' : '#d8281c', 'plain')
            kit.quad(...((up > 0) === (way > 0) ? corners.reverse() : corners))
        }
    }
    kit.block(0, 0, 0, 2.7, 1.7, 0.3)
}

/** A stripe on the road, `from` to `to` in meters after the start, `left` to `right` in meters off the middle */
function paint({ kit, height }, from, to, left, right, color = '#f2f2ee')
{
    const { total } = road('circuit')
    const [ rows, columns ] = [ to - from, right - left ].map(size => Math.max(1, Math.ceil(size)))
    kit.surface(rows, columns, (u, v) =>
    {
        const { x, z } = along('circuit', TRACK.line + (to + (from - to) * u) / total, left + (right - left) * v)
        return [ x, height(x, z) + 0.025, z ]
    }, color, 'plain')
}

/** Checkered line, and boxes for ten cars behind it */
function paintGrid(site)
{
    const wide = road('circuit').half - 0.9
    const tile = 0.5
    const count = Math.floor(wide * 2 / tile)

    for(let i = 0; i < 3; i++)
        for(let j = i % 2; j < count; j += 2)
            paint(site, i * tile, (i + 1) * tile, (j - count / 2) * tile, (j + 1 - count / 2) * tile)

    for(let i = 0; i < 10; i++)
    {
        const [ front, side ] = [ - 3 - i * 3.6, i % 2 ? 2.1 : - 2.1 ]
        paint(site, front - 0.14, front, side - 1.3, side + 1.3)
        for(const edge of [ - 1.3, 1.3 - 0.12 ])
            paint(site, front - 1.5, front - 0.14, side + edge, side + edge + 0.12)
    }
}

/** Garages of the teams to drive through, with a lounge on the roof */
function pits(kit, { bays, bay, depth })
{
    const wide = bays * bay
    const colors = [ '#1f5fa8', '#d8281c', '#e0a02a', '#1f7a4d', '#7a3fa0' ]
    const x = (i) => (i - bays / 2) * bay

    kit.box(0, - 0.6, 0, wide + 1, 0.66, depth + 1.4, '#9a968d', 'plain')
    for(let i = 0; i <= bays; i++)
    {
        kit.box(x(i), 0, 0, 0.3, 3.3, depth, '#e4e1d9', 'plain')
        kit.block(x(i), 0, 0, 0.4, 3.3, depth)
    }
    for(let i = 0; i < bays; i++)
    {
        const [ middle, color ] = [ x(i + 0.5), colors[i % colors.length] ]
        // Its colour above the way in, on the floor and along a wall
        for(const front of [ - 1, 1 ])
        {
            kit.box(middle, 3, front * (depth / 2 + 0.06), bay - 0.3, 0.62, 0.14, color, 'plain', { bottom: true })
            kit.box(middle, 3.24, front * (depth / 2 + 0.15), 1.7, 0.14, 0.05, '#fff4dd', 'glow', { bottom: true })
        }
        for(const stripe of [ - 1, 1 ])
            kit.box(middle + stripe * 1.5, 0.06, 0, 0.16, 0.02, depth + 0.4, color, 'plain')
        kit.box(x(i) + 0.42, 0.06, - 0.6, 0.5, 0.95, 1.6, color, 'metal')
        kit.box(x(i) + 0.42, 1.01, - 0.6, 0.54, 0.05, 1.7, '#2a2c2f', 'plain')
        kit.box(middle, 3.18, 0, 2.6, 0.06, 0.22, '#fff4dd', 'glow', { bottom: true })
        kit.lamp(middle, 2.6, 0, 6, '#ffe9c4', 1)
        tyres(kit, x(i + 1) - 0.72, 0.06, - 1.5, color)
    }

    // Roof, rail and lounge
    kit.box(0, 3.3, 0, wide + 0.9, 0.34, depth + 1.6, '#f1efe9', 'plain', { bottom: true })
    kit.block(0, 3.2, 0, wide + 0.9, 0.44, depth + 1.6)
    const [ railX, railZ ] = [ wide / 2 + 0.3, depth / 2 + 0.65 ]
    for(const y of [ 3.98, 4.34 ])
        kit.tube([ [ - railX, y, - railZ ], [ railX, y, - railZ ], [ railX, y, railZ ], [ - railX, y, railZ ], [ - railX, y, - railZ ] ], 0.03, '#c9ced2', 'metal', 4)
    for(let i = 0; i <= bays * 2; i++)
        for(const front of [ - 1, 1 ])
            kit.cylinder(- railX + i * railX / bays, 3.6, railZ * front, 0.03, 0.03, 0.76, '#c9ced2', 'metal', { sides: 4 })

    const lounge = wide * 0.62
    kit.box(0, 3.64, 0, lounge, 1.75, depth - 1.6, '#27465a', 'glass')
    for(let i = 0; i <= 6; i++)
        for(const front of [ - 1, 1 ])
            kit.box((i / 6 - 0.5) * lounge, 3.64, front * (depth / 2 - 0.8), 0.14, 1.75, 0.14, '#e4e1d9', 'plain')
    kit.box(0, 5.39, 0, lounge + 1.8, 0.24, depth + 0.4, '#f4f3ee', 'plain', { bottom: true })
    kit.box(0, 5.63, 0, lounge * 0.5, 0.3, depth - 2.4, '#d8281c', 'plain')
    kit.lamp(0, 4.4, 2, 8, '#ffd9a0', 0.9)
}

/** Three on top of each other, the uppermost painted */
export function tyres(kit, x, y, z, color)
{
    for(let i = 0; i < 3; i++)
        kit.lathe(x, y + i * 0.3 - 0.03, z, [ [ 0.42, 0 ], [ 0.52, 0.07 ], [ 0.52, 0.23 ], [ 0.42, 0.3 ] ], i === 2 ? color : '#1b1b1c', 'plain', { sides: 12 })
}

/** Three steps, wide enough for a car */
function winners(kit, { width, depth, steps, colors })
{
    steps.forEach((height, i) =>
    {
        const x = (i - 1) * width
        kit.box(x, - 0.4, 0, width - 0.06, height + 0.3, depth, colors[i], 'plain')
        kit.box(x, height - 0.1, 0, width, 0.1, depth + 0.08, '#ece8df', 'plain', { bottom: true })
        kit.block(x, - 0.4, 0, width, height + 0.4, depth)
    })
    kit.lamp(0, 3, 3, 8, '#ffe2b0', 1.1)
}

/** Arch over the road */
export function gantry(kit, half, hasLamps = true)
{
    const reach = half + 1.1
    for(const side of [ - 1, 1 ])
    {
        for(const [ a, b ] of [ [ - 0.35, - 0.35 ], [ 0.35, - 0.35 ], [ 0.35, 0.35 ], [ - 0.35, 0.35 ] ])
            kit.tube([ [ reach * side + a, - 0.3, b ], [ reach * side + a, 6.4, b ] ], 0.06, '#c9ced2', 'metal', 5)
        for(let i = 0; i < 6; i++)
            kit.tube([ [ reach * side - 0.35, i, i % 2 ? 0.35 : - 0.35 ], [ reach * side + 0.35, i + 1, i % 2 ? - 0.35 : 0.35 ] ], 0.035, '#c9ced2', 'metal', 4)
        kit.box(reach * side, - 0.4, 0, 1.2, 0.8, 1.2, '#b9b4aa', 'plain')
        kit.block(reach * side, 0, 0, 0.9, 6, 0.9)
    }
    kit.box(0, 5.4, 0, reach * 2 + 0.8, 1.25, 0.8, '#15181b', 'plain', { bottom: true })
    // Housing of the three lamps that start the race
    if(hasLamps)
        kit.box(0, 4.45, 0, 3.7, 1, 0.42, '#15181b', 'plain', { bottom: true })
    // Checkered band
    for(let i = 0; i < 24; i++)
        for(let j = 0; j < 2; j++)
            for(const side of [ - 1, 1 ])
                kit.box((i - 11.5) * 0.4, 5.52 + j * 0.4, 0.4 * side, 0.4, 0.4, 0.04, (i + j) % 2 ? '#f2f2ee' : '#17181a', 'plain')
    kit.lamp(0, 5, 0, 11, '#dcebff', 1.3)
}

/** Seats that go up, with a roof like a wing. Its front, to local +z, looks at the track */
function stand(kit)
{
    const wide = 11.6
    const colors = [ '#1f5fa8', '#e4e2dc', '#b3221c' ]
    for(let row = 0; row < 6; row++)
    {
        const [ y, z ] = [ 0.55 + row * 0.5, 2 - row * 0.75 ]
        kit.box(0, - 0.4, z, wide, y + 0.4, 0.75, '#b9b4aa', 'plain')
        for(let i = 0; i < 22; i++)
        {
            if(kit.random() < 0.06)
                continue
            const x = (i - 10.5) * 0.5
            kit.box(x, y, z + 0.05, 0.4, 0.2, 0.34, colors[Math.floor(i / 7.4)], 'plain')
            kit.box(x, y + 0.2, z - 0.14, 0.4, 0.3, 0.06, colors[Math.floor(i / 7.4)], 'plain')
        }
    }
    kit.block(0, - 0.4, 0, wide, 3, 5)
    for(const x of [ - 5, 0, 5 ])
        kit.tube([ [ x, 0, - 2.3 ], [ x, 4.6, - 2.4 ], [ x, 5.7, - 1 ], [ x, 5.95, 2.2 ] ], [ 0.16, 0.15, 0.11, 0.05 ], '#e9ecee', 'metal', 7)
    kit.surface(10, 8, (u, v) => [ (u - 0.5) * (wide + 1), 5.2 + Math.sin(v * Math.PI * 0.62) * 0.95 + Math.cos((u - 0.5) * 6) * 0.12, - 2.6 + (1 - v) * 0 + v * 5.4 ].map((value, k) => k === 2 ? 0.2 - value : value), '#f4f3ee', 'plain', { sizeU: wide + 1, sizeV: 5.4, both: true })
    kit.lamp(0, 3, 3, 9, '#dcebff', 0.8)
}

export function flag(kit, color)
{
    kit.cylinder(0, - 0.2, 0, 0.035, 0.05, 5.4, '#d4d8da', 'metal', { sides: 6 })
    kit.surface(8, 3, (u, v) => [ 0.04 + u * 1.7, 4 + v * 1.1 - u * u * 0.18, Math.sin(u * 5.5) * 0.16 * u ], color, 'cloth', { sizeU: 1.7, sizeV: 1.1, both: true })
}
