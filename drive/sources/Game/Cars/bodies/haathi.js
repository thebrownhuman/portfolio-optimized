import { ball, box, curve, drum, ring, rod, Shell, slab, tube } from '../carKit.js'
import { addWheel } from './wheels.js'

/**
 * Monster truck: an old pick-up on a frame of pipes, with tusks
 */
export function buildHaathi(kit, { wheels })
{
    const black = { color: '#222329', roughness: 0.6 }
    const dark = { color: '#0e0f13', roughness: 0.9 }
    const glass = { color: '#151a24', roughness: 0.12, metalness: 0.1 }
    const chrome = { color: '#d9dde3', metalness: 0.8, roughness: 0.28 }
    const frame = { color: '#f2f0ea', roughness: 0.55 }
    const ivory = { color: '#fff1d2', roughness: 0.5 }

    const body = new Shell({
        from: - 1.72, to: 1.72,
        sill: [ [ - 1.72, - 0.06 ], [ - 1.4, - 0.14 ], [ 1.4, - 0.14 ], [ 1.72, - 0.04 ] ],
        shoulder: [ [ - 1.72, 0.42 ], [ - 0.4, 0.44 ], [ 0.6, 0.44 ], [ 1.3, 0.4 ], [ 1.72, 0.27 ] ],
        deck: [ [ - 1.72, 0.44 ], [ - 0.4, 0.46 ], [ 0.6, 0.5 ], [ 1.3, 0.46 ], [ 1.72, 0.3 ] ],
        foot: [ [ - 1.72, 0.78 ], [ - 1.1, 0.88 ], [ 1.1, 0.88 ], [ 1.72, 0.74 ] ],
        belly: [ [ - 1.72, 0.84 ], [ - 1.1, 0.93 ], [ 0, 0.88 ], [ 1.1, 0.93 ], [ 1.72, 0.78 ] ],
        width: [ [ - 1.72, 0.8 ], [ - 1.1, 0.86 ], [ 0, 0.82 ], [ 1.1, 0.84 ], [ 1.72, 0.68 ] ],
        inner: 0.74, crown: 0.75,
    })

    // Cut like a truck that had smaller wheels once
    const arches = [ wheels.front, wheels.back ].map((x) => ({ x, y: - 0.32, radius: 0.5 }))
    for(const { x, y, radius } of arches)
        body.arch(x, y, radius)

    kit.add('paint', body.skin({ step: 0.1 }), { mirror: true, crease: 1 })
    kit.add('paint', body.cap(true), { mirror: true })
    kit.add('paint', body.cap(false), { mirror: true })
    for(const arch of arches)
    {
        kit.add('detail', body.well(arch, 0.5), { ...dark, mirror: true })
        kit.add('detail', body.lip(arch, 0.05, 0.01), { ...black, mirror: true })
    }
    kit.add('detail', box(3.1, 0.34, 1.1), { ...dark, at: [ 0, 0.05, 0 ] })
    kit.add('detail', box(0.9, 0.12, 1.6), { ...dark, at: [ 0, - 0.08, 0 ] })

    // Cabin
    const cabin = new Shell({
        from: - 0.62, to: 0.78,
        sill: 0.4,
        shoulder: [ [ - 0.62, 0.52 ], [ - 0.5, 0.86 ], [ - 0.3, 0.95 ], [ 0.2, 0.94 ], [ 0.42, 0.84 ], [ 0.78, 0.46 ] ],
        deck: [ [ - 0.62, 0.55 ], [ - 0.5, 0.92 ], [ - 0.3, 1.02 ], [ 0.2, 1.01 ], [ 0.42, 0.9 ], [ 0.78, 0.5 ] ],
        foot: 0.8,
        belly: [ [ - 0.62, 0.76 ], [ 0, 0.77 ], [ 0.78, 0.77 ] ],
        width: [ [ - 0.62, 0.72 ], [ - 0.3, 0.66 ], [ 0.2, 0.66 ], [ 0.78, 0.76 ] ],
        inner: 0.75, crown: 0.75,
    })
    kit.add('detail', cabin.skin({ step: 0.08 }), { ...glass, mirror: true, crease: 1 })
    kit.add('detail', cabin.cap(false), { ...glass, mirror: true })
    kit.add('paint', cabin.panel(- 0.5, 0.3, 0.55, 1, { offset: 0.016, rows: 6 }), { mirror: true, crease: 1 })
    kit.add('paint', cabin.panel(0.28, 0.76, 0.5, 0.66, { offset: 0.016, rows: 3 }), { mirror: true, crease: 1 })
    kit.add('paint', cabin.panel(- 0.62, - 0.36, 0.05, 0.62, { offset: 0.016, rows: 4 }), { mirror: true, crease: 1 })
    kit.add('paint', cabin.panel(- 0.4, 0.78, 0, 0.12, { offset: 0.016, rows: 1 }), { mirror: true, crease: 1 })

    // Load bed
    kit.add('detail', box(0.98, 0.03, 1.3), { ...dark, at: [ - 1.17, 0.475, 0 ] })
    kit.add('paint', box(1.06, 0.1, 0.09), { at: [ - 1.17, 0.48, 0.74 ], mirror: true })
    kit.add('paint', box(0.08, 0.1, 1.5), { at: [ - 1.68, 0.48, 0 ] })

    // Pipes over the bed
    for(const z of [ 0.62 ])
        kit.add('detail', tube([ [ - 1.6, 0.46, z ], [ - 1.2, 0.7, z ], [ - 0.78, 0.92, z * 0.95 ], [ - 0.72, 0.96, z * 0.8 ] ], 0.045, { sides: 8 }), { ...frame, mirror: true })
    kit.add('detail', tube([ [ - 0.74, 0.46, 0.68 ], [ - 0.74, 0.88, 0.63 ], [ - 0.74, 0.98, 0.48 ], [ - 0.74, 0.98, - 0.48 ], [ - 0.74, 0.88, - 0.63 ], [ - 0.74, 0.46, - 0.68 ] ], 0.05, { sides: 8, steps: 40 }), frame)

    addRoofRack(kit, black)

    // Two exhausts, as high as the roof
    kit.add('detail', rod([ - 0.86, 0.4, 0.62 ], [ - 0.9, 0.93, 0.62 ], 0.055, { sides: 14 }), { ...chrome, mirror: true })
    kit.add('detail', rod([ - 0.9, 0.92, 0.62 ], [ - 0.98, 1.02, 0.62 ], 0.06, { sides: 14, end: 0.05 }), { ...black, mirror: true })

    // Engine through the bonnet
    kit.add('detail', box(0.46, 0.14, 0.46), { ...black, at: [ 1.12, 0.48, 0 ] })
    kit.add('detail', box(0.4, 0.1, 0.34, { taper: 0.8 }), { ...chrome, at: [ 1.12, 0.58, 0 ] })
    for(const x of [ 1.0, 1.24 ])
        kit.add('detail', drum(0.055, 0.32, { sides: 14 }), { color: '#e2532f', roughness: 0.5, at: [ x, 0.655, 0 ] })
    for(const x of [ 0.98, 1.12, 1.26 ])
        kit.add('detail', tube([ [ x, 0.54, 0.22 ], [ x, 0.56, 0.36 ], [ x - 0.03, 0.44, 0.46 ] ], 0.028), { ...chrome, mirror: true })

    // Face: teeth, round eyes, tusks
    kit.add('detail', slab([ [ - 0.42, - 0.14 ], [ 0.42, - 0.14 ], [ 0.46, 0.1 ], [ - 0.46, 0.1 ] ], 0, 0.05), { ...dark, at: [ 1.73, 0.12, 0 ], turn: [ 0, Math.PI * 0.5, 0 ] })
    for(let i = - 3; i <= 3; i++)
        kit.add('detail', box(0.04, 0.2, 0.045), { ...chrome, at: [ 1.76, 0.1, i * 0.12 ] })
    kit.add('detail', drum(0.155, 0.1, { sides: 24 }), { ...chrome, at: [ 1.69, 0.13, 0.61 ], turn: [ 0, Math.PI * 0.5, 0 ], mirror: true })
    kit.add('headLights', drum(0.092, 0.03, { sides: 24 }), { color: '#ffe3b0', at: [ 1.745, 0.13, 0.61 ], turn: [ 0, Math.PI * 0.5, 0 ], mirror: true })
    kit.add('headLights', ring(0.115, 0.014, { sides: 8, steps: 30 }), { color: '#ff9a2b', roughness: 0, at: [ 1.745, 0.13, 0.61 ], turn: [ 0, Math.PI * 0.5, 0 ], mirror: true })
    kit.add('detail', tube([ [ 1.74, - 0.2, 0.78 ], [ 1.86, - 0.2, 0.5 ], [ 1.88, - 0.2, 0 ], [ 1.86, - 0.2, - 0.5 ], [ 1.74, - 0.2, - 0.78 ] ], 0.075, { sides: 10, steps: 24 }), chrome)

    const tusk = curve([ [ 0, 0.085 ], [ 0.6, 0.06 ], [ 1, 0.012 ] ])
    const bend = [ [ 1.78, - 0.2, 0.42 ], [ 2.05, - 0.24, 0.47 ], [ 2.26, - 0.12, 0.46 ], [ 2.34, 0.1, 0.4 ] ]
    kit.add('detail', tapered(tube(bend, 1, { sides: 10, steps: 16 }), bend, tusk, 16, 10), { ...ivory, mirror: true })
    kit.add('detail', drum(0.1, 0.08, { sides: 14 }), { color: '#e0a93a', metalness: 0.6, roughness: 0.4, at: [ 1.9, - 0.22, 0.445 ], turn: [ 0, Math.PI * 0.5, 0 ], mirror: true })

    // Frame, axles and four dampers
    const axle = wheels.y
    for(const x of [ wheels.front, wheels.back ])
    {
        const inward = - Math.sign(x)
        kit.add('detail', tube([ [ x + inward * 0.8, - 0.3, 0.42 ], [ x + inward * 0.4, axle + 0.12, 0.5 ], [ x, axle + 0.1, 0.56 ] ], 0.045, { sides: 8 }), { ...frame, mirror: true })
        kit.add('detail', rod([ x, - 0.1, 0.4 ], [ x + inward * 0.5, - 0.42, 0.42 ], 0.04), { ...frame, mirror: true })
    }
    kit.add('detail', tube([ [ 1.5, - 0.18, 0.42 ], [ 0.6, - 0.42, 0.42 ], [ - 0.6, - 0.42, 0.42 ], [ - 1.5, - 0.18, 0.42 ] ], 0.055, { sides: 8, steps: 30 }), { ...frame, mirror: true })
    for(const x of [ - 0.6, 0, 0.6 ])
        kit.add('detail', rod([ x, - 0.42, - 0.42 ], [ x, - 0.42, 0.42 ], 0.045), frame)

    // Back
    kit.add('detail', box(0.06, 0.3, 1.1), { ...black, at: [ - 1.73, 0.18, 0 ] })
    kit.add('tailLights', box(0.04, 0.1, 0.18), { at: [ - 1.74, 0.32, 0.68 ], mirror: true })
    kit.add('stopLights', box(0.04, 0.1, 0.18), { at: [ - 1.74, 0.19, 0.68 ], mirror: true })
    kit.add('backLights', box(0.04, 0.07, 0.18), { at: [ - 1.74, 0.09, 0.68 ], mirror: true })
    kit.add('detail', tube([ [ - 1.7, - 0.2, 0.7 ], [ - 1.84, - 0.2, 0.4 ], [ - 1.84, - 0.2, - 0.4 ], [ - 1.7, - 0.2, - 0.7 ] ], 0.065, { sides: 10, steps: 24 }), chrome)
    kit.add('detail', ball(0.06), { ...chrome, at: [ - 1.92, - 0.16, 0 ] })

    // Flag colours along the doors
    kit.add('detail', body.line([ [ 1.5, 0.42 ], [ 0.6, 0.4 ], [ - 0.6, 0.4 ], [ - 1.6, 0.46 ] ], 0.02, { offset: 0.012, steps: 40 }), { color: '#ffd24a', roughness: 0.6, mirror: true })

    kit.add('detail', rod([ 0.56, 0.46, 0.78 ], [ 0.58, 0.6, 0.98 ], 0.022), { ...chrome, mirror: true })
    kit.add('detail', box(0.06, 0.26, 0.16), { ...chrome, at: [ 0.58, 0.66, 1.02 ], mirror: true })

    kit.add('blinkerLeft', box(0.03, 0.07, 0.14), { at: [ 1.72, - 0.03, - 0.6 ] })
    kit.add('blinkerRight', box(0.03, 0.07, 0.14), { at: [ 1.72, - 0.03, 0.6 ] })

    addWheel(kit, { radius: wheels.radius, width: wheels.width, rim: wheels.radius * 0.5, spokes: 6, color: '#ffcf3f', metalness: 0.1, roughness: 0.5, blocks: 18, lock: true, dish: 0.5 })

    // Moves with the wheel: the end of the axle and the damper up to the frame
    kit.add('suspension', rod([ 0, 0.02, 0.42 ], [ 0.02, 0.98, 0.52 ], 0.05, { sides: 10 }), chrome)
    for(let i = 0; i < 7; i++)
        kit.add('suspension', drum(0.105, 0.05, { sides: 14 }), { color: '#e2532f', roughness: 0.5, at: [ 0.01, 0.2 + i * 0.11, 0.45 + i * 0.01 ], turn: [ 0, Math.PI * 0.5 - 1.57, 0 ] })
    kit.add('hub', rod([ 0, 0, 0.1 ], [ 0, 0, 1.1 ], 0.08, { sides: 10 }), black)
}

/** Rack on the roof: slats with a railing around them, and a bar of lamps in the front of it */
function addRoofRack(kit, look)
{
    const [ back, front, side, low, high ] = [ - 0.5, 0.3, 0.52, 1.07, 1.19 ]
    const round = 0.07 // Of the corners

    const loop = (y, radius) => tube([
        [ back + round, y, side ], [ 0, y, side ], [ front - round, y, side ], [ front, y, side - round ],
        [ front, y, 0 ], [ front, y, - side + round ], [ front - round, y, - side ], [ 0, y, - side ],
        [ back + round, y, - side ], [ back, y, - side + round ], [ back, y, 0 ], [ back, y, side - round ],
    ], radius, { sides: 8, steps: 72, closed: true })

    kit.add('detail', loop(low, 0.018), look)
    kit.add('detail', loop(high, 0.024), look)

    for(const x of [ back + round, - 0.1, front - round ])
    {
        kit.add('detail', rod([ x, low, side ], [ x, high, side ], 0.015), { ...look, mirror: true })
        kit.add('detail', rod([ x, 0.96, side - 0.03 ], [ x, low, side ], 0.022), { ...look, mirror: true }) // Feet
    }
    for(const z of [ 0.17, side - round ])
        kit.add('detail', rod([ back, low, z ], [ back, high, z ], 0.015), { ...look, mirror: true })

    for(let i = 0; i < 6; i++)
        kit.add('detail', box(0.06, 0.016, side * 2), { ...look, at: [ back + 0.09 + i * 0.125, low, 0 ] })

    // Lamps, one next to the other in a housing
    const [ lamps, width ] = [ 8, 0.86 ]
    kit.add('detail', box(0.08, 0.1, width + 0.04, { taperX: 0.8 }), { ...look, at: [ front + 0.03, 1.13, 0 ] })
    for(let i = 0; i < lamps; i++)
        kit.add('headLights', box(0.014, 0.056, width / lamps - 0.024), { color: '#ffd089', at: [ front + 0.066, 1.127, (i + 0.5 - lamps / 2) * width / lamps ] })
}

/** Pipe that gets thinner. The rings come in the order of the path */
function tapered(geometry, points, radius, steps, sides)
{
    const { position } = geometry.attributes
    for(let i = 0; i <= steps; i++)
    {
        const middle = [ 0, 0, 0 ]
        for(let j = 0; j < sides; j++)
            for(let k = 0; k < 3; k++)
                middle[k] += position.getComponent(i * (sides + 1) + j, k) / sides

        for(let j = 0; j <= sides; j++)
            for(let k = 0; k < 3; k++)
            {
                const vertex = i * (sides + 1) + j
                position.setComponent(vertex, k, middle[k] + (position.getComponent(vertex, k) - middle[k]) * radius(i / steps))
            }
    }
    return geometry
}
