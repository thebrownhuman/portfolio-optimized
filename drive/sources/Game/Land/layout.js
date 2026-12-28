import { clamp, measure, roundCorners, sampleCurve } from './curves.js'

/**
 * The whole map in numbers: a Gulf coast with a palm shaped island in the west, a Moroccan old town in
 * the north west, snowy mountains in the north east, dunes in the east and a race track in the south.
 * x goes east, z goes south, one unit is about a meter. Everything is a smooth curve.
 */

export const SIZE = 320
export const HALF = SIZE / 2

export const WATER_LEVEL = -0.3
export const WATER_DEPTH = -1.5

/** Outline of the main land, clockwise from the north west */
const MAINLAND = [
    [ -62, -100 ], [ -30, -113 ], [ 10, -115 ], [ 55, -114 ], [ 93, -108 ], [ 114, -82 ], [ 112, -40 ], [ 116, 5 ], [ 118, 38 ],
    [ 136, 58 ], [ 143, 88 ], [ 137, 120 ], [ 122, 145 ], [ 90, 150 ], [ 50, 151 ], [ 10, 150 ], [ -26, 149 ], [ -38, 132 ],
    [ -35, 104 ], [ -34, 78 ], [ -32, 60 ], [ -40, 44 ], [ -38, 20 ], [ -45, -3 ],
    [ -62, -24 ], [ -78, -50 ], [ -80, -78 ],
]

/** The palm: trunk to the west, three curved fronds on each side and a crescent around */
export const PALM = {
    center: [ -78, 22 ],
    crescentRadius: 37,
    crescentAngles: [ Math.PI * 0.42, Math.PI * 1.58 ],
    trunkHalf: 6.5,
    frondHalf: 4,
    crescentHalf: 5,
    tipRadius: 6,
    frondRoots: [ -57, -71.5, -86 ],
}

const FROND = [ [ 0, 0 ], [ -3.4, 8 ], [ -3.6, 16 ], [ 0.6, 23.5 ] ]

const crescentPoints = () =>
{
    const [ from, to ] = PALM.crescentAngles
    return Array.from({ length: 13 }, (_, i) =>
    {
        const angle = from + (to - from) * i / 12
        return [ PALM.center[0] + Math.cos(angle) * PALM.crescentRadius, PALM.center[1] + Math.sin(angle) * PALM.crescentRadius ]
    })
}

const frondPoints = (root, side) => FROND.map(([ x, z ]) => [ root + x, PALM.center[1] + z * side ])

/**
 * Where cars get tested, north of the river: a straight to measure them on, and next to it a wide open
 * place to drift on, with an island in each half of it
 */
export const PROVING = {
    strip: { from: - 9, to: 43, z: - 57.3, half: 4.5 },
    park: { islands: [ 12.5, 25.5 ], z: - 73.5, radius: 14 },
}

/**
 * Corners of the race track, clockwise from the end of the lap: [ x, z, radius of the bend there ]. The start is on
 * the long straight in the north, from the third corner to the seventh it goes over the hill and back twice
 */
const CORNERS = [
    [ -21, 75, 16 ], [ 60, 71, 200 ], [ 130, 75, 14 ], [ 129, 99, 10 ], [ 62, 92, 10.5 ], [ 64, 114, 10.5 ], [ 114, 116, 10.5 ], [ 109, 138, 10.5 ],
    [ 62, 136, 60 ], [ 26, 141, 13 ], [ 32, 107, 14 ], [ 0, 107, 14 ], [ 3, 138, 11 ], [ -24, 138, 11.5 ], [ -17, 104, 60 ],
]

/** The road around both islands, so wide that nothing is left in the middle */
const PARK_LINE = 6

const parkPoints = () =>
{
    const { islands: [ left, right ], z } = PROVING.park
    const bend = (x, from) => [ 0, 0.25, 0.5, 0.75, 1 ].map(part =>
    {
        const angle = from + part * Math.PI
        return [ x + Math.cos(angle) * PARK_LINE, z + Math.sin(angle) * PARK_LINE ]
    })

    return [ ...bend(right, - Math.PI / 2), [ (left + right) / 2, z + PARK_LINE ], ...bend(left, Math.PI / 2), [ (left + right) / 2, z - PARK_LINE ] ]
}

/**
 * Roads: `half` is half the width, the kind picks the surface.
 * A third number on a point is its height, without it the road follows the land.
 */
export const KINDS = { dirt: 0, stone: 0.33, race: 0.66, asphalt: 1 }

const ROADS = [
    {
        name: 'corniche', kind: 'asphalt', half: 3.3, closed: true,
        points: [
            [ -30, 22 ], [ -33, 4 ], [ -38, -14 ], [ -49, -34 ], [ -62, -55 ], [ -63, -82 ], [ -40, -99 ], [ -8, -101 ], [ 20, -92 ],
            [ 42, -97 ], [ 68, -102 ], [ 92, -95 ], [ 102, -74 ], [ 98, -52 ], [ 86, -34 ], [ 92, -12 ], [ 102, 8 ], [ 92, 26 ],
            [ 97, 44 ], [ 84, 55 ], [ 64, 49 ], [ 44, 55 ], [ 20, 59 ], [ -4, 60 ], [ -21, 45 ],
        ],
    },
    {
        name: 'boulevard', kind: 'asphalt', half: 3.3, closed: true,
        points: [ [ -8, 16 ], [ -3, -4 ], [ 16, -13 ], [ 38, -8 ], [ 47, 12 ], [ 36, 33 ], [ 14, 39 ], [ -4, 33 ] ],
    },
    { name: 'palmGate', kind: 'asphalt', half: 3.3, points: [ [ -8, 18 ], [ -18, 21 ], [ -30, 22 ], [ -42, 22 ], [ -78, 22 ], [ -115, 22 ] ] },
    { name: 'crescent', kind: 'asphalt', half: 2.6, points: crescentPoints() },
    ...PALM.frondRoots.flatMap((root, index) => [ -1, 1 ].map((side) => (
        { name: `frond${index * 2 + (side > 0 ? 1 : 0)}`, kind: 'stone', half: 1.9, points: frondPoints(root, side) }
    ))),
    {
        name: 'medinaRoad', kind: 'asphalt', half: 2.8,
        points: [ [ 14, -12.5 ], [ 9, -22 ], [ 5, -34 ], [ -4, -46 ], [ -16, -55 ] ],
    },
    {
        name: 'medinaStreet', kind: 'stone', half: 2.5,
        points: [ [ -16, -55 ], [ -25, -63 ], [ -28, -75 ], [ -40, -81 ], [ -52, -76 ], [ -64, -72 ] ],
    },
    {
        name: 'medinaLoop', kind: 'stone', half: 2.1, closed: true,
        points: [ [ -44, -63 ], [ -32, -55 ], [ -18, -56 ], [ -7, -68 ], [ -9, -82 ], [ -22, -90 ], [ -38, -89 ], [ -49, -78 ] ],
    },
    { name: 'medinaGate', kind: 'stone', half: 2.4, points: [ [ -9, -82 ], [ -2, -91 ], [ -4, -101 ] ] },
    { name: 'desertRoad', kind: 'asphalt', half: 2.8, points: [ [ 47, 12 ], [ 60, 17 ], [ 72, 8 ], [ 84, 2 ], [ 98, 1 ] ] },
    { name: 'altarTrack', kind: 'dirt', half: 2, points: [ [ 51, -34 ], [ 58, -36 ], [ 64, -33 ], [ 71, -31 ], [ 79, -32 ], [ 87, -35 ] ] },
    { name: 'raceGate', kind: 'asphalt', half: 2.8, points: [ [ 28, 37 ], [ 31, 48 ], [ 33, 57 ], [ 34, 68 ] ] },
    {
        name: 'wadiTrack', kind: 'dirt', half: 2,
        points: [ [ 41, -4 ], [ 52, -14 ], [ 56, -27 ], [ 47, -38 ], [ 44, -52 ], [ 47, -68 ], [ 38, -80 ], [ 31, -94 ] ],
    },
    {
        name: 'pass', kind: 'dirt', half: 2.5,
        points: [
            [ 100, -60, 2.2 ], [ 90, -56, 3.6 ], [ 80, -50, 5.2 ], [ 72, -56, 6.4 ], [ 81, -63, 7.6 ], [ 92, -68, 8.8 ],
            [ 92, -78, 10 ], [ 83, -78.5, 11.2 ], [ 76, -80, 12 ], [ 71, -85, 12.4 ],
        ],
    },
    {
        name: 'circuit', kind: 'race', half: 5, closed: true,
        points: roundCorners(CORNERS),
    },
    { name: 'testStrip', kind: 'race', half: PROVING.strip.half, points: [ [ PROVING.strip.from, PROVING.strip.z ], [ 16, PROVING.strip.z ], [ PROVING.strip.to, PROVING.strip.z ] ] },
    { name: 'driftPark', kind: 'race', half: PROVING.park.radius - PARK_LINE, closed: true, points: parkPoints() },
    { name: 'parkGate', kind: 'asphalt', half: 2.8, points: [ [ 19.5, - 83 ], [ 20, - 92 ] ] },
]

/** From the foot of the waterfall through the oasis and the marina to the sea */
export const RIVER = [
    [ 61, -63, 3.4 ], [ 57, -54, 3.6 ], [ 48, -44, 3.4 ], [ 36, -37, 3.6 ], [ 21, -37, 4 ], [ 6, -31, 4.2 ], [ -10, -27, 4.6 ],
    [ -26, -24, 5 ], [ -40, -25, 5.6 ], [ -54, -30, 6.4 ], [ -72, -36, 8 ],
]

/** The lake with the fountains */
const LAKE = [ [ 7, 14 ], [ 11, 3 ], [ 22, -1 ], [ 31, 5 ], [ 34, 15 ], [ 25, 21 ], [ 17, 19 ], [ 11, 21 ] ]

export const MOUNTAIN = { x: 76, z: -84, radius: 40, height: 27 }

export const SECOND_MOUNTAIN = { x: 60, z: -80, radius: 24, height: 13 }

/** The race track goes over it */
export const HILL = { x: 104, z: 108, radius: 37, height: 5 }

/** Pool on the mountain that feeds the waterfall, the edge it falls from and where it lands */
export const FALL = { pool: [ 64.5, -72, 3.4 ], lip: [ 63.38, -68.79 ], foot: [ 62.6, -66.55 ], height: 8, level: 7.92 }

export const DUNES = [ { x: 104, z: 20, radius: 42, height: 4.8 }, { x: 80, z: 30, radius: 28, height: 3 }, { x: 72, z: -20, radius: 24, height: 2.6 } ]

/** Round flat places: [ x, z, radius, surface ] */
export const PADS = {
    landing: { x: 16, z: 28, radius: 9, paved: 1 },
    projects: { x: -2, z: -14, radius: 8, paved: 1 },
    lab: { x: -28, z: -73, radius: 9, paved: 1 },
    summit: { x: 69, z: -85, radius: 6, height: 12.4, paved: 0 },
    bowling: { x: 74, z: 32, radius: 15, paved: 0 },
    paddock: { x: 39, z: 90, radius: 11, paved: 1 },
    marina: { x: -22, z: -13, radius: 9, paved: 1 },
    cookie: { x: 6, z: 48, radius: 5, paved: 0 },
    achievements: { x: 2, z: 91, radius: 7, paved: 0 },
    altar: { x: 66, z: -40, radius: 8, height: 0.8, paved: 0, middle: 0 },
    garage: { x: 50, z: 39, radius: 9.6, paved: 1 },
}

/** How close to the middle of the altar a car is gone */
export const ALTAR_REACH = 2

/** Old town, everything in there stands on stone */
export const MEDINA = { x: -28, z: -73, radius: 27 }

const build = (road) =>
{
    const hasHeights = road.points[0].length === 3
    const samples = sampleCurve(road.points, road.closed)
    return { ...road, closed: !!road.closed, hasHeights, samples, ...measure(samples, road.closed) }
}

export const roads = ROADS.map(build)

export const road = (name) => roads.find(_road => _road.name === name)

export const coast = {
    mainland: sampleCurve(MAINLAND, true, 1.5),
    lake: sampleCurve(LAKE, true),
    river: sampleCurve(RIVER),
    crescent: road('crescent').samples,
    trunk: [ [ -34, 22 ], [ -116, 22 ] ],
    fronds: PALM.frondRoots.flatMap(root => [ -1, 1 ].map(side => sampleCurve(frondPoints(root, side)))),
}

/** Place on a road after a part (0 to 1) of its length, `side` meters to the right of it */
export function along(name, part, side = 0)
{
    const { samples, lengths, total, closed } = road(name)
    const target = (closed ? ((part % 1) + 1) % 1 : clamp(part, 0, 1)) * total

    let index = lengths.findIndex(length => length > target) - 1
    if(index < 0)
        index = closed ? samples.length - 1 : samples.length - 2

    const a = samples[index]
    const b = samples[(index + 1) % samples.length]
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const ratio = clamp((target - lengths[index]) / length, 0, 1)
    const directionX = (b[0] - a[0]) / length
    const directionZ = (b[1] - a[1]) / length

    return {
        x: a[0] + (b[0] - a[0]) * ratio - directionZ * side,
        z: a[1] + (b[1] - a[1]) * ratio + directionX * side,
        angle: Math.atan2(directionX, directionZ), // Rotation around y of something that looks to +z along the road
    }
}

/** What a car at a place on a road looks along: its nose points to +x at angle 0 */
const onRoad = (name, part, side = 0) =>
{
    const { x, z, angle } = along(name, part, side)
    return { x, z, angle: angle - Math.PI * 0.5 }
}

/** Where the car can appear */
export const RESPAWNS = {
    landing: { x: 19, z: 31, angle: Math.PI * 0.8 },
    projects: onRoad('boulevard', 0.44),
    lab: { x: -31, z: -69.5, angle: Math.PI * 0.75 },
    career: onRoad('pass', 0.02),
    summit: { x: 70.2, z: -83.8, angle: Math.PI * 0.75 },
    social: onRoad('palmGate', 0.3, 1.5),
    marina: { x: -19, z: -10, angle: Math.PI * 0.75 },
    bowling: { x: 82, z: 40, angle: Math.PI * 0.75 },
    circuit: onRoad('circuit', 0.1),
    cookie: { x: 4, z: 48, angle: Math.PI * 0.75 },
    achievements: { x: 12, z: 90, angle: Math.PI * 0.75 },
    altar: { x: 68.5, z: -30.5, angle: Math.PI * 0.58 },
    dunes: onRoad('desertRoad', 0.55),
    garage: { x: 54, z: 43, angle: Math.PI * 0.75 },
    testStrip: { x: PROVING.strip.from + 1.5, z: PROVING.strip.z, angle: 0 },
    driftPark: { x: 10, z: - 82.5, angle: - Math.PI * 0.25 },
}
