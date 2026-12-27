import { mix } from '../curves.js'
import { along } from '../layout.js'
import { circle, outline } from '../kit.js'

const TAU = Math.PI * 2

/** Towers around the lake: no two of them alike, all with something on the roof because you look down on them */
export function buildDowntown(site)
{
    const { kit, height } = site
    const tower = (x, z, ry, width, depth, build) =>
    {
        site.take(x, z, ry, width, depth)
        kit.at(x, height(x, z), z, ry, () => build(kit))
    }

    tower(1.5, 9, 0.35, 10.5, 10.5, kit => burj(kit))
    tower(36.5, -24, 0.5, 9.5, 9.5, kit => twisted(kit, 7.4, 21, Math.PI * 0.55))
    tower(24, -24.5, - 0.15, 9, 9, kit => museum(kit))
    tower(-17.5, 6, 0.1, 9.5, 9, kit => stepped(kit, 8.4, 7.6, 15, '#d9d2c4'))
    tower(47, -23, 0.2, 7, 7, kit => round(kit, 3.1, 15, '#27506b'))
    tower(-14.5, 32.5, 0.25, 7, 7, kit => leaf(kit, 14))
    tower(-13.5, 43, - 0.35, 8, 8, kit => stepped(kit, 7, 6.6, 11, '#cdb79a'))
    tower(46, 38.5, 0.4, 8, 8, kit => slanted(kit, 5.8, 9, '#8c98a4'))
    tower(42, 45, - 0.2, 7, 6.5, kit => stepped(kit, 5.8, 5.6, 8.5, '#dccfb8'))
    tower(56, 3, 0.35, 8.6, 8.6, kit => round(kit, 3.8, 18, '#3a5a52'))
    tower(61, -7, - 0.2, 9, 8, kit => twisted(kit, 6.4, 14, - Math.PI * 0.35))
    tower(19.5, 48.5, 0.1, 9, 6, kit => stepped(kit, 8, 5, 6.5, '#e3dccd'))

    const gate = along('desertRoad', 0.42)
    kit.at(gate.x, height(gate.x, gate.z), gate.z, gate.angle, () => frame(kit))
    site.take(gate.x, gate.z, gate.angle, 13, 2.4)
}

/** Round terrace with steps that everything stands on */
function terrace(kit, radius, color = '#cbbfae')
{
    for(let i = 0; i < 3; i++)
        kit.cylinder(0, - 0.4, 0, radius - i * 0.35, radius - i * 0.35, 0.5 + i * 0.12, color, 'stone', { sides: 40 })
    kit.post(0, - 0.4, 0, radius - 0.9, 1.1)
}

/** The tall one: three wings around a core, that end one after another on the way up */
function burj(kit)
{
    terrace(kit, 5.2)
    const tiers = 13
    const wings = [ 4.5, 4.5, 4.5 ]
    let y = 0.2

    const plan = (lengths, core) => outline((angle) =>
    {
        let radius = core
        for(let j = 0; j < 3; j++)
        {
            const toWing = Math.atan2(Math.sin(angle - j * TAU / 3), Math.cos(angle - j * TAU / 3))
            if(Math.abs(toWing) > Math.PI / 2)
                continue
            // Bar with a round end
            const wide = 0.62 + core * 0.22
            const side = wide / Math.max(Math.abs(Math.sin(toWing)), 1e-3)
            const long = Math.max(lengths[j] - wide, 0)
            const round = long * Math.cos(toWing) + Math.sqrt(Math.max(0, wide * wide - (long * Math.sin(toWing)) ** 2))
            radius = Math.max(radius, Math.min(side, round))
        }
        return [ Math.cos(angle) * radius, Math.sin(angle) * radius ]
    }, 60)

    for(let i = 0; i < tiers; i++)
    {
        const tall = 3.6 - i * 0.07
        const core = 1.9 - i * 0.105
        const points = plan(wings, core)
        kit.loft([ { y: 0, points }, { y: tall, points } ], '#7d95a8', 'glass', { y, capStuff: 'plain', capColor: '#b9bcbd' })
        // Steel bands and a line of light where a wing ends
        kit.loft([ { y: 0, points: points.map(p => [ p[0] * 1.03, p[1] * 1.03 ]) }, { y: 0.16, points: points.map(p => [ p[0] * 1.03, p[1] * 1.03 ]) } ], '#dfe4e8', 'metal', { y: y + tall - 0.12 })
        const end = i % 3
        const angle = end * TAU / 3
        kit.cylinder(Math.cos(angle) * (wings[end] - 0.62), y + tall, Math.sin(angle) * (wings[end] - 0.62), 0.42, 0.42, 0.12, '#fff0d0', 'glow', { sides: 14 })
        wings[end] = Math.max(wings[end] - 1.02, 0)
        y += tall
    }

    kit.lathe(0, y, 0, [ [ 0.62, 0 ], [ 0.5, 1.6 ], [ 0.36, 1.7 ], [ 0.28, 4 ], [ 0.12, 4.2 ], [ 0.05, 9 ] ], '#cfd6da', 'metal', { sides: 10 })
    kit.box(0, y + 9, 0, 0.16, 0.2, 0.16, '#ff3b2e', 'glow')

    // Doors with canopies between the wings
    for(let j = 0; j < 3; j++)
    {
        const angle = (j + 0.5) * TAU / 3
        kit.at(Math.sin(angle) * 2, 0.35, Math.cos(angle) * 2, angle, () =>
        {
            kit.box(0, 0, 0.6, 1.8, 1.3, 1, '#f5c987', 'glow')
            kit.box(0, 1.3, 1, 2.6, 0.12, 2.2, '#e6e8ea', 'metal', { bottom: true })
            kit.lamp(0, 1.4, 2.6, 5, '#ffcf8f', 0.9)
        })
        kit.lamp(Math.sin(angle + 1) * 5, 1.5, Math.cos(angle + 1) * 5, 6, '#cfe4ff', 0.6)
    }
}

/** Square plan that turns on its way up */
function twisted(kit, width, tall, turn)
{
    terrace(kit, width * 0.64)
    const floors = Math.round(tall / 0.9)
    const half = width / 2 * 0.86
    const square = (size, angle) => outline((a) =>
    {
        // Square with round corners
        const power = 6
        const radius = size / (Math.abs(Math.cos(a)) ** power + Math.abs(Math.sin(a)) ** power) ** (1 / power)
        return [ Math.cos(a) * radius, Math.sin(a) * radius ]
    }, 28, angle)

    const rings = Array.from({ length: floors + 1 }, (_, i) => ({ y: i * tall / floors, points: square(half * (1 - 0.12 * i / floors), turn * i / floors) }))
    kit.loft(rings, '#5f7f92', 'glass', { y: 0.2, capColor: '#c4c0b8', capStuff: 'plain' })
    for(let i = 2; i <= floors; i += 2)
        kit.loft([ 0, 0.14 ].map(y => ({ y, points: square(half * (1 - 0.12 * i / floors) + 0.12, turn * i / floors) })), '#e4e2dc', 'plain', { y: 0.2 + i * tall / floors - 0.07 })

    kit.at(0, 0.2 + tall, 0, - turn, () =>
    {
        pool(kit, 0.5, 0.4, half * 0.95, half * 0.6)
        machines(kit, - half * 0.45, - half * 0.4, 3)
        rim(kit, half * 0.88, half * 0.88, 0.55)
    })
    kit.lamp(half + 1, 1.4, half + 1, 6, '#ffd3a0', 0.8)
}

/** Museum of the future: a ring of steel with writing cut into it, on a green hill */
function museum(kit)
{
    kit.lathe(0, - 0.6, 0, [ [ 5, 0 ], [ 4.7, 0.7 ], [ 3.7, 1.35 ], [ 2.4, 1.75 ], [ 0.05, 1.85 ] ], '#6d8a3c', 'plain', { sides: 36 })
    kit.post(0, - 0.6, 0, 4.3, 2)
    const place = (u, v) =>
    {
        const [ around, across ] = [ u * TAU, v * TAU ]
        const [ a, b ] = [ 3.35, 3.05 ]
        const thick = 1.05 + 0.32 * Math.cos(around - 0.6)
        const [ c, s ] = [ Math.cos(around), Math.sin(around) ]
        const out = Math.cos(across) * thick
        return [ (a + out) * c, 5.1 + (b + out * 1.05) * s, Math.sin(across) * thick * 1.55 ]
    }
    kit.surface(72, 26, place, '#b9c3cb', 'screen', { sizeU: 21, sizeV: 8 })
    kit.lamp(4.8, 2, 3.5, 7, '#bfe0ff', 1)
    kit.lamp(- 4.8, 2, 3.5, 7, '#bfe0ff', 1)
    kit.box(0, 0.6, 4.1, 2.2, 1.4, 0.8, '#ffd9a0', 'glow')
    kit.box(0, 2, 4.4, 3, 0.12, 1.8, '#e9edef', 'metal', { bottom: true })
}

/** Block with terraces, windows and a pool on top */
function stepped(kit, width, depth, tall, color)
{
    kit.box(0, - 0.4, 0, width + 0.9, 0.62, depth + 0.9, '#c3b7a5', 'stone')
    kit.block(0, - 0.4, 0, width, tall, depth)
    let [ y, w, d, x, z ] = [ 0.2, width, depth, 0, 0 ]
    const parts = [ 0.22, 0.4, 0.38 ]

    parts.forEach((part, index) =>
    {
        const high = Math.round(part * tall / 1.25) * 1.25
        kit.box(x, y, z, w, high, d, color, 'windows')

        // Balconies on the sunny side
        for(let floor = 1; floor * 1.25 < high; floor++)
        {
            for(let i = 0; i < Math.floor(w / 2.1); i++)
            {
                if(kit.random() < 0.35)
                    continue
                const bx = x + (i + 0.5) * 2.1 - Math.floor(w / 2.1) * 1.05
                kit.box(bx, y + floor * 1.25 + 0.02, z + d / 2 + 0.24, 1.5, 0.07, 0.48, '#efe8da', 'plain', { bottom: true })
                kit.box(bx, y + floor * 1.25 + 0.09, z + d / 2 + 0.46, 1.5, 0.3, 0.025, '#9fc3d1', 'glass')
            }
        }

        y += high
        kit.box(x, y - 0.08, z, w + 0.24, 0.16, d + 0.24, '#eee7d8', 'plain', { bottom: true })
        const [ nextW, nextD ] = [ w * 0.72, d * 0.74 ]
        if(index === parts.length - 1)
        {
            kit.at(x, y + 0.08, z, 0, () =>
            {
                rim(kit, w / 2, d / 2, 0.4)
                pool(kit, w * 0.14, d * 0.1, w * 0.5, d * 0.4)
                machines(kit, - w * 0.3, - d * 0.25, 2)
            })
        }
        else
        {
            // Terrace with plants
            for(let i = 0; i < 4; i++)
                kit.plant('bush', x + w * (0.42 - i * 0.12), y + 0.12, z + d * 0.42, 0.45)
            x -= (w - nextW) * 0.3
            z -= (d - nextD) * 0.4
        }
        [ w, d ] = [ nextW, nextD ]
    })

    // Entrance
    kit.box(0, 0.2, depth / 2 + 0.1, 2.4, 1.5, 0.3, '#ffcf8c', 'glow')
    kit.box(0, 1.75, depth / 2 + 0.7, 3.4, 0.14, 1.6, '#f3eee4', 'plain', { bottom: true })
    kit.lamp(0, 1.6, depth / 2 + 1.8, 6, '#ffc98a', 1)
}

/** Tower of glass rings with a crown */
function round(kit, radius, tall, color)
{
    terrace(kit, radius + 1.1)
    const shape = Array.from({ length: 13 }, (_, i) =>
    {
        const t = i / 12
        return { y: t * tall, points: circle(radius * (1 - 0.3 * t * t), 32) }
    })
    kit.loft(shape, color, 'glass', { y: 0.2, capStuff: 'plain', capColor: '#b9b4aa' })
    for(let i = 1; i < 12; i++)
    {
        const t = i / 12
        const r = radius * (1 - 0.3 * t * t) + 0.16
        kit.loft([ 0, 0.1 ].map(y => ({ y, points: circle(r, 32) })), '#e6e8e6', 'plain', { y: 0.2 + t * tall })
    }
    // Fins that grow out into a crown
    for(let i = 0; i < 16; i++)
    {
        const angle = i / 16 * TAU
        const points = Array.from({ length: 9 }, (_, j) =>
        {
            const t = j / 8 * 1.14
            const r = radius * (1 - 0.3 * Math.min(t, 1) ** 2) + 0.24 - Math.max(0, t - 1) * 4
            return [ Math.cos(angle) * r, 0.4 + t * tall, Math.sin(angle) * r ]
        })
        kit.tube(points, 0.07, '#f0f0ec', 'metal', 5)
    }
    kit.cylinder(0, 0.2 + tall, 0, radius * 0.42, radius * 0.42, 0.24, '#cfd2d2', 'plain', { sides: 24 })
    kit.cylinder(0, 0.44 + tall, 0, radius * 0.3, radius * 0.3, 0.03, '#ffb95e', 'glow', { sides: 24 })
    kit.lamp(radius + 1.4, 1.4, 0, 6, '#cfe6ff', 0.8)
}

/** Two shells that lean against each other like leaves, glass between them */
function leaf(kit, tall)
{
    terrace(kit, 3.7)
    const half = t => 2.7 * Math.sin(mix(0.62, 1, 1 - t) * Math.PI / 2) * (1 - t ** 6 * 0.92)
    const shell = (side, out) => (u, v) =>
    {
        const across = u * 2 - 1
        const wide = half(v)
        return [ across * wide * side, 0.2 + v * tall * (1 - 0.1 * (side > 0 ? 1 : 0)), side * (Math.cos(across * Math.PI / 2) * (1.5 - v * 0.75) + out) ]
    }
    for(const side of [ 1, - 1 ])
    {
        kit.surface(16, 20, shell(side, 0), side > 0 ? '#4d7488' : '#6c8794', 'glass', { sizeU: 7, sizeV: tall })
        for(const u of [ 0, 0.25, 0.5, 0.75, 1 ])
            kit.tube(Array.from({ length: 15 }, (_, j) => shell(side, 0.07)(u, j / 14)), u % 1 ? 0.05 : 0.13, '#f2f1ec', 'plain', 5)
    }
    kit.lamp(0, 1.4, 4, 6, '#ffd8a8', 0.9)
}

/** Three sided tower cut off at an angle, with a needle */
function slanted(kit, width, tall, color)
{
    terrace(kit, width * 0.66)
    const corners = [ 0.25, 0.25 + 1 / 3, 0.25 + 2 / 3 ].map(part => [ Math.cos(part * TAU) * width * 0.56, - Math.sin(part * TAU) * width * 0.56 ])
    const tops = [ tall * 1.32, tall * 0.86, tall * 0.86 ]
    corners.forEach((a, i) =>
    {
        const j = (i + 1) % 3
        const b = corners[j]
        const long = Math.hypot(b[0] - a[0], b[1] - a[1])
        kit.start(color, i === 1 ? 'windows' : 'glass')
        kit.quad([ a[0], 0.2, a[1] ], [ b[0], 0.2, b[1] ], [ b[0], tops[j], b[1] ], [ a[0], tops[i], a[1] ],
            [ [ - long / 2, - tall / 2 ], [ long / 2, - tall / 2 ], [ long / 2, tops[j] - tall / 2 ], [ - long / 2, tops[i] - tall / 2 ] ], long / 2, tall / 2)
        kit.tube([ [ a[0], 0.2, a[1] ], [ a[0], tops[i], a[1] ] ], 0.16, '#e6e9eb', 'metal', 6)
        kit.tube([ [ a[0], tops[i], a[1] ], [ b[0], tops[j], b[1] ] ], 0.16, '#e6e9eb', 'metal', 6)
    })
    kit.start('#9fa9b2', 'metal')
    const [ a, b, c ] = corners.map((point, i) => [ point[0], tops[i] - 0.05, point[1] ])
    kit.quad(a, b, c, c)
    kit.tube([ [ corners[0][0], tops[0], corners[0][1] ], [ corners[0][0], tops[0] + 4, corners[0][1] ] ], [ 0.12, 0.03 ], '#e6e9eb', 'metal', 6)
    kit.lamp(0, 1.5, width * 0.7, 6, '#ffd3a0', 0.8)
}

/** Golden picture frame over the road */
function frame(kit)
{
    const gold = '#e0a63c'
    for(const side of [ - 1, 1 ])
    {
        kit.box(5.4 * side, - 0.4, 0, 1.9, 15.4, 1.7, gold, 'metal')
        kit.box(5.4 * side, 0.4, 0.87, 1.1, 13.8, 0.06, '#33566a', 'glass')
        kit.box(5.4 * side, 0.4, - 0.87, 1.1, 13.8, 0.06, '#33566a', 'glass')
        for(let i = 0; i < 9; i++)
            kit.box(5.4 * side, 0.9 + i * 1.5, 0, 2.02, 0.12, 1.82, '#f4c766', 'metal')
        kit.block(5.4 * side, - 0.4, 0, 1.9, 6, 1.7)
        kit.lamp(3.6 * side, 1.6, 1.6, 6, '#ffcc77', 1)
    }
    kit.box(0, 15, 0, 12.7, 2.1, 1.9, gold, 'metal', { bottom: true })
    for(const side of [ - 1, 1 ])
        kit.box(0, 15.5, 0.97 * side, 11.6, 1.1, 0.06, '#33566a', 'glass')
    kit.box(0, 14.96, 0, 8, 0.05, 1.1, '#ffe2a4', 'glow', { bottom: true })
    // Rings of the pattern on the frame
    for(let i = 0; i < 11; i++)
        kit.cylinder(- 5 + i, 17.1, 0, 0.36, 0.42, 0.16, '#f4c766', 'metal', { sides: 12 })
}

function rim(kit, halfX, halfZ, high)
{
    for(const side of [ - 1, 1 ])
    {
        kit.box(halfX * side, 0, 0, 0.14, high, halfZ * 2, '#e9e3d6', 'plain')
        kit.box(0, 0, halfZ * side, halfX * 2, high, 0.14, '#e9e3d6', 'plain')
    }
}

function pool(kit, x, z, width, depth)
{
    kit.box(x, 0, z, width + 0.5, 0.18, depth + 0.5, '#d9c7a8', 'wood')
    kit.box(x, 0.19, z, width, 0.02, depth, '#2fb3c9', 'glass')
    for(let i = 0; i < 3; i++)
        kit.box(x - width / 2 + 0.4 + i * 0.8, 0.18, z + depth / 2 + 0.5, 0.34, 0.16, 0.7, '#f5f1e8', 'cloth')
}

function machines(kit, x, z, count)
{
    for(let i = 0; i < count; i++)
    {
        kit.box(x + i * 0.95, 0, z, 0.72, 0.52, 0.72, '#aeb2b2', 'metal')
        kit.cylinder(x + i * 0.95, 0.52, z, 0.26, 0.26, 0.05, '#4a4e50', 'metal', { sides: 10 })
    }
}
