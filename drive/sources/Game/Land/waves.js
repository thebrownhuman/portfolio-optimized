import { clamp, lerp, smoothstep } from '../utilities/maths.js'
import { SIZE } from './layout.js'

/**
 * Waves of the open water, the same ones for the eye, for cars and for everything that floats:
 * where they roll to, metres from one to the next and metres up and down
 */
export const WAVES = [
    { angle: 0.6, length: 17, height: 0.1 },
    { angle: 1.45, length: 10.5, height: 0.065 },
    { angle: - 0.4, length: 6.3, height: 0.036 },
].map(({ angle, length, height }) =>
{
    const steepness = Math.PI * 2 / length

    // Long waves are faster than short ones
    return { x: Math.cos(angle) * steepness, z: Math.sin(angle) * steepness, height, pace: Math.sqrt(9.81 * steepness) }
})

export const CURRENT = 1.6 // Metres per second of game time, where the river runs fastest

/** How high they are, from no wind to a storm */
export const getSwell = (wind) => lerp(0.65, 1.5, clamp(wind, 0, 1))

/** Metres to the shore between which the waves lie down */
export const CALM = [ 1, 9 ]

/** How much of the waves gets to a place. Close to the shore and in the river they lie down */
export const getReach = (toShore, river) => smoothstep(toShore, ...CALM) * (1 - river)

/** Height above still water, in metres. `seconds` are real ones */
export function getWave(x, z, seconds)
{
    let height = 0
    for(const wave of WAVES)
        height += Math.sin(x * wave.x + z * wave.z - seconds * wave.pace) * wave.height

    return height
}

/** How fast the surface goes up there, in metres per real second */
export function getWaveRise(x, z, seconds)
{
    let rise = 0
    for(const wave of WAVES)
        rise -= Math.cos(x * wave.x + z * wave.z - seconds * wave.pace) * wave.height * wave.pace

    return rise
}

/** What the water does at a place, read from the same picture the shader has: see buildFlow in build.js */
export function flowAt(flow, x, z)
{
    const count = Math.sqrt(flow.length / 4)
    const limit = (value) => clamp((value / SIZE + 0.5) * count, 0, count - 1)
    const [ u, v ] = [ limit(x), limit(z) ]
    const [ column, row ] = [ Math.min(Math.floor(u), count - 2), Math.min(Math.floor(v), count - 2) ]
    const [ right, down ] = [ u - column, v - row ]
    const at = (row * count + column) * 4

    const read = (channel) => lerp(
        lerp(flow[at + channel], flow[at + 4 + channel], right),
        lerp(flow[at + count * 4 + channel], flow[at + count * 4 + 4 + channel], right),
        down
    )

    const river = read(2) / 255

    return {
        x: (read(0) - 128) / 127 * river * CURRENT,
        z: (read(1) - 128) / 127 * river * CURRENT,
        reach: getReach(read(3) / 255 * 20, river),
    }
}
