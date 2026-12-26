import { FACING, GARAGE, LEAN } from '../content.js'

const LIGHT = '#ffe7c4'
const SHELL = '#ece7dc'
const DARK = '#2b2f35'

// Across the shell, from the foot of the wall over the back to the edge of the roof and under it back down
const PROFILE = [ [ 8.62, 0 ], [ 8.9, 1.3 ], [ 8.85, 2.6 ], [ 8.2, 3.62 ], [ 6.4, 4.2 ], [ 6.36, 4.08 ], [ 7.95, 3.42 ], [ 8.48, 2.5 ], [ 8.52, 1.3 ], [ 8.2, 0 ] ]

/** Showroom with a bay for each car, open towards the camera */
export function buildGarage(site)
{
    const { kit, height } = site
    const { middle, stand, bays, reach, sign } = GARAGE

    kit.at(middle.x, height(middle.x, middle.z), middle.z, FACING, () =>
    {
        floor(kit)
        shell(kit, reach)
        ends(kit, reach)
    })
    kit.at(sign.x, height(middle.x, middle.z), sign.z, sign.angle, () => name(kit, sign))
    kit.at(stand.x, height(stand.x, stand.z), stand.z, FACING, () => platform(kit))

    for(const bay of bays)
        kit.at(bay.x, height(bay.x, bay.z), bay.z, bay.angle, () => parking(kit))

    site.take(middle.x, middle.z, FACING, 18.5, 18.5)
}

/** Place on a circle around the middle: `angle` 0 is away from the camera, more goes to the right */
const around = (angle, radius, y = 0) => [ Math.sin(angle) * radius, y, - Math.cos(angle) * radius ]

function floor(kit)
{
    kit.cylinder(0, - 0.3, 0, 8.7, 8.7, 0.32, '#8f8a81', 'plain', { sides: 72 })
    kit.lathe(0, 0.021, 0, [ [ 3.3, 0 ], [ 3.3, 0.012 ] ], DARK, 'metal', { sides: 56 })
    kit.lathe(0, 0.034, 0, [ [ 3.05, 0 ], [ 3.05, 0.01 ] ], '#a7a39b', 'tile', { sides: 56 })
}

function shell(kit, reach)
{
    // Higher in the middle than at its ends, which stay thin
    const crown = (u) => 0.74 + 0.26 * Math.cos((u - 0.5) * Math.PI)
    const place = (first, last) => (u, v) =>
    {
        const along = Math.min(Math.max(v, 0), 1) * (last - first)
        const i = first + Math.min(Math.floor(along), last - first - 1)
        const t = first + along - i
        const [ a, b ] = [ PROFILE[i], PROFILE[i + 1] ]
        return around((u - 0.5) * 2 * reach, a[0] + (b[0] - a[0]) * t, (a[1] + (b[1] - a[1]) * t) * crown(u))
    }
    const last = PROFILE.length - 1

    kit.surface(44, 4, place(0, 4), SHELL, 'plain', { sizeU: 26, sizeV: 6 })
    kit.surface(44, 1, place(4, 5), SHELL, 'plain', { sizeU: 26, sizeV: 0.2 })
    kit.surface(44, 4, place(5, last), '#d8d1c3', 'plain', { sizeU: 26, sizeV: 6 })

    // Light along the edge of the roof and at the foot of the wall
    const line = (radius, y, thick) =>
    {
        const points = Array.from({ length: 41 }, (_, i) => around((i / 40 - 0.5) * 2 * (reach - 0.03), radius, y * crown(i / 40)))
        kit.tube(points, thick, LIGHT, 'glow', 5)
    }
    line(6.55, 4.06, 0.06)
    line(8.12, 0.06, 0.04)

    // Solid wall
    const parts = 11
    for(let i = 0; i < parts; i++)
    {
        const angle = ((i + 0.5) / parts - 0.5) * 2 * reach
        const [ x, , z ] = around(angle, 8.6)
        kit.block(x, 0, z, 2 * 8.8 * Math.tan(reach / parts) + 0.1, 3, 0.7, - angle)
    }
}

/** Closes the shell and leaves some tyres and tools there */
function ends(kit, reach)
{
    for(const side of [ - 1, 1 ])
    {
        const [ x, , z ] = around(side * reach, 8.55)
        kit.at(x, 0, z, - side * reach, () =>
        {
            kit.box(0, - 0.1, 0, 0.5, 3.1, 1, DARK, 'metal', { taper: 0.82 })
            kit.box(side * 0.26, 0.4, 0.2, 0.03, 1.9, 0.12, LIGHT, 'glow')
            kit.block(0, 0, 0, 0.5, 3, 1)
        })
    }

    const [ x, , z ] = around(reach + 0.17, 7.7)
    kit.at(x, 0, z, 0, () =>
    {
        for(const [ px, pz, count ] of [ [ 0, 0, 4 ], [ 0.95, 0.5, 2 ] ])
        {
            for(let i = 0; i < count; i++)
                kit.lathe(px, i * 0.3, pz, [ [ 0.24, 0.05 ], [ 0.42, 0 ], [ 0.5, 0.08 ], [ 0.5, 0.22 ], [ 0.42, 0.3 ], [ 0.24, 0.26 ] ], '#1b1b1c', 'plain', { sides: 16 })
            kit.post(px, 0, pz, 0.5, count * 0.3)
        }
    })

    const [ tx, , tz ] = around(- reach - 0.17, 7.6)
    kit.at(tx, 0, tz, 0.5, () =>
    {
        kit.box(0, 0.12, 0, 1.3, 0.9, 0.62, '#b3221c', 'metal')
        kit.box(0, 1.02, 0, 1.36, 0.05, 0.68, DARK, 'metal')
        for(let i = 0; i < 4; i++)
            kit.box(0, 0.2 + i * 0.2, 0.315, 1.14, 0.14, 0.02, '#8f1b16', 'metal')
        for(const px of [ - 0.5, 0.5 ])
            kit.box(px, - 0.02, 0, 0.16, 0.16, 0.5, '#1b1b1c')
        kit.block(0, 0, 0, 1.4, 1.1, 0.7)
    })
}

/** Panel above the roof that the sign hangs on */
function name(kit, { width, height, y })
{
    kit.at(0, y, 0, 0, () => kit.box(0, - 0.09, - 0.09, width + 0.2, height + 0.18, 0.14, DARK, 'metal', { rx: - LEAN, bottom: true }))
    for(const x of [ - width * 0.36, width * 0.36 ])
        kit.tube([ [ x, y - 1.1, - 0.75 ], [ x, y + height * 0.7, - 0.35 ] ], 0.06, '#59616a', 'metal', 6)
    kit.lamp(0, y - 1, 3.4, 8, '#fff0d8', 0.9)
}

/** Where a car stands, nose to the middle */
function parking(kit)
{
    const [ wide, long ] = [ 2.75, 4.5 ]
    kit.box(0, 0.021, 0, wide, 0.02, long, '#3a3f46', 'plain')
    for(const side of [ - 1, 1 ])
        kit.box(side * (wide / 2 - 0.05), 0.041, 0, 0.05, 0.012, long - 0.2, LIGHT, 'glow')
    kit.box(0, 0.041, long / 2 - 0.12, wide - 0.4, 0.012, 0.09, LIGHT, 'glow')
    kit.lamp(0, 2.6, 0.4, 4.6, '#fff0d8', 1)
    kit.block(0, 0, - 0.1, 2.1, 1.5, 3.9)
}

/** The player's car waits here for the next one */
function platform(kit)
{
    kit.cylinder(0, - 0.3, 0, 2.5, 2.5, 0.325, '#3a3f46', 'plain', { sides: 48 })
    for(let i = 0; i < 24; i++)
    {
        const angle = i / 24 * Math.PI * 2
        const [ x, , z ] = around(angle, 2.32)
        kit.box(x, 0.026, z, 0.34, 0.012, 0.07, LIGHT, 'glow', { ry: - angle })
    }
    kit.lamp(0, 2, 0, 4.5, '#fff0d8', 0.7)
}
