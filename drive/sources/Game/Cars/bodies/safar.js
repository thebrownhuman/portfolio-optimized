import { bar, BLACK, block, GREY, SHADE } from '../carKit.js'
import { addCells, addSlats } from './parts.js'

/**
 * What Safar gets on top of its model: power cells, and what it needs to go through deep water, a snorkel for the
 * air of the engine. That one is made like the rest of the car, square and in the same black, and lies on the body all
 * the way from the wing up the pillar of the windscreen.
 */
export function buildSafarExtras(kit)
{
    // Out of the wing, then up along the pillar
    kit.add('detail', block(0.3, 0.13, 0.09), { ...BLACK, at: [ 0.88, 0.16, 0.8 ] })
    kit.add('detail', bar([ [ 0.9, 0.19, 0.79 ], [ 0.68, 0.26, 0.79 ], [ 0.36, 0.62, 0.7 ], [ 0.34, 0.72, 0.7 ] ], 0.085, 0.085, { up: [ 0, 0, 1 ] }), BLACK)

    // Its head looks ahead
    kit.add('detail', block(0.19, 0.17, 0.16), { ...BLACK, at: [ 0.35, 0.78, 0.7 ] })
    kit.add('detail', block(0.02, 0.11, 0.11, { bevel: 0.004 }), { ...SHADE, at: [ 0.445, 0.78, 0.7 ] })
    addSlats(kit, 3, [ 0.45, 0.745, 0.7 ], [ 0.45, 0.815, 0.7 ], [ 0.02, 0.014, 0.11 ], { mirror: false, look: GREY })

    // Power cells in the bed, side by side
    addCells(kit, [ - 0.34, 0, 0.34 ].map((z) => [ - 0.76, 0.156, z ]), { size: 0.265, bus: - 1.06, end: - 1.14 })

    // Exhausts under the back
    kit.add('detail', block(0.4, 0.11, 0.13), { ...GREY, at: [ - 1.24, - 0.3, 0.42 ], mirror: true })
    kit.add('detail', block(0.02, 0.06, 0.08, { bevel: 0.004 }), { ...SHADE, at: [ - 1.44, - 0.3, 0.42 ], mirror: true })
}
