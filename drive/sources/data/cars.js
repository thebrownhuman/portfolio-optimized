import { DRIFT } from '../Game/Physics/drift.js'

/**
 * Cars of the garage. Lengths are in metres, the car points to +x, and y = 0 is the middle of its
 * chassis. Speeds and forces are in game time (see Ticker.scale).
 */
const GRAVITY = 9.81

/**
 * Where the middle of a wheel is once the car sits on its springs. A tuned car brings its own `y`
 */
export const getWheelY = ({ y, heights, stiffness }) => y ?? GRAVITY / (4 * stiffness.low) - heights.low

/**
 * How long the suspension of a wheel has to be drawn with the wheel at `y`. The body of a car was made for the
 * height it has from the factory
 */
export const getSuspensionScale = ({ id, build }, y) => build ? y / getWheelY(getCar(id).wheels) : Math.abs(y) - 0.5

/**
 * How far the springs of a car give in under its weight, in metres
 */
export const getSag = ({ stiffness }) => GRAVITY / (2 * stiffness.low)

/** The box around all of a car: half its length, height and width, and where the middle of that is */
export const getBody = ({ colliders }) => colliders.find(({ bumper }) => bumper)

const base = {
    paint: null, // Top and bottom of the gradient, or null for the colours that come with the model
    build: null, // Loads the function that makes the body, or null for the model
    extras: null, // Loads the function that adds to the model
    fumes: { soot: 0.15, size: 1 }, // What comes out of the exhausts: pale air at 0, black smoke at 1
    bonnet: null, // Where smoke comes out of a broken car, if that is not at the intake
    intake: [ 0, 0 ], // Where the engine is, or the end of its snorkel: forward and up. It fails with water above that place
    floats: true, // A closed body swims at first. Water runs through one that does not, and it stays on the ground
    offRoad: 0.9, // Grip on loose ground, compared to a road
    mass: 2.5,
    centerOfMass: - 0.5,
    steering: 0.5,
    turn: 26, // Sideways pull at speed, in metres per second squared of game time
    engine: { force: 300, boost: 2, topSpeed: 5, topSpeedBoost: 40, brake: 35 },
    nitro: { push: 13, topSpeed: 50 },

    // Against being turned around. Too little for its length and grip, and the side friction of the tyres swings
    // the car around by more than it was off, again and again. See test/physics.test.js
    inertia: 1.4,

    // A stiff compression makes the light bodies shake while they stand still
    grip: { frictionSlip: 0.9, sideFrictionStiffness: 3, maxSuspensionForce: 150, suspensionCompression: 10, suspensionRelaxation: 2.7 },
    sound: { low: 0.6, high: 1.1, volume: 1 },
    shot: { distance: 9, height: 2.7, look: 0.35 }, // Where the camera of the garage is, and at which height it looks
    exhaustAngle: 0, // From the ground, the flames of the nitro go that way
}

export const cars = [
    {
        ...base,
        id: 'safar',
        name: 'Root Access',
        kind: 'Off-roader',
        text: 'The one you came with. No place is off limits, with its snorkel not even the sea.',
        stats: { speed: 0.5, power: 0.5, grip: 0.65, drift: 0.6 },
        eye: [ 0.55, 0.62 ], // Of the player who looks over the bonnet: forward and up
        extras: () => import('../Game/Cars/bodies/safar.js').then((body) => body.buildSafarExtras),
        intake: [ 0.36, 0.78 ], // The head of the snorkel
        bonnet: [ 0.95, 0.1 ],
        floats: false,
        fumes: { soot: 0.7, size: 1 }, // Old diesel
        offRoad: 1,
        colliders: [
            { size: [ 1.3, 0.4, 0.85 ], y: - 0.1 },
            { size: [ 0.5, 0.15, 0.65 ], y: 0.4 },
            { size: [ 1.5, 0.5, 0.9 ], x: 0.1, y: - 0.2, bumper: true },
        ],
        wheels: {
            front: 0.9, back: - 0.9, z: 0.75, radius: 0.4, width: 0.3, top: - 0.5,
            heights: { low: 0.88, mid: 1.23, high: 1.63 },
            stiffness: { low: 20, mid: 30, high: 40 },
        },
        drift: DRIFT,
        exhausts: [ [ - 1.46, - 0.3, 0.42 ], [ - 1.46, - 0.3, - 0.42 ] ],
        trails: [ - 1.28, 0.1, 0.55 ],
        lamps: { at: [ 1.5, 0.02, 0.5 ], roof: [ 0.3, 0.62, 0.3 ], color: '#ffc27a', reach: 34 },
        flame: 1,
    },
    {
        ...base,
        id: 'bijli',
        name: 'Overclock',
        kind: 'Hypercar',
        text: 'Runs far above its limits. The fastest thing on the island, and it knows.',
        stats: { speed: 1, power: 0.95, grip: 0.8, drift: 0.75 },
        paint: [ '#3ff0dc', '#0b5fa8' ],
        build: () => import('../Game/Cars/bodies/index.js').then((bodies) => bodies.buildBijli),
        mass: 2.2,
        centerOfMass: - 0.6,
        steering: 0.42,
        turn: 38,
        engine: { force: 420, boost: 2, topSpeed: 9, topSpeedBoost: 58, brake: 45 },
        nitro: { push: 19, topSpeed: 71 },
        inertia: 1.8,
        grip: { ...base.grip, frictionSlip: 1.15, suspensionCompression: 6.5 },
        eye: [ 0.12, 0.42 ],
        intake: [ - 0.95, - 0.36 ], // Behind the seats
        offRoad: 0.84,
        colliders: [
            { size: [ 1.72, 0.27, 0.85 ], y: - 0.43 },
            { size: [ 0.8, 0.2, 0.6 ], x: - 0.1, y: 0 },
            { size: [ 1.9, 0.38, 0.92 ], y: - 0.42, bumper: true },
        ],
        wheels: {
            front: 1.16, back: - 1.14, z: 0.8, radius: 0.38, width: 0.46, top: - 0.56,
            heights: { low: 0.74, mid: 1.1, high: 1.49 },
            stiffness: { low: 34, mid: 38, high: 42 },
        },
        drift: { ...DRIFT, turnRates: [ 0.1, 0.5, 1 ], slipAngles: [ 0.13, 0.25, 0.4 ], keeps: [ 0.94, 0.88, 0.8 ] },
        exhausts: [ [ - 2.03, - 0.55, 0.2 ], [ - 2.03, - 0.55, - 0.2 ] ],
        trails: [ - 1.96, - 0.12, 0.62 ],
        lamps: { at: [ 1.94, - 0.46, 0.52 ], color: '#ffc27a', reach: 46 },
        flame: 1.25,
        sound: { low: 0.75, high: 1.65, volume: 1 },
    },
    {
        ...base,
        id: 'sherni',
        name: 'Full Stack',
        kind: 'Super SUV',
        text: 'Does a bit of everything, all of it well. Also over a dune, sideways.',
        stats: { speed: 0.75, power: 0.8, grip: 0.9, drift: 0.7 },
        paint: [ '#ffd23a', '#e8720c' ],
        shot: { ...base.shot, side: - 1 }, // The monster truck would hide it
        build: () => import('../Game/Cars/bodies/index.js').then((bodies) => bodies.buildSherni),
        mass: 3,
        centerOfMass: - 0.6,
        steering: 0.48,
        turn: 34,
        engine: { force: 380, boost: 2, topSpeed: 7, topSpeedBoost: 48, brake: 42 },
        nitro: { push: 16, topSpeed: 59 },
        inertia: 1.9,
        grip: { ...base.grip, frictionSlip: 1.1, maxSuspensionForce: 200, suspensionCompression: 5 },
        eye: [ 0.36, 0.72 ],
        intake: [ 1.2, - 0.42 ], // Below the bonnet
        offRoad: 0.96,
        colliders: [
            { size: [ 1.72, 0.36, 0.88 ], y: - 0.32 },
            { size: [ 0.9, 0.2, 0.62 ], x: - 0.4, y: 0.2 },
            { size: [ 1.95, 0.48, 0.96 ], y: - 0.32, bumper: true },
        ],
        wheels: {
            front: 1.14, back: - 1.12, z: 0.82, radius: 0.44, width: 0.54, top: - 0.58,
            heights: { low: 0.824, mid: 1.18, high: 1.58 },
            stiffness: { low: 26, mid: 34, high: 40 },
        },
        drift: { ...DRIFT, slipAngles: [ 0.14, 0.26, 0.4 ] },
        exhausts: [ [ - 2.11, - 0.6, 0.62 ], [ - 2.11, - 0.6, - 0.62 ] ],
        trails: [ - 1.96, - 0.04, 0.64 ],
        lamps: { at: [ 1.97, - 0.24, 0.64 ], roof: [ 0.23, 0.83, 0.33 ], color: '#ffc27a', reach: 40 },
        flame: 1.1,
        sound: { low: 0.55, high: 1.3, volume: 1 },
    },
    {
        ...base,
        id: 'haathi',
        name: 'Monolith',
        kind: 'Monster truck',
        text: 'One huge block. Does not go around things, not even around the sea.',
        stats: { speed: 0.4, power: 1, grip: 0.7, drift: 0.55 },
        paint: [ '#a4ec4a', '#0f7a52' ],
        shot: { distance: 11.5, height: 3.4, look: 0.7 },
        build: () => import('../Game/Cars/bodies/index.js').then((bodies) => bodies.buildHaathi),
        mass: 6,
        inertia: 2.2,
        centerOfMass: - 1.2, // Between its big wheels, or it falls over in bends
        steering: 0.52,
        turn: 24,
        engine: { force: 330, boost: 2, topSpeed: 5, topSpeedBoost: 36, brake: 35 },
        nitro: { push: 15, topSpeed: 45 },
        grip: { ...base.grip, frictionSlip: 1, maxSuspensionForce: 420, suspensionCompression: 2.7, suspensionRelaxation: 2 },
        eye: [ 0.5, 1.3 ],
        intake: [ 1.33, 0.82 ], // On top of the bonnet, higher than the sea is deep
        floats: false,
        offRoad: 1,
        colliders: [
            { size: [ 1.65, 0.3, 0.85 ], y: 0.12 },
            { size: [ 0.7, 0.28, 0.66 ], y: 0.7 },
            { size: [ 1.95, 0.75, 1.4 ], y: - 0.5, bumper: true },
        ],
        wheels: {
            front: 1.12, back: - 1.12, z: 1.12, radius: 0.82, width: 0.84, top: - 0.62,
            heights: { low: 1.086, mid: 1.45, high: 1.9 },
            stiffness: { low: 18, mid: 28, high: 38 },
        },
        drift: { ...DRIFT, turnRates: [ 0.14, 0.6, 1.15 ], slipAngles: [ 0.13, 0.24, 0.38 ], keeps: [ 0.9, 0.82, 0.74 ] },
        exhausts: [ [ - 0.74, 1.26, 0.86 ], [ - 0.74, 1.26, - 0.86 ] ],
        exhaustAngle: 1,
        fumes: { soot: 0.35, size: 1.35 },
        trails: [ - 1.96, 0.33, 0.63 ],
        lamps: { at: [ 1.92, 0.21, 0.63 ], roof: [ 0.48, 1.28, 0.33 ], color: '#ffc27a', reach: 42 },
        flame: 1.5,
        sound: { low: 0.4, high: 0.85, volume: 1.2 },
    },
    {
        ...base,
        id: 'raftaar',
        name: 'Hotfix',
        kind: 'Racer',
        text: 'In and out before anyone notices. Glued to the track, lost without one.',
        stats: { speed: 0.9, power: 0.9, grip: 1, drift: 0.85 },
        paint: [ '#ff4a38', '#a80f34' ],
        build: () => import('../Game/Cars/bodies/index.js').then((bodies) => bodies.buildRaftaar),
        mass: 1.8,
        centerOfMass: - 0.6,
        steering: 0.46,
        turn: 42,
        engine: { force: 460, boost: 2, topSpeed: 8, topSpeedBoost: 54, brake: 60 },
        nitro: { push: 18, topSpeed: 66 },
        inertia: 2,
        grip: { ...base.grip, frictionSlip: 1.4, sideFrictionStiffness: 3.4, suspensionCompression: 6 },
        eye: [ 0.2, 0.36 ],
        intake: [ - 0.9, - 0.34 ], // Behind the seat
        offRoad: 0.78,
        colliders: [
            { size: [ 1.6, 0.22, 0.6 ], y: - 0.48 },
            { size: [ 0.3, 0.2, 0.22 ], x: - 0.3, y: - 0.04 },
            { size: [ 2.1, 0.3, 0.98 ], y: - 0.46, bumper: true },
        ],
        wheels: {
            front: 1.36, back: - 1.3, z: 0.84, radius: 0.4, width: 0.5, top: - 0.46,
            heights: { low: 0.611, mid: 0.97, high: 1.36 },
            stiffness: { low: 40, mid: 42, high: 44 },
        },
        drift: { ...DRIFT, turnRates: [ 0.1, 0.55, 1.15 ], slipAngles: [ 0.14, 0.28, 0.44 ], keeps: [ 0.94, 0.88, 0.8 ] },
        exhausts: [ [ - 2.15, - 0.33, 0 ] ],
        trails: [ - 2.24, 0.5, 0.7 ],
        lamps: { at: [ 2.15, - 0.7, 0.72 ], color: '#ffc27a', reach: 34 },
        flame: 1.3,
        sound: { low: 0.9, high: 2.1, volume: 0.9 },
    },
]

export const getCar = (id) => cars.find((car) => car.id === id) ?? cars[0]
