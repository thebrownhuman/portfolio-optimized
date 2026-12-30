import { clamp } from '../utilities/maths.js'

/** Loose things in the water, like crates and letters. A car does that on its own, see wading.js */
export const FLOATING = {
    lift: 2.1, // Weights it lifts when all of it is under water. Below 1 it sinks
    drag: 1.3, // How fast it gets the speed of the water, per second
    bobbing: 3.2, // The same up and down
    turning: 1.8, // Damping of its turns when all of it is under water
    ballast: 0.3, // What is in them lies at the bottom, or a cube would float on one of its edges. As a share of half their height
}

const CORNERS = [ - 1, 1 ].flatMap(x => [ - 1, 1 ].flatMap(y => [ - 1, 1 ].map(z => [ x, y, z ])))

/** Half sizes of a shape as Physics.js describes it */
function getHalf({ shape, parameters })
{
    if(shape === 'cuboid')
        return parameters

    if(shape === 'ball')
        return [ parameters[0], parameters[0], parameters[0] ]

    if(shape === 'cylinder')
        return [ parameters[1], parameters[0], parameters[1] ]

    // Points of a hull, and nothing else moves
    const half = [ 0, 0, 0 ]
    parameters[0].forEach((value, i) => half[i % 3] = Math.max(half[i % 3], Math.abs(value)))
    return half
}

/**
 * Where water lifts a body: eight points inside of it, a bit further up than its middle.
 * `size` is how many metres of water it takes from dry to all under water at one of them
 */
export function getFloats(colliders)
{
    const min = [ Infinity, Infinity, Infinity ]
    const max = [ - Infinity, - Infinity, - Infinity ]

    for(const collider of colliders)
    {
        const half = getHalf(collider)
        const middle = collider.position ? [ collider.position.x, collider.position.y, collider.position.z ] : [ 0, 0, 0 ]

        for(let axis = 0; axis < 3; axis++)
        {
            min[axis] = Math.min(min[axis], middle[axis] - half[axis])
            max[axis] = Math.max(max[axis], middle[axis] + half[axis])
        }
    }

    const half = min.map((value, axis) => (max[axis] - value) / 2)

    return {
        points: CORNERS.map(corner => corner.map((side, axis) => (min[axis] + max[axis]) / 2 + half[axis] * (side / 2 + (axis === 1 ? FLOATING.ballast : 0)))),
        size: Math.min(...half) * 2,
        radius: Math.hypot(...min.map((value, axis) => Math.max(- value, max[axis]))),
    }
}

/** How much of a float is under water, 0 to 1 */
export const getSoaked = (depth, size) => clamp(depth / size + 0.5, 0, 1)
