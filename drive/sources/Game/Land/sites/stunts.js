import { BRICKS, EXPLOSIVES, RAMPS } from '../stunts.js'
import { flag } from './race.js'

const STEPS = 10
const WOOD = '#b27a45'
const STEEL = '#c9ced2'

/** Ramps to jump from, and room for what can be crashed into */
export function buildStunts(site)
{
    const { kit, height } = site

    for(const ramp of RAMPS)
    {
        const [ s, c ] = [ Math.sin(ramp.angle), Math.cos(ramp.angle) ]
        const ground = height(ramp.x - s * ramp.length / 2, ramp.z - c * ramp.length / 2)
        site.take(ramp.x + s * 5, ramp.z + c * 5, ramp.angle, ramp.width + 2, ramp.length + 30) // To drive up and to land
        kit.at(ramp.x, ground, ramp.z, ramp.angle, () => buildRamp(kit, ramp))
    }

    for(const { x, z } of EXPLOSIVES)
        site.take(x, z, 0, 2, 2)
    for(const { x, z } of BRICKS)
        site.take(x, z, 0, 2.4, 2.4)
}

/** Planks on a steel frame. Flat at its foot, steeper and steeper to its lip */
function buildRamp(kit, { width, length, rise })
{
    const up = (z) => Math.max(0, z / length + 0.5) ** 1.7 * rise
    const deck = (width, from, to, lift) => (u, v) =>
    {
        const z = from + (to - from) * v
        return [ (0.5 - u) * width, up(z) + lift, z ]
    }
    const half = length / 2

    // What the wheels touch
    const corners = Array.from({ length: STEPS + 1 }, (_, i) => - half + length * i / STEPS)
        .flatMap(z => [ kit.toWorld(- width / 2, up(z) - 0.02, z), kit.toWorld(width / 2, up(z) - 0.02, z) ])
    kit.ground(corners, Array.from({ length: STEPS }, (_, i) => [ i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3 ]).flat())

    // Nobody drives in from behind or from the side
    for(let i = 4; i < STEPS; i++)
    {
        const z = - half + length * i / STEPS
        const low = up(z) - 0.12
        kit.block(0, - 0.5, z + length / STEPS / 2, width - 0.2, low + 0.5, length / STEPS)
    }

    kit.surface(6, 10, deck(width, - half, half, 0), WOOD, 'wood', { sizeU: width, sizeV: length, edges: true })
    kit.surface(4, 10, (u, v) => deck(width, - half, half, - 0.12)(1 - u, v), WOOD, 'wood', { sizeU: width, sizeV: length })
    for(const side of [ - 1, 1 ])
    {
        const x = side * width / 2
        kit.surface(10, 1, (u, v) =>
        {
            const z = (side > 0 ? 0.5 - u : u - 0.5) * length
            return [ x, up(z) - 0.14 + v * 0.16, z ]
        }, '#e8b21e', 'plain', { sizeU: length, sizeV: 0.16 })

        for(const part of [ 0.5, 0.75, 0.97 ])
        {
            const z = (part - 0.5) * length
            kit.tube([ [ x * 0.94, - 0.6, z ], [ x * 0.94, up(z) - 0.1, z ] ], 0.06, STEEL, 'metal', 6)
        }
        kit.tube([ [ x * 0.94, 0.05, 0 ], [ x * 0.94, up(half * 0.94) - 0.14, half * 0.94 ] ], 0.04, STEEL, 'metal', 5)
        kit.at(side * (width / 2 + 0.55), 0, - half + 0.3, 0, () => flag(kit, '#e8b21e'))
        kit.box(x * 0.97, up(half) - 0.2, half + 0.03, 0.2, 0.2, 0.06, '#ffb35c', 'glow')
    }
    kit.tube([ [ - width * 0.47, 0, half * 0.94 ], [ width * 0.47, up(half * 0.94) - 0.14, half * 0.94 ] ], 0.04, STEEL, 'metal', 5)
    kit.tube([ [ width * 0.47, 0, half * 0.94 ], [ - width * 0.47, up(half * 0.94) - 0.14, half * 0.94 ] ], 0.04, STEEL, 'metal', 5)

    // Lip in red and white
    const parts = 8
    for(let i = 0; i < parts; i++)
        kit.surface(1, 2, (u, v) => deck(width, half * 0.86, half, 0.012)((i + u) / parts, v), i % 2 ? '#f2f2ee' : '#c4281f', 'plain')

    // Arrows that point to the jump
    for(let i = 0; i < 3; i++)
    {
        for(const side of [ - 1, 1 ])
        {
            kit.surface(4, 1, (u, v) =>
            {
                const x = side * (side > 0 ? 1 - u : u) * width * 0.27
                const z = (- 0.27 + i * 0.2) * length - Math.abs(x) * 0.75 + v * 0.42
                return [ x, up(z) + 0.014, z ]
            }, '#f4f2ea', 'plain')
        }
    }

    kit.lamp(0, up(half) + 0.6, half, 7, '#ffb35c', 0.8)
}
