import { getSag, getWheelY } from '../../data/cars.js'

/** Steps to each side of what the factory made */
export const STEPS = 5

/** What the player can set for each car, with the names of both ends */
export const SETTINGS = {
    height: { label: 'Height', ends: [ 'Low', 'High' ] },
    stiffness: { label: 'Springs', ends: [ 'Soft', 'Stiff' ] },
    grip: { label: 'Grip', ends: [ 'Loose', 'Sticky' ] },
    power: { label: 'Power', ends: [ 'Calm', 'Wild' ] },
}

const RAISE = 0.25 // Metres
const LOWER = 0.14 // As long as the arches of the wheels are high enough
const SPRINGS = [ 1 / 1.6, 1.7 ]
const SOFTEST = 15 // Softer, and a car sits back so far that its engine throws it over

export const FACTORY = Object.freeze(Object.fromEntries(Object.keys(SETTINGS).map((name) => [ name, 0 ])))

/** Whole steps within the limits, whatever comes out of the storage */
export const cleanTuning = (tuning) => Object.fromEntries(Object.keys(SETTINGS).map((name) =>
{
    const value = Math.round(Number(tuning?.[name]))
    return [ name, Number.isFinite(value) ? Math.min(STEPS, Math.max(- STEPS, value)) : 0 ]
}))

export const isFactory = (tuning) => Object.values(tuning).every((value) => value === 0)

/** Settings of all the cars, by id, out of what was saved */
export const readTunings = (text, cars) =>
{
    let saved = null
    try
    {
        saved = JSON.parse(text)
    }
    catch
    {
        // Then all of them are as the factory made them
    }

    return Object.fromEntries(cars.map(({ id }) => [ id, cleanTuning(saved?.[id]) ]))
}

/** How much higher than before a car sits, in metres */
export const getRaise = ({ wheels }, { height }) =>
{
    const room = wheels.top - (getSag(wheels) - wheels.heights.low)
    return height / STEPS * (height > 0 ? RAISE : Math.min(LOWER, room))
}

const scaleAll = (values, scale) => Object.fromEntries(Object.entries(values).map(([ name, value ]) => [ name, value * scale ]))

/**
 * The same car with the settings of the player. Everything that is not a setting stays what it was
 */
export const tuneCar = (car, tuning) =>
{
    if(isFactory(tuning))
        return car

    const { stiffness, grip, power } = scaleAll(tuning, 1 / STEPS) // From - 1 to 1
    const { wheels, engine, nitro } = car
    const raise = getRaise(car, tuning)

    // Stiffer springs give in less, but it is the other setting that is there for the height
    const [ softest, stiffest ] = [ Math.max(SPRINGS[0], SOFTEST / wheels.stiffness.low), SPRINGS[1] ]
    const spring = (stiffness > 0 ? stiffest : 1 / softest) ** stiffness
    const springs = scaleAll(wheels.stiffness, spring)
    const longer = raise + getSag({ stiffness: springs }) - getSag(wheels)

    const hold = 1 + grip * 0.25
    const speed = 1 + power * 0.12

    return {
        ...car,
        centerOfMass: car.centerOfMass - raise, // As far from the ground as before, or a high car would fall over
        turn: car.turn * hold,
        engine: { ...engine, force: engine.force * (1 + power * 0.3), topSpeed: engine.topSpeed * speed, topSpeedBoost: engine.topSpeedBoost * speed },
        nitro: { ...nitro, push: nitro.push * (1 + power * 0.2), topSpeed: nitro.topSpeed * speed },
        grip: {
            ...car.grip,
            frictionSlip: car.grip.frictionSlip * hold,
            // Soft ones swing for a while, stiff ones hold the car at once
            suspensionCompression: car.grip.suspensionCompression * spring,
            suspensionRelaxation: car.grip.suspensionRelaxation * spring,
        },
        wheels: {
            ...wheels,
            y: getWheelY(wheels) - raise,
            stiffness: springs,
            heights: Object.fromEntries(Object.entries(wheels.heights).map(([ name, value ]) => [ name, value + longer ])),
        },
    }
}

/** The bars of the garage, from 0 to 1 */
export const tuneStats = (stats, tuning) =>
{
    const { grip, power } = scaleAll(tuning, 1 / STEPS)
    const move = (value, by) => Math.min(1, Math.max(0.05, value + by))
    return { ...stats, speed: move(stats.speed, power * 0.12), power: move(stats.power, power * 0.2), grip: move(stats.grip, grip * 0.2) }
}
