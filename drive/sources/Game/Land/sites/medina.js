import { along, MEDINA, PADS, road } from '../layout.js'
import { scatter } from '../places.js'
import { lantern } from './lamps.js'

const WALLS = [ '#c4754a', '#cf8a5e', '#b86742', '#d69c6e', '#c98463', '#dfb48a', '#bd7350', '#d9a27c' ]
const RUGS = [ '#a8322a', '#2f5f8f', '#d08a24', '#6b2d4f', '#3f7a5c', '#c4502c' ]
const TILES = [ '#1f5fa8', '#177a78', '#2a7a46', '#23408f' ]

/** Old town: crooked rows of houses along the lanes, gates, a tower with tiles, cloth over the market street */
export function buildMedina(site)
{
    buildGates(site)

    site.take(-39.5, -67.5, 0.12, 5, 5)
    site.kit.at(-39.5, site.height(-39.5, -67.5), -67.5, 0.12, () => minaret(site.kit))

    buildRows(site)
    fillGaps(site)
    buildWalls(site)
    hangCloths(site)
}

function buildRows(site)
{
    const { kit } = site
    for(const [ name, from, to ] of [ [ 'medinaStreet', 0.09, 0.86 ], [ 'medinaLoop', 0, 1 ], [ 'medinaGate', 0.06, 0.6 ] ])
    {
        const { total, half } = road(name)
        for(const side of [ - 1, 1 ])
        {
            let spot = from * total + 1
            while(spot < to * total)
            {
                const width = kit.between(3.6, 5.8)
                const depth = kit.between(3.4, 5)
                const { x, z, angle } = along(name, (spot + width / 2) / total, (half + 0.45 + depth / 2) * side)
                // Its front looks at the lane
                const ry = angle + (side > 0 ? 1 : - 1) * Math.PI / 2
                if(site.fits(x, z, ry, width, depth, 0.25))
                {
                    build(site, x, z, ry, width - 0.05, depth)
                    spot += width
                }
                else
                    spot += 0.7
            }
        }
    }
}

function fillGaps(site)
{
    const { kit } = site
    const { x: cx, z: cz, radius } = MEDINA
    const places = scatter({ minX: cx - radius, maxX: cx + radius, minZ: cz - radius, maxZ: cz + radius, gap: 3.2, seed: 5 }, (x, z) => Math.hypot(x - cx, z - cz) < radius - 1)
    for(const [ x, z ] of places)
    {
        for(const size of [ 4.6, 3.4, 2.6 ])
        {
            const ry = Math.atan2(cx - x, cz - z) + kit.between(- 0.2, 0.2)
            const [ width, depth ] = [ size * kit.between(0.9, 1.15), size * kit.between(0.85, 1.05) ]
            if(site.fits(x, z, ry, width, depth, 0.35))
            {
                build(site, x, z, ry, width, depth)
                break
            }
        }
    }
}

function build(site, x, z, ry, width, depth)
{
    site.take(x, z, ry, width, depth)
    site.kit.at(x, site.height(x, z), z, ry, () => house(site.kit, width, depth))
}

/** A house: walls that lean in a little, roof terrace, door, lattice windows, beams, things on the roof */
function house(kit, width, depth)
{
    const { random } = kit
    const color = random() < 0.035 ? '#5b83b8' : random() < 0.12 ? '#e6d9c3' : kit.pick(WALLS)
    const stuff = random() < 0.24 ? 'mud' : 'plaster'
    const tall = kit.between(3, 6.4)
    const lean = stuff === 'mud' ? 0.93 : 0.985
    const front = depth / 2
    const roof = (level, w, d, x, z) =>
    {
        const high = kit.between(0.42, 0.7)
        for(const side of [ - 1, 1 ])
        {
            kit.box(x + (w / 2 - 0.09) * side, level, z, 0.18, high, d, color, stuff)
            kit.box(x, level, z + (d / 2 - 0.09) * side, w - 0.36, high, 0.18, color, stuff)
        }
        // Stepped corners
        if(random() < 0.55)
        {
            for(const a of [ - 1, 1 ])
            {
                for(const b of [ - 1, 1 ])
                {
                    kit.box(x + (w / 2 - 0.2) * a, level + high, z + (d / 2 - 0.2) * b, 0.4, 0.26, 0.4, color, stuff)
                    kit.box(x + (w / 2 - 0.16) * a, level + high + 0.26, z + (d / 2 - 0.16) * b, 0.24, 0.24, 0.24, color, stuff)
                }
            }
        }
    }

    kit.box(0, - 0.6, 0, width, tall + 0.6, depth, color, stuff, { taper: lean })
    kit.block(0, - 0.6, 0, width, tall + 0.6, depth)
    roof(tall, width * lean, depth * lean, 0, 0)

    // Second storey on a part of it
    if(random() < 0.45 && width > 3.4)
    {
        const [ w, d ] = [ width * kit.between(0.45, 0.65), depth * kit.between(0.5, 0.75) ]
        const [ x, z ] = [ (width - w) / 2 * (random() < 0.5 ? - 1 : 1) * 0.9, - (depth - d) / 2 * 0.9 ]
        const more = kit.between(1.8, 2.5)
        kit.box(x, tall, z, w, more, d, color, stuff)
        roof(tall + more, w, d, x, z)
        window(kit, x, tall + 0.7, z + d / 2, 0.55, 0.95)
    }
    else if(random() < 0.5)
    {
        // Pergola of reeds
        const [ w, d ] = [ width * 0.55, depth * 0.55 ]
        for(const a of [ - 1, 1 ])
            for(const b of [ - 1, 1 ])
                kit.cylinder(a * w / 2, tall, b * d / 2, 0.05, 0.05, 1.7, '#7a5636', 'wood', { sides: 5 })
        kit.box(0, tall + 1.7, 0, w + 0.5, 0.07, d + 0.5, '#b89a62', 'thatch', { bottom: true })
        kit.box(0, tall + 0.02, 0, w * 0.8, 0.05, d * 0.7, kit.pick(RUGS), 'cloth')
    }

    // Things people leave on a roof
    const spots = [ [ - 0.32, 0.25 ], [ 0.32, 0.28 ], [ 0.3, - 0.3 ] ]
    for(const [ a, b ] of spots)
    {
        const luck = random()
        const [ x, z ] = [ a * width, b * depth ]
        if(luck < 0.16)
            kit.cylinder(x, tall, z, 0.36, 0.36, 0.75, '#2b2f33', 'metal', { sides: 10 })
        else if(luck < 0.34)
        {
            // Dish that looks to the south
            kit.cylinder(x, tall, z, 0.035, 0.035, 0.75, '#8a8d8f', 'metal', { sides: 5 })
            kit.lathe(x, tall + 0.8, z, [ [ 0.02, 0 ], [ 0.25, 0.05 ], [ 0.42, 0.16 ] ], '#d8d8d4', 'metal', { sides: 12, rx: 0.9, ry: 0.5, cap: false })
        }
        else if(luck < 0.46)
            kit.plant('bush', x, tall + 0.05, z, 0.4)
    }

    // Beams that carry the roof look out of the wall
    if(random() < 0.6)
    {
        const count = Math.floor(width / 0.62)
        for(let i = 0; i < count; i++)
            kit.box((i + 0.5 - count / 2) * 0.6, tall - 0.42, front * lean + 0.1, 0.12, 0.12, 0.42, '#5d3f28', 'wood')
    }

    // Door
    const doorX = (random() - 0.5) * width * 0.4
    const opening = { x: 0, width: 1.05, height: 1.95 }
    const paint = kit.pick([ '#1f5a8c', '#2b6b58', '#6a3f22', '#7a2e22', '#1f7f86' ])
    kit.archPane(doorX, 0, front + 0.03, opening, paint, 'pane')
    kit.archTrim(doorX, 0, front - 0.02, opening, 0.24, 0.13, random() < 0.45 ? kit.pick(TILES) : '#e2cfae', random() < 0.5 ? 'tile' : 'stone')
    kit.box(doorX, - 0.3, front + 0.28, 1.5, 0.38, 0.55, '#c9a27a', 'stone')

    // Windows
    const free = [ - 1, 1 ].map(side => side * (width / 2 - 0.75)).filter(x => Math.abs(x - doorX) > 1.1)
    for(const x of free)
        window(kit, x, 1, front, 0.6, 1.05)
    if(tall > 4.2)
    {
        const count = Math.floor(width / 1.7)
        for(let i = 0; i < count; i++)
            window(kit, (i + 0.5 - count / 2) * 1.6, 2.75, front * lean, 0.6, 1.1)
        for(const side of [ - 1, 1 ])
        {
            kit.at(width / 2 * side * (lean + 0.004), 2.75, 0, side * Math.PI / 2, () => window(kit, 0, 0, 0, 0.6, 1.1))
        }
    }

    // Shop: awning, crates and carpets
    if(random() < 0.4)
    {
        const wide = Math.min(width * 0.8, 3.2)
        const cloth = kit.pick([ '#c8452c', '#2c6b9a', '#e0a02a', '#3d7d58', '#b9562b' ])
        kit.cloth([ - wide / 2, 2.55, front + 0.05 ], [ wide / 2, 2.55, front + 0.05 ], [ wide / 2, 2.05, front + 1.15 ], [ - wide / 2, 2.05, front + 1.15 ], 0.07, cloth, 4)
        for(const side of [ - 1, 1 ])
            kit.tube([ [ wide / 2 * side, 2.05, front + 1.15 ], [ wide / 2 * side, 1.7, front + 0.05 ] ], 0.025, '#4a3524', 'wood', 4)
        kit.lamp(doorX, 1.9, front + 0.9, 4.5, '#ff9a45', 0.9)
        lantern(kit, doorX + 0.2, 1.62, front + 0.75, 0.24)
        for(let i = 0; i < 2; i++)
        {
            const x = (i ? 1 : - 1) * wide * 0.36
            if(Math.abs(x - doorX) < 0.8)
                continue
            kit.box(x, 0, front + 0.36, 0.6, 0.42, 0.42, '#9a7146', 'wood')
            const goods = kit.pick([ '#e08a1e', '#c23a1f', '#d9b13a', '#5e8a34' ])
            for(let j = 0; j < 5; j++)
                kit.lathe(x + (random() - 0.5) * 0.42, 0.4, front + 0.36 + (random() - 0.5) * 0.26, [ [ 0.02, 0 ], [ 0.08, 0.05 ], [ 0.08, 0.11 ], [ 0.01, 0.16 ] ], goods, 'plain', { sides: 6 })
        }
    }
    else if(random() < 0.35)
        kit.box((random() - 0.5) * width * 0.5, tall - 1.7, front * lean + 0.05, 1.1, 2, 0.05, kit.pick(RUGS), 'cloth')
}

function window(kit, x, y, z, width, height)
{
    const opening = { x: 0, width, height }
    kit.archPane(x, y, z + 0.02, opening, '#5a3b22', 'pane')
    kit.archTrim(x, y, z - 0.02, opening, 0.11, 0.09, '#ead9ba', 'plain')
    kit.box(x, y - 0.09, z + 0.03, width + 0.34, 0.09, 0.2, '#ead9ba', 'plain')
}

/** Tower with a band of tiles, stepped battlements and a small lantern house on top */
function minaret(kit)
{
    const color = '#c98a5c'
    kit.box(0, - 0.5, 0, 4.4, 1.2, 4.4, '#b27a52', 'stone')
    kit.box(0, 0.5, 0, 3.8, 15, 3.8, color, 'stone', { taper: 0.97 })
    kit.block(0, - 0.5, 0, 4, 10, 4)

    for(let i = 0; i < 4; i++)
    {
        kit.at(0, 0, 0, i * Math.PI / 2, () =>
        {
            const face = 1.88
            for(const [ y, w, h ] of [ [ 2.2, 1.1, 2.4 ], [ 6, 1.3, 2.6 ], [ 9.6, 0.8, 1.7 ] ])
            {
                const list = w === 0.8 ? [ - 0.95, 0.95 ] : [ 0 ]
                for(const x of list)
                {
                    kit.archPane(x, y, face + 0.02, { x: 0, width: w, height: h }, '#5a3b22', 'pane')
                    kit.archTrim(x, y, face - 0.03, { x: 0, width: w, height: h }, 0.2, 0.14, '#e4cda5', 'stone')
                }
            }
            kit.box(0, 13, face - 0.02, 3.72, 1.7, 0.1, '#17807c', 'tile')
            kit.box(0, 12.85, face, 3.8, 0.15, 0.16, '#e4cda5', 'stone')
            kit.box(0, 14.7, face, 3.8, 0.15, 0.16, '#e4cda5', 'stone')
            for(let j = 0; j < 4; j++)
            {
                kit.box((j - 1.5) * 0.98, 15.5, face - 0.2, 0.62, 0.34, 0.36, color, 'stone')
                kit.box((j - 1.5) * 0.98, 15.84, face - 0.2, 0.34, 0.3, 0.36, color, 'stone')
            }
        })
    }

    kit.box(0, 15.5, 0, 1.9, 3.1, 1.9, color, 'stone')
    for(let i = 0; i < 4; i++)
        kit.at(0, 0, 0, i * Math.PI / 2, () => kit.archPane(0, 16, 0.97, { x: 0, width: 0.8, height: 1.7 }, '#5a3b22', 'pane'))
    kit.box(0, 18.6, 0, 2.1, 0.16, 2.1, '#e4cda5', 'stone', { bottom: true })
    kit.lathe(0, 18.76, 0, [ [ 0.85, 0 ], [ 0.98, 0.3 ], [ 0.86, 0.75 ], [ 0.5, 1.15 ], [ 0.06, 1.35 ] ], '#1c8a6e', 'tile', { sides: 16 })
    for(const [ y, r ] of [ [ 20.2, 0.26 ], [ 20.65, 0.19 ], [ 21, 0.13 ] ])
        kit.lathe(0, y, 0, [ [ 0.01, 0 ], [ r * 0.8, r * 0.4 ], [ r, r ], [ r * 0.8, r * 1.6 ], [ 0.01, r * 2 ] ], '#f0b63f', 'metal', { sides: 10 })
    kit.lamp(3, 2.5, 3, 7, '#ffb25c', 1)
}

/** Gate over a road, wide enough for a car that comes sideways */
export function gate(kit, half, color = '#c37c50')
{
    const open = half * 2 + 1.5
    const opening = { x: 0, width: open, height: 5.4, steps: 20 }
    const width = open + 2.6
    kit.wall(0, - 0.4, 0, width, 7.6, 1.7, [ { ...opening, height: 5.8 } ], color, 'mud')
    for(const side of [ - 1, 1 ])
    {
        kit.archTrim(0, 0, 0.83 * side, opening, 0.55, 0.16, '#1f6f8c', 'tile', { ry: side > 0 ? 0 : Math.PI })
        kit.box((open / 2 + 2.3) * side, - 0.5, 0, 2.6, 9.4, 2.8, color, 'mud', { taper: 0.93 })
        kit.block((open / 2 + 2.1) * side, - 0.5, 0, 2.8, 7, 2.6)
        for(const a of [ - 1, 1 ])
            for(const b of [ - 1, 1 ])
                kit.box((open / 2 + 2.3) * side + 0.9 * a, 8.9, 1 * b, 0.56, 0.6, 0.56, color, 'mud', { taper: 0.6 })
        lantern(kit, (open / 2 + 0.45) * side, 2.5, 1.2, 0.55)
        kit.lamp((open / 2 + 0.2) * side, 2.7, 1.7, 7, '#ff9d47', 1.1)
        kit.lamp((open / 2 + 0.2) * side, 2.7, - 1.7, 6, '#ff9d47', 0.8)
        kit.archPane((open / 2 + 2.3) * side, 5, 1.36, { x: 0, width: 0.6, height: 1.3 }, '#5a3b22', 'pane')
    }
    kit.box(0, 6.55, 0, width - 0.4, 0.16, 1.95, '#e4cda5', 'stone', { bottom: true })
    const count = Math.floor(width / 0.95)
    for(let i = 0; i < count; i++)
    {
        for(const side of [ - 1, 1 ])
            kit.box((i + 0.5 - count / 2) * 0.93, 7.2, 0.62 * side, 0.5, 0.55, 0.42, color, 'mud', { taper: 0.7 })
    }
}

function buildGates(site)
{
    const { kit } = site
    for(const [ name, part ] of [ [ 'medinaStreet', 0.2 ], [ 'medinaStreet', 0.865 ], [ 'medinaGate', 0.55 ] ])
    {
        const { x, z, angle } = along(name, part)
        const { half } = road(name)
        kit.at(x, site.height(x, z), z, angle, () => gate(kit, half))
        const reach = half + 0.75 + 2.3
        for(const side of [ - 1, 1 ])
            site.take(x + Math.cos(angle) * reach * side, z - Math.sin(angle) * reach * side, angle, 3.2, 3.4)
    }
}

/** City wall around it, where there is room */
function buildWalls(site)
{
    const { kit } = site
    const { x: cx, z: cz } = MEDINA
    const color = '#bf784c'
    const long = 3.4
    const steps = 58
    for(let i = 0; i < steps; i++)
    {
        const angle = i / steps * Math.PI * 2
        const radius = 27.5 + Math.sin(angle * 3 + 1) * 1.6
        const [ x, z ] = [ cx + Math.sin(angle) * radius, cz + Math.cos(angle) * radius ]
        if(!site.fits(x, z, angle, long, 1.4, 0.5))
            continue

        site.take(x, z, angle, long, 1.4)
        kit.at(x, site.height(x, z), z, angle, () =>
        {
            const tower = i % 5 === 0
            const tall = tower ? 5.6 : 3.7
            kit.box(0, - 0.6, 0, tower ? 2.3 : long, tall + 0.6, tower ? 2.3 : 0.95, color, 'mud', { taper: tower ? 0.93 : 0.98 })
            kit.block(0, - 0.6, 0, tower ? 2.3 : long, tall, tower ? 2.3 : 1)
            const count = tower ? 2 : 4
            for(let j = 0; j < count; j++)
                for(const side of tower ? [ - 1, 1 ] : [ 0 ])
                    kit.box((j + 0.5 - count / 2) * (tower ? 1.5 : 0.85), tall, side * 0.75, 0.46, 0.5, 0.46, color, 'mud', { taper: 0.7 })
        })
    }
}

/** Cloth between the roofs keeps the market street in the shade */
function hangCloths({ kit, height })
{
    const { half } = road('medinaStreet')
    const colors = [ '#d9cdb0', '#c24a2e', '#d99a2b', '#d9cdb0', '#2f6d8f', '#cbb58c' ]
    for(let i = 0; i < 11; i++)
    {
        const part = 0.12 + i * 0.068
        const { x, z, angle } = along('medinaStreet', part)
        if(Math.hypot(x - PADS.lab.x, z - PADS.lab.z) < PADS.lab.radius)
            continue

        kit.at(x, height(x, z), z, angle, () =>
        {
            const [ wide, long ] = [ half + 0.6, 1.5 ]
            const lift = () => 3.5 + kit.random() * 0.5
            const corners = [ [ - wide, lift(), long ], [ wide, lift(), long ], [ wide, lift(), - long ], [ - wide, lift(), - long ] ]
            kit.cloth(...corners, 0.35, colors[i % colors.length], 6)
            for(const corner of corners)
                kit.tube([ corner, [ corner[0] * 1.22, corner[1] + 0.18, corner[2] ] ], 0.018, '#4a3524', 'wood', 4)
            if(i % 2)
            {
                kit.tube([ [ 0, 3.5, 0 ], [ 0, 3, 0 ] ], 0.015, '#2c2a29', 'metal', 4)
                lantern(kit, 0, 2.55, 0, 0.36)
                kit.lamp(0, 2.7, 0, 6, '#ff9a45', 1)
            }
        })
    }
}
