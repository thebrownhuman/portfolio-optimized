/**
 * Metal that bends where it is hit. Works on plain arrays with three corners per face, in the space of the car
 */

/** Never further than this from where it was made, in metres */
export const MAX_DENT = 0.3

/** Faces that meet at a sharper angle than this keep their edge */
const CREASE = Math.cos(0.7)

/** The same number for corners at the same place */
export function weld(position)
{
    const count = position.length / 3
    const spots = new Uint32Array(count)
    const known = new Map()

    for(let i = 0; i < count; i++)
    {
        const [ x, y, z ] = [ 0, 1, 2 ].map((axis) => Math.round(position[i * 3 + axis] * 2000) + 32768)
        const key = (x * 65536 + y) * 65536 + z
        let spot = known.get(key)
        if(spot === undefined)
        {
            spot = known.size
            known.set(key, spot)
        }
        spots[i] = spot
    }

    return spots
}

/** Folds that are always at the same places, about - 1 to 1 */
const crumple = (x, y, z) => Math.sin(x * 13.1 + y * 7.7) * Math.sin(y * 11.3 - z * 9.1) * Math.sin(z * 14.7 + x * 5.3) * 1.6

/**
 * Cuts faces with long edges, as only corners can be moved. Both faces at an edge cut it in the middle, so no gap
 * opens between them.
 * @param {Object<string, { array: Float32Array, itemSize: number }>} attributes With `position` among them
 */
export function splitFaces(attributes, longest)
{
    const names = Object.keys(attributes).sort((a, b) => (b === 'position') - (a === 'position'))
    const sizes = names.map((name) => attributes[name].itemSize)
    const count = attributes.position.array.length / 3
    const limit = longest ** 2

    const corner = (i) => names.flatMap((name, n) => Array.from(attributes[name].array.subarray(i * sizes[n], (i + 1) * sizes[n])))
    const distance = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2

    const done = []
    for(let i = 0; i < count; i += 3)
    {
        const open = [ [ corner(i), corner(i + 1), corner(i + 2) ] ]
        while(open.length)
        {
            const face = open.pop()
            const [ a, b, c ] = face
            const edges = [ distance(a, b), distance(b, c), distance(c, a) ]
            const e = edges.indexOf(Math.max(...edges))

            if(edges[e] <= limit)
            {
                done.push(a, b, c)
                continue
            }

            const [ from, to, other ] = [ face[e], face[(e + 1) % 3], face[(e + 2) % 3] ]
            const middle = from.map((value, k) => (value + to[k]) / 2)
            open.push([ middle, to, other ], [ from, middle, other ])
        }
    }

    const split = {}
    let offset = 0
    names.forEach((name, n) =>
    {
        const array = new Float32Array(done.length * sizes[n])
        for(let i = 0; i < done.length; i++)
            for(let k = 0; k < sizes[n]; k++)
                array[i * sizes[n] + k] = done[i][offset + k]
        split[name] = { array, itemSize: sizes[n] }
        offset += sizes[n]
    })
    return split
}

export class SheetMetal
{
    /**
     * @param {Float32Array} position Is changed in place, like the others
     * @param {Float32Array} normal
     * @param {Uint32Array} spots From weld()
     */
    constructor(position, normal, spots = weld(position))
    {
        this.position = position
        this.normal = normal
        this.wear = new Float32Array(position.length / 3) // From 0 to 1 per corner, how much of the paint is off
        this.made = { position: position.slice(), normal: normal.slice() }
        this.setGroups(spots)
        this.setBox()
    }

    /** Corners in the same group share a normal: those at one place, unless there is an edge */
    setGroups(spots)
    {
        const { normal } = this
        const near = new Map()
        const firsts = []
        this.groups = new Uint32Array(spots.length)

        for(let i = 0; i < spots.length; i++)
        {
            if(!near.has(spots[i]))
                near.set(spots[i], [])
            const others = near.get(spots[i])

            let group = others.find((other) =>
            {
                const first = firsts[other] * 3
                return normal[first] * normal[i * 3] + normal[first + 1] * normal[i * 3 + 1] + normal[first + 2] * normal[i * 3 + 2] > CREASE
            })
            if(group === undefined)
            {
                group = firsts.length
                firsts.push(i)
                others.push(group)
            }
            this.groups[i] = group
        }

        this.sums = new Float32Array(firsts.length * 3)
    }

    setBox()
    {
        const { position } = this
        this.box = [ Infinity, Infinity, Infinity, - Infinity, - Infinity, - Infinity ]
        for(let i = 0; i < position.length; i++)
        {
            this.box[i % 3] = Math.min(this.box[i % 3], position[i])
            this.box[i % 3 + 3] = Math.max(this.box[i % 3 + 3], position[i])
        }
    }

    isNear(point, radius)
    {
        const reach = radius + MAX_DENT
        return point.every((value, axis) => value > this.box[axis] - reach && value < this.box[axis + 3] + reach)
    }

    /** The corner next to a place, and how far away it is */
    getNearest([ x, y, z ])
    {
        const { position } = this
        let [ nearest, corner ] = [ Infinity, 0 ]
        for(let i = 0; i < position.length; i += 3)
        {
            const distance = (position[i] - x) ** 2 + (position[i + 1] - y) ** 2 + (position[i + 2] - z) ** 2
            if(distance < nearest)
            {
                nearest = distance
                corner = i
            }
        }
        return { distance: Math.sqrt(nearest), point: Array.from(position.subarray(corner, corner + 3)) }
    }

    /**
     * Pushes the metal around a place
     * @param {number[]} push Direction, of any length
     * @returns {boolean} Whether there was any
     */
    dent(point, push, depth, radius, rub = 0)
    {
        if(!this.isNear(point, radius))
            return false

        const { position, made, wear } = this
        const length = Math.hypot(...push) || 1
        const [ dx, dy, dz ] = push.map((value) => value / length)
        let isHit = false

        for(let i = 0; i < position.length; i += 3)
        {
            const distance = (position[i] - point[0]) ** 2 + (position[i + 1] - point[1]) ** 2 + (position[i + 2] - point[2]) ** 2
            const near = 1 - distance / radius ** 2
            if(near <= 0)
                continue

            const [ x, y, z ] = [ made.position[i], made.position[i + 1], made.position[i + 2] ]
            const fold = crumple(x, y, z)
            const amount = depth * near * near * (0.8 + 0.35 * fold)
            const crease = near * depth * fold
            const moved = [
                position[i] + dx * amount - x + crease * 0.16,
                position[i + 1] + dy * amount - y - crease * 0.2,
                position[i + 2] + dz * amount - z + crease * 0.12,
            ]
            const far = Math.hypot(...moved)
            const share = far > MAX_DENT ? MAX_DENT / far : 1

            position[i] = x + moved[0] * share
            position[i + 1] = y + moved[1] * share
            position[i + 2] = z + moved[2] * share
            wear[i / 3] = Math.max(rub * near, Math.min(1, wear[i / 3] + near * near * (0.12 + depth * 4)))
            isHit = true
        }

        if(isHit)
            this.shade()

        return isHit
    }

    /** Normals of the bent faces */
    shade()
    {
        const { position, normal, groups, sums, made } = this
        sums.fill(0)

        for(let i = 0; i < position.length; i += 9)
        {
            const [ x, y, z ] = [ position[i], position[i + 1], position[i + 2] ]
            const [ ax, ay, az ] = [ position[i + 3] - x, position[i + 4] - y, position[i + 5] - z ]
            const [ bx, by, bz ] = [ position[i + 6] - x, position[i + 7] - y, position[i + 8] - z ]
            const [ cx, cy, cz ] = [ ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx ]
            for(let corner = i / 3; corner < i / 3 + 3; corner++)
            {
                const group = groups[corner] * 3
                sums[group] += cx
                sums[group + 1] += cy
                sums[group + 2] += cz
            }
        }

        for(let i = 0; i < groups.length; i++)
        {
            const [ corner, group ] = [ i * 3, groups[i] * 3 ]
            if(position[corner] === made.position[corner] && position[corner + 1] === made.position[corner + 1] && position[corner + 2] === made.position[corner + 2])
                continue

            const length = Math.hypot(sums[group], sums[group + 1], sums[group + 2])
            if(length < 1e-9)
                continue

            normal[corner] = sums[group] / length
            normal[corner + 1] = sums[group + 1] / length
            normal[corner + 2] = sums[group + 2] / length
        }
    }

    repair()
    {
        this.position.set(this.made.position)
        this.normal.set(this.made.normal)
        this.wear.fill(0)
    }
}
