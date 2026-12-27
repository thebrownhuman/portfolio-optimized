import { ball, box, drum, ring, rod, Shell, slab, tube } from '../carKit.js'
import { addWheel } from './wheels.js'

/**
 * Racer with open wheels, two big wings and somebody inside
 */
export function buildRaftaar(kit, { wheels })
{
    const carbon = { color: '#22242b', roughness: 0.55 }
    const dark = { color: '#0d0e12', roughness: 0.9 }
    const white = { color: '#f4f4f1', roughness: 0.5 }
    const metal = { color: '#c9ced6', metalness: 0.7, roughness: 0.35 }

    // Nose, cockpit and engine in one piece
    const tub = new Shell({
        from: - 1.95, to: 2.12,
        sill: [ [ - 1.95, - 0.5 ], [ - 1.3, - 0.68 ], [ - 0.4, - 0.74 ], [ 0.8, - 0.74 ], [ 1.5, - 0.66 ], [ 2.12, - 0.62 ] ],
        shoulder: [ [ - 1.95, - 0.36 ], [ - 1.2, - 0.3 ], [ - 0.4, - 0.24 ], [ 0.5, - 0.27 ], [ 1.2, - 0.36 ], [ 2.12, - 0.56 ] ],
        deck: [ [ - 1.95, - 0.32 ], [ - 1.2, - 0.12 ], [ - 0.6, 0.06 ], [ - 0.3, - 0.08 ], [ 0.1, - 0.2 ], [ 0.7, - 0.2 ], [ 1.2, - 0.29 ], [ 2.12, - 0.51 ] ],
        foot: [ [ - 1.95, 0.1 ], [ - 0.6, 0.34 ], [ 0.6, 0.32 ], [ 1.3, 0.2 ], [ 2.12, 0.1 ] ],
        belly: [ [ - 1.95, 0.12 ], [ - 0.6, 0.36 ], [ 0.6, 0.35 ], [ 1.3, 0.23 ], [ 2.12, 0.12 ] ],
        width: [ [ - 1.95, 0.08 ], [ - 1.2, 0.2 ], [ - 0.4, 0.32 ], [ 0.5, 0.32 ], [ 1.3, 0.2 ], [ 2.12, 0.1 ] ],
        inner: 0.55, crown: 0.6,
    })
    kit.add('paint', tub.skin({ step: 0.08 }), { mirror: true, crease: 1.1 })
    kit.add('detail', tub.cap(true), { ...white, mirror: true })
    kit.add('detail', tub.cap(false), { ...dark, mirror: true })

    // White over the nose, a line down the sides
    kit.add('detail', tub.panel(1.52, 2.115, 0.3, 1, { offset: 0.008, rows: 8 }), { ...white, mirror: true, crease: 1.1 })
    kit.add('detail', tub.panel(0.75, 1.52, 0.86, 1, { offset: 0.008, rows: 3 }), { ...white, mirror: true, crease: 1.1 })

    // Side pods
    const pod = new Shell({
        from: - 1.25, to: 0.52,
        sill: - 0.78,
        shoulder: [ [ - 1.25, - 0.58 ], [ - 0.6, - 0.38 ], [ 0.2, - 0.3 ], [ 0.52, - 0.32 ] ],
        deck: [ [ - 1.25, - 0.5 ], [ - 0.6, - 0.3 ], [ 0.2, - 0.24 ], [ 0.52, - 0.27 ] ],
        foot: [ [ - 1.25, 0.32 ], [ - 0.6, 0.56 ], [ 0.1, 0.72 ], [ 0.52, 0.72 ] ],
        belly: [ [ - 1.25, 0.34 ], [ - 0.6, 0.62 ], [ 0.1, 0.78 ], [ 0.52, 0.78 ] ],
        width: [ [ - 1.25, 0.26 ], [ - 0.6, 0.5 ], [ 0.1, 0.66 ], [ 0.52, 0.68 ] ],
        inner: 0.7, crown: 0.8,
    })
    kit.add('paint', pod.skin({ step: 0.1 }), { mirror: true, crease: 1.1 })
    kit.add('detail', pod.cap(true), { ...dark, mirror: true })
    kit.add('detail', pod.line([ [ 0.51, 0.02 ], [ 0.51, 0.3 ], [ 0.51, 0.6 ], [ 0.51, 0.8 ] ], 0.028), { ...carbon, mirror: true })
    kit.add('detail', pod.panel(- 0.9, 0.36, 0.22, 0.4, { offset: 0.01, rows: 2 }), { ...white, mirror: true, crease: 1.1 })

    // Floor
    kit.add('detail', slab([ [ - 1.5, - 0.5 ], [ - 1.1, - 0.78 ], [ 0.3, - 0.86 ], [ 0.75, - 0.4 ], [ 0.75, 0.4 ], [ 0.3, 0.86 ], [ - 1.1, 0.78 ], [ - 1.5, 0.5 ] ], 0, 0.035), { ...carbon, at: [ 0, - 0.8, 0 ], turn: [ - Math.PI * 0.5, 0, 0 ] })

    // Cockpit: opening, helmet, halo
    kit.add('detail', drum(0.24, 0.05, { sides: 24 }), { ...dark, at: [ 0.02, - 0.15, 0 ], turn: [ Math.PI * 0.5, 0, 0 ], scale: [ 1.5, 1, 1 ] })
    kit.add('detail', ball(0.17, 18), { color: '#ffd23c', roughness: 0.35, at: [ - 0.06, - 0.02, 0 ] })
    kit.add('detail', ball(0.172, 18), { ...dark, roughness: 0.15, at: [ - 0.035, - 0.01, 0 ], scale: [ 0.96, 0.42, 0.94 ] })
    kit.add('detail', tube([ [ - 0.34, 0.0, 0.27 ], [ 0.0, 0.1, 0.27 ], [ 0.3, 0.1, 0.17 ], [ 0.4, 0.08, 0 ], [ 0.3, 0.1, - 0.17 ], [ 0.0, 0.1, - 0.27 ], [ - 0.34, 0.0, - 0.27 ] ], 0.034, { sides: 8, steps: 40 }), carbon)
    kit.add('detail', rod([ 0.4, 0.08, 0 ], [ 0.56, - 0.2, 0 ], 0.026), carbon)

    // Air box over the head and the fin behind it
    kit.add('paint', box(0.42, 0.34, 0.3, { taper: 0.72, lean: - 0.06 }), { at: [ - 0.5, 0.08, 0 ] })
    kit.add('detail', slab([ [ - 0.09, 0.02 ], [ 0.09, 0.02 ], [ 0.075, 0.17 ], [ - 0.075, 0.17 ] ], 0, 0.02), { ...dark, at: [ - 0.31, 0.03, 0 ], turn: [ 0, Math.PI * 0.5, 0 ] })
    kit.add('paint', slab([ [ - 1.72, - 0.34 ], [ - 0.6, - 0.1 ], [ - 0.6, 0.22 ], [ - 0.8, 0.22 ], [ - 1.72, 0.04 ] ], 0, 0.03))
    kit.add('detail', rod([ - 0.52, 0.24, 0 ], [ - 0.52, 0.32, 0 ], 0.02), carbon)
    kit.add('detail', box(0.1, 0.05, 0.14), { color: '#ffd23c', at: [ - 0.52, 0.34, 0 ] })

    // Front wing: three blades and the plates at their ends
    for(const [ x, y, depth, turn, look ] of [ [ 2.1, - 0.78, 0.26, 0.05, white ], [ 1.92, - 0.73, 0.18, 0.28, null ], [ 1.78, - 0.67, 0.13, 0.5, carbon ] ])
        kit.add(look ? 'detail' : 'paint', box(depth, 0.022, 1.84), { ...look, at: [ x, y, 0 ], turn: [ 0, 0, - turn ] })
    kit.add('paint', slab([ [ - 0.28, - 0.1 ], [ 0.26, - 0.1 ], [ 0.18, 0.06 ], [ - 0.28, 0.17 ] ], 0.92, 0.03), { at: [ 1.96, - 0.74, 0 ], mirror: true })
    kit.add('detail', rod([ 2.05, - 0.6, 0.09 ], [ 2.06, - 0.77, 0.12 ], 0.022), { ...carbon, mirror: true })

    // Rear wing
    kit.add('paint', box(0.36, 0.035, 1.3, { taperX: 0.8 }), { at: [ - 1.92, 0.2, 0 ], turn: [ 0, 0, - 0.12 ] })
    kit.add('detail', box(0.2, 0.03, 1.3), { ...white, at: [ - 2.08, 0.3, 0 ], turn: [ 0, 0, - 0.6 ] })
    kit.add('detail', slab([ [ - 0.28, - 0.62 ], [ 0.12, - 0.62 ], [ 0.24, - 0.05 ], [ 0.24, 0.12 ], [ - 0.3, 0.2 ] ], 0.66, 0.03), { ...carbon, at: [ - 1.94, 0.2, 0 ], mirror: true })
    kit.add('detail', rod([ - 1.78, - 0.42, 0.06 ], [ - 1.94, 0.18, 0.06 ], 0.026), { ...carbon, mirror: true })
    kit.add('detail', box(0.2, 0.03, 1.28), { ...carbon, at: [ - 1.98, - 0.44, 0 ] })

    // Tail: rain light, stop light, pipe
    kit.add('detail', drum(0.075, 0.24, { sides: 18 }), { ...metal, at: [ - 1.98, - 0.33, 0 ], turn: [ 0, Math.PI * 0.5, 0 ] })
    kit.add('tailLights', box(0.04, 0.16, 0.08), { at: [ - 2.0, - 0.55, 0 ] })
    kit.add('stopLights', box(0.03, 0.42, 0.025), { at: [ - 2.225, 0.14, 0.66 ], mirror: true })
    kit.add('backLights', box(0.04, 0.05, 0.2), { at: [ - 2.0, - 0.68, 0 ] })
    kit.add('headLights', box(0.05, 0.03, 0.14), { at: [ 2.13, - 0.6, 0 ] })

    // Arms of the suspension
    for(const [ x, inner, lean ] of [ [ wheels.front, 0.2, 0.3 ], [ wheels.back, 0.18, 0.34 ] ])
        for(const [ y, end ] of [ [ - 0.42, wheels.y + 0.14 ], [ - 0.64, wheels.y - 0.1 ] ])
            for(const side of [ - 1, 1 ])
                kit.add('detail', rod([ x + side * lean, y, inner ], [ x, end, wheels.z - wheels.width * 0.45 ], 0.02, { sides: 6 }), { ...carbon, mirror: true })

    // Mirrors
    kit.add('detail', rod([ 0.42, - 0.28, 0.3 ], [ 0.42, - 0.12, 0.5 ], 0.014), { ...carbon, mirror: true })
    kit.add('paint', box(0.08, 0.08, 0.17), { at: [ 0.42, - 0.1, 0.54 ], mirror: true })

    kit.add('blinkerLeft', box(0.05, 0.03, 0.12), { at: [ 1.7, - 0.55, - 0.95 ] })
    kit.add('blinkerRight', box(0.05, 0.03, 0.12), { at: [ 1.7, - 0.55, 0.95 ] })

    addWheel(kit, { radius: wheels.radius, width: wheels.width, rim: wheels.radius * 0.6, spokes: 10, color: '#30323a', metalness: 0.4, band: '#ffd23c', dish: 0.2 })
    kit.add('hub', ring(wheels.radius * 0.3, 0.02), { ...metal, at: [ 0, 0, - wheels.width * 0.5 ] })
}
