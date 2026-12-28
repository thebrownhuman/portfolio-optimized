import { clamp, randomizer } from './curves.js'

/**
 * Two square pictures that repeat without a seam. Every rough, cracked or patchy thing in the
 * shaders is made out of them, so nothing has to be downloaded.
 */

const mask = 255

/** Smooth noise between 0 and 1 on a lattice that repeats every `period` cells (a power of two, 256 at most) */
class Lattice
{
    constructor(seed)
    {
        const random = randomizer(seed)
        this.order = Uint8Array.from({ length: 256 }, (_, index) => index)
        this.values = Float32Array.from({ length: 256 }, () => random())

        for(let i = mask; i > 0; i--)
        {
            const j = Math.floor(random() * (i + 1));
            [ this.order[i], this.order[j] ] = [ this.order[j], this.order[i] ]
        }
    }

    hash(x, y, period)
    {
        return this.order[(this.order[x & (period - 1)] + (y & (period - 1))) & mask]
    }

    value(x, y, period)
    {
        const cellX = Math.floor(x)
        const cellY = Math.floor(y)
        let u = x - cellX
        let v = y - cellY
        u = u * u * (3 - 2 * u)
        v = v * v * (3 - 2 * v)

        const a = this.values[this.hash(cellX, cellY, period)]
        const b = this.values[this.hash(cellX + 1, cellY, period)]
        const c = this.values[this.hash(cellX, cellY + 1, period)]
        const d = this.values[this.hash(cellX + 1, cellY + 1, period)]

        return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v
    }

    /** Layers, each finer and weaker than the last. Folded layers have sharp creases, like smoke and rock */
    layers(x, y, octaves, period, folded = false)
    {
        let sum = 0
        let total = 0
        let weight = 1

        for(let octave = 0; octave < octaves; octave++)
        {
            const scale = 2 ** octave
            const value = this.value(x * scale, y * scale, Math.min(256, period * scale))
            sum += (folded ? Math.abs(value * 2 - 1) : value) * weight
            total += weight
            weight *= 0.5
        }

        return sum / total
    }

    /** Calls back with three random numbers for each of the nine cells around a place */
    eachCell(x, y, period, callback)
    {
        const cellX = Math.floor(x)
        const cellY = Math.floor(y)

        for(let j = -1; j <= 1; j++)
        {
            for(let i = -1; i <= 1; i++)
            {
                const hash = this.hash(cellX + i, cellY + j, period)
                callback(cellX + i - x, cellY + j - y, this.values[hash], this.values[(hash * 7 + 13) & mask], this.values[(hash * 11 + 101) & mask])
            }
        }
    }

    /** Distance to the closest random point */
    cell(x, y, period)
    {
        let best = 9
        this.eachCell(x, y, period, (offsetX, offsetY, a, b) => { best = Math.min(best, Math.sqrt((offsetX + a) ** 2 + (offsetY + b) ** 2)) })
        return Math.min(1, best)
    }

    /** Distance to the border between the two closest cells: cracks in mud, joints between stones */
    crack(x, y, period)
    {
        let first = 9
        let second = 9

        this.eachCell(x, y, period, (offsetX, offsetY, a, b) =>
        {
            const distance = Math.sqrt((offsetX + 0.1 + a * 0.8) ** 2 + (offsetY + 0.1 + b * 0.8) ** 2)

            if(distance < first)
            {
                second = first
                first = distance
            }
            else if(distance < second)
                second = distance
        })

        return Math.min(0.5, second - first)
    }

    /** Round stones of many sizes lying close together: 1 on top of a big one, 0 between them */
    pebble(x, y, period)
    {
        let top = 0

        this.eachCell(x, y, period, (offsetX, offsetY, a, b, c) =>
        {
            const radius = 0.26 + c * 0.34
            const dx = (offsetX + 0.2 + a * 0.6) / radius
            const dy = (offsetY + 0.2 + b * 0.6) / (radius * (0.72 + a * 0.28))
            top = Math.max(top, Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy)) * radius * 1.66)
        })

        return Math.min(1, top)
    }
}

/** Four numbers per pixel, each stretched to the full range so that thresholds in shaders mean something */
function paint(size, get)
{
    const values = new Float32Array(size * size * 4)

    for(let y = 0; y < size; y++)
    {
        for(let x = 0; x < size; x++)
            values.set(get(x / size, y / size), (y * size + x) * 4)
    }

    const pixels = new Uint8Array(values.length)

    for(let channel = 0; channel < 4; channel++)
    {
        let low = Infinity
        let high = - Infinity

        for(let i = channel; i < values.length; i += 4)
        {
            low = Math.min(low, values[i])
            high = Math.max(high, values[i])
        }

        for(let i = channel; i < values.length; i += 4)
            pixels[i] = clamp((values[i] - low) / (high - low), 0, 1) * 255
    }

    return pixels
}

/** Soft clouds, finer clouds, cells, grain */
export function cloudPicture(size = 256)
{
    const lattice = new Lattice(7)

    return paint(size, (u, v) => [
        lattice.layers(u * 8, v * 8, 5, 8),
        lattice.layers(u * 32 + 0.5, v * 32 + 0.5, 3, 32),
        lattice.cell(u * 16, v * 16, 16),
        lattice.value(u * 128, v * 128, 128),
    ])
}

/** Turbulence, clouds bent by clouds, distance to the next crack, pebbles */
export function rockPicture(size = 512)
{
    const lattice = new Lattice(31)

    return paint(size, (u, v) =>
    {
        const bendX = lattice.layers(u * 4 + 7.3, v * 4 + 1.7, 3, 4)
        const bendY = lattice.layers(u * 4 + 2.1, v * 4 + 5.9, 3, 4)

        return [
            lattice.layers(u * 8 + bendX * 0.6, v * 8 + bendY * 0.6, 5, 8, true),
            lattice.layers(u * 8 + bendX * 3.2, v * 8 + bendY * 3.2, 4, 8),
            lattice.crack(u * 16 + bendX * 1.1, v * 16 + bendY * 1.1, 16),
            lattice.pebble(u * 32, v * 32, 32),
        ]
    })
}
