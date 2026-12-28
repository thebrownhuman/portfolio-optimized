import { bar, block, createArch, GREY, Hull, prism, SHADE } from '../carKit.js'
import { addAround, addBed, addCells, addCladding, addCoil, addLamp, addLugs, addMirror, addPane, addSlats, addStrip, addWheel } from './parts.js'

/**
 * Super SUV: a tall square house on wide arches, with a rack on its roof
 */
export function buildSherni(kit, { wheels, vehicle })
{
    const arches = [ wheels.front, wheels.back ].map((x) => createArch({ x, floor: - 0.88, top: - 0.1, wide: 0.68, narrow: 0.34 }))

    const body = new Hull([
        [ [ - 1.8, - 0.7, 0.8 ], [ - 1.6, - 0.86, 0.84 ], [ 1.6, - 0.86, 0.84 ], [ 1.84, - 0.74, 0.8 ] ],
        [ [ - 1.86, - 0.36, 0.88 ], [ - 1.12, - 0.4, 0.93 ], [ - 0.4, - 0.44, 0.9 ], [ 0.5, - 0.44, 0.9 ], [ 1.14, - 0.4, 0.93 ], [ 1.84, - 0.42, 0.88 ] ],
        [ [ - 1.86, 0.1, 0.84 ], [ - 1.12, 0.12, 0.88 ], [ 0.62, 0.06, 0.86 ], [ 1.2, 0.04, 0.87 ], [ 1.66, - 0.02, 0.84 ], [ 1.84, - 0.12, 0.78 ] ],
        [ [ - 1.86, 0.14, 0.72 ], [ 0.62, 0.12, 0.7 ], [ 1.2, 0.1, 0.68 ], [ 1.66, 0.03, 0.64 ], [ 1.84, - 0.08, 0.6 ] ],
        [ [ - 1.86, 0.14, 0 ], [ 0.62, 0.13, 0 ], [ 1.2, 0.11, 0 ], [ 1.66, 0.04, 0 ], [ 1.84, - 0.07, 0 ] ],
    ], arches)
    kit.add('paint', body.skin(), { mirror: true })
    kit.add('detail', body.cap(true), { ...SHADE, mirror: true })
    kit.add('detail', body.cap(false), { ...SHADE, mirror: true })
    for(const arch of arches)
        kit.add('detail', body.well(arch, 0.44), { ...SHADE, mirror: true })
    kit.add('detail', block(3.3, 0.12, 1.5), { ...SHADE, at: [ 0, - 0.84, 0 ] })
    kit.add('detail', block(3.3, 0.8, 0.94), { ...SHADE, at: [ 0, - 0.42, 0 ] })

    // Black line over the wheels and along the sill
    const [ front, back ] = arches.map(({ x }) => x)
    addCladding(kit, [
        [ - 1.94, - 0.42 ], [ back - 0.62, - 0.4 ], [ back - 0.34, - 0.07 ], [ back + 0.34, - 0.07 ], [ back + 0.72, - 0.8 ],
        [ front - 0.72, - 0.8 ], [ front - 0.34, - 0.07 ], [ front + 0.34, - 0.07 ], [ front + 0.58, - 0.38 ], [ 1.86, - 0.42 ],
    ], { above: 0.05, below: 0.11, near: 0.74, far: 1.02, bevel: 0.04 })

    // House
    const base = [ [ - 1.72, 0.1, 0.8 ], [ 0.72, 0.1, 0.8 ] ]
    const top = [ [ - 1.34, 0.6, 0.66 ], [ 0.12, 0.62, 0.66 ] ]
    const house = new Hull([ base, top, [ [ - 1.3, 0.65, 0.58 ], [ 0.08, 0.67, 0.58 ] ], [ [ - 1.3, 0.66, 0 ], [ 0.08, 0.68, 0 ] ] ])
    kit.add('paint', house.skin(), { mirror: true })
    kit.add('paint', house.cap(true), { mirror: true })
    kit.add('paint', house.cap(false), { mirror: true })
    addPane(kit, base[1], top[1], { from: 0.14, to: 0.9 })
    addPane(kit, base[0], top[0], { from: 0.2, to: 0.9, towards: [ - 1, 1, 0 ] })
    for(const [ a, b, c, d ] of [ [ - 1.42, - 0.98, - 0.98, - 1.3 ], [ - 0.88, - 0.32, - 0.32, - 0.88 ], [ - 0.22, 0.52, 0.18, - 0.22 ] ])
        kit.add('detail', house.plate([ [ a, 0.2 ], [ b, 0.2 ], [ c, 0.86 ], [ d, 0.86 ] ], { lift: 0.014 }), { mirror: true })

    // Roll cage from the windscreen to the tail, a rack with lamps and the cells on it
    kit.add('detail', bar([ [ 0.78, 0.08, 0.83 ], [ 0.14, 0.67, 0.68 ], [ - 1.36, 0.67, 0.68 ], [ - 1.84, 0.12, 0.8 ] ], 0.09, 0.09), { mirror: true })
    for(const x of [ 0.08, - 0.5, - 1.32 ])
        kit.add('detail', bar([ [ x, 0.72, - 0.7 ], [ x, 0.72, 0.7 ] ], 0.09, 0.07), {})
    addBed(kit, [ - 0.91, 0.72, 0 ], [ 0.76, 1.24 ])
    addCells(kit, [ - 0.38, 0, 0.38 ].map((z) => [ - 0.76, 0.72, z ]), { size: 0.29, bus: - 1.1, end: - 1.3 })
    addStrip(kit, [ - 1.02, 0.72, 0.68 ], [ 0.4, 0.05, 0.05 ], { rim: 0.02, up: true })
    kit.add('detail', block(0.2, 0.1, 1.24), { at: [ 0.1, 0.79, 0 ] })
    for(const z of [ 0.17, 0.48 ])
        addLamp(kit, 'headLights', [ 0.2, 0.83, z ], [ 0.13, 0.17 ], { housing: 0.04, depth: 0.16 })

    // Bonnet: a scoop between slats
    kit.add('detail', prism([ [ 0.8, 0.08 ], [ 1.56, 0.04 ], [ 1.54, 0.12 ], [ 1.38, 0.2 ], [ 0.94, 0.22 ] ], - 0.24, 0.24, 0.035), {})
    kit.add('detail', prism([ [ 1.4, 0.06 ], [ 1.58, 0.05 ], [ 1.55, 0.13 ], [ 1.43, 0.17 ] ], - 0.17, 0.17, 0.01), SHADE)
    addSlats(kit, 5, [ 0.86, 0.13, 0.48 ], [ 1.42, 0.09, 0.47 ], [ 0.08, 0.05, 0.2 ], { isLit: true })

    // Face: big square lamps at the ends of a grille
    kit.add('detail', block(0.18, 0.4, 1.68), { at: [ 1.86, - 0.28, 0 ] })
    addLamp(kit, 'headLights', [ 1.95, - 0.24, 0.64 ], [ 0.24, 0.26 ], { housing: 0 })
    addLamp(kit, 'headLights', [ 1.95, - 0.15, 0 ], [ 0.06, 0.84 ], { housing: 0, mirror: false })
    kit.add('detail', block(0.03, 0.18, 0.9), { ...SHADE, at: [ 1.95, - 0.31, 0 ] })
    addSlats(kit, 6, [ 1.96, - 0.31, - 0.36 ], [ 1.96, - 0.31, 0.36 ], [ 0.05, 0.17, 0.055 ], { mirror: false, look: GREY })

    // Bumper with a plate below and hooks
    kit.add('detail', prism([ [ 1.5, - 0.94 ], [ 1.88, - 0.88 ], [ 2.1, - 0.72 ], [ 2.1, - 0.54 ], [ 1.98, - 0.46 ], [ 1.5, - 0.46 ] ], - 0.76, 0.76, 0.05), {})
    kit.add('detail', prism([ [ 1.56, - 0.8 ], [ 1.84, - 0.8 ], [ 1.96, - 0.68 ], [ 1.96, - 0.5 ], [ 1.84, - 0.42 ], [ 1.56, - 0.42 ] ], 0.7, 1.02, 0.05), { mirror: true })
    kit.add('detail', prism([ [ 1.62, - 0.96 ], [ 1.9, - 0.9 ], [ 2.14, - 0.7 ], [ 2.1, - 0.66 ], [ 1.62, - 0.86 ] ], - 0.34, 0.34, 0.012), GREY)
    kit.add('detail', block(0.12, 0.08, 0.05), { ...GREY, at: [ 2.12, - 0.6, 0.5 ], mirror: true })
    addLamp(kit, 'headLights', [ 2.11, - 0.62, 0.64 ], [ 0.07, 0.11 ], { housing: 0 })

    // Doors: handles, the lines of the front one, a step
    for(const x of [ - 0.76, 0.02 ])
        kit.add('detail', block(0.15, 0.045, 0.04), { at: [ x, - 0.06, 0.885 ], mirror: true })
    for(const [ high, low ] of [ [ - 0.36, - 0.4 ], [ 0.56, 0.46 ] ])
        kit.add('detail', bar([ [ high, 0.06, 0.862 ], [ high, - 0.43, 0.9 ], [ low, - 0.76, 0.855 ] ], 0.02, 0.022, { up: [ 1, 0, 0 ] }), { ...SHADE, mirror: true })
    kit.add('detail', block(0.62, 0.07, 0.02), { at: [ 0, - 0.5, 0.905 ], mirror: true })
    kit.add('detail', block(1.0, 0.06, 0.16), { at: [ 0, - 0.88, 1.0 ], mirror: true })
    addStrip(kit, [ 0, - 0.79, 1.0 ], [ 0.66, 0.05, 0.08 ])
    addMirror(kit, [ 0.5, 0.24, 0.86 ], 1.15)

    // Tail: coil in the bumper, square lamps, a lip over the rear window
    kit.add('detail', block(0.12, 0.5, 1.7), { at: [ - 1.84, - 0.12, 0 ] })
    kit.add('paint', block(0.06, 0.3, 0.86), { at: [ - 1.9, - 0.06, 0 ] })
    kit.add('detail', block(0.04, 0.05, 0.3), { at: [ - 1.94, - 0.04, 0 ] })
    addLamp(kit, 'tailLights', [ - 1.92, - 0.04, 0.64 ], [ 0.24, 0.2 ], { back: true })
    addLamp(kit, 'stopLights', [ - 1.92, - 0.25, 0.69 ], [ 0.08, 0.1 ], { back: true })
    addLamp(kit, 'backLights', [ - 1.92, - 0.25, 0.56 ], [ 0.08, 0.1 ], { back: true })
    kit.add('detail', prism([ [ - 1.5, - 0.92 ], [ - 1.8, - 0.88 ], [ - 2.04, - 0.7 ], [ - 2.06, - 0.42 ], [ - 1.96, - 0.34 ], [ - 1.5, - 0.34 ] ], - 0.98, 0.98, 0.05), {})
    addCoil(kit, [ - 2.06, - 0.54, 0 ], { height: 0.2, width: 0.74 })
    kit.add('detail', block(0.2, 0.15, 0.22), { ...GREY, at: [ - 2.0, - 0.6, 0.62 ], mirror: true })
    kit.add('detail', block(0.04, 0.09, 0.15), { ...SHADE, at: [ - 2.09, - 0.6, 0.62 ], mirror: true })
    kit.add('detail', prism([ [ - 1.72, 0.66 ], [ - 1.3, 0.66 ], [ - 1.28, 0.74 ], [ - 1.66, 0.76 ] ], - 0.7, 0.7, 0.02), {})

    kit.add('suspension', block(0.14, 0.62, 0.14), { ...GREY, at: [ 0, 0.31, 0.06 ] })

    addWheel(kit, vehicle, { ...wheels, radius: wheels.radius - 0.025, rim: wheels.radius * 0.6 })
    addLugs(kit, wheels, { count: 18, height: 0.03 })
    addAround(kit, 'wheel', 6, () => block(wheels.radius * 0.26, 0.13, 0.06, { bevel: 0.02 }), { radius: wheels.radius * 0.36, z: - wheels.width * 0.43 })

    kit.add('blinkerLeft', block(0.05, 0.07, 0.1), { at: [ 1.96, - 0.5, - 0.86 ] })
    kit.add('blinkerRight', block(0.05, 0.07, 0.1), { at: [ 1.96, - 0.5, 0.86 ] })
}
