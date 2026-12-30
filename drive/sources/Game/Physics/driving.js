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

/**
 * How much of its own weight a car needs along one of its axes to stay on a slope. `lift` is the sine of
 * the angle of that axis. Too steep and it slides.
 */
export function getSlopeHold(lift)
{
    return lift * remapClamp(Math.abs(lift), 0.4, 0.55, 1, 0)
}

/**
 * How much a car resists being turned over: heavy ones with their wheels far apart do it most. The numbers of
 * all cars are tuned to the first one, which has 1 on every axis. Around y there is `inertia` in cars.js.
 */
export function getInertia({ mass, wheels: { front, back, z } })
{
    const weight = mass / 2.5
    return { x: weight * (z / 0.75) ** 2, y: 1, z: weight * ((front - back) / 1.8) ** 2 }
}

/** From 0 to 1, how tight the wheels of a car are held that nobody drives */
export function getParkingBrake(accelerating, speed)
{
    return accelerating === 0 ? remapClamp(speed, 0.6, 2, 1, 0) : 0
}

export const ASSIST = {
    speeds: [ 8, 26 ],  // The tyres do it alone below the first one
    tyres: 9,           // What they can pull sideways, about the gravity
    wheelbase: 2,
    easing: 25,         // How fast the nose comes around
    follow: 10,         // How fast the path goes where the nose points
    slide: [ 0.2, 0.4 ], // The nose stays between these angles from the path, further needs the drift button
    straighten: [ 4, 12 ], // Without steering, the car goes straight on from the second speed on
}

/**
 * Help for the front wheels at speed. Real tyres would need half the island for a turn there, so the
 * nose is led to the turn the player asks for and the path goes after it.
 * Returns the turning speeds of the car and of its path, the second one is added to what the tyres do.
 */
export function getTurn({ steering, steer, speed, slipAngle, yaw }, turn)
{
    const side = Math.sign(steering)

    if(side === 0)
    {
        // What a bend left over goes away, or powerful cars spin. After a crash they may
        const amount = remapClamp(speed, ...ASSIST.straighten, 0, 1)
            * remapClamp(Math.abs(slipAngle), 0.5, 0.9, 1, 0)
            * remapClamp(Math.abs(yaw), 3, 5, 1, 0)
        return { yaw: 0, path: slipAngle * ASSIST.follow * amount, easing: ASSIST.easing * amount }
    }

    const amount = remapClamp(speed, ...ASSIST.speeds, 0, 1) * Math.min(1, Math.abs(steering))
    const slide = remapClamp(speed, ...ASSIST.straighten, 0, 1) * remapClamp(slipAngle * side, ...ASSIST.slide, 0, 1)
    const pull = lerp(ASSIST.tyres, turn, amount)
    const wanted = amount ? Math.min(speed * Math.tan(Math.abs(steer)) / ASSIST.wheelbase, pull / speed) : 0

    return {
        yaw: side * lerp(Math.max(wanted, yaw * side), Math.min(pull / speed, yaw * side), slide),
        path: clamp(slipAngle * side, 0, 0.5) * side * ASSIST.follow * Math.max(amount, slide),
        easing: ASSIST.easing * Math.max(amount, slide),
    }
}

export const AIR = {
    spring: 14,
    damping: 6,
    follow: 0.6,        // How much of the way up or down the nose goes along
    highest: 0.3,
    rates: [ 5, 8 ],    // Dunes and rocks kick a car into turns of 3 to 4. Faster ones, like from an explosion, go on
    flipRate: 6,        // Turns up to this fast while the player holds the front or the back up,
    flipPush: 12,       // and gets there by this much a second
}

/**
 * How a car in the air is turned to land on its wheels: level from side to side, and the nose about where it
 * flies. `climb`, `pitch` and `roll` are angles from the ground, the rates are how fast the last two grow.
 * Returns what to add to both rates in a second.
 */
export function getAirHold({ climb, pitch, roll, pitchRate, rollRate, up })
{
    const hold = remapClamp(Math.hypot(pitchRate, rollRate), ...AIR.rates, 1, 0) * remapClamp(up, 0.2, 0.5, 0, 1)
    const nose = clamp(climb * AIR.follow, - AIR.highest, AIR.highest)

    return {
        pitch: ((nose - pitch) * AIR.spring - pitchRate * AIR.damping) * hold,
        roll: (- roll * AIR.spring - rollRate * AIR.damping) * hold,
    }
}
