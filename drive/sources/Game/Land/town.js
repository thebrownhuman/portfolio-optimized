import { heightAt } from './build.js'
import { Kit } from './kit.js'
import { HALF, PADS, RESPAWNS, roads, SIZE } from './layout.js'
import { buildBridges } from './sites/bridges.js'
import { buildDowntown } from './sites/downtown.js'
import { buildGarage } from './sites/garage.js'
import { buildLamps } from './sites/lamps.js'
import { buildMedina } from './sites/medina.js'
import { buildPlaces } from './sites/places.js'
import { buildProving } from './sites/proving.js'
import { buildRace } from './sites/race.js'
import { buildSeaside } from './sites/seaside.js'
import { buildStunts } from './sites/stunts.js'
import { buildWild } from './sites/wild.js'

export const GLOW_RESOLUTION = SIZE * 2

const ROOM = 10
const DRY = - 0.12 // Lower ground gets wet

/** Everything that stands on the land. `heights`: the ground, `bridges`: where a road crosses the river */
export function buildTown({ heights, bridges })
{
    const kit = new Kit(7)
    const site = new Site(kit, heights, bridges)

    buildBridges(site)
    buildPlaces(site)
    buildGarage(site)
    buildDowntown(site)
    buildSeaside(site)
    kit.apart(11, () => buildProving(site))
    buildMedina(site)
    kit.apart(13, () => buildRace(site))
    buildStunts(site)
    buildLamps(site)
    buildWild(site)
    growStems(kit)

    return {
        chunks: kit.done(),
        colliders: kit.colliders,
        glow: buildGlow(kit.lamps),
        beams: new Float32Array(kit.beams),
        plants: Object.fromEntries(Object.entries(kit.plants).map(([ name, places ]) => [ name, new Float32Array(places) ])),
    }
}

/** Trunks of the palms, each with a bend of its own, trunks of the pines and whole cacti */
function growStems(kit)
{
    const { palm, pine, cactus } = kit.plants
    for(let i = 0; i < palm.length; i += 5)
    {
        const [ x, y, z, scale, turn ] = palm.slice(i, i + 5)
        const tall = kit.between(3.6, 5.2) * scale
        const lean = kit.between(0.1, 0.75) * scale
        const steps = 5
        const points = Array.from({ length: steps + 1 }, (_, step) =>
        {
            const t = step / steps
            return [ x + Math.cos(turn) * lean * t * t, y - 0.3 + t * (tall + 0.3), z + Math.sin(turn) * lean * t * t ]
        })
        kit.tube(points, points.map((_, step) => (step ? 0.15 - step * 0.012 : 0.25) * scale), '#8a6a4a', 'thatch', 7)
        palm.splice(i, 3, ...points[steps]) // The crown sits on top
    }

    for(let i = 0; i < pine.length; i += 5)
    {
        const [ x, y, z, scale ] = pine.slice(i, i + 5)
        kit.cylinder(x, y - 0.4, z, 0.03 * scale, 0.2 * scale, 5.4 * scale, '#4d3828', 'wood', { sides: 7, cap: false })
    }

    for(let i = 0; i < cactus.length; i += 5)
    {
        const [ x, y, z, scale, turn ] = cactus.slice(i, i + 5)
        kit.at(x, y - 0.15, z, turn, () =>
        {
            const grow = (points, radius) => kit.tube(points.map(point => point.map(value => value * scale)), [ ...points.slice(2).map(() => radius * scale), radius * 0.8 * scale, 0.02 ], '#4f6b35', 'thatch', 9)
            grow([ [ 0, 0, 0 ], [ 0, 1, 0 ], [ 0, 2.1, 0 ], [ 0.02, 2.5, 0 ], [ 0.02, 2.62, 0 ] ], 0.24)
            grow([ [ 0.1, 1, 0 ], [ 0.5, 1.02, 0 ], [ 0.68, 1.2, 0 ], [ 0.7, 1.8, 0 ], [ 0.7, 1.9, 0 ] ], 0.15)
            if(kit.random() < 0.7)
                grow([ [ - 0.1, 0.7, 0 ], [ - 0.45, 0.72, 0.05 ], [ - 0.6, 0.9, 0.05 ], [ - 0.62, 1.35, 0.05 ], [ - 0.62, 1.44, 0.05 ] ], 0.13)
        })
    }
}

/** Keeps track of what is free */
export class Site
{
    constructor(kit, heights, bridges)
    {
        this.kit = kit
        this.heights = heights
        this.bridges = bridges
        this.taken = new Map() // Rectangles, by squares of eight meters
        this.gaps = buildGaps()
        this.height = (x, z) => heightAt(heights, x, z)
    }

    /** Metres to the next road or special place, below 0 when on it */
    gap(x, z)
    {
        const count = SIZE + 1
        const gridX = Math.min(Math.max(x + HALF, 0), SIZE - 1e-3)
        const gridZ = Math.min(Math.max(z + HALF, 0), SIZE - 1e-3)
        const [ i, j ] = [ Math.floor(gridX), Math.floor(gridZ) ]
        const [ a, b ] = [ gridX - i, gridZ - j ]
        const at = j * count + i

        return (this.gaps[at] * (1 - a) + this.gaps[at + 1] * a) * (1 - b) + (this.gaps[at + count] * (1 - a) + this.gaps[at + count + 1] * a) * b
    }

    keysAround(x, z, reach)
    {
        const keys = []
        for(let i = Math.floor((x - reach) / 8); i <= Math.floor((x + reach) / 8); i++)
            for(let j = Math.floor((z - reach) / 8); j <= Math.floor((z + reach) / 8); j++)
                keys.push(i * 1000 + j)
        return keys
    }

    take(x, z, ry, width, depth)
    {
        const rect = getRect(x, z, ry, width, depth)
        for(const key of this.keysAround(x, z, Math.hypot(width, depth) / 2))
        {
            if(!this.taken.has(key))
                this.taken.set(key, [])
            this.taken.get(key).push(rect)
        }
    }

    /** Does nothing stand here yet? */
    clear(x, z, width, depth = width, ry = 0)
    {
        const rect = getRect(x, z, ry, width, depth)
        return this.keysAround(x, z, Math.hypot(width, depth) / 2).every(key => !this.taken.get(key)?.some(other => overlap(rect, other)))
    }

    /** Is there room on dry land, `margin` metres off everything else? */
    fits(x, z, ry, width, depth, margin = 0.3)
    {
        const [ c, s ] = [ Math.cos(ry), Math.sin(ry) ]
        const [ columns, rows ] = [ width, depth ].map(size => Math.max(2, Math.ceil(size / 1.5) + 1))
        for(let i = 0; i < columns; i++)
        {
            for(let j = 0; j < rows; j++)
            {
                const [ a, b ] = [ (i / (columns - 1) - 0.5) * width, (j / (rows - 1) - 0.5) * depth ]
                const [ px, pz ] = [ x + c * a + s * b, z - s * a + c * b ]
                if(this.gap(px, pz) < margin || this.height(px, pz) < DRY)
                    return false
            }
        }

        return this.clear(x, z, width, depth, ry)
    }
}

/** Metres to the edge of the nearest road or special place, up to ROOM */
function buildGaps()
{
    const count = SIZE + 1
    const gaps = new Float32Array(count * count).fill(ROOM)
    const add = (x, z, radius) =>
    {
        const reach = radius + ROOM
        for(let j = Math.max(Math.ceil(z - reach + HALF), 0); j <= Math.min(Math.floor(z + reach + HALF), SIZE); j++)
            for(let i = Math.max(Math.ceil(x - reach + HALF), 0); i <= Math.min(Math.floor(x + reach + HALF), SIZE); i++)
                gaps[j * count + i] = Math.min(gaps[j * count + i], Math.sqrt((i - HALF - x) ** 2 + (j - HALF - z) ** 2) - radius)
    }

    for(const { samples, half } of roads)
        for(const [ x, z ] of samples)
            add(x, z, half)
    for(const { x, z, radius } of Object.values(PADS))
        add(x, z, radius)
    for(const { x, z } of Object.values(RESPAWNS)) // Nobody wants to start in a bush
        add(x, z, 2.5)

    return gaps
}

/** Light that lamps throw on everything around them, seen from above. As roots of its half */
function buildGlow(lamps)
{
    const glow = new Uint8Array(GLOW_RESOLUTION * GLOW_RESOLUTION * 4)
    const light = new Float32Array(GLOW_RESOLUTION * GLOW_RESOLUTION * 3)
    const step = SIZE / GLOW_RESOLUTION

    for(const { x, z, reach, color, power } of lamps)
    {
        const rgb = [ 1, 3, 5 ].map(i => (parseInt(color.slice(i, i + 2), 16) / 255) ** 2.2 * power)
        const from = (value) => Math.max(Math.ceil((value - reach + HALF) / step - 0.5), 0)
        const to = (value) => Math.min(Math.floor((value + reach + HALF) / step - 0.5), GLOW_RESOLUTION - 1)
        for(let j = from(z); j <= to(z); j++)
        {
            for(let i = from(x); i <= to(x); i++)
            {
                const squared = (((i + 0.5) * step - HALF - x) ** 2 + ((j + 0.5) * step - HALF - z) ** 2) / reach ** 2
                if(squared >= 1)
                    continue

                const share = (1 - squared) ** 2 / (1 + 9 * squared)
                for(let k = 0; k < 3; k++)
                    light[(j * GLOW_RESOLUTION + i) * 3 + k] += rgb[k] * share
            }
        }
    }

    // Roots, so dim light keeps its steps
    for(let i = 0; i < light.length / 3; i++)
    {
        for(let k = 0; k < 3; k++)
            glow[i * 4 + k] = Math.min(255, Math.round(Math.sqrt(light[i * 3 + k] / 2) * 255))
        glow[i * 4 + 3] = 255
    }

    return glow
}

function getRect(x, z, ry, width, depth)
{
    return { x, z, c: Math.cos(ry), s: Math.sin(ry), w: width / 2, d: depth / 2 }
}

/** Two turned rectangles overlap unless a line fits between them */
function overlap(a, b)
{
    const [ dx, dz ] = [ b.x - a.x, b.z - a.z ]
    for(const { c, s } of [ a, b ])
    {
        for(const [ nx, nz ] of [ [ c, - s ], [ s, c ] ])
        {
            const reach = ({ c, s, w, d }) => Math.abs(c * nx - s * nz) * w + Math.abs(s * nx + c * nz) * d
            if(Math.abs(dx * nx + dz * nz) > reach(a) + reach(b))
                return false
        }
    }

    return true
}
