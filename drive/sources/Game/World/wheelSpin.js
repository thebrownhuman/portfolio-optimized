export const SPIN = {
    exact: 0.28, // Radians from one picture to the next. Up to here a wheel turns as far as the car has rolled.
    most: 0.42,  // More than this, and spokes seem to stand still or to turn backwards
}

/**
 * How far a wheel turns in one picture, in radians: it rolls with the road, as fast as the car goes.
 * Only what is too fast for an eye to follow is held back
 */
export function getSpinStep(speed, radius, delta, { exact, most } = SPIN)
{
    const step = Math.abs(speed) / radius * delta
    const seen = step <= exact ? step : exact + (most - exact) * Math.tanh((step - exact) / (most - exact))

    return Math.sign(speed) * seen
}
