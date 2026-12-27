import { box, curve, drum, net, rod, Shell, slab, tube } from '../carKit.js'
import { addWheel } from './wheels.js'

/**
 * Hypercar: long and flat, two colours split by a big curve behind the doors
 */
export function buildBijli(kit, { wheels })
{
    const carbon = { color: '#23252d', roughness: 0.55 }
    const chrome = { color: '#e4e7ec', metalness: 0.8, roughness: 0.25 }
    const glass = { color: '#141a26', roughness: 0.12, metalness: 0.1 }
    const light = { color: '#cfe6ff' }
    const dark = { color: '#0d0e12', roughness: 0.9 }

    const body = new Shell({
        from: - 1.93, to: 1.98,
        sill: [ [ - 1.93, - 0.66 ], [ - 1.55, - 0.84 ], [ - 0.6, - 0.9 ], [ 1.5, - 0.9 ], [ 1.98, - 0.86 ] ],
        shoulder: [ [ - 1.93, - 0.3 ], [ - 1.6, - 0.2 ], [ - 1.12, - 0.13 ], [ - 0.45, - 0.24 ], [ 0.25, - 0.3 ], [ 1.14, - 0.19 ], [ 1.6, - 0.33 ], [ 1.98, - 0.6 ] ],
        deck: [ [ - 1.93, - 0.24 ], [ - 1.3, - 0.1 ], [ - 0.6, - 0.1 ], [ 0.6, - 0.2 ], [ 1.2, - 0.27 ], [ 1.7, - 0.38 ], [ 1.98, - 0.52 ] ],
        foot: [ [ - 1.93, 0.66 ], [ - 1.5, 0.9 ], [ - 1.12, 0.95 ], [ - 0.2, 0.88 ], [ 0.4, 0.88 ], [ 1.14, 0.95 ], [ 1.65, 0.86 ], [ 1.98, 0.5 ] ],
        belly: [ [ - 1.93, 0.84 ], [ - 1.12, 1.0 ], [ - 0.3, 0.88 ], [ 0.2, 0.88 ], [ 1.14, 0.99 ], [ 1.7, 0.86 ], [ 1.98, 0.52 ] ],
        width: [ [ - 1.93, 0.78 ], [ - 1.12, 0.88 ], [ - 0.3, 0.76 ], [ 0.3, 0.78 ], [ 1.14, 0.87 ], [ 1.7, 0.72 ], [ 1.98, 0.42 ] ],
        inner: 0.66, crown: 0.35,
    })

    const arches = [ wheels.front, wheels.back ].map((x) => ({ x, y: wheels.y, radius: wheels.radius + 0.055 }))
    for(const { x, y, radius } of arches)
        body.arch(x, y, radius)

    kit.add('paint', body.skin({ step: 0.08 }), { mirror: true, crease: 1.2 })
    kit.add('detail', body.cap(true), { ...carbon, mirror: true })
    kit.add('detail', body.cap(false), { ...carbon, mirror: true })

    for(const arch of arches)
    {
        kit.add('detail', body.well(arch, 0.55), { ...dark, mirror: true })
        kit.add('detail', body.lip(arch, 0.018), { ...carbon, mirror: true })
    }

    // What is under the skin
    kit.add('detail', box(3.2, 0.5, 1.24, { taperX: 0.9 }), { ...dark, at: [ - 0.18, - 0.62, 0 ] })
    kit.add('detail', box(1.5, 0.2, 1.7), { ...dark, at: [ 0.02, - 0.78, 0 ] })

    // Glass house, a drop that ends on the engine
    const house = new Shell({
        from: - 1.5, to: 0.98,
        sill: [ [ - 1.5, - 0.2 ], [ - 0.4, - 0.26 ], [ 0.4, - 0.32 ], [ 0.98, - 0.27 ] ],
        shoulder: [ [ - 1.5, - 0.14 ], [ - 0.9, - 0.0 ], [ - 0.3, 0.09 ], [ 0.1, 0.09 ], [ 0.5, - 0.05 ], [ 0.98, - 0.26 ] ],
        deck: [ [ - 1.5, - 0.1 ], [ - 0.9, 0.05 ], [ - 0.3, 0.145 ], [ 0.05, 0.145 ], [ 0.45, 0.01 ], [ 0.98, - 0.215 ] ],
        foot: [ [ - 1.5, 0.2 ], [ - 0.9, 0.56 ], [ - 0.3, 0.74 ], [ 0.4, 0.74 ], [ 0.98, 0.5 ] ],
        belly: [ [ - 1.5, 0.19 ], [ - 0.9, 0.52 ], [ - 0.3, 0.69 ], [ 0.4, 0.7 ], [ 0.98, 0.5 ] ],
        width: [ [ - 1.5, 0.14 ], [ - 0.9, 0.4 ], [ - 0.3, 0.55 ], [ 0.2, 0.56 ], [ 0.98, 0.49 ] ],
        inner: 0.6, crown: 0.7,
    })
    kit.add('detail', house.skin({ step: 0.1 }), { ...glass, mirror: true, crease: 0.9 })
    kit.add('paint', house.panel(- 1.48, 0.06, 0.6, 1, { offset: 0.012, rows: 6 }), { mirror: true, crease: 0.9 })
    kit.add('detail', house.panel(- 1.42, - 0.5, 0.86, 1, { offset: 0.018, rows: 3 }), { ...carbon, mirror: true })
    kit.add('paint', house.panel(0.05, 0.9, [ [ 0.05, 0.57 ], [ 0.9, 0.54 ] ], [ [ 0.05, 0.66 ], [ 0.9, 0.62 ] ], { offset: 0.012, rows: 2 }), { mirror: true, crease: 0.9 })

    // Everything behind the curve is of the second colour
    const sweep = curve([ [ - 1.3, 0.98 ], [ - 0.75, 0.84 ], [ - 0.42, 0.6 ], [ - 0.36, 0.38 ], [ - 0.5, 0.12 ], [ - 0.62, 0 ] ].map(([ x, share ]) => [ share, x ]).sort((a, b) => a[0] - b[0]))
    const rear = net(26, 18, (u, v) =>
    {
        const x = body.from + (sweep(v) - body.from) * u
        return body.lifted(x, Math.max(v, body.edge(x)), 0.006).toArray()
    })
    kit.add('detail', rear, { color: '#20232c', roughness: 0.45, metalness: 0.2, mirror: true, crease: 0.7 })
    kit.add('detail', body.line([ 0.02, 0.12, 0.25, 0.4, 0.55, 0.7, 0.84, 0.96 ].map((share) => [ sweep(share), share ]), 0.026, { offset: 0.012, steps: 40 }), { ...chrome, mirror: true })

    // Air goes in behind the curve
    kit.add('detail', body.panel(- 0.72, - 0.47, 0.1, 0.5, { offset: 0.02, columns: 3 }), { ...dark, mirror: true })

    // Spine
    kit.add('detail', body.line([ [ 1.86, 1 ], [ 1.4, 1 ], [ 1.0, 1 ] ], 0.014, { offset: 0.004 }), chrome)

    // Bonnet: two openings and the edges of the wings
    kit.add('detail', body.panel(1.24, 1.5, 0.74, 0.86, { offset: 0.012, rows: 2, columns: 4 }), { ...dark, mirror: true })
    kit.add('detail', body.panel(- 0.52, 0.66, 0, 0.13, { offset: 0.022, rows: 2 }), { ...carbon, mirror: true })

    // Face: tall grille, side openings, splitter
    kit.add('detail', slab([ [ 0, - 0.2 ], [ 0.12, - 0.2 ], [ 0.17, - 0.06 ], [ 0.15, 0.1 ], [ 0.08, 0.17 ], [ 0, 0.18 ], [ - 0.08, 0.17 ], [ - 0.15, 0.1 ], [ - 0.17, - 0.06 ], [ - 0.12, - 0.2 ] ], 0, 0.06), { ...dark, at: [ 1.985, - 0.68, 0 ], turn: [ 0, Math.PI * 0.5, 0 ] })
    kit.add('detail', tube([ [ 0, - 0.2, 0 ], [ 0.12, - 0.2, 0 ], [ 0.17, - 0.06, 0 ], [ 0.15, 0.1, 0 ], [ 0.08, 0.17, 0 ], [ - 0.08, 0.17, 0 ], [ - 0.15, 0.1, 0 ], [ - 0.17, - 0.06, 0 ], [ - 0.12, - 0.2, 0 ] ], 0.016, { closed: true, steps: 48 }), { ...chrome, at: [ 2.02, - 0.68, 0 ], turn: [ 0, Math.PI * 0.5, 0 ] })
    for(let i = 0; i < 4; i++)
        kit.add('detail', box(0.02, 0.012, 0.26), { color: '#5b606b', metalness: 0.6, roughness: 0.4, at: [ 2.02, - 0.8 + i * 0.075, 0 ] })
    kit.add('detail', body.panel(1.66, 1.93, 0.08, 0.36, { offset: 0.012, columns: 5, rows: 3 }), { ...dark, mirror: true })
    kit.add('detail', slab([ [ - 0.32, - 0.62 ], [ - 0.05, - 0.86 ], [ 0.1, - 0.5 ], [ 0.14, 0 ], [ 0.1, 0.5 ], [ - 0.05, 0.86 ], [ - 0.32, 0.62 ] ].map(([ x, z ]) => [ x, z ]), 0, 0.035), { ...carbon, at: [ 1.93, - 0.9, 0 ], turn: [ - Math.PI * 0.5, 0, 0 ] })

    // Lights: four eyes on each side, and a line of light around them
    for(let i = 0; i < 4; i++)
        kit.add('headLights', body.panel(1.49 + i * 0.088, 1.562 + i * 0.088, 0.475, 0.575, { offset: 0.018, columns: 1, rows: 1 }), { ...light, mirror: true })
    kit.add('detail', body.panel(1.44, 1.88, 0.42, 0.62, { offset: 0.01, rows: 2 }), { ...dark, mirror: true })
    kit.add('headLights', body.line([ [ 1.44, 0.6 ], [ 1.45, 0.46 ], [ 1.55, 0.43 ], [ 1.7, 0.43 ], [ 1.87, 0.44 ] ], 0.011, { offset: 0.016 }), { ...light, roughness: 0, mirror: true })

    // Back: one line of light, tail pipes, fins and a wing on two legs
    kit.add('tailLights', box(0.03, 0.045, 1.52), { at: [ - 1.95, - 0.36, 0 ] })
    kit.add('stopLights', box(0.03, 0.05, 0.6), { at: [ - 1.955, - 0.45, 0 ] })
    kit.add('backLights', box(0.03, 0.05, 0.12), { at: [ - 1.955, - 0.45, 0.5 ], mirror: true })
    kit.add('detail', box(0.1, 0.2, 1.2, { taper: 0.9 }), { ...dark, at: [ - 1.93, - 0.58, 0 ] })
    for(const z of [ 0.07, 0.2 ])
        kit.add('detail', drum(0.055, 0.14, { sides: 14 }), { ...chrome, at: [ - 1.99, - 0.57, z ], turn: [ 0, Math.PI * 0.5, 0 ], mirror: true })
    for(const z of [ 0.18, 0.42, 0.62 ])
        kit.add('detail', slab([ [ - 0.25, 0.16 ], [ - 0.2, 0 ], [ 0.35, - 0.02 ], [ 0.35, 0.04 ] ], z, 0.025), { ...carbon, at: [ - 1.78, - 0.86, 0 ], mirror: true })

    kit.add('detail', rod([ - 1.55, - 0.16, 0.42 ], [ - 1.72, 0.1, 0.42 ], 0.03), { ...carbon, mirror: true })
    kit.add('paint', box(0.34, 0.04, 1.62, { taperX: 0.8 }), { at: [ - 1.76, 0.12, 0 ], turn: [ 0, 0, - 0.1 ] })
    kit.add('detail', slab([ [ - 0.2, - 0.08 ], [ 0.17, - 0.05 ], [ 0.15, 0.06 ], [ - 0.2, 0.09 ] ], 0.82, 0.03), { ...carbon, at: [ - 1.76, 0.12, 0 ], mirror: true })

    // Mirrors
    kit.add('detail', rod([ 0.5, - 0.24, 0.72 ], [ 0.52, - 0.12, 0.92 ], 0.018), { ...carbon, mirror: true })
    kit.add('paint', box(0.15, 0.1, 0.17, { taper: 0.75 }), { at: [ 0.5, - 0.08, 0.95 ], mirror: true })

    // Blinkers
    kit.add('blinkerLeft', body.panel(1.42, 1.5, 0.3, 0.4, { offset: 0.014, columns: 1, rows: 1 }), { mirror: 'only' })
    kit.add('blinkerRight', body.panel(1.42, 1.5, 0.3, 0.4, { offset: 0.014, columns: 1, rows: 1 }))

    addWheel(kit, { radius: wheels.radius, width: wheels.width, spokes: 7, twin: true, color: '#d5d9e0', caliper: '#1fd6c8' })
}
