import { clamp, lerp, remapClamp } from '../utilities/maths.js'

// Speeds and rates are in game time, which runs faster than real time (see Ticker.scale)
export const DRIFT = {
    minSpeed: 1.2,    // Below that, the car just turns
    engage: 12,       // How fast the grip goes away
    release: 3,       // How fast it comes back
    friction: 0.2,    // Friction slip of the wheels while drifting

    // Against the side of the slide, without steering, into it
    turnRates: [ 0.12, 0.55, 1.05 ],  // How fast the path curves
    slipAngles: [ 0.35, 0.62, 0.95 ], // How far the nose points into the turn
    speeds: [ 19, 15, 11.5 ],         // Where the throttle keeps the speed, whatever it was before

    boost: 1.3,       // Times these speeds while boosting
    drive: 14,        // Speed that the throttle can add
    scrub: 8,         // Speed that sliding can eat

    slowSpeed: 7,     // Below that the circles get smaller, down to donuts
    slowTurnRate: 1.7,
    slipEasing: 5,    // How fast the nose gets to its angle
    catchRate: 3,     // How fast the car goes where the nose points once the button is released
    flipTime: 0.45,   // Steering that long against the slide swings the car to the other side
    maxYawRate: 3.2,
    maxSteer: 0.65,   // Counter steering of the front wheels
}

/**
 * Angle on the ground from where the car goes to where it points.
 * Positive when the nose is on the left of the movement.
 */
export function getSlipAngle(forward, velocity)
{
    return Math.atan2(
        velocity.z * forward.x - velocity.x * forward.z,
        velocity.x * forward.x + velocity.z * forward.z
    )
}

/**
 * Side of the slide: 1 for left, -1 for right, 0 without one.
 * It is taken at the entry and stays as long as the button is held, so the player can let go of
 * the steering, or use it to make the slide tighter and wider.
 */
export function getDriftSide({ side, against }, { steering, holding, slipAngle }, delta, settings = DRIFT)
{
    if(!holding)
        return { side: 0, against: 0 }

    if(side === 0)
    {
        if(Math.abs(steering) > 0.1)
            return { side: Math.sign(steering), against: 0 }

        return { side: Math.abs(slipAngle) > 0.15 ? Math.sign(slipAngle) : 0, against: 0 }
    }

    against = steering * side < - 0.5 ? against + delta : 0

    if(against >= settings.flipTime)
        return { side: - side, against: 0 }

    return { side, against }
}

/**
 * Turning speeds of the path and of the car itself, and how much speed the car gains or loses.
 * The nose is led to an angle that depends on the steering, so holding the keys makes a long
 * slide and never a spin.
 */
export function getDriftMotion({ side, steering, accelerating, boosting = 0, slipAngle, speed }, settings = DRIFT)
{
    // Out of the slide: the nose is free and the car goes after it
    if(side === 0)
    {
        const yaw = steering * settings.turnRates[1]
        return { path: slipAngle * settings.catchRate, yaw, gain: 0 }
    }

    const into = clamp(steering * side, - 1, 1)
    const pick = ([ wide, medium, tight ]) => into < 0 ? lerp(medium, wide, - into) : lerp(medium, tight, into)

    const slow = remapClamp(speed, settings.minSpeed, settings.slowSpeed, 1, 0)
    const path = side * lerp(pick(settings.turnRates), settings.slowTurnRate, slow * (into + 1) * 0.5)
    const yaw = path + (side * pick(settings.slipAngles) - slipAngle) * settings.slipEasing
    const target = pick(settings.speeds) * lerp(1, settings.boost, boosting)
    const gain = accelerating > 0 ? clamp((target - speed) * 2, - settings.scrub, settings.drive * accelerating) : 0

    return { path, yaw: clamp(yaw, - settings.maxYawRate, settings.maxYawRate), gain }
}

/**
 * Front wheels go from what the player asks to where the car really goes
 */
export function getDriftSteer(steer, slipAngle, strength, settings = DRIFT)
{
    return lerp(steer, clamp(- slipAngle, - settings.maxSteer, settings.maxSteer), strength)
}
