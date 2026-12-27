import { clamp } from './maths.js'

/**
 * What a tyre throws up behind it, each from 0 to 1.
 *
 * @param {number} paved Share of hard ground under it
 * @param {number} depth Metres of water it stands in
 * @param {number} speed Of the car, in metres per second of game time
 * @param {number} slip How much it slides
 * @param {number} spin How much it spins, when the car starts
 * @param {number} wet Of the ground, no dust from wet earth
 */
export function getThrown({ paved = 1, depth = 0, speed = 0, slip = 0, spin = 0, wet = 0 })
{
    const pace = clamp((speed - 1) / 10, 0, 1)

    if(depth > 0.03)
        return { dust: 0, clods: 0, water: clamp((speed - 0.8) / 11, 0, 1) }

    const work = Math.max(slip, spin)
    const loose = 1 - paved

    return {
        dust: loose * Math.max(pace * 0.75, work) * (1 - wet * 0.85),
        clods: loose * clamp(Math.max(pace - 0.25, work) * (0.7 + wet * 0.5), 0, 1),
        water: wet > 0.4 ? paved * pace * (wet - 0.4) * 0.6 : 0, // Spray from a wet road
    }
}
