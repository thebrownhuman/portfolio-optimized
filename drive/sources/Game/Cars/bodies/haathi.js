import { bar, block, box, createArch, drum, GREY, Hull, prism, SHADE } from '../carKit.js'
import { addAround, addBed, addCells, addCladding, addCoil, addLamp, addLugs, addMirror, addPane, addSlats, addStrip, addWheel } from './parts.js'

const IVORY = { color: '#e6d3ae', roughness: 0.6 }

/**
 * Monster truck: a pick-up high up on a ladder frame, with tusks
 */
export function buildHaathi(kit, { wheels, vehicle })
{
    const arches = [ wheels.front, wheels.back ].map((x) => createArch({ x, floor: - 0.12, top: 0.28, wide: 0.86, narrow: 0.5 }))

    const body = new Hull([
        [ [ - 1.8, 0.02, 0.76 ], [ - 1.6, - 0.1, 0.8 ], [ 1.5, - 0.1, 0.8 ], [ 1.78, 0.02, 0.76 ] ],
        [ [ - 1.84, 0.26, 0.86 ], [ - 0.3, 0.2, 0.88 ], [ 0.3, 0.2, 0.88 ], [ 1.78, 0.26, 0.86 ] ],
        [ [ - 1.84, 0.54, 0.82 ], [ 0.6, 0.52, 0.84 ], [ 1.3, 0.48, 0.84 ], [ 1.78, 0.36, 0.78 ] ],
        [ [ - 1.84, 0.58, 0.72 ], [ 0.6, 0.57, 0.7 ], [ 1.3, 0.53, 0.68 ], [ 1.78, 0.4, 0.62 ] ],
        [ [ - 1.84, 0.58, 0 ], [ 0.6, 0.58, 0 ], [ 1.3, 0.54, 0 ], [ 1.78, 0.41, 0 ] ],
    ], arches)
    kit.add('paint', body.skin(), { mirror: true })
    kit.add('detail', body.cap(true), { ...SHADE, mirror: true })
    kit.add('detail', body.cap(false), { ...SHADE, mirror: true })
    for(const arch of arches)
        kit.add('detail', body.well(arch, 0.3), { ...SHADE, mirror: true })
    kit.add('detail', block(3.3, 0.4, 1.0), { ...SHADE, at: [ 0, 0.1, 0 ] })

    // Black line over the wheels and along the sill
    const [ front, back ] = arches.map(({ x }) => x)
    addCladding(kit, [
        [ - 1.98, 0.08 ], [ back - 0.5, 0.33 ], [ back + 0.5, 0.33 ], [ back + 0.8, - 0.04 ],
        [ front - 0.8, - 0.04 ], [ front - 0.5, 0.33 ], [ front + 0.5, 0.33 ], [ 1.9, 0.1 ],
    ], { above: 0.05, below: 0.1, near: 0.72, far: 1.12, bevel: 0.045 })

    // Cabin
    const base = [ [ - 0.52, 0.55, 0.76 ], [ 0.86, 0.54, 0.76 ] ]
    const top = [ [ - 0.44, 1.02, 0.64 ], [ 0.36, 1.04, 0.64 ] ]
    const cabin = new Hull([ base, top, [ [ - 0.42, 1.07, 0.56 ], [ 0.32, 1.09, 0.56 ] ], [ [ - 0.42, 1.08, 0 ], [ 0.32, 1.1, 0 ] ] ])
    kit.add('paint', cabin.skin(), { mirror: true })
    kit.add('paint', cabin.cap(true), { mirror: true })
    kit.add('paint', cabin.cap(false), { mirror: true })
    addPane(kit, base[1], top[1], { from: 0.16, to: 0.88 })
    addPane(kit, base[0], top[0], { from: 0.24, to: 0.86, towards: [ - 1, 0, 0 ], inset: 0.14 })
    for(const [ a, b, c, d ] of [ [ - 0.4, - 0.04, - 0.04, - 0.36 ], [ 0.08, 0.66, 0.4, 0.08 ] ])
        kit.add('detail', cabin.plate([ [ a, 0.2 ], [ b, 0.2 ], [ c, 0.86 ], [ d, 0.86 ] ], { lift: 0.014 }), { mirror: true })
    kit.add('detail', block(0.4, 0.03, 0.7), { at: [ - 0.06, 1.1, 0 ] })

    // Bed: its floor lies deep, the cells stand in it
    addBed(kit, [ - 1.18, 0.61, 0 ], [ 1.16, 1.34 ])
    kit.add('paint', block(1.24, 0.27, 0.12), { at: [ - 1.2, 0.67, 0.72 ], mirror: true })
    kit.add('paint', block(0.12, 0.38, 1.56), { at: [ - 1.82, 0.615, 0 ] })
    kit.add('detail', block(1.3, 0.05, 0.16), { at: [ - 1.2, 0.82, 0.72 ], mirror: true })
    kit.add('detail', block(0.14, 0.05, 1.5), { at: [ - 1.8, 0.82, 0 ] })
    addStrip(kit, [ - 1.8, 0.835, 0.38 ], [ 0.36, 0.06, 0.05 ], { rim: 0.02, up: true, turn: [ 0, Math.PI / 2, 0 ] })
    addCells(kit, [ - 0.42, 0, 0.42 ].map((z) => [ - 0.98, 0.61, z ]), { size: 0.32, bus: - 1.44, end: - 1.76 })

    // Cage over the bed and the cabin, with lamps on the roof
    kit.add('detail', bar([ [ 0.92, 0.55, 0.78 ], [ 0.38, 1.11, 0.66 ], [ - 0.56, 1.11, 0.66 ], [ - 1.76, 0.86, 0.72 ] ], 0.11, 0.11), { mirror: true })
    kit.add('detail', bar([ [ - 0.56, 1.11, 0.66 ], [ - 0.66, 0.72, 0.72 ] ], 0.1, 0.1, { up: [ 1, 0, 0 ] }), { mirror: true })
    for(const [ x, y ] of [ [ 0.36, 1.12 ], [ - 0.56, 1.12 ] ])
        kit.add('detail', bar([ [ x, y, - 0.7 ], [ x, y, 0.7 ] ], 0.1, 0.09), {})
    kit.add('detail', block(0.2, 0.08, 1.3), { at: [ 0.34, 1.19, 0 ] })
    for(const z of [ 0.17, 0.49 ])
        addLamp(kit, 'headLights', [ 0.45, 1.28, z ], [ 0.17, 0.19 ], { housing: 0.045, depth: 0.2 })

    // Engine through the bonnet, with air from the front
    kit.add('detail', block(0.62, 0.1, 0.62), { at: [ 1.12, 0.58, 0 ] })
    kit.add('detail', block(0.46, 0.14, 0.36), { ...GREY, at: [ 1.1, 0.68, 0 ] })
    addSlats(kit, 4, [ 0.94, 0.68, 0.19 ], [ 1.26, 0.68, 0.19 ], [ 0.05, 0.12, 0.05 ])
    kit.add('detail', block(0.46, 0.18, 0.44, { taperX: 0.8, lean: 0.04 }), { at: [ 1.1, 0.83, 0 ] })
    kit.add('detail', block(0.04, 0.1, 0.32), { ...SHADE, at: [ 1.33, 0.82, 0 ] })
    addStrip(kit, [ 1.12, 0.61, 0.33 ], [ 0.34, 0.05, 0.06 ], { rim: 0.02 })
    addSlats(kit, 4, [ 0.96, 0.57, 0.55 ], [ 1.42, 0.51, 0.54 ], [ 0.08, 0.05, 0.2 ], { turn: [ 0, 0, - 0.08 ], isLit: true })

    // Exhausts go up behind the cabin
    kit.add('detail', block(0.17, 0.62, 0.17), { ...GREY, at: [ - 0.68, 0.74, 0.86 ], mirror: true })
    kit.add('detail', block(0.21, 0.34, 0.21), { at: [ - 0.68, 0.7, 0.86 ], mirror: true })
    kit.add('detail', block(0.13, 0.26, 0.13, { lean: - 0.1 }), { ...GREY, at: [ - 0.7, 1.12, 0.86 ], mirror: true })

    // Face: square lamps at the ends of a grille with teeth
    kit.add('detail', block(0.18, 0.36, 1.66), { at: [ 1.8, 0.19, 0 ] })
    addLamp(kit, 'headLights', [ 1.9, 0.21, 0.63 ], [ 0.25, 0.27 ], { housing: 0 })
    kit.add('detail', block(0.03, 0.24, 0.9), { ...SHADE, at: [ 1.89, 0.21, 0 ] })
    addSlats(kit, 6, [ 1.9, 0.21, - 0.36 ], [ 1.9, 0.21, 0.36 ], [ 0.06, 0.25, 0.07 ], { mirror: false, look: GREY })

    // Bull bar, winch and tusks
    kit.add('detail', prism([ [ 1.4, - 0.26 ], [ 1.92, - 0.24 ], [ 2.1, - 0.14 ], [ 2.1, 0 ], [ 2, 0.05 ], [ 1.4, 0.05 ] ], - 0.94, 0.94, 0.05), {})
    kit.add('detail', bar([ [ 2.06, - 0.04, 0.4 ], [ 2.14, 0.16, 0.4 ], [ 2.08, 0.4, 0.34 ], [ 2.08, 0.4, - 0.34 ], [ 2.14, 0.16, - 0.4 ], [ 2.06, - 0.04, - 0.4 ] ], 0.075, 0.075, { up: [ 1, 0, 0 ] }), {})
    kit.add('detail', drum(0.08, 0.36, { sides: 8 }), { ...GREY, at: [ 2.12, - 0.04, 0 ] })
    kit.add('detail', block(0.1, 0.19, 0.07), { at: [ 2.12, - 0.04, 0.2 ], mirror: true })
    kit.add('detail', bar([ [ 1.98, - 0.1, 0.66 ], [ 2.24, - 0.16, 0.7 ], [ 2.46, - 0.06, 0.66 ], [ 2.58, 0.14, 0.58 ] ], 0.2, 0.2, { end: 0.3 }), { ...IVORY, mirror: true })
    kit.add('detail', block(0.14, 0.24, 0.24), { at: [ 2.06, - 0.1, 0.66 ], mirror: true })

    // Doors and steps down to the ground
    kit.add('detail', block(0.16, 0.05, 0.04), { at: [ 0.02, 0.42, 0.87 ], mirror: true })
    kit.add('detail', block(0.02, 0.44, 0.02), { ...SHADE, at: [ 0.24, 0.28, 0.875 ], mirror: true })
    kit.add('detail', block(0.02, 0.44, 0.02), { ...SHADE, at: [ - 0.4, 0.28, 0.87 ], mirror: true })
    addMirror(kit, [ 0.62, 0.72, 0.84 ], 1.3)
    addStrip(kit, [ 0, - 0.03, 1.1 ], [ 0.4, 0.06, 0.08 ])
    for(const x of [ - 0.2, 0.2 ])
        kit.add('detail', bar([ [ x, - 0.04, 1.02 ], [ x, - 0.42, 1.06 ] ], 0.05, 0.05, { up: [ 1, 0, 0 ] }), { mirror: true })
    for(const y of [ - 0.24, - 0.42 ])
        kit.add('detail', block(0.5, 0.05, 0.16), { at: [ 0, y, 1.05 ], mirror: true })

    // Tail
    kit.add('detail', block(0.12, 0.4, 1.66), { at: [ - 1.84, 0.28, 0 ] })
    kit.add('paint', block(0.06, 0.26, 0.86), { at: [ - 1.9, 0.38, 0 ] })
    kit.add('detail', block(0.05, 0.06, 0.32), { at: [ - 1.94, 0.42, 0 ] })
    addLamp(kit, 'tailLights', [ - 1.92, 0.33, 0.63 ], [ 0.25, 0.22 ], { back: true })
    addLamp(kit, 'stopLights', [ - 1.92, 0.12, 0.69 ], [ 0.08, 0.12 ], { back: true })
    addLamp(kit, 'backLights', [ - 1.92, 0.12, 0.53 ], [ 0.08, 0.12 ], { back: true })
    kit.add('detail', prism([ [ - 1.4, - 0.26 ], [ - 1.9, - 0.24 ], [ - 2.08, - 0.12 ], [ - 2.08, 0.08 ], [ - 1.98, 0.14 ], [ - 1.4, 0.14 ] ], - 0.94, 0.94, 0.05), {})
    addCoil(kit, [ - 2.09, - 0.05, 0 ], { height: 0.22, width: 0.84 })

    // Ladder frame below, axles that hang on four links each
    kit.add('detail', bar([ [ - 1.7, - 0.22, 0.42 ], [ - 0.5, - 0.34, 0.42 ], [ 0.5, - 0.34, 0.42 ], [ 1.7, - 0.22, 0.42 ] ], 0.12, 0.16), { ...GREY, mirror: true })
    for(const x of [ - 1.5, - 0.5, 0.5, 1.5 ])
        kit.add('detail', block(0.12, 0.12, 0.84), { ...GREY, at: [ x, Math.abs(x) > 1 ? - 0.24 : - 0.33, 0 ] })
    kit.add('detail', block(0.62, 0.26, 0.44), { at: [ 0, - 0.44, 0 ] })
    for(const side of [ - 1, 1 ])
        kit.add('detail', bar([ [ side * 0.28, - 0.46, 0 ], [ side * 0.96, wheels.y + 0.08, 0 ] ], 0.1, 0.1), GREY)

    // Axles go up and down with the wheels, seen from the wheel: +z is the middle of the car
    const inside = wheels.z
    kit.add('axle', bar([ [ 0, 0, 0.1 ], [ 0, 0, inside ] ], 0.17, 0.17), {})
    kit.add('axle', block(0.42, 0.4, 0.26), { at: [ 0, 0, inside - 0.12 ] })
    kit.add('hub', block(0.3, 0.34, 0.14), { ...GREY, at: [ 0, 0, wheels.width * 0.5 ] })

    // Springs: painted coils around a strut
    const reach = - wheels.y - 0.16
    for(const x of [ - 0.24, 0.24 ])
    {
        kit.add('suspension', block(0.09, reach, 0.09), { ...GREY, at: [ x, reach / 2 + 0.06, inside - 0.56 ] })
        for(let i = 0; i < 6; i++)
            kit.add('suspension', box(0.2, 0.055, 0.2), { color: '#d8472c', at: [ x, 0.22 + i * 0.1, inside - 0.56 ], turn: [ 0, i * 0.4, 0 ] })
    }

    addWheel(kit, vehicle, { ...wheels, radius: wheels.radius - 0.06, rim: wheels.radius * 0.54 })
    addLugs(kit, wheels)
    addAround(kit, 'wheel', 6, () => block(wheels.radius * 0.3, 0.15, 0.08), { radius: wheels.radius * 0.31, z: - wheels.width * 0.42 })
    addAround(kit, 'wheel', 12, () => box(0.07, 0.07, 0.06), { ...GREY, radius: wheels.radius * 0.56, z: - wheels.width * 0.5 })

    kit.add('blinkerLeft', block(0.05, 0.08, 0.12), { at: [ 1.9, - 0.02, - 0.98 ] })
    kit.add('blinkerRight', block(0.05, 0.08, 0.12), { at: [ 1.9, - 0.02, 0.98 ] })
}
