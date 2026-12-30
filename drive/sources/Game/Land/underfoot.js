import { lerp, smoothstep } from '../utilities/maths.js'
import { groundAt, heightAt, slopeAt } from './build.js'
import { MOUNTAIN, SIZE, WATER_LEVEL } from './layout.js'

/**
 * What a wheel stands on, each from 0 to 1. The same sums as in ground.js and Nature.js, without what is too fine
 * for a tyre: what looks like sand, snow or a puddle is one to drive through, too.
 */

export const SNOW_LINE = 6.2 // Above it the snow never melts

/** A road, a bridge, a ramp */
export const HARD = { hard: 1, track: 0, rock: 0, grass: 0, sand: 0, snow: 0, pool: 0 }

const BLUR = 8 // Puddles are read from a copy of the clouds that is so many times smaller

/** 0 at `from`, 1 at `to`, whichever is higher */
const ramp = (from, to, value) => from < to ? smoothstep(value, from, to) : 1 - smoothstep(value, to, from)

/** One channel of a picture that repeats, between its pixels */
function read(picture, size, u, v, channel)
{
    const x = u * size - 0.5
    const y = v * size - 0.5
    const [ column, row ] = [ Math.floor(x), Math.floor(y) ]
    const at = (i, j) => picture[((((row + j) % size + size) % size) * size + ((column + i) % size + size) % size) * 4 + channel] / 255

    return lerp(lerp(at(0, 0), at(1, 0), x - column), lerp(at(0, 1), at(1, 1), x - column), y - row)
}

export class Underfoot
{
    constructor({ heights, surface, ways, clouds })
    {
        this.maps = { surface, ways }
        this.heights = heights
        this.clouds = clouds
        this.size = Math.sqrt(clouds.length / 4)
        this.setBlurred()
    }

    setBlurred()
    {
        const size = this.size / BLUR
        this.blurred = new Float32Array(size * size * 4)

        for(let row = 0; row < this.size; row++)
            for(let column = 0; column < this.size; column++)
                for(let channel = 0; channel < 4; channel++)
                    this.blurred[(Math.floor(row / BLUR) * size + Math.floor(column / BLUR)) * 4 + channel] += this.clouds[(row * this.size + column) * 4 + channel] / BLUR ** 2
    }

    cloud(x, z, channel)
    {
        return read(this.clouds, this.size, x, z, channel)
    }

    blur(x, z, channel)
    {
        return read(this.blurred, this.size / BLUR, x, z, channel)
    }

    /**
     * @param {number} cover How much of the lowland is white
     * @param {number} wetness Of the ground
     */
    at(x, z, { cover = 0, wetness = 0 } = {})
    {
        const height = heightAt(this.heights, x, z)
        const [ slopeX, slopeZ ] = slopeAt(this.heights, x, z)
        const steep = 1 - 1 / Math.hypot(slopeX, 1, slopeZ)

        const { hard, track, green } = groundAt(this.maps, x, z)
        const open = (1 - hard) * (1 - track)
        const wide = this.cloud(x * 0.019, z * 0.019, 0)
        const small = this.cloud(x * 0.093, z * 0.093, 0)

        // Later ones lie on top
        const desert = ramp(34, 66, x + (wide - 0.5) * 30) * ramp(- 70, - 46, z)
        const beach = ramp(1.15, 0.5, height - WATER_LEVEL + (small - 0.5) * 0.7)
        const mountain = ramp(2.6, 5.2, height + (this.cloud(x * 0.019, z * 0.019, 1) - 0.5) * 3)
        const rock = Math.max(ramp(0.07, 0.17, steep) * (1 - desert * 0.75), mountain * 0.8) * open
        const grass = ramp(0.12, 0.55, green) * open
        const sand = Math.max(desert, beach, ramp(0.5, 0.72, wide)) * (1 - rock) * (1 - grass) * open

        return {
            hard,
            track,
            rock: rock * (1 - grass),
            grass,
            sand,
            snow: this.getSnow(x, z, height, cover) * ramp(0.42, 0.24, steep) * (1 - Math.max(hard, track) * 0.6),
            pool: this.getPool(x, z, wetness, { hard, sand, grass }) * ramp(0.02, 0.008, steep) * ramp(0.1, 0.3, height - WATER_LEVEL),
        }
    }

    /** As in Nature.snowNode */
    getSnow(x, z, height, cover)
    {
        const toMountain = Math.hypot(x - MOUNTAIN.x, z - MOUNTAIN.z)
        const isHigh = height > SNOW_LINE - 3 && toMountain < MOUNTAIN.radius + 14
        if(cover === 0 && !isHigh)
            return 0

        const patchy = this.cloud(x * 0.043, z * 0.043, 0) * 0.74 + this.cloud(x * 0.27 + 0.2, z * 0.27 + 0.2, 1) * 0.26
        const always = isHigh ? ramp(SNOW_LINE - 1.4, SNOW_LINE + 1.6, height + (patchy - 0.5) * 3) * ramp(MOUNTAIN.radius + 14, MOUNTAIN.radius + 4, toMountain) : 0
        const edge = lerp(1.02, 0.02, Math.max(cover, always))

        return ramp(edge, edge + 0.16, patchy)
    }

    /** The hollows that rain fills */
    getPool(x, z, wetness, { hard, sand, grass })
    {
        if(wetness < 0.01)
            return 0

        const hollow = this.blur(x * 0.036, z * 0.052, 0) * 0.7 + this.blur(x * 0.11 + 0.4, z * 0.11 + 0.4, 1) * 0.3
            + hard * 0.03 - sand * 0.2 - grass * 0.3
        const brim = 0.66 - wetness * 0.085

        return ramp(brim, brim + 0.01, hollow) * wetness
    }
}
