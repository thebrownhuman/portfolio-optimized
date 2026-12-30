import { lerp, remapClamp } from '../utilities/maths.js'

// Speeds of the tread, in metres per second of game time (see Ticker.scale)
export const SPIN = {
    start: 15,       // With the throttle down on a car that stands
    boosted: 30,     // The same with the boost
    slide: 1.35,     // The back wheels go that much faster than the road in a drift
    air: 1.2,        // Nothing holds them there
    easing: 14,      // Power comes at once,
    fall: 7,         // and what turns goes on for a bit

    // More than this from one picture to the next, and spokes seem to stand still or to turn backwards
    maxStep: 0.42,
}

/**
 * How fast the tread of a wheel moves. It rolls with the road, and spins when the engine wants more than that
 */
export function getTreadSpeed({ forwardSpeed, accelerating, boosting, topSpeed, drift, inContact, isBack, locked }, settings = SPIN)
{
    if(locked)
        return 0

    const direction = Math.sign(accelerating) || 1
    const rolling = forwardSpeed * lerp(1, isBack ? settings.slide : 1, drift)

    if(accelerating === 0)
        return rolling

    // Goes over into rolling as the car catches up
    const wanted = lerp(settings.start, settings.boosted, boosting) * Math.abs(accelerating) * (inContact ? 1 : settings.air)
    const caughtUp = remapClamp(forwardSpeed * direction, 0, Math.min(wanted, topSpeed), 0, 1)
    const spinning = wanted * (inContact ? 1 - caughtUp ** 2 : 1)

    return direction * Math.max(rolling * direction, spinning)
}

/** How far a wheel turns in one picture, in radians: as it really does, up to what an eye can follow */
export function getSpinStep(treadSpeed, radius, delta, settings = SPIN)
{
    const step = Math.abs(treadSpeed) / radius * delta
    return Math.sign(treadSpeed) * settings.maxStep * Math.tanh(step / settings.maxStep)
}
