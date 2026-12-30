import { randomizer } from './curves.js'

/**
 * Small geometry kit without any library, so whole quarters can grow in the loading worker.
 * Everything that never moves goes through it and ends up in a few merged meshes.
 */

/** What a surface is made of, read by solid.js */
export const STUFF = {
    plain: 0, plaster: 1, wood: 2, stone: 3, metal: 4, glass: 5, windows: 6, tile: 7, cloth: 8, glow: 9, pane: 10, rock: 11, mud: 12, screen: 13, road: 14, thatch: 15,
}

const CELL = 32 // Everything in a square of this size is one mesh
const FAR = 1e3 // Half the size of a face without edges

const IDENTITY = [ 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0 ]

/** Rotation (y, then x, then z) and place, as three columns and an offset */
function matrix(x, y, z, ry = 0, rx = 0, rz = 0)
{
    const [ cy, sy, cx, sx, cz, sz ] = [ Math.cos(ry), Math.sin(ry), Math.cos(rx), Math.sin(rx), Math.cos(rz), Math.sin(rz) ]

    return [
        cy * cz + sy * sx * sz, cx * sz, - sy * cz + cy * sx * sz,
        - cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz,
        sy * cx, - sx, cy * cx,
        x, y, z,
    ]
}

function multiply(a, b)
{
    const out = new Array(12)

    for(let column = 0; column < 4; column++)
    {
        const [ x, y, z ] = [ b[column * 3], b[column * 3 + 1], b[column * 3 + 2] ]
        for(let row = 0; row < 3; row++)
            out[column * 3 + row] = a[row] * x + a[3 + row] * y + a[6 + row] * z + (column === 3 ? a[9 + row] : 0)
    }

    return out
}

/** Colour as roots of its linear parts, so eight bits are enough for the dark ones. The shader squares them */
const colors = new Map()
function encode(hex)
{
    if(!colors.has(hex))
    {
        const value = parseInt(hex.slice(1), 16)
        colors.set(hex, [ value >> 16, (value >> 8) & 255, value & 255 ].map((part) =>
        {
            const share = part / 255
            const linear = share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
            return Math.round(Math.sqrt(linear) * 255)
        }))
    }

    return colors.get(hex)
}

/** Growing typed array */
class List
{
    constructor(Type, start = 4096)
    {
        this.array = new Type(start)
        this.length = 0
    }

    reserve(count)
    {
        if(this.length + count > this.array.length)
        {
            const bigger = new this.array.constructor(Math.max(this.array.length * 2, this.length + count))
            bigger.set(this.array)
            this.array = bigger
        }
    }

    /** Three or four numbers */
    push(a, b, c, d)
    {
        this.reserve(4)
        const { array } = this
        array[this.length++] = a
        array[this.length++] = b
        array[this.length++] = c
        if(d !== undefined)
            array[this.length++] = d
    }

    done()
    {
        return this.array.slice(0, this.length)
    }
}

export class Kit
{
    constructor(seed = 1)
    {
        this.random = randomizer(seed)
        this.cells = new Map()
        this.colliders = []
        this.lamps = []
        this.beams = []
        this.plants = { palm: [], tree: [], pine: [], bush: [], cactus: [], flower: [] }
        this.current = IDENTITY
    }

    /** Everything built inside `callback` stands at this place */
    at(x, y, z, ry, callback)
    {
        const before = this.current
        this.current = multiply(before, matrix(x, y, z, ry))
        callback()
        this.current = before
    }

    /** Random numbers of its own for what `callback` builds: everything after it stays the way it was */
    apart(seed, callback)
    {
        const before = this.random
        this.random = randomizer(seed)
        callback()
        this.random = before
    }

    /** Random number between two others */
    between(from, to)
    {
        return from + (to - from) * this.random()
    }

    pick(list)
    {
        return list[Math.floor(this.random() * list.length)]
    }

    /** Where a local place is in the world */
    toWorld(x, y, z)
    {
        const m = this.current
        return [ m[0] * x + m[3] * y + m[6] * z + m[9], m[1] * x + m[4] * y + m[7] * z + m[10], m[2] * x + m[5] * y + m[8] * z + m[11] ]
    }

    /** Opens a piece: its corners all get the same colour, stuff and share of chance */
    start(color, stuff, piece = IDENTITY)
    {
        const m = this.m = piece === IDENTITY ? this.current : multiply(this.current, piece)
        const key = Math.floor(m[9] / CELL) * 1000 + Math.floor(m[11] / CELL)

        if(!this.cells.has(key))
        {
            this.cells.set(key, {
                position: new List(Float32Array), normal: new List(Int8Array), tint: new List(Uint8Array), stuff: new List(Uint8Array), skin: new List(Float32Array), index: new List(Uint32Array),
            })
        }

        this.cell = this.cells.get(key)
        this.color = encode(color)
        this.stuff = STUFF[stuff] ?? 0
        this.chance = Math.round(this.random() * 255)
        this.first = this.cell.position.length / 3
    }

    /** One corner. u, v: metres from the middle of its face, halfU, halfV: half the size of the face */
    corner(x, y, z, nx, ny, nz, u = 0, v = 0, halfU = FAR, halfV = FAR)
    {
        const { m, cell } = this
        cell.position.push(m[0] * x + m[3] * y + m[6] * z + m[9], m[1] * x + m[4] * y + m[7] * z + m[10], m[2] * x + m[5] * y + m[8] * z + m[11])
        cell.normal.push(
            Math.round((m[0] * nx + m[3] * ny + m[6] * nz) * 127),
            Math.round((m[1] * nx + m[4] * ny + m[7] * nz) * 127),
            Math.round((m[2] * nx + m[5] * ny + m[8] * nz) * 127),
            0
        )
        cell.tint.push(this.color[0], this.color[1], this.color[2], 255)
        cell.stuff.push(this.stuff, this.chance, 0, 0)
        cell.skin.push(u, v, halfU, halfV)

        return cell.position.length / 3 - 1
    }

    triangle(a, b, c)
    {
        this.cell.index.push(a, b, c)
    }

    /** Flat piece with four corners, counter clockwise seen from outside */
    quad(a, b, c, d, uvs = null, halfU = FAR, halfV = FAR)
    {
        const [ ux, uy, uz ] = [ b[0] - a[0], b[1] - a[1], b[2] - a[2] ]
        const [ vx, vy, vz ] = [ d[0] - a[0], d[1] - a[1], d[2] - a[2] ]
        let [ nx, ny, nz ] = [ uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx ]
        const size = Math.hypot(nx, ny, nz) || 1
        nx /= size; ny /= size; nz /= size

        if(!uvs)
        {
            halfU = Math.hypot(ux, uy, uz) / 2
            halfV = Math.hypot(vx, vy, vz) / 2
            uvs = [ [ - halfU, - halfV ], [ halfU, - halfV ], [ halfU, halfV ], [ - halfU, halfV ] ]
        }

        const first = this.corner(...a, nx, ny, nz, ...uvs[0], halfU, halfV)
        this.corner(...b, nx, ny, nz, ...uvs[1], halfU, halfV)
        this.corner(...c, nx, ny, nz, ...uvs[2], halfU, halfV)
        this.corner(...d, nx, ny, nz, ...uvs[3], halfU, halfV)
        this.triangle(first, first + 1, first + 2)
        this.triangle(first, first + 2, first + 3)
    }

    /** Box that stands on y. `turn`: { ry, rx, rz }, taper: size of the top compared to the bottom */
    box(x, y, z, width, height, depth, color, stuff = 'plain', { ry = 0, rx = 0, rz = 0, taper = 1, bottom = false } = {})
    {
        this.start(color, stuff, matrix(x, y, z, ry, rx, rz))
        const [ w, d ] = [ width / 2, depth / 2 ]
        const [ tw, td ] = [ w * taper, d * taper ]
        const h = height

        this.quad([ - w, 0, d ], [ w, 0, d ], [ tw, h, td ], [ - tw, h, td ])
        this.quad([ w, 0, - d ], [ - w, 0, - d ], [ - tw, h, - td ], [ tw, h, - td ])
        this.quad([ w, 0, d ], [ w, 0, - d ], [ tw, h, - td ], [ tw, h, td ])
        this.quad([ - w, 0, - d ], [ - w, 0, d ], [ - tw, h, td ], [ - tw, h, - td ])
        this.quad([ - tw, h, td ], [ tw, h, td ], [ tw, h, - td ], [ - tw, h, - td ])
        if(bottom || rx || rz)
            this.quad([ - w, 0, - d ], [ w, 0, - d ], [ w, 0, d ], [ - w, 0, d ])
    }

    /**
     * Skin around rings of points: { y, points: [ [ x, z ], … ] }, each ring counter clockwise from above
     * (so x to -z), from the lowest to the highest. `smooth`: round, without creases
     */
    loft(rings, color, stuff = 'plain', { x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, smooth = false, cap = true, capStuff = stuff, capColor = color } = {})
    {
        this.start(color, stuff, matrix(x, y, z, ry, rx, rz))
        const count = rings[0].points.length
        const bottom = rings[0].y
        const middle = (rings[rings.length - 1].y - bottom) / 2
        const around = [ 0 ]
        for(let i = 0; i < count; i++)
        {
            const [ a, b ] = [ rings[0].points[i], rings[0].points[(i + 1) % count] ]
            around.push(around[i] + Math.hypot(b[0] - a[0], b[1] - a[1]))
        }

        for(let r = 0; r < rings.length - 1; r++)
        {
            const [ low, high ] = [ rings[r], rings[r + 1] ]
            const [ v0, v1 ] = [ low.y - bottom - middle, high.y - bottom - middle ]

            for(let i = 0; i < count; i++)
            {
                const next = (i + 1) % count
                const [ a, b ] = [ low.points[i], low.points[next] ]
                const [ d, c ] = [ high.points[i], high.points[next] ]
                const corners = [ [ a[0], low.y, a[1] ], [ b[0], low.y, b[1] ], [ c[0], high.y, c[1] ], [ d[0], high.y, d[1] ] ]
                const uvs = [ [ around[i], v0 ], [ around[i + 1], v0 ], [ around[i + 1], v1 ], [ around[i], v1 ] ]

                if(!smooth)
                {
                    this.quad(...corners, uvs, FAR, middle)
                    continue
                }

                const lean = (ring, index, other) =>
                {
                    const before = ring.points[(index - 1 + count) % count]
                    const after = ring.points[(index + 1) % count]
                    const own = ring.points[index]
                    const [ tx, tz ] = [ after[0] - before[0], after[1] - before[1] ]
                    const flat = Math.hypot(tx, tz) || 1
                    const [ nx, nz ] = [ - tz / flat, tx / flat ]
                    // How much the wall leans in or out here
                    const from = rings[Math.max(other - 1, 0)]
                    const to = rings[Math.min(other + 1, rings.length - 1)]
                    const outward = (to.points[index][0] - from.points[index][0]) * nx + (to.points[index][1] - from.points[index][1]) * nz
                    const rise = to.y - from.y
                    const size = Math.hypot(rise, outward) || 1
                    return [ own[0], ring.y, own[1], nx * rise / size, - outward / size, nz * rise / size ]
                }
                const first = this.corner(...lean(low, i, r), ...uvs[0], FAR, middle)
                this.corner(...lean(low, next, r), ...uvs[1], FAR, middle)
                this.corner(...lean(high, next, r + 1), ...uvs[2], FAR, middle)
                this.corner(...lean(high, i, r + 1), ...uvs[3], FAR, middle)
                this.triangle(first, first + 1, first + 2)
                this.triangle(first, first + 2, first + 3)
            }
        }

        if(cap)
        {
            const top = rings[rings.length - 1]
            this.color = encode(capColor)
            this.stuff = STUFF[capStuff]
            const middleX = top.points.reduce((sum, point) => sum + point[0], 0) / count
            const middleZ = top.points.reduce((sum, point) => sum + point[1], 0) / count
            const center = this.corner(middleX, top.y, middleZ, 0, 1, 0, middleX, middleZ)
            const rim = top.points.map(point => this.corner(point[0], top.y, point[1], 0, 1, 0, point[0], point[1]))
            for(let i = 0; i < count; i++)
                this.triangle(center, rim[i], rim[(i + 1) % count])
        }
    }

    /** Round body from its outline [ [ radius, y ], … ], lowest first */
    lathe(x, y, z, outline, color, stuff = 'plain', { sides = 12, ...options } = {})
    {
        const rings = outline.map(([ radius, height ]) => ({ y: height, points: circle(radius, sides) }))
        this.loft(rings, color, stuff, { x, y, z, smooth: true, ...options })
    }

    cylinder(x, y, z, top, bottom, height, color, stuff = 'plain', options = {})
    {
        this.lathe(x, y, z, [ [ bottom, 0 ], [ top, height ] ], color, stuff, { sides: 10, ...options })
    }

    /** Any smooth skin: place(u, v) gives points for u and v from 0 to 1, its front is where u cross v looks */
    surface(countU, countV, place, color, stuff = 'plain', { sizeU = 1, sizeV = 1, edges = false, both = false } = {})
    {
        for(const side of both ? [ 1, - 1 ] : [ 1 ])
        {
            this.start(color, stuff)
            const rows = []
            for(let j = 0; j <= countV; j++)
            {
                const row = []
                for(let i = 0; i <= countU; i++)
                {
                    const [ u, v ] = [ i / countU, j / countV ]
                    const point = place(u, v)
                    let n = facing(place, u, v)

                    // A tip faces nowhere: take the direction just beside it
                    if(!(Math.hypot(...n) > 0.5))
                        n = facing(place, u + (0.5 - u) * 0.02, v + (0.5 - v) * 0.02)

                    row.push(this.corner(...point, n[0] * side, n[1] * side, n[2] * side, (u - 0.5) * sizeU, (v - 0.5) * sizeV, edges ? sizeU / 2 : FAR, edges ? sizeV / 2 : FAR))
                }
                rows.push(row)
            }
            for(let j = 0; j < countV; j++)
            {
                for(let i = 0; i < countU; i++)
                {
                    const [ a, b, c, d ] = [ rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i] ]
                    if(side > 0)
                    {
                        this.triangle(a, b, c)
                        this.triangle(a, c, d)
                    }
                    else
                    {
                        this.triangle(a, c, b)
                        this.triangle(a, d, c)
                    }
                }
            }
        }
    }

    /** Tube along points, radius may change along the way */
    tube(points, radius, color, stuff = 'metal', sides = 6)
    {
        this.start(color, stuff)
        const radii = Array.isArray(radius) ? radius : points.map(() => radius)
        let side = null
        let length = 0
        let before = null

        points.forEach((point, i) =>
        {
            const [ a, b ] = [ points[Math.max(i - 1, 0)], points[Math.min(i + 1, points.length - 1)] ]
            const d = unit([ b[0] - a[0], b[1] - a[1], b[2] - a[2] ])
            side ??= Math.abs(d[1]) > 0.9 ? [ 1, 0, 0 ] : [ 0, 1, 0 ]
            const along = dot(side, d)
            side = unit([ side[0] - d[0] * along, side[1] - d[1] * along, side[2] - d[2] * along ])
            const other = cross(d, side)
            if(i)
                length += Math.hypot(point[0] - points[i - 1][0], point[1] - points[i - 1][1], point[2] - points[i - 1][2])

            const ring = []
            for(let s = 0; s <= sides; s++)
            {
                const angle = s / sides * Math.PI * 2
                const out = [ 0, 1, 2 ].map(k => side[k] * Math.cos(angle) + other[k] * Math.sin(angle))
                ring.push(this.corner(point[0] + out[0] * radii[i], point[1] + out[1] * radii[i], point[2] + out[2] * radii[i], ...out, length, angle * radii[i]))
            }
            if(before)
            {
                for(let s = 0; s < sides; s++)
                {
                    this.triangle(before[s], before[s + 1], ring[s + 1])
                    this.triangle(before[s], ring[s + 1], ring[s])
                }
            }
            before = ring
        })
    }

    /**
     * Wall from x = -width / 2 to width / 2 with arched openings { x, width, height, round }:
     * Moroccan arches come to a point, round ones do not
     */
    wall(x, y, z, width, height, depth, openings, color, stuff = 'plaster', { ry = 0 } = {})
    {
        this.start(color, stuff, matrix(x, y, z, ry))
        const w = width / 2
        const d = depth / 2
        const columns = [] // [ x0, x1, y0, y1 ]: the wall starts above y
        let from = - w

        for(const opening of [ ...openings ].sort((a, b) => a.x - b.x))
        {
            const half = opening.width / 2
            const steps = opening.steps ?? 10
            columns.push([ from, opening.x - half, 0, 0 ])
            for(let i = 0; i < steps; i++)
            {
                const [ a, b ] = [ i / steps * 2 - 1, (i + 1) / steps * 2 - 1 ]
                columns.push([ opening.x + a * half, opening.x + b * half, archHeight(opening, a), archHeight(opening, b) ])
            }
            from = opening.x + half
        }
        columns.push([ from, w, 0, 0 ])

        const [ hu, hv ] = [ w, height / 2 ]
        for(const [ x0, x1, y0, y1 ] of columns)
        {
            if(x1 - x0 < 1e-4)
                continue

            this.quad([ x0, y0, d ], [ x1, y1, d ], [ x1, height, d ], [ x0, height, d ], [ [ x0, y0 - hv ], [ x1, y1 - hv ], [ x1, hv ], [ x0, hv ] ], hu, hv)
            this.quad([ x1, y1, - d ], [ x0, y0, - d ], [ x0, height, - d ], [ x1, height, - d ], [ [ - x1, y1 - hv ], [ - x0, y0 - hv ], [ - x0, hv ], [ - x1, hv ] ], hu, hv)
            if(y0 > 0 || y1 > 0)
                this.quad([ x0, y0, - d ], [ x1, y1, - d ], [ x1, y1, d ], [ x0, y0, d ], [ [ x0, - d ], [ x1, - d ], [ x1, d ], [ x0, d ] ])
        }

        for(const opening of openings)
        {
            const [ left, right ] = [ opening.x - opening.width / 2, opening.x + opening.width / 2 ]
            const spring = archHeight(opening, 1)
            this.quad([ left, 0, d ], [ left, 0, - d ], [ left, spring, - d ], [ left, spring, d ])
            this.quad([ right, 0, - d ], [ right, 0, d ], [ right, spring, d ], [ right, spring, - d ])
        }

        this.quad([ - w, height, d ], [ w, height, d ], [ w, height, - d ], [ - w, height, - d ])
        this.quad([ w, 0, d ], [ w, 0, - d ], [ w, height, - d ], [ w, height, d ])
        this.quad([ - w, 0, - d ], [ - w, 0, d ], [ - w, height, d ], [ - w, height, - d ])
    }

    /** Band that follows an arch, in front of a wall */
    archTrim(x, y, z, opening, band, depth, color, stuff = 'stone', { ry = 0 } = {})
    {
        this.start(color, stuff, matrix(x, y, z, ry))
        const steps = 14
        const half = opening.width / 2
        const inner = []
        for(let i = 0; i <= steps; i++)
        {
            const a = i / steps * 2 - 1
            inner.push([ opening.x + a * half, archHeight(opening, a) ])
        }
        inner.unshift([ opening.x - half, 0 ])
        inner.push([ opening.x + half, 0 ])
        const outer = inner.map(([ px, py ], i) => i === 0 || i === inner.length - 1 ?
            [ px + Math.sign(px - opening.x) * band, 0 ] :
            [ opening.x + (px - opening.x) * (1 + band / half), py + band * (1 - Math.abs(px - opening.x) / half * 0.6) ])

        for(let i = 0; i < inner.length - 1; i++)
        {
            const [ a, b, c, e ] = [ inner[i], inner[i + 1], outer[i + 1], outer[i] ]
            this.quad([ a[0], a[1], depth ], [ b[0], b[1], depth ], [ c[0], c[1], depth ], [ e[0], e[1], depth ])
            this.quad([ e[0], e[1], depth ], [ c[0], c[1], depth ], [ c[0], c[1], 0 ], [ e[0], e[1], 0 ])
            this.quad([ b[0], b[1], depth ], [ a[0], a[1], depth ], [ a[0], a[1], 0 ], [ b[0], b[1], 0 ])
        }
    }

    /** Filled arch: a door or a window */
    archPane(x, y, z, opening, color, stuff = 'pane', { ry = 0 } = {})
    {
        this.start(color, stuff, matrix(x, y, z, ry))
        const steps = 10
        const half = opening.width / 2
        const hv = opening.height / 2
        for(let i = 0; i < steps; i++)
        {
            const [ a, b ] = [ i / steps * 2 - 1, (i + 1) / steps * 2 - 1 ]
            const [ x0, x1 ] = [ a * half, b * half ]
            const [ y0, y1 ] = [ archHeight(opening, a), archHeight(opening, b) ]
            this.quad([ x0 + opening.x, 0, 0 ], [ x1 + opening.x, 0, 0 ], [ x1 + opening.x, y1, 0 ], [ x0 + opening.x, y0, 0 ],
                [ [ x0, - hv ], [ x1, - hv ], [ x1, y1 - hv ], [ x0, y0 - hv ] ], half, hv)
        }
    }

    /** Cloth between four corners that hangs through in the middle, seen from both sides */
    cloth(a, b, c, d, sag, color, steps = 5)
    {
        this.start(color, 'cloth')
        const place = (s, t) =>
        {
            const point = [ 0, 1, 2 ].map(k => (a[k] * (1 - s) + b[k] * s) * (1 - t) + (d[k] * (1 - s) + c[k] * s) * t)
            point[1] -= sag * 4 * Math.max(s * (1 - s), t * (1 - t)) * 0.5 + sag * 8 * s * (1 - s) * t * (1 - t)
            return point
        }
        const wide = Math.hypot(b[0] - a[0], b[2] - a[2])
        const long = Math.hypot(d[0] - a[0], d[2] - a[2])
        for(let i = 0; i < steps; i++)
        {
            for(let j = 0; j < steps; j++)
            {
                const corners = [ [ i, j ], [ i + 1, j ], [ i + 1, j + 1 ], [ i, j + 1 ] ].map(([ s, t ]) => [ s / steps, t / steps ])
                const points = corners.map(([ s, t ]) => place(s, t))
                const uvs = corners.map(([ s, t ]) => [ (s - 0.5) * wide, (t - 0.5) * long ])
                this.quad(...points, uvs, wide / 2, long / 2)
                this.quad(...points.slice().reverse(), uvs.slice().reverse(), wide / 2, long / 2)
            }
        }
    }

    /** Boulder or block of cliff: a ball cut flat by planes. `steep`: upright sides and a flat top */
    rock(x, y, z, sx, sy, sz, color, { ry = 0, steep = false, detail = 2, stuff = 'rock' } = {})
    {
        const { random } = this
        const cuts = []
        for(let i = 0; i < (steep ? 7 : 11); i++)
        {
            const angle = (i + random() * 0.7) / 7 * Math.PI * 2
            cuts.push(steep ?
                { n: unit([ Math.cos(angle), random() * 0.4, Math.sin(angle) ]), d: 0.5 + random() * 0.22 } :
                { n: unit([ random() * 2 - 1, random() * 1.3, random() * 2 - 1 ]), d: 0.6 + random() * 0.3 })
        }
        if(steep)
            cuts.push({ n: unit([ (random() - 0.5) * 0.35, 1, (random() - 0.5) * 0.35 ]), d: 0.46 + random() * 0.1 })

        const { points, faces } = ball(detail)
        const moved = points.map((point) =>
        {
            const p = [ ...point ]
            if(p[1] < 0)
            {
                // Stands in the ground instead of balancing on a tip: never narrower than further up
                const wide = Math.hypot(p[0], p[2])
                const out = Math.min((1 - p[1] * 0.2) / Math.max(wide, 0.001), 3 - wide * 1.6)
                p[0] *= out
                p[2] *= out
                p[1] *= 1.5
            }
            for(const { n, d } of cuts)
            {
                const over = dot(p, n) - d
                if(over > 0)
                    for(let k = 0; k < 3; k++)
                        p[k] -= n[k] * over * 0.94
            }
            return [ p[0] * sx, p[1] * sy, p[2] * sz ]
        })

        this.start(color, stuff, matrix(x, y, z, ry))
        for(const face of faces)
        {
            const [ a, b, c ] = face.map(i => moved[i])
            const n = unit(cross([ b[0] - a[0], b[1] - a[1], b[2] - a[2] ], [ c[0] - a[0], c[1] - a[1], c[2] - a[2] ]))
            const first = this.corner(...a, ...n, a[0] + a[2], a[1])
            this.corner(...b, ...n, b[0] + b[2], b[1])
            this.corner(...c, ...n, c[0] + c[2], c[1])
            this.triangle(first, first + 1, first + 2)
        }
    }

    /** Something to bump into: box that stands on y */
    block(x, y, z, width, height, depth, ry = 0, category = 'object')
    {
        const m = multiply(this.current, matrix(x, y + height / 2, z, ry))
        this.colliders.push({ shape: 'cuboid', size: [ width / 2, height / 2, depth / 2 ], x: m[9], y: m[10], z: m[11], ry: Math.atan2(m[6], m[8]), category })
    }

    /** Something round to bump into */
    post(x, y, z, radius, height)
    {
        const [ wx, wy, wz ] = this.toWorld(x, y + height / 2, z)
        this.colliders.push({ shape: 'cylinder', size: [ height / 2, radius ], x: wx, y: wy, z: wz, ry: 0 })
    }

    /** Pool of light on everything around a lamp */
    lamp(x, y, z, reach = 7, color = '#ffb066', power = 1)
    {
        const [ wx, wy, wz ] = this.toWorld(x, y, z)
        this.lamps.push({ x: wx, y: wy, z: wz, reach, color, power })
    }

    /** Cone of light in the evening haze under a lamp */
    beam(x, y, z, radius, height)
    {
        this.beams.push(...this.toWorld(x, y, z), radius, height)
    }

    /**
     * Slab to drive on, a bridge for example. `pairs`: its left and right corner again and again, as [ x, y, z ]
     * in the world. Only wheels feel its thin top. Cars have solid pieces a bit lower, or low ones catch on it
     */
    deck(pairs, gap = 0.15, thickness = 0.45)
    {
        const indices = pairs.slice(1).flatMap((pair, i) => [ i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2 ])
        this.colliders.push({ shape: 'trimesh', parameters: [ new Float32Array(pairs.flat(2)), new Uint32Array(indices) ], category: 'deck' })

        for(let i = 1; i < pairs.length; i++)
        {
            const corners = [ ...pairs[i - 1], ...pairs[i] ]
                .flatMap(([ x, y, z ]) => [ x, y - gap, z, x, y - gap - thickness, z ])
            this.colliders.push({ shape: 'hull', parameters: [ new Float32Array(corners) ], category: 'floor' })
        }
    }

    /** Ground that goes up along z, a ramp for example. `heights`: from its near to its far end */
    slope(x, y, z, width, length, heights)
    {
        const m = multiply(this.current, matrix(x, y, z))
        const size = { x: width, y: 1, z: length }
        this.colliders.push({
            shape: 'heightfield', parameters: [ heights.length - 1, 1, new Float32Array([ ...heights, ...heights ]), size ],
            x: m[9], y: m[10], z: m[11], ry: Math.atan2(m[6], m[8]), category: 'floor',
        })
    }

    /** Something that grows here: palm, tree, pine, bush, cactus or flower */
    plant(name, x, y, z, scale = 1)
    {
        this.plants[name].push(...this.toWorld(x, y, z), scale, this.random() * Math.PI * 2)
    }

    /** Arrays ready to become meshes */
    done()
    {
        return [ ...this.cells.values() ].map(cell => ({
            position: cell.position.done(), normal: cell.normal.done(), tint: cell.tint.done(), stuff: cell.stuff.done(), skin: cell.skin.done(), index: cell.index.done(),
        }))
    }
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [ a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0] ]
const unit = (a) =>
{
    const size = Math.hypot(a[0], a[1], a[2]) || 1
    return [ a[0] / size, a[1] / size, a[2] / size ]
}

/** Where a surface faces at u, v */
function facing(place, u, v, e = 1e-3)
{
    const [ u0, u1, v0, v1 ] = [ place(u - e, v), place(u + e, v), place(u, v - e), place(u, v + e) ]
    return unit(cross([ 0, 1, 2 ].map(k => u1[k] - u0[k]), [ 0, 1, 2 ].map(k => v1[k] - v0[k])))
}

/** Points of a circle, counter clockwise from above */
export const circle = (radius, sides = 12, turn = 0) => Array.from({ length: sides }, (_, i) =>
{
    const angle = - i / sides * Math.PI * 2 + turn
    return [ Math.cos(angle) * radius, Math.sin(angle) * radius ]
})

/** Points of any closed curve radius(angle), counter clockwise from above */
export const outline = (radius, sides = 24, turn = 0) => Array.from({ length: sides }, (_, i) =>
{
    const angle = - i / sides * Math.PI * 2
    const [ x, z ] = radius(angle)
    return [ x * Math.cos(turn) - z * Math.sin(turn), x * Math.sin(turn) + z * Math.cos(turn) ]
})

/** How high an opening is at a place across it, -1 to 1 */
export function archHeight({ width, height, round = false }, across)
{
    const half = width / 2
    if(round === 'flat')
        return height

    if(round)
        return height - half + Math.sqrt(Math.max(0, 1 - across * across)) * half

    // Two circles that meet in a point
    const radius = half * 1.3
    const rise = Math.sqrt(radius * radius - (radius - half) ** 2)
    const inside = radius * radius - (Math.abs(across) * half + radius - half) ** 2
    return height - rise + Math.sqrt(Math.max(0, inside))
}

/** Ball of equal triangles */
const balls = []
function ball(detail)
{
    if(balls[detail])
        return balls[detail]

    const t = (1 + Math.sqrt(5)) / 2
    const points = [ [ - 1, t, 0 ], [ 1, t, 0 ], [ - 1, - t, 0 ], [ 1, - t, 0 ], [ 0, - 1, t ], [ 0, 1, t ], [ 0, - 1, - t ], [ 0, 1, - t ], [ t, 0, - 1 ], [ t, 0, 1 ], [ - t, 0, - 1 ], [ - t, 0, 1 ] ].map(unit)
    let faces = [
        [ 0, 11, 5 ], [ 0, 5, 1 ], [ 0, 1, 7 ], [ 0, 7, 10 ], [ 0, 10, 11 ], [ 1, 5, 9 ], [ 5, 11, 4 ], [ 11, 10, 2 ], [ 10, 7, 6 ], [ 7, 1, 8 ],
        [ 3, 9, 4 ], [ 3, 4, 2 ], [ 3, 2, 6 ], [ 3, 6, 8 ], [ 3, 8, 9 ], [ 4, 9, 5 ], [ 2, 4, 11 ], [ 6, 2, 10 ], [ 8, 6, 7 ], [ 9, 8, 1 ],
    ]

    for(let i = 0; i < detail; i++)
    {
        const middles = new Map()
        const middle = (a, b) =>
        {
            const key = Math.min(a, b) * 1e5 + Math.max(a, b)
            if(!middles.has(key))
            {
                points.push(unit([ 0, 1, 2 ].map(k => points[a][k] + points[b][k])))
                middles.set(key, points.length - 1)
            }
            return middles.get(key)
        }
        faces = faces.flatMap(([ a, b, c ]) =>
        {
            const [ ab, bc, ca ] = [ middle(a, b), middle(b, c), middle(c, a) ]
            return [ [ a, ab, ca ], [ b, bc, ab ], [ c, ca, bc ], [ ab, bc, ca ] ]
        })
    }

    return balls[detail] = { points, faces }
}
