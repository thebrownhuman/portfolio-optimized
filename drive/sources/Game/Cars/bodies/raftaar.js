import { bar, block, drum, GLASS, GREY, Hull, prism, SHADE } from '../carKit.js'
import { addAround, addCells, addCoil, addLamp, addMirror, addSlats, addStrip, addWheel } from './parts.js'

const CHALK = { color: '#eadfca', roughness: 0.6 }
const YELLOW = { color: '#ffc42e', roughness: 0.6 }

/**
 * Racer with open wheels, two big wings and somebody inside
 */
export function buildRaftaar(kit, { wheels, vehicle })
{
    // Nose and cockpit
    const tub = new Hull([
        [ [ - 1.72, - 0.62, 0.2 ], [ - 1.1, - 0.78, 0.34 ], [ 0.8, - 0.78, 0.32 ], [ 1.5, - 0.72, 0.2 ], [ 2.02, - 0.7, 0.15 ] ],
        [ [ - 1.72, - 0.48, 0.24 ], [ - 0.9, - 0.42, 0.38 ], [ 0.5, - 0.42, 0.38 ], [ 1.3, - 0.48, 0.27 ], [ 2.02, - 0.62, 0.18 ] ],
        [ [ - 1.72, - 0.32, 0.18 ], [ - 0.9, - 0.18, 0.32 ], [ 0.5, - 0.18, 0.32 ], [ 1.3, - 0.32, 0.21 ], [ 2.02, - 0.52, 0.13 ] ],
        [ [ - 1.72, - 0.28, 0 ], [ - 0.9, - 0.12, 0 ], [ 0.5, - 0.13, 0 ], [ 1.3, - 0.29, 0 ], [ 2.02, - 0.5, 0 ] ],
    ])
    kit.add('paint', tub.skin(), { mirror: true })
    kit.add('detail', tub.cap(true), { ...SHADE, mirror: true })
    kit.add('detail', tub.cap(false), { ...SHADE, mirror: true })
    kit.add('detail', tub.plate([ [ 1.36, 2.12 ], [ 1.96, 2.12 ], [ 1.96, 2.98 ], [ 1.36, 2.98 ] ], { lift: 0.014 }), { ...CHALK, mirror: true })
    kit.add('detail', block(0.14, 0.24, 0.34), { at: [ 2.02, - 0.61, 0 ] })
    addLamp(kit, 'headLights', [ 2.09, - 0.6, 0 ], [ 0.09, 0.22 ], { housing: 0, mirror: false })

    // Side pods with square mouths
    const pod = new Hull([
        [ [ - 1.2, - 0.78, 0.44 ], [ - 0.5, - 0.82, 0.78 ], [ 0.42, - 0.82, 0.82 ] ],
        [ [ - 1.2, - 0.6, 0.46 ], [ - 0.5, - 0.5, 0.86 ], [ 0.5, - 0.5, 0.9 ] ],
        [ [ - 1.2, - 0.5, 0.4 ], [ - 0.5, - 0.32, 0.78 ], [ 0.54, - 0.26, 0.84 ] ],
        [ [ - 1.2, - 0.46, 0.2 ], [ - 0.5, - 0.27, 0.3 ], [ 0.54, - 0.22, 0.3 ] ],
    ])
    kit.add('paint', pod.skin(), { mirror: true })
    kit.add('detail', pod.plate([ [ - 0.5, 2.14 ], [ 0.3, 2.14 ], [ 0.3, 2.62 ], [ - 0.5, 2.62 ] ], { lift: 0.014 }), { ...CHALK, mirror: true })
    kit.add('detail', block(0.12, 0.5, 0.56), { at: [ 0.48, - 0.53, 0.62 ], mirror: true })
    kit.add('detail', block(0.04, 0.3, 0.4), { ...SHADE, at: [ 0.54, - 0.5, 0.62 ], mirror: true })
    for(const y of [ - 0.42, - 0.5, - 0.58 ])
        kit.add('detail', block(0.05, 0.03, 0.4, { bevel: 0.006 }), { ...GREY, at: [ 0.55, y, 0.62 ], mirror: true })
    addSlats(kit, 4, [ - 0.96, - 0.46, 0.56 ], [ - 0.62, - 0.34, 0.6 ], [ 0.07, 0.05, 0.24 ], { turn: [ 0, 0, 0.3 ], isLit: true })

    // Floor with a kerb along its edge that glows
    kit.add('detail', block(2.1, 0.06, 1.78), { at: [ - 0.34, - 0.85, 0 ] })
    kit.add('detail', block(0.5, 0.06, 0.9), { at: [ 0.94, - 0.85, 0 ] })
    addStrip(kit, [ - 0.16, - 0.78, 0.9 ], [ 0.8, 0.05, 0.08 ])
    for(const x of [ 0.62, 0.74 ])
        kit.add('detail', block(0.04, 0.34, 0.1, { lean: - 0.08 }), { at: [ x, - 0.7, 0.68 ], mirror: true })

    // Cockpit: opening, driver, halo
    kit.add('detail', block(0.98, 0.06, 0.52), { at: [ 0.06, - 0.13, 0 ] })
    kit.add('detail', block(0.8, 0.06, 0.38), { ...SHADE, at: [ 0.08, - 0.105, 0 ] })
    kit.add('detail', block(0.2, 0.3, 0.42), { ...GREY, at: [ - 0.24, 0, 0 ] })
    kit.add('detail', block(0.3, 0.28, 0.28, { bevel: 0.07 }), { ...YELLOW, at: [ - 0.02, 0.06, 0 ] })
    kit.add('detail', block(0.1, 0.1, 0.25, { bevel: 0.025 }), { ...GLASS, at: [ 0.1, 0.08, 0 ] })
    kit.add('detail', block(0.31, 0.03, 0.06), { ...CHALK, at: [ - 0.02, 0.2, 0 ] })
    kit.add('detail', block(0.05, 0.16, 0.26), { at: [ 0.34, - 0.04, 0 ], turn: [ 0, 0, 0.5 ] })
    kit.add('detail', bar([ [ - 0.42, 0.12, 0.27 ], [ 0.16, 0.2, 0.27 ], [ 0.42, 0.17, 0.15 ], [ 0.42, 0.17, - 0.15 ], [ 0.16, 0.2, - 0.27 ], [ - 0.42, 0.12, - 0.27 ] ], 0.075, 0.075), {})
    kit.add('detail', bar([ [ 0.43, 0.17, 0 ], [ 0.62, - 0.16, 0 ] ], 0.07, 0.09), {})

    // Air box over the head and the spine behind it
    const spine = new Hull([
        [ [ - 1.62, - 0.32, 0.18 ], [ - 0.34, - 0.16, 0.3 ] ],
        [ [ - 1.62, - 0.22, 0.14 ], [ - 0.7, 0.12, 0.22 ], [ - 0.34, 0.16, 0.22 ] ],
        [ [ - 1.62, - 0.14, 0.05 ], [ - 0.74, 0.36, 0.13 ], [ - 0.38, 0.38, 0.14 ] ],
        [ [ - 1.62, - 0.13, 0 ], [ - 0.74, 0.37, 0 ], [ - 0.38, 0.4, 0 ] ],
    ])
    kit.add('paint', spine.skin(), { mirror: true })
    kit.add('detail', block(0.1, 0.3, 0.38, { taperZ: 0.8 }), { at: [ - 0.35, 0.28, 0 ] })
    kit.add('detail', block(0.04, 0.17, 0.22), { ...SHADE, at: [ - 0.3, 0.29, 0 ] })
    kit.add('detail', prism([ [ - 1.68, - 0.2 ], [ - 0.8, 0.3 ], [ - 0.8, 0.4 ], [ - 1.2, 0.36 ], [ - 1.68, 0.12 ] ], - 0.03, 0.03, 0.012), {})
    kit.add('detail', block(0.1, 0.07, 0.16), { ...YELLOW, at: [ - 0.5, 0.45, 0 ] })
    addSlats(kit, 3, [ - 1.2, - 0.12, 0.2 ], [ - 0.94, - 0.02, 0.23 ], [ 0.05, 0.16, 0.04 ], { turn: [ 0, 0, 0.3 ] })

    // Cells: one on each pod, one over the gearbox
    addCells(kit, vehicle, [ [ - 0.24, - 0.31, 0.56 ], [ - 1.42, - 0.2, 0 ], [ - 0.24, - 0.31, - 0.56 ] ], { scale: 0.75 })
    kit.add('detail', block(0.3, 0.06, 0.32), { at: [ - 0.24, - 0.27, 0.56 ], mirror: true })

    // Front wing: blades, and the plates at their ends
    kit.add('detail', prism([ [ 1.76, - 0.84 ], [ 2.24, - 0.86 ], [ 2.26, - 0.82 ], [ 1.8, - 0.78 ] ], - 0.98, 0.98, 0.012), {})
    kit.add('paint', prism([ [ 1.7, - 0.72 ], [ 2.0, - 0.79 ], [ 2.02, - 0.75 ], [ 1.72, - 0.66 ] ], 0.2, 0.96, 0.012), { mirror: true })
    kit.add('detail', prism([ [ 1.6, - 0.6 ], [ 1.78, - 0.69 ], [ 1.81, - 0.66 ], [ 1.63, - 0.55 ] ], 0.34, 0.96, 0.012), { ...CHALK, mirror: true })
    kit.add('detail', prism([ [ 1.56, - 0.88 ], [ 2.28, - 0.88 ], [ 2.28, - 0.74 ], [ 2.02, - 0.62 ], [ 1.6, - 0.48 ], [ 1.54, - 0.52 ] ], 0.94, 1.01, 0.018), { mirror: true })
    kit.add('detail', block(0.2, 0.2, 0.06), { at: [ 2.0, - 0.76, 0.13 ], mirror: true })
    addLamp(kit, 'headLights', [ 2.12, - 0.7, 0.72 ], [ 0.13, 0.2 ], { depth: 0.14 })

    // Rear wing
    kit.add('paint', prism([ [ - 2.12, 0.34 ], [ - 1.7, 0.24 ], [ - 1.66, 0.29 ], [ - 1.8, 0.35 ], [ - 2.1, 0.42 ] ], - 0.68, 0.68, 0.015), {})
    kit.add('detail', prism([ [ - 2.2, 0.48 ], [ - 2.02, 0.42 ], [ - 1.98, 0.46 ], [ - 2.18, 0.55 ] ], - 0.68, 0.68, 0.012), CHALK)
    kit.add('detail', prism([ [ - 2.12, - 0.6 ], [ - 1.84, - 0.6 ], [ - 1.6, 0 ], [ - 1.56, 0.34 ], [ - 1.78, 0.46 ], [ - 2.24, 0.6 ], [ - 2.24, 0 ] ], 0.67, 0.74, 0.02), { mirror: true })
    kit.add('detail', prism([ [ - 1.72, - 0.3 ], [ - 1.56, - 0.26 ], [ - 1.82, 0.28 ], [ - 1.98, 0.32 ] ], 0.07, 0.13, 0.012), { mirror: true })
    kit.add('detail', block(0.24, 0.05, 1.36), { at: [ - 1.96, - 0.36, 0 ] })
    addSlats(kit, 3, [ - 2.1, - 0.1, 0.745 ], [ - 1.98, 0.14, 0.745 ], [ 0.2, 0.04, 0.02 ], { look: GREY })

    // Tail: coil, square lamps, one fat pipe, fins under the floor
    kit.add('detail', block(0.3, 0.38, 0.52), { at: [ - 1.76, - 0.44, 0 ] })
    addCoil(kit, [ - 1.92, - 0.52, 0 ], { height: 0.15, width: 0.4, ribs: 5, frame: 0.04 })
    kit.add('detail', drum(0.09, 0.3, { sides: 8 }), { ...GREY, at: [ - 1.98, - 0.33, 0 ], turn: [ Math.PI / 2, 0, 0 ] })
    kit.add('detail', drum(0.065, 0.04, { sides: 8 }), { ...SHADE, at: [ - 2.12, - 0.33, 0 ], turn: [ Math.PI / 2, 0, 0 ] })
    addLamp(kit, 'tailLights', [ - 1.98, - 0.58, 0.44 ], [ 0.14, 0.18 ], { back: true })
    addLamp(kit, 'stopLights', [ - 2.24, 0.16, 0.705 ], [ 0.34, 0.03 ], { back: true, housing: 0 })
    addLamp(kit, 'backLights', [ - 1.98, - 0.72, 0 ], [ 0.06, 0.2 ], { back: true, mirror: false })
    addSlats(kit, 6, [ - 1.62, - 0.8, - 0.56 ], [ - 1.62, - 0.8, 0.56 ], [ 0.5, 0.18, 0.04 ], { mirror: false, turn: [ 0, 0, - 0.3 ] })

    // Arms of the suspension
    for(const [ x, inner, lean ] of [ [ wheels.front, 0.22, 0.32 ], [ wheels.back, 0.24, 0.34 ] ])
    {
        for(const [ y, end ] of [ [ - 0.42, wheels.y + 0.14 ], [ - 0.66, wheels.y - 0.1 ] ])
            for(const side of [ - 1, 1 ])
                kit.add('detail', bar([ [ x + side * lean, y, inner ], [ x + side * 0.04, end, wheels.z - wheels.width * 0.4 ] ], 0.055, 0.045), { mirror: true })
        kit.add('detail', bar([ [ x, - 0.36, inner - 0.02 ], [ x, wheels.y - 0.06, wheels.z - wheels.width * 0.4 ] ], 0.05, 0.05), { ...GREY, mirror: true })
    }

    addMirror(kit, [ 0.46, - 0.06, 0.38 ], 0.85)

    addWheel(kit, vehicle, { ...wheels, rim: wheels.radius * 0.6 })
    addAround(kit, 'wheel', 3, () => block(wheels.radius * 0.5, 0.11, 0.05), { ...GREY, radius: wheels.radius * 0.33, z: - wheels.width * 0.42 })
    addAround(kit, 'wheel', 4, () => block(0.05, wheels.radius * 0.5, 0.02, { bevel: 0.006 }), { ...YELLOW, radius: wheels.radius * 0.79, z: - wheels.width * 0.488, turn: 0.4 })

    kit.add('blinkerLeft', block(0.05, 0.05, 0.12), { at: [ 2.12, - 0.56, - 0.72 ] })
    kit.add('blinkerRight', block(0.05, 0.05, 0.12), { at: [ 2.12, - 0.56, 0.72 ] })
}
