import { box, rod, tube } from '../carKit.js'

const BLACK = { color: '#191714', roughness: 0.8 }
const STEEL = { color: '#8d8a86', roughness: 0.32, metalness: 0.85 }
const SHIELD = { color: '#2b2621', roughness: 0.6, metalness: 0.3 }

/** Where the smoke comes out, on both sides */
export const STACK = [ - 0.62, 1.62, 0.8 ]

/**
 * What Safar needs to go through deep water: a snorkel along the windscreen for the air of the engine,
 * and exhausts that end above the roof
 */
export function buildSafarExtras(kit)
{
    // Snorkel, from the wing up along the pillar
    kit.add('detail', box(0.26, 0.16, 0.12, { taper: 0.8 }), { ...BLACK, at: [ 1.0, 0.27, 0.86 ] })
    kit.add('detail', tube([ [ 1.02, 0.27, 0.9 ], [ 0.84, 0.38, 0.92 ], [ 0.62, 0.62, 0.86 ], [ 0.38, 0.94, 0.79 ], [ 0.31, 1.2, 0.77 ], [ 0.31, 1.36, 0.77 ] ], 0.06, { sides: 8, steps: 22 }), BLACK)
    for(const [ x, y, z, lean ] of [ [ 0.72, 0.51, 0.87, 0.9 ], [ 0.36, 1.0, 0.77, 0.15 ] ])
        kit.add('detail', box(0.16, 0.05, 0.2), { ...SHIELD, at: [ x, y, z ], turn: [ 0, 0, lean ] })

    // Its head looks ahead
    kit.add('detail', box(0.2, 0.2, 0.17, { taperX: 0.7, taperZ: 0.85, lean: - 0.02 }), { ...BLACK, at: [ 0.33, 1.45, 0.77 ] })
    for(const y of [ 1.4, 1.45, 1.5 ])
        kit.add('detail', box(0.02, 0.016, 0.13), { ...STEEL, at: [ 0.43 - (y - 1.4) * 0.3, y, 0.77 ] })

    // Exhausts behind the cabin
    const [ x, top, z ] = STACK
    const pipe = { ...STEEL, mirror: true }
    kit.add('detail', tube([ [ x + 0.05, - 0.2, z - 0.05 ], [ x, 0.05, z ], [ x, 0.5, z ], [ x, top - 0.2, z ], [ x - 0.05, top - 0.04, z ], [ x - 0.13, top + 0.04, z ] ], 0.058, { sides: 10, steps: 26 }), pipe)
    kit.add('detail', rod([ x, 0.42, z ], [ x, 1.12, z ], 0.092, { sides: 10 }), { ...SHIELD, mirror: true })
    for(const y of [ 0.42, 0.77, 1.12 ])
        kit.add('detail', rod([ x, y - 0.018, z ], [ x, y + 0.018, z ], 0.102, { sides: 10 }), pipe)
    kit.add('detail', rod([ x, 0.6, z ], [ x + 0.1, 0.6, z - 0.22 ], 0.025, { sides: 6 }), { ...SHIELD, mirror: true })
}
