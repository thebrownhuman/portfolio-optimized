import { clamp, lerp, smoothstep } from '../utilities/maths.js'

/**
 * Cars in water: how much it holds them back, and how long the engine takes it.
 * Metres, and seconds of game time unless told otherwise.
 */
export const WATER = {
    drag: 0.9, // Speed lost per second in deep water, as a share of it
    dragWithSpeed: 0.12, // And that much more for every metre per second
    hull: 3.2, // So many times more for a closed car, that pushes the water in front of it
    lift: 0.4, // Share of its weight a car loses that is full of water
    float: 1.6, // The same for one that is still dry: it swims with a part of it above the water
    damping: 2.2, // For anything that turns or bobs in it
    keel: 1.7, // So many times more sideways than along the car
    sinks: [ 0.5, 1 ], // While one end of the car fills that much, it goes down
    ends: [ 1.25, 0.55 ], // The end with the engine fills so many times faster, the other one starts so much later
    paddle: 3.6, // Metres per second, faster every second, from wheels that turn in the water
    rudder: 0.55, // How fast they turn it, in radians per second
    righting: 9, // How strongly a closed car that swims rolls back onto its wheels, in radians per second, every second
}

/** Flat and fast, a closed car skims over the water like a stone before it swims */
export const SKIM = {
    speeds: [ 8, 17 ], // From the first one on it starts to rise, from the second one on it is out of the water
    push: 0.11, // Up, against the square of the speed
    limit: 2.4, // Never more than so many times its weight
    drag: 2.1, // What is left of the hull in the water, instead of WATER.hull
}

export const FLOOD = {
    patience: 5.5, // Real seconds, with the water just above the engine
    rush: 1.6, // So many times faster with a lot of water above it
    deep: 0.5, // That is a lot, in metres
    drying: 3, // Real seconds, from an engine that is about to fail
    sinking: 2.5, // Real seconds after that, until all of the car is full
    warning: 0.12,
}

/**
 * Water above the engine, or above the end of its snorkel, in metres. Less than 0 while that is dry
 * @param {{ surface: number, position: { y }, forward: { y }, upward: { y } }} car Where it is and how it lies
 * @param {[ number, number ]} intake Place on the car: forward and up
 */
export const getEngineDepth = ({ surface, position, forward, upward }, [ x, y ]) => surface - (position.y + forward.y * x + upward.y * y)

/** Share of a car that is under water, from the depth the wheels stand in */
export const getSoaked = (depth, height) => clamp(depth / height, 0, 1)

/** How much a closed car skims, from 0 to 1. Not on its nose, not on its side */
export const getSkim = (speed, forward, upward) => smoothstep(Math.abs(speed), ...SKIM.speeds) * smoothstep(upward.y, 0.75, 0.92) * smoothstep(forward.y * Math.sign(speed), - 0.3, - 0.12)

/** What skimming carries, as a share of the weight */
export const getSkimLift = (soaked, speed, skim, gravity = 9.81) => Math.min(SKIM.limit, skim * soaked * SKIM.push * speed ** 2 / gravity)

/** What is left of the speed after so many seconds in the water. Water runs through a car with a snorkel */
export const getWaterDrag = (soaked, speed, delta, swims = false, skim = 0) => Math.exp(- (soaked ** 1.5) * (WATER.drag + WATER.dragWithSpeed * speed) * (swims ? lerp(WATER.hull, SKIM.drag, skim) : 1) * delta)

/** What is left of the power, with water around the wheels and in the engine, that gets weaker faster and faster */
export const getWadingPower = (soaked, swims, level) => swims ? (1 - soaked * 0.75) * (1 - level ** 2) : 1

/**
 * Share of its weight that the water carries. A closed car swims at first and goes down as it fills,
 * one with a snorkel lets the water in and drives on the ground
 */
export const getLift = (soaked, swims, level) => soaked * (swims ? lerp(WATER.float, WATER.lift, clamp((level - WATER.sinks[0]) / (WATER.sinks[1] - WATER.sinks[0]), 0, 1)) : WATER.lift)

/**
 * The air is in the top of a closed car and the weight in the bottom, so upside down it rolls over again.
 * The turn it gets, in radians per second, every second. None when it is full of water
 */
export function getRighting(soaked, upward, forward, filled)
{
    const strength = WATER.righting * soaked * clamp((0.9 - upward.y) / 0.9, 0, 1) * (1 - clamp(filled, 0, 1))
    const length = Math.hypot(upward.x, upward.z)

    // Exactly on its roof, any side will do
    const [ x, z ] = length > 0.05 ? [ - upward.z / length, upward.x / length ] : [ forward.x, forward.z ]
    return { x: x * strength, z: z * strength }
}

/** How full one end of the car is. The engine drinks first, so that end goes down before the other */
export const getFilled = (filled, isEngineEnd) => isEngineEnd ? filled * WATER.ends[0] : Math.max(0, filled - WATER.ends[1])

/**
 * Water that gets into an engine. It dries when the car is out in time
 */
export class Flood
{
    constructor()
    {
        this.reset()
    }

    reset()
    {
        this.level = 0 // The engine fails at 1
        this.filled = 0 // The car itself goes on to 2
        this.failed = false
        this.warned = false
    }

    /**
     * @param {number} delta Real seconds
     * @param {number} excess Water above the engine, in metres
     * @returns {'warning' | 'failure' | null} What just happened
     */
    update(delta, excess)
    {
        if(this.failed)
        {
            this.filled = Math.min(2, this.filled + (excess > 0 ? delta / FLOOD.sinking : 0))
            return null
        }

        if(excess > 0)
            this.level += delta / FLOOD.patience * lerp(1, FLOOD.rush, clamp(excess / FLOOD.deep, 0, 1))
        else
            this.level = Math.max(0, this.level - delta / FLOOD.drying)

        this.filled = Math.min(1, this.level)

        if(this.level >= 1)
        {
            this.level = 1
            this.failed = true
            return 'failure'
        }

        if(this.level > FLOOD.warning && !this.warned)
        {
            this.warned = true
            return 'warning'
        }

        if(this.level === 0)
            this.warned = false

        return null
    }
}
