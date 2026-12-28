import { along, PADS, PROVING, road } from './layout.js'

/**
 * Where the résumé stands in the world. The kit builds frames and posts at these places,
 * World/Places puts writing, pictures and buttons on them.
 */

/** rotation.y of whatever faces the camera */
export const FACING = Math.PI / 4

/** How far boards lean back towards the camera above */
export const LEAN = 0.24

const beside = (name, part, side) => ({ ...along(name, part, side), angle: FACING })
const at = ({ x, z }, right, away = 0) => ({ x: x + (right - away) * Math.SQRT1_2, z: z - (right + away) * Math.SQRT1_2, angle: FACING })

export const BOARDS = {
    // From the foot of the mountain up to the summit, oldest first
    career: {
        width: 5.2, height: 2.6, clearance: 0.55,
        spots: [ beside('pass', 0.145, 3.5), beside('pass', 0.411, - 3.5), beside('pass', 0.612, - 4.3), at(PADS.summit, 0, 4.6) ],
    },

    // Along the promenade, the lake behind them
    projects: {
        width: 5.2, height: 3.7, clearance: 0.5,
        spots: [ [ 0.463, 6.1 ], [ 0.509, 5.7 ], [ 0.556, 5.1 ], [ 0.602, 4.7 ], [ 0.65, 4.7 ] ].map(([ part, side ]) => beside('boulevard', part, side)),
    },

    // One at the end of each frond of the palm
    links: {
        width: 2.7, height: 2.7, clearance: 0.5,
        spots: [ 0, 1, 2, 3, 4, 5 ].map(i => beside(`frond${i}`, 0.9, i % 2 ? 4.2 : - 4.2)),
    },

    landing: {
        width: 4.4, height: 2.3, clearance: 0.5,
        spots: [ at(PADS.landing, - 7.2, - 0.1) ],
    },
}

/** Boards with the height of their lower edge. `height`: ground at a place */
export function placeBoards(kind, height)
{
    const { width, height: tall, clearance, spots } = BOARDS[kind]

    return spots.map(({ x, z, angle }) =>
    {
        const ground = Array.from({ length: 7 }, (_, i) =>
        {
            const across = (i / 6 - 0.5) * width
            return height(x + Math.cos(angle) * across, z - Math.sin(angle) * across)
        })

        return { x, y: Math.max(...ground, 0) + clearance, z, angle, width, height: tall, low: Math.min(...ground) }
    })
}

/** Rows of the name on the landing: middle of each row, on the ground */
export const NAME = {
    rows: [ 'SHIVANSH', 'MISHRA' ],
    size: 2.1, // Metres per em
    depth: 0.5,
    places: [ at(PADS.landing, 0.6, 3.1), at(PADS.landing, 0.6, 1) ],
}

/** What stands around the car at the start */
export const CAMP = {
    controls: at(PADS.landing, - 5, - 3.9),
    map: at(PADS.landing, 5.6, - 2.2),
    fire: at(PADS.landing, 7.7, 2.4),
}

/** Sign where the endless drive starts */
export const DEPARTURE = { ...at(PADS.landing, 4, - 7), width: 3, height: 1.7, clearance: 0.45 }

/** Showroom: one bay for each car, on an arc that is open towards the camera */
export const GARAGE = {
    middle: at(PADS.garage, 0, 0),
    stand: at(PADS.garage, 0, - 5.7), // The player's car is swapped here
    reach: 1.68, // Half the angle of the arc
    bays: [ - 2, - 1, 0, 1, 2 ].map((i) =>
    {
        const angle = i * 0.68
        return { ...at(PADS.garage, Math.sin(angle) * 5.8, Math.cos(angle) * 5.8), angle: FACING - angle }
    }),
    sign: { ...at(PADS.garage, 0, 7.2), y: 4.35, width: 4.6, height: 1.05 },
}

/** The race: gates across the road, the first of them is the start and the finish */
export const TRACK = {
    half: road('circuit').half,
    line: 0.155,
    grid: 0.139, // Where the car waits for the lights
    fast: 38, // Seconds of a lap to be proud of
    gates: 8, // As many as the server wants to have timings for
    lights: { across: [ - 1.1, 0, 1.1 ], height: 4.95, radius: 0.36 },
    button: at(PADS.paddock, 1.2, 3.6),
    timer: at(PADS.paddock, - 1, 5),
    leaderboard: { ...at(PADS.paddock, - 5.5, 4.2), width: 4.4, height: 4.8, clearance: 0.7 },
    podium: { ...at(PADS.paddock, 5, - 2), width: 3.3, depth: 3.4, steps: [ 0.85, 1.25, 0.6 ], colors: [ '#7f8a93', '#c8932b', '#a05f34' ] },
    dancers: [ at(PADS.paddock, - 9, 3), at(PADS.paddock, 11, - 2.4) ],
    pits: { x: 72, z: 82.6, bays: 6, bay: 4.4, depth: 5 },
    arches: [ 0.42, 0.665 ], // Others over the road, as parts of the way around
    cones: [ [ 0.295, - 1 ], [ 0.307, - 1 ], [ 0.319, - 1 ], [ 0.45, 1 ], [ 0.462, 1 ], [ 0.585, - 1 ], [ 0.597, - 1 ], [ 0.89, - 1 ], [ 0.905, - 1 ] ]
        .map(([ part, side ]) => along('circuit', part, side * (road('circuit').half - 0.9))),
}

/** Straight with a clock: stand in the box, go, and be fast at the finish */
export const STRIP = {
    ...PROVING.strip,
    start: 0,
    finish: 36,
    box: 5.6, // How long it is
    lights: { x: 2, z: PROVING.strip.z - PROVING.strip.half - 0.8, heights: [ 1.75, 2.5 ], radius: 0.3 },
    board: { x: - 2.8, z: - 64.7, angle: FACING, width: 4.8, height: 3.5, clearance: 0.55 },
    // Behind the box, and in a row next to the heap of crates: far enough from the finish not to slow anybody down before it
    cones: [ [ - 6.1, - 2.3 ], [ - 6.1, 2.3 ], [ 41.2, - 3.4 ], [ 41.2, - 2.1 ], [ 41.2, - 0.8 ] ]
        .map(([ x, side ]) => ({ x, z: PROVING.strip.z + side })),
}

/** Open asphalt to drift on, around two islands or right past them */
export const DRIFT = {
    ...PROVING.park,
    islands: PROVING.park.islands.map(x => ({ x, z: PROVING.park.z })),
    island: 1.9, // Radius
    masts: [ 0.06, 0.29, 0.44, 0.62, 0.94 ], // Floodlights, as parts of the way around
    board: { x: 4.4, z: - 87.6, angle: FACING, width: 4.8, height: 2.9, clearance: 0.55 },
    button: { x: 8.4, z: - 84 },
}

/** Heap of crates in the middle of the old town: right, up and away from the middle, in crates */
export const CRATES = {
    size: 1.45,
    middle: at(PADS.lab, 0, 1.5),
    heap: [
        [ - 2, 0, 0 ], [ - 1, 0, 0 ], [ 0, 0, 0 ], [ 1, 0, 0 ], [ 2, 0, 0 ],
        [ - 1.5, 1, 0 ], [ - 0.5, 1, 0 ], [ 0.5, 1, 0 ], [ 1.5, 1, 0 ],
        [ - 0.5, 2, 0 ], [ 0.5, 2, 0 ],
    ],
}
