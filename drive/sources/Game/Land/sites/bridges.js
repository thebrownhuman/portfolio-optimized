import { mix } from '../curves.js'
import { road } from '../layout.js'
import { lantern } from './lamps.js'

const RAIL = '#e9ecee'

/** Road over the river: a white one with two leaning arches at the coast, one of old stone to the medina */
export function buildBridges(site)
{
    for(const bridge of site.bridges)
    {
        const deck = buildDeck(site, bridge)

        if(bridge.road === 'corniche')
            hangArches(site.kit, deck)
        else
            stackStones(site.kit, deck)
    }
}

/** Where a deck starts and how many samples of the road it has. `getY`: how high it is at one of them */
export function getDeck(height, { road: name, from, to })
{
    const { samples } = road(name)
    const reach = 4
    const start = from - reach
    const count = to - from + reach * 2
    const rise = name === 'corniche' ? 1.5 : 1
    const [ y0, y1 ] = [ 0, count ].map(i => height(...samples[start + i]))

    return {
        start, count,
        getY: (i) => mix(y0, y1, i / count) + rise * (1 - Math.cos(i / count * Math.PI * 2)) / 2 + (i === 0 || i === count ? - 0.06 : 0.03),
    }
}

/** Slab along the samples of the road, a bit higher in the middle */
function buildDeck({ kit, height }, bridge)
{
    const { road: name } = bridge
    const { samples, half } = road(name)
    const { start, count, getY } = getDeck(height, bridge)
    const modern = name === 'corniche'
    const walk = modern ? 1 : 0.3
    const wide = half + walk
    let length = 0

    const line = Array.from({ length: count + 1 }, (_, i) =>
    {
        const [ x, z ] = samples[start + i]
        const [ before, after ] = [ samples[start + i - 1], samples[start + i + 1] ]
        const size = Math.hypot(after[0] - before[0], after[1] - before[1])
        const [ dx, dz ] = [ (after[0] - before[0]) / size, (after[1] - before[1]) / size ]
        const t = i / count
        const y = getY(i)
        if(i)
            length += Math.hypot(x - before[0], z - before[1])

        return { x, z, y, t, length, dx, dz, at: (side, up = 0) => [ x + dz * side, y + up, z - dx * side ] }
    })

    for(let i = 0; i < count; i++)
    {
        const [ a, b ] = [ line[i], line[i + 1] ]
        const strip = (left, right, up, color, stuff, half) =>
        {
            kit.start(color, stuff)
            const middle = (left + right) / 2
            kit.quad(a.at(right, up), a.at(left, up), b.at(left, up), b.at(right, up),
                [ [ right - middle, a.length ], [ left - middle, a.length ], [ left - middle, b.length ], [ right - middle, b.length ] ], half, 1e3)
        }
        const skirt = (side, top, bottom, out, color, stuff) =>
        {
            kit.start(color, stuff)
            const corners = [ a.at(side, bottom), b.at(side, bottom), b.at(side, top), a.at(side, top) ]
            kit.quad(...(side * out > 0 ? corners : [ corners[1], corners[0], corners[3], corners[2] ]))
        }

        strip(- half, half, 0, '#444444', modern ? 'road' : 'stone', half)
        for(const side of [ - 1, 1 ])
        {
            const [ inner, outer ] = [ half * side, wide * side ]
            strip(Math.min(inner, outer), Math.max(inner, outer), 0.14, modern ? '#c9bfb0' : '#b98a62', 'stone', walk / 2)
            skirt(inner, 0.14, 0, - 1, '#d8d2c8', 'plain')
            skirt(outer, 0.14, - 0.55, 1, modern ? RAIL : '#b98a62', modern ? 'plain' : 'stone')
        }

        kit.start('#8f8a84', 'plain')
        kit.quad(a.at(- wide, - 0.55), a.at(wide, - 0.55), b.at(wide, - 0.55), b.at(- wide, - 0.55))
    }

    // What wheels touch
    const corners = line.flatMap(point => [ point.at(- wide), point.at(wide) ])
    const triangles = []
    for(let i = 0; i < count; i++)
        triangles.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    kit.ground(corners, triangles)

    // Rails to bump into, not at the very ends
    for(let i = 2; i < count - 2; i += 2)
    {
        const [ a, b ] = [ line[i], line[Math.min(i + 2, count - 2)] ]
        for(const side of [ - 1, 1 ])
        {
            const [ p, q ] = [ a.at((wide - 0.1) * side), b.at((wide - 0.1) * side) ]
            const long = Math.hypot(q[0] - p[0], q[2] - p[2])
            kit.block((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, 0.24, 1, long + 0.1, Math.atan2(q[0] - p[0], q[2] - p[2]))
        }
    }

    return { line, count, half, wide }
}

function hangArches(kit, { line, count, wide })
{
    const last = count - 3
    const first = 3
    const place = (part) =>
    {
        const spot = first + (last - first) * part
        const index = Math.min(Math.floor(spot), count - 1)
        const [ a, b, share ] = [ line[index], line[index + 1], spot - index ]
        return (side, up) => a.at(side, up).map((value, k) => mix(value, b.at(side, up)[k], share))
    }

    // Each arch has its top at another place, together they look like a sign for infinity
    const arch = side => part =>
    {
        const peak = side > 0 ? 0.42 : 0.58
        const bent = part < peak ? part / peak * 0.5 : 0.5 + (part - peak) / (1 - peak) * 0.5
        const up = Math.sin(bent * Math.PI)
        return place(part)((wide + 0.42 - up * 1.7) * side, up ** 0.85 * 9.4 - 0.3)
    }

    for(const side of [ - 1, 1 ])
    {
        const curve = arch(side)
        const steps = 34
        kit.tube(Array.from({ length: steps + 1 }, (_, i) => curve(i / steps)), Array.from({ length: steps + 1 }, (_, i) => 0.44 - 0.2 * Math.sin(i / steps * Math.PI)), RAIL, 'plain', 9)

        // Cables, two from each foot so they cross
        for(let i = 2; i <= 22; i++)
        {
            const part = i / 24
            const top = curve(part)
            for(const lean of [ - 0.022, 0.022 ])
                kit.tube([ place(Math.min(Math.max(part + lean, 0), 1))((wide - 0.1) * side, 0.1), top ], 0.028, '#f4f6f8', 'metal', 4)
        }

        // Foot of the arch
        for(const part of [ 0, 1 ])
        {
            const [ x, y, z ] = place(part)((wide + 0.42) * side, - 1.7)
            kit.cylinder(x, y, z, 0.75, 1.05, 1.8, '#cfcbc5', 'plain')
        }

        // Handrail and a line of light below it
        for(let i = 2; i < count - 2; i++)
        {
            const [ a, b ] = [ line[i], line[i + 1] ]
            const edge = (wide - 0.1) * side
            kit.tube([ a.at(edge, 0.12), a.at(edge, 1) ], 0.035, RAIL, 'metal', 4)
            kit.tube([ a.at(edge, 1), b.at(edge, 1) ], 0.045, RAIL, 'metal', 5)
            kit.tube([ a.at(edge, 0.62), b.at(edge, 0.62) ], 0.018, RAIL, 'metal', 4)
            kit.start('#7fd8ff', 'glow')
            const corners = [ a.at(edge + 0.115 * side, - 0.28), b.at(edge + 0.115 * side, - 0.28), b.at(edge + 0.115 * side, - 0.2), a.at(edge + 0.115 * side, - 0.2) ]
            kit.quad(...(side > 0 ? corners : [ corners[1], corners[0], corners[3], corners[2] ]))
            if(i % 5 === 0)
                kit.lamp(...a.at(edge, 0.5), 5.5, '#8fd4ff', 0.55)
        }
    }

    for(const part of [ 0.36, 0.5, 0.64 ])
        kit.tube([ arch(- 1)(part), arch(1)(part) ], 0.13, RAIL, 'plain', 7)
}

function stackStones(kit, { line, count, wide })
{
    const spans = 3
    for(const side of [ - 1, 1 ])
    {
        // Walls with arches the river runs through
        for(let i = 0; i < spans; i++)
        {
            const [ a, b ] = [ line[Math.round(count * (0.12 + i * 0.76 / spans))], line[Math.round(count * (0.12 + (i + 1) * 0.76 / spans))] ]
            const [ p, q ] = [ a.at((wide + 0.12) * side, 0), b.at((wide + 0.12) * side, 0) ]
            const long = Math.hypot(q[0] - p[0], q[2] - p[2])
            const top = Math.min(p[1], q[1])
            kit.wall((p[0] + q[0]) / 2, - 1.7, (p[2] + q[2]) / 2, long + 0.2, top + 1.85, 0.34, [ { x: 0, width: long * 0.72, height: top + 1.35, round: true, steps: 12 } ], '#bd8f68', 'stone',
                { ry: Math.atan2(p[2] - q[2], q[0] - p[0]) })
        }

        // Parapet that steps up the arch
        for(let i = 1; i < count - 1; i++)
        {
            const [ a, b ] = [ line[i], line[i + 1] ]
            const [ p, q ] = [ a.at((wide - 0.1) * side), b.at((wide - 0.1) * side) ]
            const long = Math.hypot(q[0] - p[0], q[2] - p[2])
            const ry = Math.atan2(q[0] - p[0], q[2] - p[2])
            const middle = [ (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2 ]
            kit.box(middle[0], middle[1] - 0.1, middle[2], 0.42, 0.78, long + 0.03, '#c3966e', 'stone', { ry })
            if(i % 2)
                kit.box(middle[0], middle[1] + 0.68, middle[2], 0.34, 0.3, long * 0.72, '#c99d75', 'stone', { ry })
        }

        for(const i of [ 1, Math.round(count / 2), count - 1 ])
        {
            const [ x, y, z ] = line[i].at((wide - 0.05) * side)
            kit.box(x, y - 0.9, z, 0.72, 2, 0.72, '#c3966e', 'stone')
            kit.box(x, y + 1.1, z, 0.86, 0.14, 0.86, '#d8b088', 'stone')
            lantern(kit, x, y + 1.24, z, 0.62)
            kit.lamp(x, y + 1.6, z, 7, '#ffa24d', 1)
        }
    }
}
