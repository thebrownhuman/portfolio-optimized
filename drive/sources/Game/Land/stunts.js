import { along } from './layout.js'

/**
 * Things to jump from and to crash into. Ramps go up towards `angle`, the direction of the jump:
 * 0 is to +z, a quarter turn is to +x.
 */
const { PI } = Math

export const RAMPS = [
    { x: 15.5, z: - 45.4, angle: 0, width: 4.4, length: 5.6, rise: 1.25 }, // Over the river, away from the old town
    { x: - 2.5, z: - 17, angle: PI + 0.2, width: 4.4, length: 5.6, rise: 1.25 }, // And back
    { x: - 68.6, z: - 13.8, angle: PI * 0.5, width: 4, length: 5.2, rise: 1.3 }, // From the crescent of the palm to the coast
    { x: 58.6, z: - 30, angle: PI * 0.5, width: 4.6, length: 6, rise: 1.7 }, // Over the ridge of the dunes
    { ...along('circuit', 0.215, - 3.3), width: 3.4, length: 5, rise: 0.9 }, // Half of the straight
    { ...along('circuit', 0.69, 3.3), width: 3.4, length: 5, rise: 0.9 }, // And of the one on the other side
]

export const CRATE_SIZE = 1

/** `foot`: what stands on top of each other shares its ground there. `up`: middle of it above that ground */

/** Heaps of crates that blow up: how many there are in each row, from the ground up */
const HEAPS = [
    { x: 78, z: - 25.5, angle: PI * 0.5, rows: [ 3, 2, 1 ] },
    { x: 55.5, z: - 17, angle: 0.4, rows: [ 2, 1 ] },
    { x: 46, z: 117, angle: 0.1, rows: [ 3, 2, 1 ] },
    { x: - 66.5, z: 55.5, angle: 1.2, rows: [ 2, 1 ] },
    { x: - 52, z: - 18.4, angle: 0.9, rows: [ 1 ] },
    { x: 25, z: - 51, angle: 0.7, rows: [ 2 ] },
]

const STACKED = HEAPS.flatMap(({ x, z, angle, rows }) => rows.flatMap((count, row) =>
    Array.from({ length: count }, (_, i) => ({ ...aside(x, z, angle, (i - (count - 1) / 2) * CRATE_SIZE * 1.06), foot: { x, z }, up: (row + 0.5) * CRATE_SIZE, angle: angle + ((i * 7 + row * 3) % 5 - 2) * 0.03 }))))

/** And some that somebody lost in the sea, for a car that comes over the beach fast enough. They have no ground */
const ADRIFT = [ [ 121, - 72 ], [ 125.5, - 69 ], [ 122, - 65 ], [ 128, - 63.5 ], [ 124, - 59.5 ] ]
    .map(([ x, z ], i) => ({ x, z, up: 0, angle: i * 1.3, isAdrift: true }))

export const EXPLOSIVES = [ ...STACKED, ...ADRIFT ]

/** Half sizes of a brick */
export const BRICK = [ 0.5625, 0.375, 0.75 ]

/** Low walls across the way */
const WALLS = [
    { x: - 13.5, z: - 2.5, angle: 0, columns: 3, rows: 4 },
    { x: 50, z: 127, angle: PI * 0.5, columns: 5, rows: 4 },
    { x: - 2.5, z: 51.5, angle: 0.3, columns: 4, rows: 4 },
    { x: - 50, z: - 13.8, angle: PI * 0.5, columns: 3, rows: 4 },
    { x: 42.4, z: - 55.1, angle: PI * 0.5, columns: 3, rows: 4 }, // Behind the finish of the test strip, on one half of it
]

export const BRICKS = WALLS.flatMap(({ x, z, angle, columns, rows }) => Array.from({ length: rows }, (_, row) => row).flatMap(row =>
    Array.from({ length: columns - (row % 2) }, (_, i) => ({
        ...aside(x, z, angle, (i - (columns - 1 - (row % 2)) / 2) * BRICK[2] * 2.02),
        foot: { x, z },
        up: BRICK[1] * (row * 2.005 + 1),
        angle: angle + PI * 0.5,
    }))))

/** Place to the left of something that looks along `angle` */
function aside(x, z, angle, left)
{
    return { x: x + Math.cos(angle) * left, z: z - Math.sin(angle) * left }
}
