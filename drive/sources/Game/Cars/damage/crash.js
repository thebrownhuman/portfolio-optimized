import { clamp } from '../../utilities/maths.js'

export const CRASH = {
    softest: 2.2, // Metres per second the car loses at once. Below that nothing happens to it
    hardest: 13,
    scratching: 2.5, // Slower than this nothing leaves a scratch
    toast: 0.45, // How broken it has to be before the game says what to do about it
    smoke: 0.4,
}

/** From 0 to 1, how bad it is to lose so much speed in one moment */
export const getStrength = (jolt) => clamp((jolt - CRASH.softest) / (CRASH.hardest - CRASH.softest), 0, 1)

export const getDent = (strength) => ({ depth: 0.06 + strength * 0.24, radius: 0.5 + strength * 0.8 })

/** Wheels and springs take what comes from below, as after a jump */
export const isLanding = (push) => push[1] > Math.hypot(push[0], push[2]) * 1.2

/** How much a part next to a crash comes loose. It falls off at 1 */
export function getPull(strength, distance)
{
    const reach = 0.25 + strength * 0.6
    return distance < reach ? (0.25 + strength * 1.5) * (1 - distance / reach * 0.6) : 0
}

/** From a place to a box, 0 inside of it */
export const getBoxDistance = (point, box) => Math.hypot(...point.map((value, axis) => Math.max(box[axis] - value, 0, value - box[axis + 3])))
