import { bar, BLACK, block, GREY, SHADE } from '../carKit.js'
import { addCells, addSlats } from './parts.js'

/**
 * What Safar gets on top of its model: power cells, and what it needs to go through deep water, a snorkel for the
 * air of the engine. That one is made like the rest of the car, square and in the same black. It stands on the wing,
 * against the bonnet, and touches the body all the way: the side is at z = 0.64, the roof at y = 0.65.
 */
export function buildSafarExtras(kit)
{
    // Out of the wing, then up on the pillar of the windscreen
    kit.add('detail', block(0.3, 0.2, 0.14, { taperX: 0.8 }), { ...BLACK, at: [ 0.88, 0.08, 0.7 ] })
    kit.add('detail', bar([ [ 0.86, 0.13, 0.685 ], [ 0.69, 0.18, 0.685 ], [ 0.5, 0.44, 0.67 ], [ 0.36, 0.6, 0.645 ], [ 0.34, 0.72, 0.64 ] ], 0.095, 0.095, { up: [ 0, 0, 1 ] }), BLACK)

    // Clamps hold it there
    kit.add('detail', block(0.05, 0.13, 0.13), { ...GREY, at: [ 0.6, 0.303, 0.67 ], turn: [ 0, 0, - 0.94 ] })
    kit.add('detail', block(0.05, 0.13, 0.13), { ...GREY, at: [ 0.42, 0.531, 0.65 ], turn: [ 0, 0, - 0.85 ] })

    // Its head sits on the edge of the roof and looks ahead
    kit.add('detail', block(0.2, 0.18, 0.17), { ...BLACK, at: [ 0.35, 0.745, 0.625 ] })
    kit.add('detail', block(0.02, 0.12, 0.12, { bevel: 0.004 }), { ...SHADE, at: [ 0.45, 0.745, 0.625 ] })
    addSlats(kit, 3, [ 0.455, 0.71, 0.625 ], [ 0.455, 0.78, 0.625 ], [ 0.02, 0.014, 0.12 ], { mirror: false, look: GREY })

    // Power cells in the bed, side by side
    addCells(kit, [ - 0.34, 0, 0.34 ].map((z) => [ - 0.76, 0.156, z ]), { size: 0.265, bus: - 1.06, end: - 1.14 })

    // Exhausts under the back
    kit.add('detail', block(0.4, 0.11, 0.13), { ...GREY, at: [ - 1.24, - 0.3, 0.42 ], mirror: true })
    kit.add('detail', block(0.02, 0.06, 0.08, { bevel: 0.004 }), { ...SHADE, at: [ - 1.44, - 0.3, 0.42 ], mirror: true })
}
