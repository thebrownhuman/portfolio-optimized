import { box, drum, ring, rod, turned } from '../carKit.js'

/**
 * One wheel around its own middle, outside on -z like the ones of the first car.
 * `rim` layers are painted, the tyre and the spokes keep their colours.
 */
export function addWheel(kit, { radius, width, rim = radius * 0.72, spokes = 5, twin = false, color = '#c9ced6', metalness = 0.6, roughness = 0.35, tyre = '#09090b', band = null, blocks = 0, lock = false, cover = false, caliper = null, dish = 0.35 })
{
    const half = width * 0.5
    const rubber = { color: tyre, roughness: 0.95 }

    // Tyre, open in the middle. From the outer side to the inner one, so that the faces look away from it
    kit.add('wheel', turned([
        [ rim * 0.98, half * 0.86 ],
        [ radius * 0.9, half ],
        [ radius * 0.985, half * 0.8 ],
        [ radius, half * 0.5 ],
        [ radius, - half * 0.5 ],
        [ radius * 0.985, - half * 0.8 ],
        [ radius * 0.9, - half ],
        [ rim * 0.98, - half * 0.86 ],
    ].reverse(), 36), { ...rubber, crease: 0.5 })

    // Rubber blocks, two rows that alternate
    for(let i = 0; i < blocks; i++)
    {
        const angle = i / blocks * Math.PI * 2
        for(const side of [ - 1, 1 ])
        {
            const turned = angle + side * Math.PI / blocks * 0.5
            kit.add('wheel', box(radius * 0.13, radius * 2.8 / blocks, width * 0.44), {
                ...rubber,
                at: [ Math.cos(turned) * radius * 1.0, Math.sin(turned) * radius * 1.0, side * width * 0.27 ],
                turn: [ 0, side * 0.35, turned ],
            })
        }
    }

    // Coloured ring on the side of the tyre
    if(band)
        kit.add('wheel', ring(radius * 0.84, radius * 0.022, { sides: 5, steps: 36 }), { color: band, roughness: 0.8, at: [ 0, 0, - half * 0.97 ], scale: [ 1, 1, 0.6 ] })

    // Barrel, seen between the spokes, and the edge of the rim
    const metal = { color, metalness, roughness }
    kit.add('wheel', turned([ [ rim * 0.98, half * 0.86 ], [ rim * 0.9, 0 ], [ rim * 0.92, - half * 0.8 ] ], 30), { color: '#3a3d45', roughness: 0.6 })
    kit.add('wheel', drum(rim * 0.92, 0.02, { sides: 30 }), { color: '#131418', at: [ 0, 0, half * 0.1 ] })

    // The side towards the car is closed as well, nobody looks into a tyre
    kit.add('wheel', drum(rim, half * 0.24, { sides: 30, end: rim * 0.8 }).rotateX(Math.PI), { color: '#0d0d10', roughness: 0.95, at: [ 0, 0, half * 0.76 ] })
    kit.add('wheel', ring(rim * 0.95, rim * 0.05, { sides: 6, steps: 36 }), { ...metal, at: [ 0, 0, - half * 0.86 ] })

    // Brake disc
    kit.add('wheel', drum(rim * 0.62, 0.03, { sides: 28 }), { color: '#8d9098', metalness: 0.7, roughness: 0.4, at: [ 0, 0, - half * 0.06 ] })

    // Spokes go from the middle, set deeper, to the edge
    const deep = - half * (0.86 - dish)
    for(let i = 0; i < spokes; i++)
    {
        const angle = i / spokes * Math.PI * 2
        for(const side of twin ? [ - 1, 1 ] : [ 0 ])
        {
            const end = angle + side * Math.PI / spokes * 0.42
            kit.add('wheel', rod([ Math.cos(angle) * rim * 0.12, Math.sin(angle) * rim * 0.12, deep ], [ Math.cos(end) * rim * 0.95, Math.sin(end) * rim * 0.95, - half * 0.84 ], rim * (twin ? 0.075 : 0.13), { sides: 5, end: rim * (twin ? 0.055 : 0.09) }), metal)
        }
    }

    // A disc with slots instead of spokes
    if(cover)
    {
        kit.add('wheel', drum(rim * 0.95, width * 0.06, { sides: 36 }), { color: '#17181d', roughness: 0.4, metalness: 0.2, at: [ 0, 0, - half * 0.8 ] })
        for(let i = 0; i < 6; i++)
        {
            const angle = i / 6 * Math.PI * 2
            kit.add('wheel', box(rim * 0.3, rim * 0.07, 0.012), { color: '#7d8290', metalness: 0.6, roughness: 0.4, at: [ Math.cos(angle) * rim * 0.66, Math.sin(angle) * rim * 0.66, - half * 0.87 ], turn: [ 0, 0, angle + 0.5 ] })
        }
    }

    kit.add('wheelPaint', drum(rim * 0.2, width * 0.12, { sides: 16, end: rim * 0.24 }), { at: [ 0, 0, deep - width * 0.02 ] })

    // Bolts all around the edge
    if(lock)
        for(let i = 0; i < 12; i++)
            kit.add('wheel', drum(rim * 0.045, 0.03, { sides: 6 }), { color: '#e8e8ea', metalness: 0.6, roughness: 0.4, at: [ Math.cos(i / 6 * Math.PI) * rim * 0.95, Math.sin(i / 6 * Math.PI) * rim * 0.95, - half * 0.86 - rim * 0.05 ] })

    // Doesn't spin
    if(caliper)
        kit.add('hub', box(rim * 0.24, rim * 0.62, width * 0.2), { color: caliper, roughness: 0.5, at: [ rim * 0.56, 0, - half * 0.12 ] })
}
