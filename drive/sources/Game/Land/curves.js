/**
 * Small maths kit of the land: smooth curves, distances and noises.
 * No three.js in here, so it runs in the worker, in the game and in the tests.
 */

export const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

export const mix = (a, b, ratio) => a + (b - a) * ratio

/** Works in both directions: smoothstep(5, 2, x) goes down from 2 to 5 */
export const smoothstep = (from, to, value) =>
{
    const ratio = clamp((value - from) / (to - from), 0, 1)
    return ratio * ratio * (3 - 2 * ratio)
}

/**
 * Points for a closed curve of straights and round bends, close enough to each other to keep the straights straight.
 * Every corner is [ x, z, radius ]
 */
export function roundCorners(corners, gap = 6)
{
    const unit = (x, z) => [ x / Math.hypot(x, z), z / Math.hypot(x, z) ]
    const points = []

    corners.forEach(([ x, z, radius ], i) =>
    {
        const [ before, after ] = [ corners[(i + corners.length - 1) % corners.length], corners[(i + 1) % corners.length] ]
        const [ back, ahead ] = [ unit(before[0] - x, before[1] - z), unit(after[0] - x, after[1] - z) ]
        const half = Math.acos(back[0] * ahead[0] + back[1] * ahead[1]) / 2
        const inwards = unit(back[0] + ahead[0], back[1] + ahead[1])
        const middle = [ 0, 1 ].map(axis => corners[i][axis] + inwards[axis] * radius / Math.sin(half))
        const [ from, to ] = [ back, ahead ].map(way =>
            Math.atan2(z + way[1] * radius / Math.tan(half) - middle[1], x + way[0] * radius / Math.tan(half) - middle[0]))
        const turn = Math.atan2(Math.sin(to - from), Math.cos(to - from))
        const count = Math.max(1, Math.ceil(Math.abs(turn) * radius / gap))

        for(let k = 0; k <= count; k++)
            points.push([ middle[0] + Math.cos(from + turn * k / count) * radius, middle[1] + Math.sin(from + turn * k / count) * radius ])
    })

    // The straights between the bends
    return points.flatMap((point, i) =>
    {
        const next = points[(i + 1) % points.length]
        const length = Math.hypot(next[0] - point[0], next[1] - point[1])
        if(length < gap / 3)
            return []

        const count = Math.round(length / gap) || 1
        return Array.from({ length: count }, (_, k) => [ 0, 1 ].map(axis => point[axis] + (next[axis] - point[axis]) * k / count))
    })
}

/**
 * Centripetal-like Catmull-Rom through the points, sampled every `step` meters or so.
 * Points are [ x, z, ...more ], everything gets interpolated.
 */
export function sampleCurve(points, closed = false, step = 1)
{
    const count = points.length
    const segments = closed ? count : count - 1
    const at = (index) => closed ? points[(index + count) % count] : points[clamp(index, 0, count - 1)]
    const samples = []

    for(let segment = 0; segment < segments; segment++)
    {
        const [ a, b, c, d ] = [ at(segment - 1), at(segment), at(segment + 1), at(segment + 2) ]
        const steps = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) * 1.08 / step))

        for(let i = 0; i < steps; i++)
        {
            const t = i / steps
            const t2 = t * t
            const t3 = t2 * t

            samples.push(b.map((_, axis) => 0.5 * (
                2 * b[axis] +
                (c[axis] - a[axis]) * t +
                (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * t2 +
                (3 * b[axis] - 3 * c[axis] + d[axis] - a[axis]) * t3
            )))
        }
    }

    if(!closed)
        samples.push([ ...points[count - 1] ])

    return samples
}

/** Lengths walked along the samples, one per sample, plus the total */
export function measure(samples, closed = false)
{
    const lengths = [ 0 ]

    for(let i = 1; i < samples.length; i++)
        lengths.push(lengths[i - 1] + Math.hypot(samples[i][0] - samples[i - 1][0], samples[i][1] - samples[i - 1][1]))

    const last = samples[samples.length - 1]
    const total = lengths[lengths.length - 1] + (closed ? Math.hypot(samples[0][0] - last[0], samples[0][1] - last[1]) : 0)

    return { lengths, total }
}

/** Closest point of the segment a-b: writes the squared distance and the position along it (0 to 1) */
export function toSegment(x, z, a, b, out)
{
    const abX = b[0] - a[0]
    const abZ = b[1] - a[1]
    const lengthSquared = abX * abX + abZ * abZ
    const ratio = lengthSquared === 0 ? 0 : clamp(((x - a[0]) * abX + (z - a[1]) * abZ) / lengthSquared, 0, 1)
    const deltaX = x - a[0] - abX * ratio
    const deltaZ = z - a[1] - abZ * ratio

    out.squared = deltaX * deltaX + deltaZ * deltaZ
    out.ratio = ratio

    return out
}

/** Closest place on a sampled curve: { distance, index, ratio, x, z, angle } */
export function closest(x, z, samples, closed = false)
{
    const out = { squared: 0, ratio: 0 }
    const best = { distance: Infinity, index: 0, ratio: 0 }
    const segments = closed ? samples.length : samples.length - 1

    for(let i = 0; i < segments; i++)
    {
        toSegment(x, z, samples[i], samples[(i + 1) % samples.length], out)

        if(out.squared < best.distance)
        {
            best.distance = out.squared
            best.index = i
            best.ratio = out.ratio
        }
    }

    const a = samples[best.index]
    const b = samples[(best.index + 1) % samples.length]
    best.distance = Math.sqrt(best.distance)
    best.x = mix(a[0], b[0], best.ratio)
    best.z = mix(a[1], b[1], best.ratio)
    best.angle = Math.atan2(b[0] - a[0], b[1] - a[1])

    return best
}

/** Is the point inside the closed outline */
export function isInside(x, z, samples)
{
    let inside = false

    for(let i = 0, j = samples.length - 1; i < samples.length; j = i++)
    {
        const a = samples[i]
        const b = samples[j]

        if((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0])
            inside = !inside
    }

    return inside
}

/** Repeatable random numbers */
export function randomizer(seed)
{
    let state = seed >>> 0

    return () =>
    {
        state = (state + 0x6D2B79F5) >>> 0
        let value = Math.imul(state ^ (state >>> 15), 1 | state)
        value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296
    }
}

const hash = (x, z) =>
{
    let value = Math.imul(x, 374761393) + Math.imul(z, 668265263)
    value = Math.imul(value ^ (value >>> 13), 1274126177)
    return ((value ^ (value >>> 16)) >>> 0) / 4294967296
}

/** Smooth value noise, 0 to 1 */
export function noise(x, z)
{
    const floorX = Math.floor(x)
    const floorZ = Math.floor(z)
    const fractX = x - floorX
    const fractZ = z - floorZ
    const easeX = fractX * fractX * fractX * (fractX * (fractX * 6 - 15) + 10)
    const easeZ = fractZ * fractZ * fractZ * (fractZ * (fractZ * 6 - 15) + 10)

    return mix(
        mix(hash(floorX, floorZ), hash(floorX + 1, floorZ), easeX),
        mix(hash(floorX, floorZ + 1), hash(floorX + 1, floorZ + 1), easeX),
        easeZ
    )
}

/** Noise with details, 0 to 1 */
export function fbm(x, z, octaves = 4)
{
    let sum = 0
    let amplitude = 0.5
    let total = 0

    for(let i = 0; i < octaves; i++)
    {
        sum += noise(x, z) * amplitude
        total += amplitude
        amplitude *= 0.5

        // Turn a bit each time, so the grid never shows
        const turnedX = x * 1.62 - z * 1.18 + 17.3
        z = x * 1.18 + z * 1.62 + 9.1
        x = turnedX
    }

    return sum / total
}

/** Noise with sharp crests like a mountain, 0 to 1 */
export function ridges(x, z, octaves = 4)
{
    let sum = 0
    let amplitude = 0.5
    let total = 0
    let previous = 1

    for(let i = 0; i < octaves; i++)
    {
        const crest = 1 - Math.abs(noise(x, z) * 2 - 1)
        const value = crest * crest * previous
        sum += value * amplitude
        total += amplitude
        amplitude *= 0.5
        previous = clamp(value * 1.6, 0, 1)

        const turnedX = x * 1.62 - z * 1.18 + 31.7
        z = x * 1.18 + z * 1.62 + 5.3
        x = turnedX
    }

    return sum / total
}
