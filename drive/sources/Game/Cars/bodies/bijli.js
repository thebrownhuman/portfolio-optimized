import { bar, block, createArch, GREY, Hull, prism, SHADE } from '../carKit.js'
import { addAround, addBed, addCells, addCladding, addCoil, addLamp, addMirror, addPane, addSlats, addStrip, addWheel } from './parts.js'

/**
 * Hypercar: a wedge with its engine behind the seats, out in the open
 */
export function buildBijli(kit, { wheels, vehicle })
{
    const arches = [ wheels.front, wheels.back ].map((x) => createArch({ x, floor: - 0.88, top: - 0.17, wide: 0.6, narrow: 0.29 }))

    const body = new Hull([
        [ [ - 1.74, - 0.74, 0.78 ], [ - 1.5, - 0.88, 0.84 ], [ 1.6, - 0.88, 0.84 ], [ 1.84, - 0.82, 0.76 ] ],
        [ [ - 1.86, - 0.42, 0.84 ], [ - 1.1, - 0.44, 0.94 ], [ - 0.5, - 0.5, 0.88 ], [ 0.6, - 0.52, 0.88 ], [ 1.16, - 0.46, 0.94 ], [ 1.84, - 0.58, 0.82 ] ],
        [ [ - 1.86, - 0.04, 0.8 ], [ - 1.14, 0.04, 0.88 ], [ - 0.55, - 0.04, 0.82 ], [ 0.6, - 0.1, 0.8 ], [ 0.9, - 0.05, 0.86 ], [ 1.44, - 0.11, 0.86 ], [ 1.84, - 0.36, 0.76 ] ],
        [ [ - 1.86, 0, 0.62 ], [ - 1.14, 0.08, 0.64 ], [ - 0.55, 0.02, 0.62 ], [ 0.6, - 0.05, 0.62 ], [ 0.9, - 0.03, 0.6 ], [ 1.44, - 0.1, 0.56 ], [ 1.84, - 0.34, 0.52 ] ],
        [ [ - 1.86, - 0.02, 0 ], [ - 1.14, 0.04, 0 ], [ 0.6, - 0.05, 0 ], [ 0.9, - 0.08, 0 ], [ 1.44, - 0.17, 0 ], [ 1.84, - 0.35, 0 ] ],
    ], arches)
    kit.add('paint', body.skin(), { mirror: true })
    kit.add('detail', body.cap(true), { ...SHADE, mirror: true })
    kit.add('detail', body.cap(false), { ...SHADE, mirror: true })
    for(const arch of arches)
        kit.add('detail', body.well(arch, 0.42), { ...SHADE, mirror: true })
    kit.add('detail', block(3.3, 0.1, 1.5), { ...SHADE, at: [ 0, - 0.86, 0 ] })
    kit.add('detail', block(3.1, 0.58, 0.9), { ...SHADE, at: [ 0, - 0.55, 0 ] })

    // Black line over the wheels and along the sill
    const [ front, back ] = arches.map(({ x }) => x)
    addCladding(kit, [
        [ - 1.92, - 0.46 ], [ back - 0.5, - 0.42 ], [ back - 0.3, - 0.13 ], [ back + 0.3, - 0.13 ], [ back + 0.66, - 0.82 ],
        [ front - 0.66, - 0.82 ], [ front - 0.3, - 0.13 ], [ front + 0.3, - 0.13 ], [ front + 0.52, - 0.48 ], [ 1.86, - 0.52 ],
    ], { above: 0.03, below: 0.09, near: 0.74, far: 1.0 })

    // Cabin
    const [ low, high ] = [ [ [ - 0.82, 0.02, 0.66 ], [ 0.8, - 0.06, 0.66 ] ], [ [ - 0.52, 0.36, 0.48 ], [ 0.06, 0.38, 0.48 ] ] ]
    const cabin = new Hull([ low, high, [ [ - 0.52, 0.39, 0 ], [ 0.06, 0.41, 0 ] ] ])
    kit.add('paint', cabin.skin(), { mirror: true })
    kit.add('paint', cabin.cap(true), { mirror: true })
    kit.add('paint', cabin.cap(false), { mirror: true })
    addPane(kit, low[1], high[1])
    addPane(kit, low[0], high[0], { towards: [ - 1, 1, 0 ] })
    kit.add('detail', cabin.plate([ [ - 0.46, 0.2 ], [ - 0.04, 0.2 ], [ - 0.04, 0.84 ], [ - 0.46, 0.84 ] ], { lift: 0.012 }), { mirror: true })
    kit.add('detail', cabin.plate([ [ 0.04, 0.2 ], [ 0.62, 0.2 ], [ 0.06, 0.84 ], [ 0.02, 0.84 ] ], { lift: 0.012 }), { mirror: true })

    // Air for the engine, over the roof
    kit.add('detail', block(0.62, 0.16, 0.44, { taperX: 0.8, taperZ: 0.75, lean: - 0.06 }), { at: [ - 0.24, 0.45, 0 ] })
    kit.add('detail', block(0.04, 0.09, 0.3), { ...SHADE, at: [ 0.05, 0.45, 0 ] })
    kit.add('detail', bar([ [ - 0.5, 0.46, 0 ], [ - 0.6, 0.38, 0 ] ], 0.07, 0.3), {})

    // Engine bay: black frame, three cells
    addBed(kit, [ - 1.2, 0.09, 0 ], [ 0.78, 1.06 ])
    kit.add('detail', bar([ [ - 0.56, 0.36, 0.45 ], [ - 1.0, 0.2, 0.53 ], [ - 1.62, 0.08, 0.55 ] ], 0.09, 0.08), { mirror: true })
    kit.add('detail', bar([ [ - 1.62, 0.09, - 0.58 ], [ - 1.62, 0.09, 0.58 ] ], 0.09, 0.09), {})
    addCells(kit, [ - 0.33, 0, 0.33 ].map((z) => [ - 1.04, 0.09, z ]), { size: 0.25, bus: - 1.36, end: - 1.58 })
    addStrip(kit, [ - 1.42, 0.05, 0.75 ], [ 0.36, 0.05, 0.05 ], { rim: 0.02, up: true })

    // Bonnet
    kit.add('detail', prism([ [ 0.86, - 0.1 ], [ 1.38, - 0.18 ], [ 1.34, - 0.09 ], [ 1.2, - 0.05 ], [ 0.9, - 0.02 ] ], - 0.24, 0.24), {})
    addSlats(kit, 4, [ 0.86, 0, 0.44 ], [ 1.3, - 0.07, 0.42 ], [ 0.07, 0.05, 0.17 ], { turn: [ 0, 0, - 0.12 ], isLit: true })

    kit.add('detail', block(0.14, 0.05, 0.66), { at: [ 1.62, - 0.235, 0 ], turn: [ 0, 0, - 0.42 ] })
    addSlats(kit, 4, [ 1.62, - 0.222, - 0.24 ], [ 1.62, - 0.222, 0.24 ], [ 0.08, 0.05, 0.1 ], { mirror: false, turn: [ 0, 0, - 0.42 ], look: SHADE, isLit: true })

    // Face: lamps side by side over a bumper with ribs
    kit.add('detail', block(0.16, 0.25, 1.54), { at: [ 1.84, - 0.47, 0 ] })
    addLamp(kit, 'headLights', [ 1.92, - 0.46, 0.63 ], [ 0.15, 0.19 ], { housing: 0 })
    addLamp(kit, 'headLights', [ 1.92, - 0.46, 0.4 ], [ 0.15, 0.19 ], { housing: 0 })
    addLamp(kit, 'headLights', [ 1.92, - 0.46, 0 ], [ 0.07, 0.5 ], { housing: 0, mirror: false })
    kit.add('detail', prism([ [ 1.5, - 0.94 ], [ 1.96, - 0.96 ], [ 2.1, - 0.9 ], [ 2.06, - 0.68 ], [ 1.94, - 0.58 ], [ 1.5, - 0.58 ] ], - 0.8, 0.8, 0.045), {})
    kit.add('detail', prism([ [ 1.4, - 0.92 ], [ 1.86, - 0.94 ], [ 1.96, - 0.86 ], [ 1.92, - 0.62 ], [ 1.4, - 0.54 ] ], 0.7, 1.0, 0.05), { mirror: true })
    addSlats(kit, 7, [ 2.07, - 0.77, - 0.42 ], [ 2.07, - 0.77, 0.42 ], [ 0.05, 0.17, 0.06 ], { mirror: false, turn: [ 0, 0, 0.15 ] })
    kit.add('detail', block(0.4, 0.05, 1.5), { at: [ 1.92, - 0.97, 0 ] })

    // Doors, and what the engine breathes through behind them
    kit.add('detail', block(0.14, 0.04, 0.03), { at: [ - 0.12, - 0.17, 0.85 ], mirror: true })
    for(const [ high, low ] of [ [ - 0.22, - 0.3 ], [ 0.56, 0.5 ] ])
        kit.add('detail', bar([ [ high, - 0.1, 0.81 ], [ high, - 0.5, 0.88 ], [ low, - 0.76, 0.855 ] ], 0.02, 0.02, { up: [ 1, 0, 0 ] }), { ...SHADE, mirror: true })
    kit.add('detail', bar([ [ - 0.2, - 0.42, 0.875 ], [ 0.54, - 0.42, 0.875 ] ], 0.05, 0.03), { mirror: true })
    kit.add('detail', prism([ [ - 0.86, - 0.4 ], [ - 0.56, - 0.44 ], [ - 0.3, - 0.12 ], [ - 0.4, - 0.02 ], [ - 0.78, 0 ] ], 0.8, 0.95, 0.03), { mirror: true })
    addSlats(kit, 3, [ - 0.7, - 0.13, 0.95 ], [ - 0.6, - 0.31, 0.95 ], [ 0.24, 0.045, 0.04 ], { look: SHADE })
    addStrip(kit, [ 0.02, - 0.76, 0.93 ], [ 0.6, 0.05, 0.1 ])
    addMirror(kit, [ 0.5, 0.06, 0.74 ])

    // Tail: coil between square lamps, pipes and fins below
    kit.add('detail', block(0.14, 0.5, 1.62), { at: [ - 1.83, - 0.25, 0 ] })
    addCoil(kit, [ - 1.92, - 0.2, 0 ], { height: 0.2, width: 0.78 })
    addLamp(kit, 'tailLights', [ - 1.93, - 0.12, 0.62 ], [ 0.14, 0.24 ], { back: true })
    addLamp(kit, 'stopLights', [ - 1.93, - 0.32, 0.69 ], [ 0.07, 0.1 ], { back: true })
    addLamp(kit, 'backLights', [ - 1.93, - 0.32, 0.55 ], [ 0.07, 0.1 ], { back: true })
    kit.add('detail', prism([ [ - 1.5, - 0.94 ], [ - 1.84, - 0.84 ], [ - 1.98, - 0.62 ], [ - 1.96, - 0.46 ], [ - 1.5, - 0.46 ] ], - 0.78, 0.78, 0.04), {})
    addSlats(kit, 5, [ - 1.86, - 0.8, - 0.56 ], [ - 1.86, - 0.8, 0.56 ], [ 0.3, 0.2, 0.05 ], { mirror: false, turn: [ 0, 0, - 0.5 ] })
    kit.add('detail', block(0.2, 0.13, 0.2), { ...GREY, at: [ - 1.94, - 0.55, 0.2 ], mirror: true })
    kit.add('detail', block(0.04, 0.08, 0.14), { ...SHADE, at: [ - 2.03, - 0.55, 0.2 ], mirror: true })

    // Wing
    kit.add('paint', prism([ [ - 2.06, 0.42 ], [ - 1.98, 0.35 ], [ - 1.62, 0.33 ], [ - 1.58, 0.37 ], [ - 1.7, 0.42 ], [ - 2.0, 0.48 ] ], - 0.86, 0.86, 0.015), {})
    kit.add('detail', prism([ [ - 2.12, 0.2 ], [ - 1.6, 0.24 ], [ - 1.54, 0.4 ], [ - 1.66, 0.48 ], [ - 2.12, 0.55 ] ], 0.85, 0.93, 0.02), { mirror: true })
    kit.add('detail', prism([ [ - 1.72, - 0.02 ], [ - 1.5, 0.04 ], [ - 1.68, 0.35 ], [ - 1.9, 0.36 ] ], 0.42, 0.5, 0.02), { mirror: true })

    // Struts
    kit.add('suspension', block(0.12, 0.5, 0.12), { ...GREY, at: [ 0, 0.25, 0.05 ] })

    addWheel(kit, vehicle, { ...wheels, rim: wheels.radius * 0.66 })
    addAround(kit, 'wheel', 5, () => block(wheels.radius * 0.5, 0.075, 0.05, { bevel: 0.014 }), { ...GREY, radius: wheels.radius * 0.38, z: - wheels.width * 0.42 })

    kit.add('blinkerLeft', block(0.05, 0.05, 0.1), { at: [ 1.93, - 0.6, - 0.83 ] })
    kit.add('blinkerRight', block(0.05, 0.05, 0.1), { at: [ 1.93, - 0.6, 0.83 ] })
}
