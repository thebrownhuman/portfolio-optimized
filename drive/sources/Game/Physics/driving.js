import { clamp, lerp, remapClamp } from '../utilities/maths.js'

/**
 * How many times a second the physics is worked out at least. Slower screens get several steps in one
 * frame, so the car drives the same on every machine.
 */
export const RATE = 60

/** One step at that rate, in game time. The engine forces of the cars are written for it */
export const ENGINE_STEP = 1 / 30

/** Number of physics steps for a frame of so many seconds. A frame that is a little late is still one */
export function getStepsCount(delta)
{
    return Math.max(1, Math.ceil(delta * RATE - 0.25))
}

/**
 * How much of the engine is left while the front wheels are off the ground. `lift` is the sine of the
 * angle between car and ground: a small wheelie is fun, a tall one has no steering.
 */
export function getWheelieGrip(lift)
{
    return remapClamp(lift, 0.08, 0.34, 1, 0)
}

export const ASSIST = {
    speeds: [ 8, 26 ],  // The tyres do it alone below the first one
    tyres: 9,           // What they can pull sideways, about the gravity
    wheelbase: 2,
    easing: 25,         // How fast the nose comes around
    follow: 10,         // How fast the path goes where the nose points
}

/**
 * Help for the front wheels at speed. Real tyres would need half the island for a turn there, so the
 * nose is led to the turn the player asks for and the path goes after it.
 * Returns the turning speeds of the car and of its path, the second one is added to what the tyres do.
 */
export function getTurn({ steering, steer, speed, slipAngle, yaw }, turn)
{
    const side = Math.sign(steering)
    const amount = remapClamp(speed, ASSIST.speeds[0], ASSIST.speeds[1], 0, 1) * Math.min(1, Math.abs(steering))

    if(amount === 0)
        return { yaw, path: 0, easing: 0 }

    const pull = lerp(ASSIST.tyres, turn, amount)
    const wanted = Math.min(speed * Math.tan(Math.abs(steer)) / ASSIST.wheelbase, pull / speed)

    return {
        yaw: side * Math.max(wanted, yaw * side),
        path: clamp(slipAngle * side, 0, 0.5) * side * ASSIST.follow * amount,
        easing: ASSIST.easing * amount,
    }
}
