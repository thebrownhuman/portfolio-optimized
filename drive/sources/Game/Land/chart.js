import { mix } from './curves.js'
import { coast, FALL, MEDINA, MOUNTAIN, PADS, PALM, roads } from './layout.js'

/**
 * The map as a drawing: outlines of the land, the water and the roads as thin ribbons that know
 * when a pen gets to them. It is on screen while the real land is still loading.
 */

/** Which ink a line has, see World/Chart.js */
export const INKS = { road: 0, coast: 1, water: 2, height: 3 }

const WIDTHS = { road: 0.34, coast: 0.62, water: 0.36, height: 0.24 }

/** A strip along samples: `half` is a number, or true when the third number of a sample is half its width */
const strip = (samples, half, closed = false) =>
{
    const wide = (sample) => half === true ? sample[2] : half
    const most = half === true ? Math.max(...samples.map(sample => sample[2])) : half
    const xs = samples.map(sample => sample[0])
    const zs = samples.map(sample => sample[1])
    const box = [ Math.min(...xs) - most, Math.min(...zs) - most, Math.max(...xs) + most, Math.max(...zs) + most ]

    return {
        samples,
        closed,
        wide,
        has: (x, z) =>
        {
            if(x < box[0] || z < box[1] || x > box[2] || z > box[3])
                return false

            return samples.some((sample) =>
            {
                const reach = wide(sample) - 0.15
                return (x - sample[0]) ** 2 + (z - sample[1]) ** 2 < reach * reach
            })
        }
    }
}

const area = (samples) => ({
    samples,
    closed: true,
    has: (x, z) =>
    {
        let inside = false

        for(let i = 0, j = samples.length - 1; i < samples.length; j = i++)
        {
            const [ ax, az ] = samples[i]
            const [ bx, bz ] = samples[j]

            if(az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax)
                inside = !inside
        }

        return inside
    }
})

const straight = ([ ax, az ], [ bx, bz ]) =>
{
    const count = Math.ceil(Math.hypot(bx - ax, bz - az))
    return Array.from({ length: count + 1 }, (_, i) => [ mix(ax, bx, i / count), mix(az, bz, i / count) ])
}

/** Not quite round, like the height lines of a mountain */
const ring = (x, z, radius, wobble = 0) =>
{
    const count = Math.max(24, Math.round(radius * 5))

    return Array.from({ length: count }, (_, i) =>
    {
        const angle = i / count * Math.PI * 2
        const far = radius * (1 + wobble * (Math.sin(angle * 3 + radius * 0.06) * 0.6 + Math.sin(angle * 5 - radius * 0.04) * 0.4))
        return [ x + Math.cos(angle) * far, z + Math.sin(angle) * far ]
    })
}

/** Direction to the right of the way at a sample */
const sideways = ({ samples, closed }, index) =>
{
    const last = samples.length - 1
    const before = samples[index > 0 ? index - 1 : closed ? last : 0]
    const after = samples[index < last ? index + 1 : closed ? 0 : last]
    const length = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1

    return [ - (after[1] - before[1]) / length, (after[0] - before[0]) / length ]
}

/** Both sides of a strip, with a round end where it is open */
const outline = (shape) =>
{
    const side = (sign) => shape.samples.map((sample, index) =>
    {
        const [ x, z ] = sideways(shape, index)
        const wide = shape.wide(sample) * sign
        return [ sample[0] + x * wide, sample[1] + z * wide ]
    })

    if(shape.closed)
        return [ { points: side(1), closed: true }, { points: side(- 1), closed: true } ]

    const cap = (index, sign) =>
    {
        const sample = shape.samples[index]
        const [ x, z ] = sideways(shape, index)
        const wide = shape.wide(sample)

        return Array.from({ length: 9 }, (_, i) =>
        {
            const angle = (i + 1) / 10 * Math.PI
            const across = Math.cos(angle) * wide * sign
            const ahead = Math.sin(angle) * wide * sign
            return [ sample[0] + x * across + z * ahead, sample[1] + z * across - x * ahead ]
        })
    }

    return [ { points: [ ...side(1), ...cap(shape.samples.length - 1, 1), ...side(- 1).reverse(), ...cap(0, - 1) ], closed: true } ]
}

/** Everything that gets drawn: { points, closed, ink, from, to, keep }, the pen draws it between `from` and `to` */
function setLines()
{
    const mainland = area(coast.mainland)
    const palm = [
        strip(straight(...coast.trunk), PALM.trunkHalf),
        ...coast.fronds.map(samples => strip(samples, PALM.frondHalf)),
        strip(coast.crescent, PALM.crescentHalf),
    ]
    const land = [ mainland, ...palm ]
    const river = strip(coast.river, true)
    const ways = roads.map(road => strip(road.samples, road.half, road.closed))
    const lines = []

    // The coast, where no other piece of land lies
    lines.push({ points: coast.mainland, closed: true, ink: 'coast', from: 0, to: 0.55, keep: (x, z) => !river.has(x, z) && !palm.some(piece => piece.has(x, z)) })
    palm.forEach((piece, index) =>
    {
        for(const line of outline(piece))
            lines.push({ ...line, ink: 'coast', from: 0.1 + index * 0.04, to: 0.4 + index * 0.04, keep: (x, z) => !land.some(other => other !== piece && other.has(x, z)) })
    })

    // Water
    for(const line of outline(river))
        lines.push({ ...line, ink: 'water', from: 0.25, to: 0.6, keep: (x, z) => mainland.has(x, z) })
    lines.push({ points: coast.lake, closed: true, ink: 'water', from: 0.4, to: 0.6 })
    lines.push({ points: ring(...FALL.pool), closed: true, ink: 'water', from: 0.6, to: 0.66 })

    // Roads melt into each other where they meet
    ways.forEach((way, index) =>
    {
        const from = 0.15 + (index % 7) * 0.05

        for(const line of outline(way))
            lines.push({ ...line, ink: 'road', from, to: from + 0.45, keep: (x, z) => !ways.some(other => other !== way && other.has(x, z)) })
    })

    // Mountains, the wall of the old town and squares
    for(let radius = 5; radius < 24; radius += 4.5)
        lines.push({ points: ring(MOUNTAIN.x, MOUNTAIN.z, radius, 0.12), closed: true, ink: 'height', from: 0.9 - radius * 0.015, to: 1 - radius * 0.008, keep: (x, z) => !ways.some(way => way.has(x, z)) })

    lines.push({ points: ring(MEDINA.x, MEDINA.z, MEDINA.radius), closed: true, ink: 'coast', from: 0.5, to: 0.75, keep: (x, z) => !ways.some(way => way.has(x, z)) })

    for(const { x, z, radius } of Object.values(PADS))
        lines.push({ points: ring(x, z, radius), closed: true, ink: 'road', from: 0.75, to: 0.95, keep: (_x, _z) => !ways.some(way => way.has(_x, _z)) })

    return { lines, palm }
}

/** `stroke`: when the pen gets there, side of the line (- 1 to 1) and its ink */
export function buildChart()
{
    const { lines, palm } = setLines()
    const position = []
    const stroke = []
    const index = []

    for(const { points, closed, ink, from, to, keep } of lines)
    {
        const count = closed ? points.length : points.length - 1
        const wide = WIDTHS[ink]
        let previous = - 1

        for(let i = 0; i <= count; i++)
        {
            const [ x, z ] = points[i % points.length]
            const [ right, down ] = sideways({ samples: points, closed }, i % points.length)
            const base = position.length / 2

            for(const side of [ - 1, 1 ])
            {
                position.push(x + right * wide * side, z + down * wide * side)
                stroke.push(mix(from, to, i / count), side, INKS[ink])
            }

            const kept = !keep || keep(x, z)
            if(kept && previous >= 0)
                index.push(previous, previous + 1, base, base, previous + 1, base + 1)
            previous = kept ? base : - 1
        }
    }

    return {
        position: new Float32Array(position),
        stroke: new Float32Array(stroke),
        index: new Uint32Array(index),
        mainland: coast.mainland,
        palm: palm.flatMap(piece => outline(piece)).map(line => line.points),
    }
}
