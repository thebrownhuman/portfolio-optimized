import { BufferAttribute, BufferGeometry, Matrix4 } from 'three'
import { bar, BLACK, block, CELL_RISE, facets, GLASS, GREY, plate, prism, SHADE, warp } from '../carKit.js'

/** The palette of the first car with the light out of it. See getRubber in Cars.js */
export const RUBBER = { color: '#241f14', roughness: 0.95 }

const RIM = 0.23 // Sizes of the wheel of the first car
const RADIUS = 0.43
const WIDTH = 0.54

/**
 * Geometry of a part of the first car, in the place it has there, as `[ geometry, isGrey ]` for each of its colours
 */
function borrow(vehicle, name, until)
{
    let mesh = null
    vehicle.traverse((child) => mesh ??= child.name.match(name) && child.isMesh ? child : null)

    const matrix = new Matrix4()
    for(let child = mesh; !until.test(child.name); child = child.parent)
    {
        child.updateMatrix()
        if(!child.name.startsWith('wheelCylinder')) // This one turns
            matrix.premultiply(child.matrix)
    }

    const source = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry
    const colors = [ [], [] ]
    for(let i = 0; i < source.attributes.position.count; i += 3)
        colors[source.attributes.uv.getX(i) > 0.19 ? 1 : 0].push(i, i + 1, i + 2)

    return colors.map((corners, isGrey) =>
    {
        const geometry = new BufferGeometry()
        for(const [ attribute, size ] of [ [ 'position', 3 ], [ 'uv', 2 ] ])
        {
            const from = source.attributes[attribute]
            const values = corners.flatMap((corner) => [ from.getX(corner), from.getY(corner), ...(size === 3 ? [ from.getZ(corner) ] : []) ])
            geometry.setAttribute(attribute, new BufferAttribute(new Float32Array(values), size))
        }
        geometry.userData.hasUVs = true
        return [ geometry.applyMatrix4(matrix), !!isGrey ]
    }).filter(([ geometry ]) => geometry.attributes.position.count)
}

/**
 * The wheel of the first car in another size, outside on -z. The tyre with its deep tread takes what the rim leaves
 */
export function addWheel(kit, vehicle, { radius, width, rim = radius * 0.6 })
{
    const fit = (geometry) => warp(geometry, (x, y, z) =>
    {
        const from = Math.hypot(x, y)
        const to = from < RIM ? from * rim / RIM : rim + (from - RIM) * (radius - rim) / (RADIUS - RIM)
        const share = from > 0 ? to / from : 1
        return [ x * share, y * share, z * width / WIDTH ]
    })

    for(const [ geometry, isGrey ] of borrow(vehicle, /^wheel\d/, /^wheelContainer/))
        kit.add('wheel', fit(geometry), isGrey ? GREY : RUBBER)
    for(const [ geometry ] of borrow(vehicle, /^wheelPainted/, /^wheelContainer/))
        kit.add('wheelPaint', fit(geometry))
}

/** Same thing `count` times around the axle, on the outside of the wheel */
export function addAround(kit, layer, count, create, { radius, z, turn = 0, ...look })
{
    for(let i = 0; i < count; i++)
    {
        const angle = turn + i / count * Math.PI * 2
        kit.add(layer, create(), { ...look, at: [ Math.cos(angle) * radius, Math.sin(angle) * radius, z ], turn: [ 0, 0, angle ] })
    }
}

/** Lugs that stand out of the tyre: two rows that point to the middle, and their feet on the side of the tyre */
export function addLugs(kit, { radius, width }, { count = 16, height = 0.07 } = {})
{
    const long = radius * Math.PI * 2 / count
    for(const side of [ - 1, 1 ])
    {
        const turn = side > 0 ? Math.PI / count : 0
        addAround(kit, 'wheel', count, () => block(height * 2, long * 0.56, width * 0.44).rotateX(side * 0.38), { ...RUBBER, radius: radius - height, z: side * width * 0.25, turn })
        addAround(kit, 'wheel', count, () => block(radius * 0.2, long * 0.5, 0.07), { ...RUBBER, radius: radius * 0.86, z: side * width * 0.49, turn: turn - 0.09 })
    }
}

/** Grey floor for the cells, screwed down at its corners. `y` is its upper side */
export function addBed(kit, [ x, y, z ], [ length, width ])
{
    kit.add('detail', block(length, 0.04, width, { bevel: 0.01 }), { ...GREY, at: [ x, y - 0.02, z ] })
    for(const [ a, b ] of [ [ 1, 1 ], [ 1, - 1 ], [ - 1, 1 ], [ - 1, - 1 ] ])
        kit.add('detail', block(0.05, 0.03, 0.05, { bevel: 0.008 }), { at: [ x + a * (length / 2 - 0.06), y, z + b * (width / 2 - 0.06) ] })
}

/** Square with cut corners, from one `[ size, y ]` to the next: up on the outside, then over to the middle */
function squares(profile, cut = 0.74)
{
    return facets(profile.map(([ size, y ]) =>
    {
        const [ far, near ] = [ size / 2, size / 2 * cut ]
        const corners = [ [ far, - near ], [ far, near ], [ near, far ], [ - near, far ], [ - far, near ], [ - far, - near ], [ - near, - far ], [ near, - far ], [ far, - near ] ]
        return corners.map(([ x, z ]) => [ x, y, z ])
    }))
}

/**
 * The three power cells every car carries on its floor. They stand on a column of light and sink down to
 * their sockets with the boost, one after the other, while the sockets and what is behind them light up.
 * @param {number[][]} places Middle of each of them on the floor
 * @param {number} bus Where the light of all three comes together, to the back of them
 * @param {number} end Where it leaves the floor from there
 */
export function addCells(kit, places, { size = 0.36, bus = null, end = bus } = {})
{
    places.forEach((at, i) =>
    {
        // Socket, a bit higher than the cell once that is down
        kit.add('detail', squares([ [ 1.26 * size, - 0.02 ], [ 1.26 * size, 0.035 ], [ 1.2 * size, 0.05 ], [ 1.13 * size, 0.05 ], [ 1.09 * size, 0.04 ], [ 1.09 * size, 0 ] ]), { at })
        kit.add('energy', squares([ [ 1.1 * size, 0.022 ], [ 0.86 * size, 0.022 ] ]), { at })
        kit.add('detail', squares([ [ 0.87 * size, 0.024 ], [ 0, 0.024 ] ]), { ...SHADE, at })

        // Head: a thick frame with a line of light around it, a ring of light and a cap with a spot in the middle
        const [ cage, light ] = [ `cellCage${i + 1}`, `cellLight${i + 1}` ]
        kit.add(cage, squares([ [ 0.3 * size, - 0.01 ], [ 0.94 * size, - 0.01 ], [ size, 0.005 ], [ size, 0.045 ], [ 0.92 * size, 0.07 ], [ 0.74 * size, 0.07 ], [ 0.7 * size, 0.045 ] ]), { at })
        kit.add(light, squares([ [ 1.012 * size, 0.01 ], [ 1.012 * size, 0.038 ] ]), { at })
        kit.add(light, squares([ [ 0.72 * size, 0.055 ], [ 0.46 * size, 0.055 ] ]), { at })
        kit.add(cage, squares([ [ 0.48 * size, 0.045 ], [ 0.48 * size, 0.06 ], [ 0.4 * size, 0.074 ], [ 0.16 * size, 0.074 ] ]), { at })
        kit.add(light, squares([ [ 0.18 * size, 0.076 ], [ 0, 0.076 ] ]), { at })

        // What it stands on
        const [ x, y, z ] = at
        kit.add(light, squares([ [ 0.36 * size, - CELL_RISE ], [ 0.36 * size, 0 ] ]), { at })
        kit.add(cage, squares([ [ 0.36 * size, - 0.115 ], [ 0.48 * size, - 0.115 ], [ 0.48 * size, - 0.075 ], [ 0.36 * size, - 0.075 ] ]), { ...GREY, at })
        for(const [ a, b ] of [ [ 1, 1 ], [ 1, - 1 ], [ - 1, 1 ], [ - 1, - 1 ] ])
            kit.add(cage, block(0.16 * size, CELL_RISE, 0.16 * size), { at: [ x + a * size * 0.33, y - CELL_RISE / 2, z + b * size * 0.33 ] })
    })

    if(bus === null)
        return

    // Channels in the floor
    const channel = (from, to, z, turn = 0) =>
    {
        const [ long, at ] = [ Math.abs(to - from), turn ? [ z, places[0][1], (from + to) / 2 ] : [ (from + to) / 2, places[0][1], z ] ]
        kit.add('detail', block(long + 0.03, 0.05, 0.075, { bevel: 0.01 }), { at, turn: [ 0, turn, 0 ] })
        kit.add('energy', block(long, 0.05, 0.03, { bevel: 0.006 }), { at: [ at[0], at[1] + 0.006, at[2] ], turn: [ 0, turn, 0 ] })
    }
    for(const [ x, , z ] of places)
        channel(bus, x - size * 0.66, z)
    channel(Math.min(...places.map(([ , , z ]) => z)), Math.max(...places.map(([ , , z ]) => z)), bus, Math.PI * 0.5)
    if(end !== bus)
        channel(end, bus, 0)
}

/** Ribs side by side that glow with the boost, in a black frame. They look to -x */
export function addCoil(kit, [ x, y, z = 0 ], { height, width, ribs = 7, frame = 0.05, depth = 0.09, lean = 0 })
{
    const step = width / ribs
    for(let i = 0; i < ribs; i++)
        kit.add('energy', block(depth, height, step * 0.94, { bevel: step * 0.26 }), { at: [ x, y, z + (i - (ribs - 1) / 2) * step ], turn: [ 0, 0, lean ] })

    const [ h, w, f ] = [ height / 2 + frame / 2, width / 2 + frame / 2, frame ]
    const cut = f * 0.7
    const place = (up, side) => [ x - 0.01 - Math.sin(- lean) * up, y + up * Math.cos(lean), z + side ]
    const corners = [ [ - h, - w + cut ], [ - h, w - cut ], [ - h + cut, w ], [ h - cut, w ], [ h, w - cut ], [ h, - w + cut ], [ h - cut, - w ], [ - h + cut, - w ], [ - h, - w + cut ] ]
    kit.add('detail', bar(corners.map((corner) => place(...corner)), depth + 0.05, f, { up: [ 1, 0, 0 ] }))
}

/** Strip that glows with the boost, in a black block. It looks to the side, or up */
export function addStrip(kit, at, [ length, height, depth ], { turn = [ 0, 0, 0 ], rim = 0.03, up = false } = {})
{
    kit.add('detail', block(length + rim * 2, height + (up ? 0 : rim * 2), depth + (up ? rim * 2 : 0)), { at, turn, mirror: true })
    kit.add('energy', block(length, height + (up ? 0.02 : 0), depth + (up ? 0 : 0.02), { bevel: 0.01 }), { at, turn, mirror: true })
}

/**
 * Outline of a band along a line, `[ x, y ]` from the back to the front, `above` and `below` it
 */
export function band(line, above, below = 0)
{
    const offset = (distance) => line.map(([ x, y ], i) =>
    {
        const [ before, after ] = [ line[i - 1] ?? null, line[i + 1] ?? null ]
        const normals = [ before && [ before, line[i] ], after && [ line[i], after ] ].filter(Boolean).map(([ [ ax, ay ], [ bx, by ] ]) =>
        {
            const length = Math.hypot(bx - ax, by - ay)
            return [ (ay - by) / length, (bx - ax) / length ]
        })
        const [ nx, ny ] = normals.length === 1 ? normals[0] : [ (normals[0][0] + normals[1][0]) / 2, (normals[0][1] + normals[1][1]) / 2 ]
        const share = distance / Math.max(0.35, nx * nx + ny * ny)
        return [ x + nx * share, y + ny * share ]
    })

    return [ ...offset(- below), ...offset(above).reverse() ]
}

/** Black cladding along the line of the wheel arches, like the one the first car wears */
export const addCladding = (kit, line, { above = 0.13, below = 0, near, far, bevel = 0.035, look = BLACK }) =>
    kit.add('detail', prism(band(line, above, below), near, far, bevel), { ...look, mirror: true })

/** Pane across the car, from `[ x, y, half of its width ]` below to the same above */
export function addPane(kit, low, high, { from = 0.12, to = 0.86, inset = 0.09, towards = [ 1, 1, 0 ], look = GLASS } = {})
{
    const place = (share, side) =>
    {
        const [ x, y, half ] = low.map((value, i) => value + (high[i] - value) * share)
        return [ x, y, side * (half - inset) ]
    }
    kit.add('detail', plate([ place(from, - 1), place(from, 1), place(to, 1), place(to, - 1) ], { towards, lift: 0.012 }), look)
}

/** Lamp that looks along x, a square in a black housing or without one */
export function addLamp(kit, layer, [ x, y, z ], [ height, width ], { back = false, housing = 0.03, depth = 0.1, mirror = true, lean = 0 } = {})
{
    const front = back ? - 1 : 1
    if(housing)
        kit.add('detail', block(depth, height + housing * 2, width + housing * 2), { at: [ x - front * depth * 0.4, y, z ], turn: [ 0, 0, lean ], mirror })
    kit.add(layer, block(depth * 0.5, height, width, { bevel: 0.012 }), { at: [ x, y, z ], turn: [ 0, 0, lean ], mirror })
}

/** Mirror on a short arm */
export function addMirror(kit, [ x, y, z ], scale = 1)
{
    kit.add('detail', bar([ [ x + 0.02, y - 0.05 * scale, z - 0.1 ], [ x, y, z + 0.06 * scale ] ], 0.05 * scale), { mirror: true })
    kit.add('detail', block(0.12 * scale, 0.13 * scale, 0.2 * scale, { taperX: 0.7 }), { at: [ x, y + 0.02, z + 0.12 * scale ], mirror: true })
}

/** Row of short bars, like the ones next to the bonnet scoop of the first car */
export function addSlats(kit, count, from, to, size, { turn = [ 0, 0, 0 ], mirror = true, look = BLACK, isLit = false } = {})
{
    for(let i = 0; i < count; i++)
    {
        const at = from.map((value, axis) => value + (to[axis] - value) * i / Math.max(1, count - 1))
        kit.add('detail', block(...size, { bevel: Math.min(...size) * 0.2 }), { ...look, at, turn, mirror })

        // The gap glows with the boost, like the ones on the bonnet of the first car
        if(isLit)
            kit.add('energy', block(size[0] * 0.5, size[1], size[2] * 0.7, { bevel: 0.004 }), { at: [ at[0], at[1] + 0.008, at[2] ], turn, mirror })
    }
}
