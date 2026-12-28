import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from 'three'
import { bar, BLACK, block, GLASS, GREY, plate, prism, warp } from '../carKit.js'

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
        if(!/^(cell\d|wheelCylinder)/.test(child.name)) // These move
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

/** The three cells the first car carries. They light up and sink into their places with the boost */
export function addCells(kit, vehicle, places, { scale = 1, turn = [ 0, 0, 0 ] } = {})
{
    const [ cage, light ] = [ /^cellsCage/, /^cellsEnergy/ ].map((name) => borrow(vehicle, name, /^chassis/))

    // All of them stand around their own foot
    const middle = new Vector3()
    const foot = new Vector3()
    light[0][0].computeBoundingBox()
    light[0][0].boundingBox.getCenter(middle)
    foot.set(middle.x, light[0][0].boundingBox.min.y, middle.z)

    places.forEach((at, i) =>
    {
        for(const [ parts, layer ] of [ [ cage, 'cellCage' ], [ light, 'cellLight' ] ])
            for(const [ geometry, isGrey ] of parts)
            {
                const piece = geometry.clone().translate(- foot.x, - foot.y, - foot.z)
                piece.userData.hasUVs = true
                kit.add(`${layer}${i + 1}`, piece, { ...(isGrey ? GREY : BLACK), at, turn, scale })
            }
    })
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

/** Strip that glows with the boost, in a black block */
export function addStrip(kit, at, [ length, height, depth ], { turn = [ 0, 0, 0 ], rim = 0.03 } = {})
{
    kit.add('detail', block(length + rim * 2, height + rim * 2, depth), { at, turn, mirror: true })
    kit.add('energy', block(length, height, depth + 0.02, { bevel: 0.01 }), { at, turn, mirror: true })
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
