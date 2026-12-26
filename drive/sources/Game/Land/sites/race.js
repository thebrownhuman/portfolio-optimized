import { FACING, TRACK } from '../content.js'
import { along, PADS, road } from '../layout.js'
import { billboard } from './places.js'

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

    // Stands wherever a straight leaves room for them
    let stands = 0
    for(let part = 0.9; part < 1.9 && stands < 3; part += 0.012)
    {
        for(const side of [ 1, - 1 ])
        {
            const { x, z, angle } = along('circuit', part, (half + 4.6) * side)
            const ry = angle + side * Math.PI / 2
            if(stands < 3 && site.fits(x, z, ry, 12, 5.4, 0.9))
            {
                site.take(x, z, ry, 12, 5.4)
                kit.at(x, height(x, z), z, ry, () => stand(kit))
                stands++
                part += 0.07
            }
        }
    }

    // Stacks of tyres on the outside of the bends
    const count = Math.floor(total / 1.25)
    for(let i = 0; i < count; i++)
    {
        const part = i / count
        const [ before, here, after ] = [ part - 0.025, part, part + 0.025 ].map(p => along('circuit', p))
        const bend = Math.atan2(Math.sin(after.angle - before.angle), Math.cos(after.angle - before.angle))
        if(Math.abs(bend) < 0.42)
            continue

        const side = bend > 0 ? 1 : - 1
        const { x, z } = along('circuit', part, (half + 1.5) * side)
        if(!site.fits(x, z, here.angle, 0.9, 0.9, 0.2))
            continue

        site.take(x, z, here.angle, 0.9, 0.9)
        kit.at(x, height(x, z), z, here.angle, () =>
        {
            tyres(kit, 0, 0, 0, Math.floor(i / 3) % 2 ? '#c9c7c1' : '#b3221c')
            kit.post(0, 0, 0, 0.5, 0.95)
        })
    }

    // Flags at the paddock
    const { x, z, radius } = PADS.paddock
    for(let i = 0; i < 6; i++)
    {
        const angle = 2.2 + i * 0.42
        const [ fx, fz ] = [ x + Math.cos(angle) * (radius - 0.6), z + Math.sin(angle) * (radius - 0.6) ]
        kit.at(fx, height(fx, fz), fz, 0.6, () => flag(kit, [ '#1f7a4d', '#c0392b', '#1f5fa8', '#e0a02a' ][i % 4]))
    }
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
