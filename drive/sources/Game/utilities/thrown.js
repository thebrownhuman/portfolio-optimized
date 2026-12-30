import { clamp } from './maths.js'
import { HARD } from '../Land/underfoot.js'

/**
 * What a tyre throws up behind it, each from 0 to 1.
 *
 * @param {object} ground Under it, from Land/underfoot.js
 * @param {number} depth Metres of water it stands in
 * @param {number} speed Of the car, in metres per second of game time
 * @param {number} slip How much it slides
 * @param {number} spin How much it spins, when the car starts
 * @param {number} wet Of the ground, no dust from wet earth
 */
export function getThrown({ ground = HARD, depth = 0, speed = 0, slip = 0, spin = 0, wet = 0 })
{
    const pace = clamp((speed - 1) / 10, 0, 1)

    if(depth > 0.03)
        return { dust: 0, clods: 0, water: clamp((speed - 0.8) / 11, 0, 1) }

    const { hard, rock, grass, snow, pool } = ground
    const work = Math.max(slip, spin)
    const loose = Math.max(1 - hard, snow)
    const dry = 1 - wet * 0.85 * (1 - snow)
    const powdery = 1 - (rock * 0.7 + grass * 0.55) * (1 - snow) // Bare rock and roots hold the dust

    return {
        dust: loose * Math.max(pace * 0.75, work) * dry * powdery,
        clods: loose * clamp(Math.max(pace - 0.25, work) * (0.7 + wet * 0.5), 0, 1) * (1 - pool),
        water: Math.max(pool * pace, wet > 0.4 ? hard * pace * (wet - 0.4) * 0.6 : 0), // Out of puddles, and spray from a wet road
    }
}
