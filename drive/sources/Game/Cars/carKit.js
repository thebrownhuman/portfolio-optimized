import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, Euler, ExtrudeGeometry, Matrix4, Quaternion, Shape, Vector3 } from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

/**
 * Bodywork without any model file, in the manner of the first car: few flat faces, cut edges and thick
 * blocks around the wheels. Cars point to +x and stand on +y, one side is made and the other mirrored.
 */

/** The colours of the first car, from its palette. Anything else next to them looks glued on */
export const BLACK = { color: '#574f37' }
export const GREY = { color: '#575a5e' }
export const GLASS = { color: '#4a413c', roughness: 0.35 }
export const SHADE = { color: '#1d1a13', roughness: 0.95 } // Where no light gets in

/** How far the power cells stand out of their sockets until the boost pulls them in */
export const CELL_RISE = 0.2
export const CELL_REST = 0.05 // Not all the way, or their light is gone when the car is seen from the side

const SHINES = /Lights?\d?$|^energy|^blinker/

const lerp = (a, b, t) => a.map((value, i) => value + (b[i] - value) * t)

const fromTriangles = (triangles, uvs) =>
{
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(triangles.flat(2)), 3))
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs ? uvs.flat(2) : triangles.length * 6), 2))
    return geometry
}

const isFlat = ([ a, b, c ]) =>
{
    const [ u, v ] = [ new Vector3(...b).sub(new Vector3(...a)), new Vector3(...c).sub(new Vector3(...a)) ]
    return u.cross(v).lengthSq() < 1e-12
}

/** Faces between rows of places. They look to the side from which rows go up when one goes right */
export function facets(rows)
{
    const triangles = []
    for(let i = 0; i < rows.length - 1; i++)
        for(let j = 0; j < rows[i].length - 1; j++)
        {
            const [ a, b, c, d ] = [ rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1] ]
            triangles.push([ a, b, c ], [ a, c, d ])
        }

    return fromTriangles(triangles.filter((triangle) => !isFlat(triangle)))
}

/** Flat plate that stands out of a surface, with cut edges. The light of a lamp goes from its middle to its edge */
export function plate(corners, { towards = [ 0, 0, 1 ], lift = 0.015, sink = 0.03, bevel = Math.max(0, lift * 0.7) } = {})
{
    const points = corners.map((corner) => new Vector3(...corner))
    const middle = points.reduce((sum, point) => sum.add(point), new Vector3()).divideScalar(points.length)

    const normal = new Vector3()
    points.forEach((point, i) => normal.add(point.clone().sub(middle).cross(points[(i + 1) % points.length].clone().sub(middle))))
    normal.normalize()

    // Always counter-clockwise when seen from the outside
    if(normal.dot(new Vector3(...towards)) < 0)
    {
        points.reverse()
        normal.negate()
    }

    const across = points[1].clone().sub(points[0]).normalize()
    const up = normal.clone().cross(across)
    const places = points.map((point) => [ point.clone().sub(middle).dot(across), point.clone().sub(middle).dot(up) ])
    const size = [ 0, 1 ].map((axis) => Math.max(...places.map((place) => Math.abs(place[axis]))) * 2)

    const top = points.map((point) =>
    {
        const inwards = middle.clone().sub(point)
        return point.clone().addScaledVector(normal, lift).addScaledVector(inwards.normalize(), bevel).toArray()
    })
    const foot = points.map((point) => point.clone().addScaledVector(normal, - sink).toArray())
    const uvs = places.map(([ u, v ]) => [ u / size[0] + 0.5, v / size[1] + 0.5 ])

    // From its middle to its edge
    const triangles = []
    const coordinates = []
    const add = (...corners) =>
    {
        triangles.push(corners.map(([ point ]) => point))
        coordinates.push(corners.map(([ , uv ]) => uv))
    }
    points.forEach((_, i) =>
    {
        const j = (i + 1) % points.length
        if(i > 0 && j > 0)
            add([ top[0], uvs[0] ], [ top[i], uvs[i] ], [ top[j], uvs[j] ])
        add([ foot[i], uvs[i] ], [ foot[j], uvs[j] ], [ top[j], uvs[j] ])
        add([ foot[i], uvs[i] ], [ top[j], uvs[j] ], [ top[i], uvs[i] ])
    })

    const geometry = fromTriangles(triangles, coordinates)
    geometry.userData.hasUVs = true
    return geometry
}

/** Opening for a wheel: a trapeze, as round ones don't fit the rest */
export const createArch = ({ x, floor, top, wide, narrow }) =>
({
    x, floor, top, wide, narrow,
    line: [ [ x - wide, floor ], [ x - narrow, top ], [ x + narrow, top ], [ x + wide, floor ] ],
    height: (place) => floor + (top - floor) * Math.min(1, (wide - Math.abs(place - x)) / (wide - narrow)),
})

/**
 * Half of a body between rails, lines along the car that are listed from the sill to the middle of the top.
 * A place on it is x and a number of the rails: 1.5 is half way between the second and the third one.
 */
export class Hull
{
    /**
     * @param {number[][][]} rails [ x, y, z ] places from the back to the front. A rail that ends earlier than
     * the others makes a slanted end
     */
    constructor(rails, arches = [])
    {
        this.rails = rails
        this.arches = arches
        this.from = Math.min(...rails.map((rail) => rail[0][0]))
        this.to = Math.max(...rails.map((rail) => rail.at(- 1)[0]))
    }

    onRail(index, x)
    {
        const rail = this.rails[index]
        if(x <= rail[0][0])
            return rail[0]
        if(x >= rail.at(- 1)[0])
            return rail.at(- 1)

        const i = rail.findIndex(([ place ]) => place > x) - 1
        return lerp(rail[i], rail[i + 1], (x - rail[i][0]) / (rail[i + 1][0] - rail[i][0]))
    }

    at(x, k)
    {
        const i = Math.min(this.rails.length - 2, Math.max(0, Math.floor(k)))
        return lerp(this.onRail(i, x), this.onRail(i + 1, x), k - i)
    }

    /** First rail that is left above the arches */
    edge(x)
    {
        const arch = this.arches.find((arch) => Math.abs(x - arch.x) <= arch.wide + 1e-6)
        if(!arch)
            return 0

        const height = arch.height(x)
        for(let i = 0; i < this.rails.length - 1; i++)
        {
            const [ low, high ] = [ this.onRail(i, x)[1], this.onRail(i + 1, x)[1] ]
            if(high > height)
                return i + Math.max(0, (height - low) / (high - low))
        }
        return this.rails.length - 1
    }

    stations()
    {
        const places = [ ...this.rails.flatMap((rail) => rail.map(([ x ]) => x)), ...this.arches.flatMap(({ line }) => line.map(([ x ]) => x)) ]
        return [ ...new Set(places) ].filter((x) => x >= this.from && x <= this.to).sort((a, b) => a - b)
    }

    skin()
    {
        return facets(this.stations().map((x) => this.rails.map((_, k) => this.at(x, Math.max(k, this.edge(x))))))
    }

    /** Closes the front or the back */
    cap(front)
    {
        const x = front ? this.to : this.from
        const ends = this.rails.map((_, k) => this.at(x, k))
        const middle = ends.map(([ x, y ]) => [ x, y, 0 ])
        return facets(front ? [ ends, middle ] : [ middle, ends ])
    }

    /** Dark room above a wheel, down to `depth` from the middle of the car */
    well(arch, depth)
    {
        return facets(arch.line.map(([ x ]) =>
        {
            const [ , y, z ] = this.at(x, this.edge(x))
            return [ [ x, y, depth ], [ x, y, z ] ]
        }))
    }

    /** Plate on the bodywork, with corners given as places on it */
    plate(corners, options)
    {
        const places = corners.map(([ x, k ]) => this.at(x, k))
        const [ , y, z ] = lerp(places[0], places[Math.floor(places.length / 2)], 0.5)
        return plate(places, { towards: [ 0, Math.max(0.2, y + 0.5), z * 2 ], ...options })
    }
}

/** Outline in x and y with a thickness from `near` to `far` along z, and cut edges */
export function prism(outline, near, far, bevel = 0.02)
{
    const shape = new Shape()
    outline.forEach(([ x, y ], i) => i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y))
    const depth = Math.abs(far - near)
    const cut = Math.min(bevel, depth * 0.49)
    const geometry = new ExtrudeGeometry(shape, { depth: depth - cut * 2, bevelEnabled: cut > 0, bevelSize: cut, bevelOffset: - cut, bevelThickness: cut, bevelSegments: 1, curveSegments: 1 })
    return geometry.translate(0, 0, Math.min(near, far) + cut)
}

/** Block with all of its edges cut. The top can be smaller and moved along x (`lean`) */
export function block(width, height, depth, { bevel = Math.min(width, height, depth) * 0.18, taper = 1, taperX = taper, taperZ = taper, lean = 0 } = {})
{
    const [ x, y ] = [ width * 0.5, height * 0.5 ]
    const outline = bevel > 0 ?
        [ [ - x, - y + bevel ], [ - x + bevel, - y ], [ x - bevel, - y ], [ x, - y + bevel ], [ x, y - bevel ], [ x - bevel, y ], [ - x + bevel, y ], [ - x, y - bevel ] ] :
        [ [ - x, - y ], [ x, - y ], [ x, y ], [ - x, y ] ]

    return warp(prism(outline, - depth * 0.5, depth * 0.5, bevel), (px, py, pz) =>
    {
        const up = py / height + 0.5
        return [ px * (1 + (taperX - 1) * up) + lean * up, py, pz * (1 + (taperZ - 1) * up) ]
    })
}

/** Moves every corner of a geometry */
export function warp(geometry, place)
{
    const { position } = geometry.attributes
    for(let i = 0; i < position.count; i++)
        position.setXYZ(i, ...place(position.getX(i), position.getY(i), position.getZ(i)))
    return geometry
}

/** Square bar along places, as wide in `up` as `height`. Its bends are cut like the ones of a roll cage */
export function bar(places, width, height = width, { up = [ 0, 1, 0 ], bevel = Math.min(width, height) * 0.22, end = 1 } = {})
{
    const points = places.map((place) => new Vector3(...place))
    const [ w, h ] = [ width * 0.5, height * 0.5 ]
    const outline = [ [ - w, - h + bevel ], [ - w + bevel, - h ], [ w - bevel, - h ], [ w, - h + bevel ], [ w, h - bevel ], [ w - bevel, h ], [ - w + bevel, h ], [ - w, h - bevel ] ]

    const rings = points.map((point, i) =>
    {
        const before = i > 0 ? point.clone().sub(points[i - 1]).normalize() : null
        const after = i < points.length - 1 ? points[i + 1].clone().sub(point).normalize() : null
        const along = (before ?? after).clone().add(after ?? before).normalize()
        const upwards = new Vector3(...up).addScaledVector(along, - along.dot(new Vector3(...up))).normalize()
        const side = along.clone().cross(upwards)

        // Outside of a bend is longer
        const turn = before && after ? after.clone().sub(before) : new Vector3()
        const stretch = turn.lengthSq() > 1e-6 ? 1 / Math.sqrt(Math.max(0.2, (1 + before.dot(after)) * 0.5)) - 1 : 0
        turn.normalize()

        const share = 1 + (end - 1) * i / (points.length - 1)
        return outline.map(([ a, b ]) =>
        {
            const offset = side.clone().multiplyScalar(a * share).addScaledVector(upwards, b * share)
            return point.clone().add(offset).addScaledVector(turn, offset.dot(turn) * stretch).toArray()
        })
    })

    const triangles = []
    const count = outline.length
    for(let i = 0; i < rings.length - 1; i++)
        for(let j = 0; j < count; j++)
        {
            const k = (j + 1) % count
            triangles.push([ rings[i][j], rings[i + 1][j], rings[i + 1][k] ], [ rings[i][j], rings[i + 1][k], rings[i][k] ])
        }
    for(let j = 1; j < count - 1; j++)
        triangles.push([ rings[0][0], rings[0][j], rings[0][j + 1] ], [ rings.at(- 1)[0], rings.at(- 1)[j + 1], rings.at(- 1)[j] ])

    return fromTriangles(triangles)
}

/** Disc or pipe along z, with as many sides as a nut */
export const drum = (radius, depth, { sides = 10, end = radius } = {}) => new CylinderGeometry(radius, end, depth, sides).rotateX(Math.PI * 0.5)

/** Box without cut edges, for small things */
export const box = (width, height, depth) => new BoxGeometry(width, height, depth)

/** Lamps shine from the middle of each of their faces */
function setFaceUVs(geometry)
{
    geometry.computeBoundingBox()
    const { min, max } = geometry.boundingBox
    const { position, uv } = geometry.attributes
    const share = (value, axis) => (value - min[axis]) / Math.max(1e-6, max[axis] - min[axis])
    const [ a, b, c ] = [ new Vector3(), new Vector3(), new Vector3() ]

    for(let i = 0; i < position.count; i += 3)
    {
        const corners = [ a, b, c ].map((corner, j) => corner.fromBufferAttribute(position, i + j))
        const normal = b.clone().sub(a).cross(c.clone().sub(a))
        const [ x, y, z ] = [ Math.abs(normal.x), Math.abs(normal.y), Math.abs(normal.z) ]
        const axes = x > y && x > z ? [ 'z', 'y' ] : y > z ? [ 'x', 'z' ] : [ 'x', 'y' ]
        corners.forEach((corner, j) => uv.setXY(i + j, ...axes.map((axis) => share(corner[axis], axis))))
    }
}

/** Other side of the car */
function mirrored(geometry)
{
    const copy = geometry.clone().applyMatrix4(new Matrix4().makeScale(1, 1, - 1))
    for(const { array, itemSize } of Object.values(copy.attributes))
        for(let i = 0; i < array.length; i += itemSize * 3)
            for(let j = 0; j < itemSize; j++)
                [ array[i + j], array[i + itemSize + j] ] = [ array[i + itemSize + j], array[i + j] ]
    return copy
}

/** Collects the pieces of a car in layers, one mesh each */
export class CarKit
{
    constructor()
    {
        this.layers = new Map()
    }

    /**
     * @param {string} layer `paint` takes the paint of the car, `detail` keeps its own colours, the others shine
     * @param {BufferGeometry} geometry
     * @param {object} look Colour, finish and place. `mirror` puts it on both sides, or on the other one with 'only'
     */
    add(layer, geometry, { color = BLACK.color, roughness = 0.75, metalness = 0, at = [ 0, 0, 0 ], turn = [ 0, 0, 0 ], scale = 1, mirror = false, crease = 0.3 } = {})
    {
        let piece = geometry.index ? geometry.toNonIndexed() : geometry.clone()
        piece.clearGroups()

        if(SHINES.test(layer) && !geometry.userData.hasUVs)
            setFaceUVs(piece)

        for(const name of Object.keys(piece.attributes))
            if(name !== 'position' && name !== 'uv')
                piece.deleteAttribute(name)

        const size = typeof scale === 'number' ? new Vector3(scale, scale, scale) : new Vector3(...scale)
        piece.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn, 'YXZ')), size))

        if(mirror)
            piece = mirror === 'only' ? mirrored(piece) : mergeGeometries([ piece, mirrored(piece) ])

        piece = toCreasedNormals(piece, crease)

        const count = piece.attributes.position.count
        const { r, g, b } = new Color(color)
        const colors = new Float32Array(count * 3)
        const finish = new Float32Array(count * 2)
        for(let i = 0; i < count; i++)
        {
            colors.set([ r, g, b ], i * 3)
            finish.set([ roughness, metalness ], i * 2)
        }
        piece.setAttribute('color', new BufferAttribute(colors, 3))
        piece.setAttribute('finish', new BufferAttribute(finish, 2))

        if(!this.layers.has(layer))
            this.layers.set(layer, [])
        this.layers.get(layer).push(piece)

        return this
    }

    /** Merged geometry of every layer */
    build()
    {
        const layers = new Map()

        for(const [ name, pieces ] of this.layers)
        {
            const geometry = mergeGeometries(pieces)

            // The paint goes from one colour to another with the height
            if(name === 'paint')
            {
                geometry.computeBoundingBox()
                const { min, max } = geometry.boundingBox
                const { position, uv } = geometry.attributes
                for(let i = 0; i < position.count; i++)
                    uv.setXY(i, 0.5, 1 - (position.getY(i) - min.y) / (max.y - min.y))
            }

            // Second coordinates are for the paints with a pattern
            if(name === 'paint' || name === 'wheelPaint')
            {
                const { position } = geometry.attributes
                const pattern = new Float32Array(position.count * 2)
                for(let i = 0; i < position.count; i++)
                {
                    pattern[i * 2] = position.getX(i) * 0.25 + position.getZ(i) * 0.1
                    pattern[i * 2 + 1] = position.getY(i) * 0.5 + 0.5
                }
                geometry.setAttribute('uv1', new BufferAttribute(pattern, 2))
                geometry.deleteAttribute('color')
                geometry.deleteAttribute('finish')
            }

            layers.set(name, geometry)
        }

        return layers
    }
}
