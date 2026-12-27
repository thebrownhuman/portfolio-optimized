import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, Euler, LatheGeometry, Matrix4, Quaternion, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3 } from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

/**
 * Bodywork without any model file: smooth shells cut by the wheel arches, panels that follow
 * them, and a few solids. Cars point to +x and stand on +y, one side is made and the other mirrored.
 */

/** Smooth line through [ place, value ] pairs that never goes past them. `hard` joins them with straight lines */
export function curve(points, hard = false)
{
    const count = points.length
    const slopes = points.slice(1).map(([ x, y ], i) => (y - points[i][1]) / (x - points[i][0]))
    const tangents = points.map((_, i) =>
    {
        if(i === 0 || i === count - 1)
            return slopes[Math.min(i, count - 2)]

        const [ before, after ] = [ slopes[i - 1], slopes[i] ]
        return before * after <= 0 ? 0 : 2 * before * after / (before + after)
    })

    return (x) =>
    {
        if(x <= points[0][0])
            return points[0][1]
        if(x >= points[count - 1][0])
            return points[count - 1][1]

        const i = points.findIndex(([ place ]) => place > x) - 1
        const [ x0, y0 ] = points[i]
        const [ x1, y1 ] = points[i + 1]
        const length = x1 - x0
        const t = (x - x0) / length

        if(hard)
            return y0 + (y1 - y0) * t

        const [ t2, t3 ] = [ t * t, t * t * t ]
        return y0 * (2 * t3 - 3 * t2 + 1) + tangents[i] * length * (t3 - 2 * t2 + t) + y1 * (3 * t2 - 2 * t3) + tangents[i + 1] * length * (t3 - t2)
    }
}

const asCurve = (value, hard) => typeof value === 'function' ? value : typeof value === 'number' ? () => value : curve(value, hard)
const spread = (from, to, count) => Array.from({ length: count + 1 }, (_, i) => from + (to - from) * i / count)

/** Net of points. The front is on the side from which rows go up when columns go right */
export function net(columns, rows, place)
{
    const positions = []
    const uvs = []
    const index = []

    for(let i = 0; i <= columns; i++)
    {
        for(let j = 0; j <= rows; j++)
        {
            positions.push(...place(i / columns, j / rows, i, j))
            uvs.push(i / columns, j / rows)

            if(i < columns && j < rows)
            {
                const a = i * (rows + 1) + j
                const b = a + rows + 1
                index.push(a, b, b + 1, a, b + 1, a + 1)
            }
        }
    }

    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2))
    geometry.setIndex(index)
    return geometry
}

/** Other side of the car */
function mirrored(geometry)
{
    const copy = geometry.clone()
    copy.applyMatrix4(new Matrix4().makeScale(1, 1, - 1))

    const index = copy.index.array
    for(let i = 0; i < index.length; i += 3)
        [ index[i], index[i + 1] ] = [ index[i + 1], index[i] ]

    return copy
}

/**
 * Half of a body, described by lines along the car. A place on it is x and a share from the sill (0),
 * over the shoulder (0.6), to the middle of the top (1).
 */
export class Shell
{
    /**
     * @param {object} lines `sill`, `shoulder`, `deck` are heights, `foot`, `belly`, `width` half widths
     * at the sill, on the side and at the shoulder. Numbers, [ x, value ] pairs or functions of x.
     */
    constructor({ from, to, bellyAt = 0.45, crown = 0.75, inner = 0.62, hard = false, ...lines })
    {
        this.from = from
        this.to = to
        this.hard = hard
        this.bellyAt = bellyAt
        this.crown = crown
        this.inner = inner
        this.arches = []

        for(const [ name, value ] of Object.entries(lines))
            this[name] = asCurve(value, hard)
    }

    point(x, share)
    {
        const [ sill, shoulder, deck, foot, belly, width ] = [ this.sill(x), this.shoulder(x), this.deck(x), this.foot(x), this.belly(x), this.width(x) ]
        const points = [
            [ sill, foot ],
            [ sill + (shoulder - sill) * this.bellyAt, belly ],
            [ shoulder, width ],
            [ shoulder + (deck - shoulder) * this.crown, width * this.inner ],
            [ deck, 0 ],
        ]
        const stops = [ 0, 0.3, 0.6, 0.8, 1 ]

        const clamped = Math.min(1, Math.max(0, share))
        const i = Math.min(3, stops.findIndex((stop, index) => index > 0 && clamped <= stop) - 1)
        const t = (clamped - stops[i]) / (stops[i + 1] - stops[i])

        const [ b, c ] = [ points[i], points[i + 1] ]
        if(this.hard)
            return [ x, b[0] + (c[0] - b[0]) * t, b[1] + (c[1] - b[1]) * t ]

        const a = points[i - 1] ?? [ 2 * b[0] - c[0], 2 * b[1] - c[1] ]
        const d = points[i + 2] ?? [ b[0], - b[1] ]
        const mix = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)
        return [ x, mix(0), mix(1) ]
    }

    /** Place a bit above the surface */
    lifted(x, share, offset = 0)
    {
        const point = new Vector3(...this.point(x, share))
        if(offset === 0)
            return point

        const e = 0.004
        const along = new Vector3(...this.point(Math.min(this.to, x + e), share)).sub(new Vector3(...this.point(Math.max(this.from, x - e), share)))
        const up = new Vector3(...this.point(x, Math.min(1, share + e))).sub(new Vector3(...this.point(x, Math.max(0, share - e))))
        const normal = along.cross(up).normalize()

        // Right on the middle, so both halves meet
        if(share >= 1)
            normal.z = 0

        return point.addScaledVector(normal, offset)
    }

    /** Opening for a wheel. Shares below it are not part of the skin anymore */
    arch(x, y, radius)
    {
        this.arches.push({ x, y, radius })
    }

    /** Lowest share left by the arches */
    edge(x)
    {
        for(const arch of this.arches)
        {
            const across = Math.abs(x - arch.x)
            if(across >= arch.radius)
                continue

            const height = arch.y + Math.sqrt(arch.radius ** 2 - across ** 2)
            if(height <= this.sill(x))
                continue

            let [ low, high ] = [ 0, 0.6 ]
            for(let i = 0; i < 18; i++)
            {
                const middle = (low + high) * 0.5
                if(this.point(x, middle)[1] < height)
                    low = middle
                else
                    high = middle
            }
            return high
        }

        return 0
    }

    /** Where to cut the skin so the arches are round */
    columns(step = 0.09)
    {
        const places = new Set(spread(this.from, this.to, Math.ceil((this.to - this.from) / step)))

        for(const arch of this.arches)
        {
            for(const place of places)
                if(Math.abs(place - arch.x) < arch.radius + step * 0.4)
                    places.delete(place)

            const reach = Math.sqrt(Math.max(0, arch.radius ** 2 - Math.max(0, arch.y - this.sill(arch.x)) ** 2))
            const start = Math.acos(Math.min(1, reach / arch.radius))
            for(const angle of spread(start, Math.PI - start, 14))
                places.add(arch.x + Math.cos(angle) * arch.radius)
            places.add(arch.x + reach + 0.004)
            places.add(arch.x - reach - 0.004)
        }

        // An arch near the end must not take the end away, or there is a slit in front of the cap
        places.add(this.from)
        places.add(this.to)

        return [ ...places ].filter((x) => x >= this.from && x <= this.to).sort((a, b) => a - b)
    }

    /** Half of the bodywork */
    skin({ step, rows = 14, top = 1 } = {})
    {
        const columns = this.columns(step)
        return net(columns.length - 1, rows, (_, v, i) =>
        {
            const edge = this.edge(columns[i])
            return this.point(columns[i], edge + (top - edge) * v)
        })
    }

    /** Closes the front or the back, half of it */
    cap(front, rows = 14)
    {
        const x = front ? this.to : this.from
        const [ low, high ] = [ this.point(x, 0)[1], this.point(x, 1)[1] ]
        return net(1, rows, (u, v) =>
        {
            const [ , y, z ] = this.point(x, v)
            return (front ? u === 0 : u === 1) ? [ x, y, z ] : [ x, low + (high - low) * Math.min(1, Math.max(0, (y - low) / (high - low))), 0 ]
        })
    }

    /** Piece of bodywork that follows the shell. `low` and `high` are shares, numbers or functions of x */
    panel(from, to, low, high, { offset = 0.008, columns = Math.max(2, Math.ceil(Math.abs(to - from) / 0.09)), rows = 6 } = {})
    {
        const [ bottom, top ] = [ asCurve(low, this.hard), asCurve(high, this.hard) ]
        return net(columns, rows, (u, v) =>
        {
            const x = from + (to - from) * u
            const share = Math.max(this.edge(x), bottom(x) + (top(x) - bottom(x)) * v)
            return this.lifted(x, share, offset).toArray()
        })
    }

    /** Line drawn on the shell through [ x, share ] places */
    line(places, radius, { offset = 0, sides = 6, steps = 24 } = {})
    {
        return tube(places.map(([ x, share ]) => this.lifted(x, share, offset).toArray()), radius, { sides, steps })
    }

    /** Lip around an arch */
    lip(arch, radius, offset = 0)
    {
        const reach = Math.sqrt(Math.max(0, arch.radius ** 2 - Math.max(0, arch.y - this.sill(arch.x)) ** 2))
        const start = Math.acos(Math.min(1, reach / arch.radius))
        const points = spread(start, Math.PI - start, 16).map((angle) =>
        {
            const x = arch.x + Math.cos(angle) * arch.radius
            const [ , y, z ] = this.point(x, this.edge(x))
            return [ x, y, z + offset ]
        })
        return tube(points, radius, { sides: 6, steps: 32 })
    }

    /** Inside of an arch, from the bodywork to `depth` from the middle of the car */
    well(arch, depth)
    {
        const reach = Math.sqrt(Math.max(0, arch.radius ** 2 - Math.max(0, arch.y - this.sill(arch.x)) ** 2))
        const start = Math.acos(Math.min(1, reach / arch.radius))
        return net(16, 1, (u, v) =>
        {
            const x = arch.x - Math.cos(start + (Math.PI - start * 2) * u) * arch.radius
            const [ , y, z ] = this.point(x, this.edge(x))
            return [ x, y, v === 0 ? depth : z ]
        })
    }
}

/** Box with a top that can be smaller, moved along x (`lean`) and soft edges */
export function box(width, height, depth, { taper = 1, taperX = taper, taperZ = taper, lean = 0 } = {})
{
    const geometry = new BoxGeometry(width, height, depth)
    const position = geometry.attributes.position
    for(let i = 0; i < position.count; i++)
    {
        if(position.getY(i) > 0)
        {
            position.setX(i, position.getX(i) * taperX + lean)
            position.setZ(i, position.getZ(i) * taperZ)
        }
    }
    return geometry
}

export function tube(points, radius, { sides = 6, steps = Math.max(2, points.length * 4), closed = false, tension = 0.5 } = {})
{
    const path = new CatmullRomCurve3(points.map((point) => new Vector3(...point)), closed, 'catmullrom', tension)
    return new TubeGeometry(path, steps, radius, sides, closed)
}

/** Straight rod between two places */
export function rod(from, to, radius, { sides = 8, end = radius } = {})
{
    const [ a, b ] = [ new Vector3(...from), new Vector3(...to) ]
    const direction = b.clone().sub(a)
    const geometry = new CylinderGeometry(end, radius, direction.length(), sides)
    geometry.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction.normalize()))
    const middle = a.add(b).multiplyScalar(0.5)
    geometry.translate(middle.x, middle.y, middle.z)
    return geometry
}

/** Disc or pipe along z */
export const drum = (radius, depth, { sides = 24, end = radius } = {}) => new CylinderGeometry(radius, end, depth, sides).rotateX(Math.PI * 0.5)

export const ball = (radius, detail = 12) => new SphereGeometry(radius, detail, Math.ceil(detail * 0.7))

export const ring = (radius, thickness, { sides = 8, steps = 28, arc = Math.PI * 2 } = {}) => new TorusGeometry(radius, thickness, sides, steps, arc)

/** Turned around z, from [ radius, z ] pairs */
export const turned = (outline, sides = 32) => new LatheGeometry(outline.map(([ radius, z ]) => new Vector2(radius, z)), sides).rotateX(Math.PI * 0.5)

/** Flat plate between corners, given counter-clockwise when seen from its front */
export function plate(corners, { both = false } = {})
{
    const positions = corners.flat()
    const uvs = corners.length === 4 ? [ 0, 0, 1, 0, 1, 1, 0, 1 ] : corners.flatMap((_, i) => [ 0.5 + 0.5 * Math.cos(i / corners.length * Math.PI * 2), 0.5 + 0.5 * Math.sin(i / corners.length * Math.PI * 2) ])
    const index = []
    for(let i = 1; i < corners.length - 1; i++)
    {
        index.push(0, i, i + 1)
        if(both)
            index.push(0, i + 1, i)
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2))
    geometry.setIndex(index)
    return geometry
}

/** Plate with a thickness along z, from [ x, y ] corners given counter-clockwise */
export function slab(corners, z, thickness)
{
    const count = corners.length
    const [ front, back ] = [ z + thickness * 0.5, z - thickness * 0.5 ]
    const pieces = [
        plate(corners.map(([ x, y ]) => [ x, y, front ])),
        plate([ ...corners ].reverse().map(([ x, y ]) => [ x, y, back ])),
        ...corners.map(([ x, y ], i) =>
        {
            const [ nx, ny ] = corners[(i + 1) % count]
            return plate([ [ x, y, back ], [ nx, ny, back ], [ nx, ny, front ], [ x, y, front ] ])
        }),
    ]
    return mergeGeometries(pieces)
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
    add(layer, geometry, { color = '#1b1c20', roughness = 0.75, metalness = 0, at = [ 0, 0, 0 ], turn = [ 0, 0, 0 ], scale = 1, mirror = false, crease = 0.6 } = {})
    {
        let piece = geometry.clone()

        if(!piece.index)
            piece.setIndex(Array.from({ length: piece.attributes.position.count }, (_, i) => i))

        const size = typeof scale === 'number' ? new Vector3(scale, scale, scale) : new Vector3(...scale)
        piece.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn, 'YXZ')), size))

        for(const name of Object.keys(piece.attributes))
            if(name !== 'position' && name !== 'uv')
                piece.deleteAttribute(name)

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
