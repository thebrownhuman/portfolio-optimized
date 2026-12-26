import { clamp, lerp } from '../utilities/maths.js'

// Speeds and rates are in game time, which runs faster than real time (see Ticker.scale)
export const DRIFT = {
    minSpeed: 3,      // Below that, the car just turns
    engage: 9,        // How fast the grip goes away
    release: 3,       // How fast it comes back
    friction: 0.2,    // Friction slip of the wheels while drifting
    push: 0.12,       // Sliding eats speed, the throttle gives it back
    turnRate: 0.9,    // How fast the path curves with full steering
    slipAngle: 0.7,   // How far the nose points into the turn with full steering
    slipEasing: 5,    // How fast the nose gets there
    maxYawRate: 3,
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
 * Turning speeds of the path and of the car itself, and how much the speed along the path grows.
 * The nose is led to an angle that depends on the steering, so holding the keys makes a long
 * slide and never a spin.
 */
export function getDriftMotion(steering, accelerating, slipAngle, settings = DRIFT)
{
    const path = steering * settings.turnRate
    const yaw = path + (steering * settings.slipAngle - slipAngle) * settings.slipEasing

    const push = settings.push * Math.max(0, accelerating) * Math.min(1, Math.abs(slipAngle) / settings.slipAngle)

    return { path, yaw: clamp(yaw, - settings.maxYawRate, settings.maxYawRate), push }
}

/**
 * Front wheels go from what the player asks to where the car really goes
 */
export function getDriftSteer(steer, slipAngle, strength, settings = DRIFT)
{
    return lerp(steer, clamp(- slipAngle, - settings.maxSteer, settings.maxSteer), strength)
}
