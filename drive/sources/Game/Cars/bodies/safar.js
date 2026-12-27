import { box, rod, tube } from '../carKit.js'

const BLACK = { color: '#191714', roughness: 0.8 }
const STEEL = { color: '#8d8a86', roughness: 0.32, metalness: 0.85 }

/**
 * What Safar needs to go through deep water: a snorkel for the air of the engine. It lies along the pillar of
 * the windscreen, like on every off-roader, and its head is a hand above the roof.
 */
export function buildSafarExtras(kit)
{
    // From the wing up along the pillar
    kit.add('detail', box(0.2, 0.1, 0.05, { taper: 0.8 }), { ...BLACK, at: [ 0.95, 0.2, 0.83 ] })
    kit.add('detail', tube([ [ 0.96, 0.2, 0.85 ], [ 0.8, 0.25, 0.86 ], [ 0.62, 0.36, 0.83 ], [ 0.45, 0.53, 0.77 ], [ 0.36, 0.64, 0.74 ], [ 0.34, 0.74, 0.735 ] ], 0.042, { sides: 8, steps: 22 }), BLACK)

    // Its head looks ahead
    kit.add('detail', box(0.13, 0.12, 0.11, { taperX: 0.75, taperZ: 0.85, lean: - 0.01 }), { ...BLACK, at: [ 0.355, 0.78, 0.735 ] })
    for(const y of [ 0.75, 0.78, 0.81 ])
        kit.add('detail', box(0.012, 0.01, 0.08), { ...STEEL, at: [ 0.42 - (y - 0.75) * 0.25, y, 0.735 ] })

    // Exhausts under the back
    kit.add('detail', rod([ - 1.1, - 0.3, 0.42 ], [ - 1.44, - 0.31, 0.42 ], 0.045, { sides: 10 }), { ...STEEL, mirror: true })
}
