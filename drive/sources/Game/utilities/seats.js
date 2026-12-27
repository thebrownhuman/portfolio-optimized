import { clamp, remapClamp } from './maths.js'
import { wrapAngle } from './viewAngle.js'

/**
 * Where the player looks from: high above the island, from behind the car or from its bonnet
 */
export const SEATS = [ 'top', 'behind', 'bonnet' ]

export const parseSeat = (text) => SEATS.includes(text) ? text : SEATS[0]

export const getNextSeat = (seat) => SEATS[(SEATS.indexOf(seat) + 1) % SEATS.length]

/**
 * Angle around the car, the same as the theta of the camera, from which it is seen from behind.
 * In a drift it turns part of the way to where the car really goes, so the exit of the bend stays in sight.
 * On its side or on its nose a car has no such angle: the last one stays
 */
export function getHeading({ forward, velocity }, last)
{
    if(Math.hypot(forward.x, forward.z) < 0.3)
        return last

    const heading = Math.atan2(- forward.x, - forward.z)
    const speed = Math.hypot(velocity.x, velocity.z)

    if(speed < 4 || forward.x * velocity.x + forward.z * velocity.z < 0)
        return heading

    const slip = wrapAngle(Math.atan2(- velocity.x, - velocity.z) - heading)
    return wrapAngle(heading + slip * remapClamp(speed, 4, 12, 0, 0.45))
}

/** Moves an angle the short way round, by the same share in the same time at every frame rate */
export function followAngle(angle, wanted, rate, delta)
{
    return angle + wrapAngle(wanted - angle) * (1 - Math.exp(- rate * delta))
}

export function follow(value, wanted, rate, delta)
{
    return value + (wanted - value) * (1 - Math.exp(- rate * delta))
}

/** The faster, the wider the lens */
export function getLens(speed, { slow, fast })
{
    const ratio = clamp(speed / 55, 0, 1)
    return slow + (fast - slow) * ratio * (2 - ratio)
}
