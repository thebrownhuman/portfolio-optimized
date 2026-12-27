import { box, drum, ring, rod, Shell, slab } from '../carKit.js'
import { addWheel } from './wheels.js'

/**
 * Super SUV: high and wide, all edges, a roof that falls like the one of a coupe
 */
export function buildSherni(kit, { wheels })
{
    const black = { color: '#24252b', roughness: 0.6 }
    const dark = { color: '#0e0f13', roughness: 0.9 }
    const glass = { color: '#151a24', roughness: 0.12, metalness: 0.1 }
    const steel = { color: '#c3c8d0', metalness: 0.7, roughness: 0.35 }

    const body = new Shell({
        from: - 1.93, to: 1.94, hard: true,
        sill: [ [ - 1.93, - 0.62 ], [ - 1.6, - 0.8 ], [ - 0.6, - 0.86 ], [ 1.4, - 0.86 ], [ 1.94, - 0.72 ] ],
        shoulder: [ [ - 1.93, - 0.04 ], [ - 1.45, 0.0 ], [ - 0.5, - 0.06 ], [ 0.7, - 0.1 ], [ 1.5, - 0.13 ], [ 1.94, - 0.3 ] ],
        deck: [ [ - 1.93, 0.02 ], [ - 1.4, 0.06 ], [ 0.7, - 0.0 ], [ 1.5, - 0.08 ], [ 1.94, - 0.25 ] ],
        foot: [ [ - 1.93, 0.74 ], [ - 1.6, 0.94 ], [ - 1.14, 0.98 ], [ - 0.5, 0.9 ], [ 0.5, 0.9 ], [ 1.14, 0.98 ], [ 1.62, 0.92 ], [ 1.94, 0.62 ] ],
        belly: [ [ - 1.93, 0.84 ], [ - 1.6, 0.97 ], [ - 1.14, 1.01 ], [ - 0.5, 0.91 ], [ 0.5, 0.91 ], [ 1.14, 1.01 ], [ 1.62, 0.93 ], [ 1.94, 0.66 ] ],
        width: [ [ - 1.93, 0.76 ], [ - 1.14, 0.88 ], [ - 0.5, 0.84 ], [ 0.7, 0.85 ], [ 1.14, 0.88 ], [ 1.62, 0.82 ], [ 1.94, 0.6 ] ],
        bellyAt: 0.55, inner: 0.7, crown: 0.6,
    })

    const arches = [ wheels.front, wheels.back ].map((x) => ({ x, y: wheels.y, radius: wheels.radius + 0.07 }))
    for(const { x, y, radius } of arches)
        body.arch(x, y, radius)

    kit.add('paint', body.skin({ step: 0.1, rows: 15 }), { mirror: true, crease: 0.5 })
    kit.add('paint', body.cap(true, 15), { mirror: true })
    kit.add('paint', body.cap(false, 15), { mirror: true })

    for(const arch of arches)
    {
        kit.add('detail', body.well(arch, 0.56), { ...dark, mirror: true })
        kit.add('detail', body.lip(arch, 0.05, - 0.012), { ...black, mirror: true })
    }

    kit.add('detail', box(3.2, 0.56, 1.1), { ...dark, at: [ 0, - 0.49, 0 ] })
    kit.add('detail', box(1.6, 0.2, 1.76), { ...dark, at: [ 0, - 0.74, 0 ] })

    // Skirts and the crease along the doors
    kit.add('detail', body.panel(- 0.56, 0.56, 0, 0.12, { offset: 0.025, rows: 2 }), { ...black, mirror: true })
    kit.add('detail', body.line([ [ - 0.52, 0.2 ], [ 0.1, 0.14 ], [ 0.52, 0.13 ] ], 0.012, { offset: 0.012 }), { ...steel, mirror: true })
    kit.add('detail', body.panel(0.52, 0.66, 0.24, 0.5, { offset: 0.012, columns: 2, rows: 2 }), { ...dark, mirror: true })

    // Glass house
    const house = new Shell({
        from: - 1.72, to: 0.86, hard: true,
        sill: [ [ - 1.72, - 0.02 ], [ 0.86, - 0.08 ] ],
        shoulder: [ [ - 1.72, 0.06 ], [ - 1.2, 0.27 ], [ - 0.5, 0.36 ], [ 0.12, 0.35 ], [ 0.86, - 0.04 ] ],
        deck: [ [ - 1.72, 0.09 ], [ - 1.2, 0.32 ], [ - 0.5, 0.42 ], [ 0.12, 0.41 ], [ 0.86, 0.0 ] ],
        foot: [ [ - 1.72, 0.7 ], [ - 1.2, 0.8 ], [ 0.4, 0.8 ], [ 0.86, 0.74 ] ],
        belly: [ [ - 1.72, 0.68 ], [ - 1.2, 0.73 ], [ 0.4, 0.73 ], [ 0.86, 0.73 ] ],
        width: [ [ - 1.72, 0.62 ], [ - 1.2, 0.6 ], [ - 0.5, 0.63 ], [ 0.12, 0.63 ], [ 0.86, 0.72 ] ],
        inner: 0.72, crown: 0.7,
    })
    kit.add('detail', house.skin({ step: 0.12 }), { ...glass, mirror: true, crease: 0.3 })
    kit.add('paint', house.panel(- 1.2, 0.13, 0.57, 1, { offset: 0.014, rows: 5 }), { mirror: true, crease: 0.3 })
    kit.add('paint', house.panel(0.12, 0.84, 0.54, 0.65, { offset: 0.014, rows: 2 }), { mirror: true, crease: 0.3 })
    kit.add('paint', house.panel(- 1.71, - 1.2, 0.5, 0.68, { offset: 0.014, rows: 2 }), { mirror: true, crease: 0.3 })
    kit.add('paint', house.panel(- 1.7, - 1.16, [ [ - 1.7, 0 ], [ - 1.16, 0.02 ] ], [ [ - 1.7, 0.6 ], [ - 1.3, 0.6 ], [ - 1.16, 0.2 ] ], { offset: 0.014, rows: 3 }), { mirror: true, crease: 0.3 })
    kit.add('detail', house.panel(- 0.42, - 0.32, 0, 0.58, { offset: 0.012, columns: 1, rows: 3 }), { ...black, mirror: true })
    kit.add('detail', house.panel(- 0.8, - 0.05, 0.82, 1, { offset: 0.022, rows: 2 }), { ...glass, mirror: true })

    // Rails and lip on the roof
    kit.add('detail', house.line([ [ - 1.1, 0.68 ], [ - 0.5, 0.67 ], [ 0.05, 0.68 ] ], 0.018, { offset: 0.045 }), { ...black, mirror: true })
    kit.add('paint', box(0.34, 0.04, 1.2, { taperX: 0.7, lean: 0.05 }), { at: [ - 1.3, 0.35, 0 ], turn: [ 0, 0, 0.14 ] })
    kit.add('detail', box(0.2, 0.035, 1.5, { taperX: 0.6 }), { ...black, at: [ - 1.9, 0.07, 0 ] })

    // Bonnet: two ridges and two openings
    kit.add('paint', body.panel(0.9, 1.88, [ [ 0.9, 0.74 ], [ 1.88, 0.86 ] ], [ [ 0.9, 0.86 ], [ 1.88, 0.93 ] ], { offset: 0.03, rows: 2 }), { mirror: true, crease: 0.3 })
    kit.add('detail', body.panel(1.2, 1.46, 0.65, 0.73, { offset: 0.012, rows: 1 }), { ...dark, mirror: true })

    // Face: a wide mouth with sharp corners, and a plate below
    kit.add('detail', slab([ [ - 0.62, 0.05 ], [ - 0.5, - 0.24 ], [ 0.5, - 0.24 ], [ 0.62, 0.05 ], [ 0.42, 0.12 ], [ 0.12, 0.04 ], [ - 0.12, 0.04 ], [ - 0.42, 0.12 ] ], 0, 0.06), { ...dark, at: [ 1.945, - 0.46, 0 ], turn: [ 0, Math.PI * 0.5, 0 ] })
    for(const z of [ 0.16, 0.38 ])
        kit.add('paint', slab([ [ - 0.025, - 0.24 ], [ 0.025, - 0.24 ], [ 0.05, 0.06 ], [ 0.0, 0.06 ] ], 0, 0.07), { at: [ 1.955, - 0.46, z ], turn: [ 0, Math.PI * 0.5, 0 ], mirror: true })
    kit.add('detail', body.panel(1.66, 1.92, 0.06, 0.38, { offset: 0.014, columns: 3, rows: 2 }), { ...dark, mirror: true })
    kit.add('detail', box(0.3, 0.06, 1.5, { taperX: 0.8 }), { ...black, at: [ 1.86, - 0.76, 0 ] })
    kit.add('detail', box(0.12, 0.1, 0.7, { taper: 0.8 }), { ...steel, at: [ 1.95, - 0.74, 0 ] })

    // Round lamps in a yellow ring, and a yellow line that runs into the wing
    kit.add('detail', body.panel(1.5, 1.93, 0.4, [ [ 1.5, 0.6 ], [ 1.7, 0.55 ], [ 1.93, 0.48 ] ], { offset: 0.02, columns: 10, rows: 6 }), { ...dark, mirror: true })
    for(const [ x, y, z, radius ] of [ [ 1.82, - 0.235, 0.62, 0.085 ], [ 1.87, - 0.28, 0.43, 0.055 ] ])
    {
        const place = { at: [ x, y, z ], turn: [ 0, Math.PI * 0.5 - 0.22, 0 ], mirror: true }
        kit.add('detail', drum(radius * 1.25, 0.16, { sides: 24 }), { ...black, ...place })
        kit.add('headLights', drum(radius * 0.7, 0.175, { sides: 24 }), { color: '#fff1cf', ...place })
        kit.add('headLights', ring(radius, radius * 0.17, { sides: 8, steps: 28 }), { color: '#ffae1a', roughness: 0, ...place, at: [ x + 0.078, y, z + 0.017 ] })
    }
    kit.add('headLights', body.line([ [ 1.8, 0.6 ], [ 1.66, 0.575 ], [ 1.5, 0.585 ] ], 0.012, { offset: 0.016 }), { color: '#ffae1a', roughness: 0, mirror: true })

    // Back: a black band with the lights, four pipes, a diffuser
    kit.add('detail', box(0.05, 0.17, 1.52), { ...dark, at: [ - 1.935, - 0.17, 0 ] })
    for(const [ y, end ] of [ [ - 0.12, 0.72 ], [ - 0.21, 0.6 ] ])
        kit.add('tailLights', box(0.03, 0.03, 0.44), { at: [ - 1.96, y, end - 0.22 ], mirror: true })
    kit.add('stopLights', box(0.03, 0.045, 0.36), { at: [ - 1.965, - 0.165, 0 ] })
    kit.add('backLights', box(0.03, 0.04, 0.12), { at: [ - 1.96, - 0.165, 0.32 ], mirror: true })
    kit.add('detail', box(0.16, 0.26, 1.36, { taper: 0.92 }), { ...black, at: [ - 1.9, - 0.58, 0 ] })
    for(const z of [ 0.44, 0.58 ])
        kit.add('detail', drum(0.06, 0.16, { sides: 6 }), { ...steel, at: [ - 1.98, - 0.58, z ], turn: [ 0, Math.PI * 0.5, 0 ], mirror: true })
    for(const z of [ 0.1, 0.27 ])
        kit.add('detail', slab([ [ - 0.12, 0.12 ], [ - 0.1, - 0.08 ], [ 0.25, - 0.08 ], [ 0.25, 0.12 ] ], z, 0.03), { ...dark, at: [ - 1.88, - 0.68, 0 ], mirror: true })

    // Mirrors
    kit.add('detail', rod([ 0.52, - 0.06, 0.8 ], [ 0.52, 0.02, 0.95 ], 0.022), { ...black, mirror: true })
    kit.add('paint', box(0.16, 0.13, 0.2, { taper: 0.72 }), { at: [ 0.5, 0.07, 1.0 ], mirror: true })

    kit.add('blinkerLeft', body.panel(1.4, 1.5, 0.46, 0.52, { offset: 0.016, columns: 1, rows: 1 }), { mirror: 'only' })
    kit.add('blinkerRight', body.panel(1.4, 1.5, 0.46, 0.52, { offset: 0.016, columns: 1, rows: 1 }))

    addWheel(kit, { radius: wheels.radius, width: wheels.width, rim: wheels.radius * 0.76, spokes: 5, twin: true, color: '#3a3c44', metalness: 0.5, caliper: '#ffc21f' })
}
