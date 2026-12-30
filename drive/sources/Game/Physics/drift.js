import { clamp, lerp, remapClamp } from '../utilities/maths.js'

// Speeds and rates are in game time, which runs faster than real time (see Ticker.scale)
export const DRIFT = {
    minSpeed: 1.2,    // Below that, the car just turns
    engage: 12,       // How fast the grip goes away
    release: 3,       // How fast it comes back
    friction: 0.2,    // Friction slip of the wheels while drifting

    // Against the side of the slide, without steering, into it
    turnRates: [ 0.12, 0.55, 1.05 ],  // How fast the path curves
    slipAngles: [ 0.14, 0.27, 0.42 ], // How far the nose points into the turn
    keeps: [ 0.92, 0.86, 0.78 ],      // How much of its speed the car takes through the slide, at full throttle

    drive: 8,         // Speed that the throttle can add, up to there
    scrub: 7,         // Speed that sliding can eat

    slowSpeed: 7,     // Below that the circles get smaller, down to donuts
    slowTurnRate: 1.7,
    slipEasing: 3.5,  // How fast the nose gets to its angle
    catchRate: 3,     // How fast the car goes where the nose points once the button is released
    flipTime: 0.45,   // Steering that long against the slide swings the car to the other side
    maxYawRate: 2.4,
    maxSteer: 0.42,   // Counter steering of the front wheels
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
 * Tyres that slide only ever cost speed. The throttle holds what is left of the speed at the entry,
 * and a slow car may gain as much as it needs for donuts, if its engine takes it there without a slide.
 */
export function getDriftMotion({ side, steering, accelerating, slipAngle, speed, entrySpeed = speed, topSpeed = 0 }, settings = DRIFT)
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
    const target = Math.max(entrySpeed, Math.min(settings.slowSpeed, topSpeed)) * pick(settings.keeps)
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
