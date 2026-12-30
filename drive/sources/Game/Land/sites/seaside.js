import { along, PADS, PALM, WATER_LEVEL } from '../layout.js'
import { circle } from '../kit.js'

/** Hotels, huts over the water, boats and a lighthouse */
export function buildSeaside(site)
{
    const { kit, height } = site

    site.take(-123, 22, 0, 9, 32)
    kit.at(-123, 0.1, 22, Math.PI / 2, () => palace(kit))

    kit.at(-88, 0, -33, 2.35, () => sail(kit))

    buildHuts(site)
    buildMarina(site)

    // Small ones far out give the sea its size
    for(const [ x, z, ry, size ] of [ [ -62, 62, 0.6, 1 ], [ -98, 78, 2.2, 1.2 ], [ -48, 84, 1.4, 0.9 ], [ -112, -34, 2.8, 1.1 ], [ -96, -72, 0.4, 1 ], [ -40, 108, 1.9, 1.1 ], [ 40, 122, 0.3, 1 ], [ 121, -20, 1.2, 1 ] ])
        kit.at(x, WATER_LEVEL, z, ry, () => dhow(kit, size, true))

    const tip = [ -31, 73 ]
    if(height(...tip) < 0.1)
        kit.at(...[ tip[0], - 1.5, tip[1] ], 0, () => lighthouse(kit))
}

/** Hotel with an arch you can look through, at the end of the palm */
function palace(kit)
{
    const pink = '#e0b49a'
    kit.box(0, - 1.9, 0, 34, 2.1, 11, '#cdbb9f', 'stone')
    kit.block(0, - 1.9, 0, 34, 2.2, 11)
    kit.wall(0, 0, 0, 12, 14, 4.6, [ { x: 0, width: 5.2, height: 9.6, steps: 18 } ], pink, 'plaster')
    for(const side of [ - 1, 1 ])
    {
        kit.archTrim(0, 0, 2.28 * side, { x: 0, width: 5.2, height: 9.6 }, 0.5, 0.2, '#f1dfc2', 'plain', { ry: side > 0 ? 0 : Math.PI })
        // Wings that step down
        for(const [ x, w, h ] of [ [ 8.6, 5.4, 11 ], [ 13.4, 4.6, 7.4 ] ])
        {
            kit.box(x * side, 0, 0, w, h, 4.4, pink, 'windows')
            kit.box(x * side, h, 0, w + 0.3, 0.3, 4.7, '#f1dfc2', 'plain', { bottom: true })
            for(const a of [ - 1, 1 ])
                dome(kit, (x + a * (w / 2 - 0.7)) * side, h + 0.3, 1.2, 0.62)
        }
        kit.box(5.2 * side, 0, 2.4, 1.5, 15.4, 1, pink, 'plaster')
        kit.box(5.2 * side, 0, - 2.4, 1.5, 15.4, 1, pink, 'plaster')
        dome(kit, 5.2 * side, 15.4, 2.4, 0.75)
        dome(kit, 5.2 * side, 15.4, - 2.4, 0.75)
        for(let i = 0; i < 3; i++)
            kit.plant('palm', (6.4 + i * 3.6) * side, 0.2, 4.2, 0.9)
        kit.lamp(7 * side, 2, 4.4, 9, '#ffbe78', 1)
    }
    kit.box(0, 14, 0, 12.6, 0.4, 5.2, '#f1dfc2', 'plain', { bottom: true })
    dome(kit, 0, 14.4, 0, 1.9)
    for(let i = 0; i < 4; i++)
        for(const side of [ - 1, 1 ])
            kit.archPane((i - 1.5) * 1.6, 11, 2.32 * side, { x: 0, width: 0.8, height: 1.8 }, '#5a3b22', 'pane', { ry: side < 0 ? Math.PI : 0 })
    kit.lamp(0, 2.5, 3, 9, '#ffb866', 1.2)
}

function dome(kit, x, y, z, radius, color = '#d9793f')
{
    kit.cylinder(x, y, z, radius, radius, radius * 0.5, '#f1dfc2', 'plain', { sides: 14 })
    kit.lathe(x, y + radius * 0.5, z, [ [ 1, 0 ], [ 1.12, 0.3 ], [ 0.98, 0.78 ], [ 0.6, 1.18 ], [ 0.16, 1.45 ], [ 0.05, 1.7 ], [ 0.02, 2.1 ] ].map(([ r, h ]) => [ r * radius, h * radius ]), color, 'metal', { sides: 16 })
}

/** Hotel like the sail of a dhow, on an island of its own */
function sail(kit)
{
    kit.cylinder(0, - 1.8, 0, 7, 7.8, 2.2, '#cbbfae', 'stone', { sides: 30 })
    for(let i = 0; i < 16; i++)
    {
        const angle = i / 16 * Math.PI * 2 + kit.random() * 0.2
        kit.rock(Math.cos(angle) * 7.7, - 0.9, Math.sin(angle) * 7.7, 1.2, 1, 1.1, '#8d8378')
    }
    kit.post(0, - 1.8, 0, 6.8, 2.2)

    const tall = 21
    const front = t => 6.4 * (1 - t ** 1.9) ** 0.72 - 2.2
    const wide = t => 4.2 * (1 - t ** 2.2) ** 0.8 + 0.12
    const ring = (t) => [ [ 0.3, - 3 ], [ wide(t), front(t) * 0.4 - 0.4 ], [ wide(t) * 0.92, front(t) ], [ - wide(t) * 0.92, front(t) ], [ - wide(t), front(t) * 0.4 - 0.4 ], [ - 0.3, - 3 ] ].reverse()
    const count = 17
    kit.loft(Array.from({ length: count + 1 }, (_, i) => ({ y: i / count * tall * 0.985, points: ring(i / count * 0.985) })), '#eef1f2', 'windows', { y: 0.4 })

    // The sail itself, blown forward
    const cloth = (u, v) =>
    {
        const across = u * 2 - 1
        const t = v * 0.985
        return [ across * wide(t) * 0.92, 0.4 + t * tall, front(t) + 0.05 + Math.cos(across * Math.PI / 2) * 1.5 * (1 - t * 0.7) ]
    }
    kit.surface(12, 22, cloth, '#f6f7f6', 'plain', { sizeU: 8, sizeV: tall })
    for(let i = 1; i < 12; i++)
        kit.tube(Array.from({ length: 9 }, (_, j) => cloth(j / 8, i / 12)), 0.05, '#c9d6dc', 'metal', 4)
    for(const u of [ 0, 1 ])
        kit.tube(Array.from({ length: 21 }, (_, j) => cloth(u, j / 20)), 0.26, '#ffffff', 'plain', 7)

    kit.tube([ [ 0, 0.4, - 3.1 ], [ 0, tall * 0.7, - 3.1 ], [ 0, tall + 1.5, - 2.6 ], [ 0, tall + 6, - 1.9 ] ], [ 0.4, 0.34, 0.2, 0.05 ], '#ffffff', 'plain', 8)
    // Landing place for helicopters
    kit.cylinder(0, tall * 0.84, 3.4, 1.7, 1.1, 0.34, '#dfe4e6', 'plain', { sides: 20 })
    kit.cylinder(0, tall * 0.84 + 0.34, 3.4, 1.2, 1.2, 0.02, '#3b8f5c', 'plain', { sides: 20 })
    kit.lamp(0, 2, 6.4, 9, '#9fdcff', 1.2)
    kit.lamp(5, 2, - 3, 8, '#ffcf8f', 1)
    kit.lamp(- 5, 2, - 3, 8, '#ffcf8f', 1)
    for(let i = 0; i < 6; i++)
        kit.plant('palm', Math.cos(i * 1.05 + 0.4) * 5.8, 0.4, Math.sin(i * 1.05 + 0.4) * 5.8, 0.75)
}

/** Huts on posts beside the fronds of the palm */
function buildHuts(site)
{
    const { kit } = site
    PALM.frondRoots.forEach((root, index) =>
    {
        for(const [ offset, way ] of [ [ 0, - 1 ], [ 1, 1 ] ])
        {
            const name = `frond${index * 2 + offset}`
            for(const part of [ 0.42, 0.68, 0.92 ])
            {
                const side = way
                const edge = along(name, part, PALM.frondHalf * side)
                const { x, z, angle } = along(name, part, (PALM.frondHalf + 3.1) * side)
                kit.at(x, 0, z, angle + side * Math.PI / 2, () => hut(kit))
                site.take(x, z, angle, 4, 4)
                site.take(edge.x, edge.z, angle, 1.4, 1.4)
            }
        }
    })
}

/** Its front, to local +z, looks at the island */
function hut(kit)
{
    const wood = '#8f6a45'
    kit.box(0, 0.32, 0, 3.4, 0.14, 3.6, wood, 'wood', { bottom: true })
    kit.box(0, 0.2, 2.7, 1, 0.12, 2, wood, 'wood', { bottom: true })
    for(const a of [ - 1.45, 1.45 ])
    {
        for(const b of [ - 1.5, 1.5 ])
            kit.cylinder(a, - 1.7, b, 0.1, 0.12, 2.1, '#5b4330', 'wood', { sides: 6 })
    }
    kit.box(0, 0.46, - 0.2, 2.4, 1.4, 2.3, '#d8b98a', 'wood')
    kit.archPane(0, 0.46, 0.97, { x: 0, width: 0.8, height: 1.25, round: 'flat' }, '#4a3018', 'pane')
    for(const side of [ - 1, 1 ])
        kit.archPane(1.22 * side, 0.85, - 0.2, { x: 0, width: 1.1, height: 0.7, round: 'flat' }, '#4a3018', 'pane', { ry: side * Math.PI / 2 })
    // Roof of palm leaves, a bit crooked
    kit.surface(16, 5, (u, v) =>
    {
        const angle = - u * Math.PI * 2
        const power = 5
        const square = 1 / (Math.abs(Math.cos(angle)) ** power + Math.abs(Math.sin(angle)) ** power) ** (1 / power)
        const r = square * 1.95 * (1 - v) ** 0.9
        return [ Math.cos(angle) * r, 1.55 + v * 1.75 - (1 - v) ** 4 * 0.12, - 0.2 + Math.sin(angle) * r ]
    }, '#b08d55', 'thatch', { sizeU: 11, sizeV: 2.6 })
    kit.block(0, - 1.5, 0, 3.4, 3.4, 3.6)
    kit.lamp(0, 1.2, 1.7, 5, '#ffb35c', 1)
}

function buildMarina(site)
{
    const { kit, height } = site
    const pad = PADS.marina
    // Piers from the pad into the river mouth
    const toWater = Math.atan2(- 0.5, - 1)
    for(const [ side, long ] of [ [ - 5.5, 7 ], [ 0.5, 7.5 ], [ 6.5, 6 ] ])
    {
        const [ c, s ] = [ Math.cos(toWater), Math.sin(toWater) ]
        // Walk to the shore first
        let far = 4
        while(height(pad.x + c * side + s * far, pad.z - s * side + c * far) > - 0.1 && far < 22)
            far += 0.4
        kit.at(pad.x + c * side + s * (far - 1), 0, pad.z - s * side + c * (far - 1), toWater, () =>
        {
            pier(kit, long)
            kit.at(- 1.7, WATER_LEVEL, long * 0.55, side > 0 ? 0 : Math.PI, () => side === 0.5 ? dhow(kit, 0.8) : yacht(kit, kit.pick([ '#f4f5f4', '#22384f', '#f4f5f4' ]), 0.85))
        })
    }
}

/** Wooden pier along +z */
function pier(kit, long)
{
    for(let i = 0; i < long / 0.3; i++)
        kit.box((kit.random() - 0.5) * 0.05, 0.12, i * 0.3 + 0.15, 1.6, 0.07, 0.26, '#96744f', 'wood')
    for(let i = 0; i <= long / 2; i++)
    {
        for(const side of [ - 0.72, 0.72 ])
            kit.cylinder(side, - 1.8, i * 2 + 0.2, 0.09, 0.11, 2.3, '#5b4330', 'wood', { sides: 6 })
    }
    kit.block(0, - 0.6, long / 2, 1.6, 0.78, long)
    kit.box(0.72, 0.18, long - 0.3, 0.12, 1.2, 0.12, '#3d4248', 'metal')
    kit.box(0.72, 1.38, long - 0.3, 0.2, 0.22, 0.2, '#ffd9a0', 'glow')
    kit.lamp(0.72, 1.4, long - 0.3, 5, '#ffc98a', 0.8)
}

/** Hull along +z: half width at a part of its length and height */
function hull(kit, long, wide, high, color, stuff, keel = 0.35)
{
    const outlineAt = (t, up) => wide / 2 * Math.min(1, 1.5 * Math.max(0, 1 - t) ** 0.62) * (0.62 + 0.38 * up) * (t < 0.12 ? 0.82 + t * 1.5 : 1)
    for(const side of [ 1, - 1 ])
    {
        kit.surface(16, 4, (u, v) =>
        {
            const t = side > 0 ? u : 1 - u
            const reach = t - 0.5 + (t > 0.8 ? (t - 0.8) * v * 0.6 : 0)
            return [ - side * outlineAt(t, v), - keel + v * (high + keel + t * t * high * 0.55), reach * long ]
        }, color, stuff, { sizeU: long, sizeV: high })
    }
    // Deck and stern
    kit.start('#c49a68', 'wood')
    const steps = 14
    for(let i = 0; i < steps; i++)
    {
        const [ a, b ] = [ i / steps, (i + 1) / steps ]
        const [ ya, yb ] = [ a, b ].map(t => high + t * t * high * 0.55 - 0.06)
        const [ wa, wb ] = [ a, b ].map(t => outlineAt(t, 1) * 0.98)
        const [ za, zb ] = [ a, b ].map(t => (t - 0.5 + (t > 0.8 ? (t - 0.8) * 0.6 : 0)) * long)
        kit.quad([ wa, ya, za ], [ - wa, ya, za ], [ - wb, yb, zb ], [ wb, yb, zb ], [ [ wa, za ], [ - wa, za ], [ - wb, zb ], [ wb, zb ] ])
    }
    kit.start(color, stuff)
    const [ low, up ] = [ outlineAt(0, 0), outlineAt(0, 1) ]
    kit.quad([ - up, high, - long / 2 ], [ up, high, - long / 2 ], [ low, - keel, - long / 2 ], [ - low, - keel, - long / 2 ])
}

function yacht(kit, color, size)
{
    const long = 8.4 * size
    hull(kit, long, 2.5 * size, 0.85 * size, color, 'plain')
    kit.box(0, 0.8 * size, - 0.5 * size, 1.7 * size, 0.75 * size, 3.7 * size, '#f7f8f8', 'plain', { taper: 0.86 })
    kit.box(0, 0.98 * size, - 0.5 * size, 1.74 * size, 0.34 * size, 3.75 * size, '#1f2f3a', 'glass', { taper: 0.93 })
    kit.box(0, 1.55 * size, - 1 * size, 1.35 * size, 0.55 * size, 2 * size, '#f7f8f8', 'plain', { taper: 0.8 })
    kit.box(0, 1.66 * size, - 1 * size, 1.36 * size, 0.24 * size, 2.05 * size, '#1f2f3a', 'glass', { taper: 0.9 })
    kit.box(0, 2.1 * size, - 1.4 * size, 0.9 * size, 0.06, 0.5 * size, '#d8dcde', 'metal', { bottom: true })
    kit.tube([ [ 0, 2.1 * size, - 1.4 * size ], [ 0, 2.9 * size, - 1.5 * size ] ], 0.03, '#d8dcde', 'metal', 4)
    kit.block(0, - 0.6, 0, 2.3 * size, 1.6 * size, long)
}

/** Old trading boat with a slanted sail */
function dhow(kit, size, sails = false)
{
    const long = 8 * size
    hull(kit, long, 2.6 * size, 0.95 * size, '#7a4f2c', 'wood')
    kit.box(0, 0.85 * size, - 2.7 * size, 1.9 * size, 0.6 * size, 1.9 * size, '#8f6238', 'wood', { taper: 1.1 })
    kit.tube([ [ 0, 0.6 * size, 0.4 * size ], [ 0, 6 * size, 0.9 * size ] ], [ 0.1 * size, 0.05 * size ], '#5b3d24', 'wood', 6)
    const [ low, high ] = [ [ 0, 1.6 * size, 3.9 * size ], [ 0, 7 * size, - 1.6 * size ] ]
    kit.tube([ low, high ], 0.055 * size, '#5b3d24', 'wood', 5)
    if(sails)
    {
        const end = [ 0.9 * size, 1.5 * size, - 2.8 * size ]
        kit.surface(9, 9, (u, v) =>
        {
            const top = [ 0, 1, 2 ].map(k => low[k] + (high[k] - low[k]) * u)
            const point = [ 0, 1, 2 ].map(k => top[k] + (end[k] * u + low[k] * (1 - u) - top[k]) * v)
            point[0] += Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.9 * size + 0.02
            return point
        }, '#efe4cc', 'cloth', { sizeU: 6, sizeV: 4, both: true })
    }
    else
        kit.tube([ [ 0.05, 1.8 * size, 3.7 * size ], [ 0.05, 4.4 * size, 1.1 * size ], [ 0.05, 6.8 * size, - 1.4 * size ] ], 0.13 * size, '#e6dcc4', 'cloth', 6)
    kit.block(0, - 0.6, 0, 2.3 * size, 1.7 * size, long)
}

function lighthouse(kit)
{
    for(let i = 0; i < 11; i++)
        kit.rock(Math.cos(i * 0.57) * 2.6, 0.5, Math.sin(i * 0.57) * 2.6, 1.5, 1.3, 1.5, '#80766c')
    kit.cylinder(0, 0, 0, 2.4, 2.8, 1.9, '#b9ac98', 'stone', { sides: 20 })
    for(let i = 0; i < 5; i++)
        kit.cylinder(0, 1.9 + i * 1.7, 0, 1.25 - (i + 1) * 0.09, 1.25 - i * 0.09, 1.7, i % 2 ? '#f1ede4' : '#b8332a', 'plaster', { sides: 20, cap: false })
    kit.cylinder(0, 10.4, 0, 1.25, 1.1, 0.2, '#3d4248', 'metal', { sides: 20 })
    kit.cylinder(0, 10.6, 0, 0.55, 0.55, 1.1, '#ffe7ad', 'glow', { sides: 10 })
    kit.loft([ 0, 1.1 ].map(y => ({ y, points: circle(0.8, 10) })), '#3a5a66', 'glass', { y: 10.6 })
    kit.lathe(0, 11.7, 0, [ [ 1, 0 ], [ 0.75, 0.4 ], [ 0.3, 0.75 ], [ 0.05, 1.3 ] ], '#b8332a', 'metal', { sides: 16 })
    kit.lamp(0, 3, 0, 9, '#ffe2a4', 0.8)
    kit.post(0, 0, 0, 3.2, 4)
}

