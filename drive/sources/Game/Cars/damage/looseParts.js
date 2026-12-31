/**
 * What a crash can tear off. A part is everything that lies completely in one of its boxes,
 * [ x, y, z ] to [ x, y, z ] in the space of the car.
 */

const other = ([ ax, ay, az, bx, by, bz ]) => [ ax, ay, - bz, bx, by, - az ]

/** The same on the left and on the right */
const both = (box) => [ box, other(box) ]

/** One part on each side */
const pair = (name, ...boxes) => [ { name, boxes }, { name, boxes: boxes.map(other) } ]

export const LOOSE_PARTS = {
    safar: [
        ...pair('mirror', [ 0.35, 0.09, 0.6, 0.6, 0.27, 0.96 ]),
        { name: 'snorkel', boxes: [ [ 0.2, 0.05, 0.53, 0.9, 0.85, 0.75 ], [ 0.7, - 0.04, 0.6, 1.05, 0.2, 0.79 ] ] },
        { name: 'roofLamps', boxes: [ [ 0.08, 0.55, - 0.5, 0.31, 0.74, 0.5 ] ] },
        { name: 'lip', boxes: [ [ - 0.66, 0.53, - 0.32, - 0.52, 0.67, 0.32 ] ] },
        { name: 'exhaust', boxes: [ [ - 1.48, - 0.37, 0.33, - 1.02, - 0.23, 0.51 ] ] },
        ...pair('box', [ - 1.26, 0.03, 0.62, - 0.87, 0.23, 0.78 ]),
    ],
    bijli: [
        ...pair('mirror', [ 0.4, 0, 0.74, 0.6, 0.16, 1 ]),
        { name: 'wing', boxes: [ [ - 2.1, 0.3, - 0.9, - 1.5, 0.5, 0.9 ], ...both([ - 2.2, 0.15, 0.8, - 1.5, 0.6, 1 ]), ...both([ - 1.95, - 0.05, 0.4, - 1.45, 0.4, 0.52 ]) ] },
        { name: 'bumper', boxes: [ [ 1.35, - 1.05, - 1.05, 2.2, - 0.52, 1.05 ] ] },
        { name: 'diffuser', boxes: [ [ - 2.15, - 1, - 0.85, - 1.45, - 0.42, 0.85 ] ] },
        { name: 'scoop', boxes: [ [ - 0.72, 0.25, - 0.25, 0.1, 0.6, 0.25 ] ] },
    ],
    sherni: [
        ...pair('mirror', [ 0.4, 0.14, 0.73, 0.6, 0.35, 1.13 ]),
        { name: 'roofLamps', boxes: [ [ - 0.02, 0.72, - 0.64, 0.26, 0.96, 0.64 ] ] },
        { name: 'bumper', boxes: [ [ 1.45, - 1, - 1.1, 2.25, - 0.4, 1.1 ] ] },
        { name: 'rearBumper', boxes: [ [ - 2.2, - 1, - 1, - 1.45, - 0.3, 1 ] ] },
        ...pair('step', [ - 0.55, - 0.95, 0.9, 0.55, - 0.7, 1.1 ]),
    ],
    haathi: [
        ...pair('mirror', [ 0.5, 0.6, 0.71, 0.72, 0.85, 1.15 ]),
        { name: 'roofLamps', boxes: [ [ 0.2, 1.14, - 0.7, 0.52, 1.43, 0.7 ] ] },
        { name: 'bullBar', boxes: [ [ 2, - 0.16, - 0.46, 2.25, 0.46, 0.46 ] ] },
        ...pair('tusk', [ 1.9, - 0.26, 0.5, 2.65, 0.2, 0.8 ]),
        ...pair('exhaust', [ - 0.9, 0.4, 0.74, - 0.55, 1.3, 1 ]),
        ...pair('step', [ - 0.3, - 0.46, 0.95, 0.3, 0.05, 1.17 ]),
    ],
    raftaar: [
        ...pair('mirror', [ 0.38, - 0.16, 0.24, 0.56, 0.06, 0.62 ]),
        { name: 'frontWing', boxes: [ [ 1.7, - 0.9, - 1.05, 2.3, - 0.76, 1.05 ], ...both([ 1.5, - 0.9, 0.19, 2.35, - 0.46, 1.05 ]), ...both([ 1.88, - 0.88, 0.08, 2.12, - 0.64, 0.18 ]) ] },
        { name: 'rearWing', boxes: [ [ - 2.3, 0.2, - 0.8, - 1.6, 0.6, 0.8 ], [ - 2.2, - 0.4, - 0.7, - 1.8, - 0.3, 0.7 ], ...both([ - 2.3, - 0.64, 0.6, - 1.5, 0.65, 0.8 ]), ...both([ - 2, - 0.32, 0.05, - 1.5, 0.34, 0.15 ]) ] },
    ],
}

/** Faces that hang together are one piece */
function getPieces(position, spots)
{
    const above = Uint32Array.from(spots, (_, i) => i)
    const find = (i) =>
    {
        while(above[i] !== i)
            i = above[i] = above[above[i]]
        return i
    }

    for(let i = 0; i < spots.length; i += 3)
    {
        above[find(spots[i])] = find(spots[i + 1])
        above[find(spots[i + 1])] = find(spots[i + 2])
    }

    const pieces = new Map()
    for(let i = 0; i < spots.length; i++)
    {
        const root = find(spots[i])
        if(!pieces.has(root))
            pieces.set(root, { faces: [], box: [ Infinity, Infinity, Infinity, - Infinity, - Infinity, - Infinity ] })

        const { faces, box } = pieces.get(root)
        if(i % 3 === 0)
            faces.push(i / 3)
        for(let axis = 0; axis < 3; axis++)
        {
            box[axis] = Math.min(box[axis], position[i * 3 + axis])
            box[axis + 3] = Math.max(box[axis + 3], position[i * 3 + axis])
        }
    }

    return [ ...pieces.values() ]
}

const holds = (outer, inner) => [ 0, 1, 2 ].every((axis) => inner[axis] >= outer[axis] && inner[axis + 3] <= outer[axis + 3])

/**
 * Which faces belong to which part
 * @returns {{ faces: number[], box: number[], part: object | undefined }[]}
 */
export function sortPieces(position, spots, parts)
{
    return getPieces(position, spots).map((piece) => ({ ...piece, part: parts.find(({ boxes }) => boxes.some((box) => holds(box, piece.box))) }))
}
