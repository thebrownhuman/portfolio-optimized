import { clamp, fbm, mix, noise, ridges, smoothstep, toSegment } from './curves.js'
import { coast, DUNES, FALL, HALF, HILL, KINDS, MEDINA, MOUNTAIN, PADS, PALM, roads, SECOND_MOUNTAIN, SIZE, WATER_DEPTH } from './layout.js'
import { RAMPS } from './stunts.js'

export const HEIGHT_CELLS = SIZE // Cells of the physical and visual ground, one each meter
export const MAP_RESOLUTION = SIZE * 4 // Pixels of the surface maps, four each meter
export const FLOW_RESOLUTION = SIZE
export const ROAD_RANGE = 8 // Meters the road distances reach in the map

const FINE_CELLS = SIZE * 2 // Heights are worked out twice as fine as the ground
const FINE_COUNT = FINE_CELLS + 1
const FINE_STEP = SIZE / FINE_CELLS
const FAR = 1e3

const real = new Float32Array(1)
const bits = new Uint32Array(real.buffer)

/** A number the way graphics cards keep it in 16 bits */
export function toHalf(value)
{
    real[0] = value
    const sign = (bits[0] >>> 16) & 0x8000
    const power = ((bits[0] >>> 23) & 255) - 112

    // Too small to matter: zero
    return power <= 0 ? sign : sign | (((power << 10) | ((bits[0] >>> 13) & 0x3ff)) + ((bits[0] >>> 12) & 1))
}

const LOOSE_ROAD = toHalf(0.16) // Kinds above this one are hard, the same limit as in ground.js

/** The heights in the order the physics engine wants them: column after column */
export function heightsForPhysics(heights)
{
    const count = HEIGHT_CELLS + 1
    const turned = new Float32Array(count * count)

    for(let x = 0; x < count; x++)
    {
        for(let z = 0; z < count; z++)
            turned[z + x * count] = heights[z * count + x]
    }

    return turned
}

/**
 * Calls back once for every node of a grid closer than `range` to the curve, with the segment closest to it, if wanted
 * only between two rows. Millions of distances, so the loop inside has no calls and makes no objects
 */
function eachNearest(samples, closed, range, count, step, callback, from = 0, to = count)
{
    const rangeSquared = range * range
    const segments = closed ? samples.length : samples.length - 1
    const low = (value) => Math.ceil((value - range + HALF) / step)
    const high = (value) => Math.floor((value + range + HALF) / step)

    // The part of the grid around the whole curve
    let [ lowX, highX, lowZ, highZ ] = [ Infinity, - Infinity, Infinity, - Infinity ]
    for(const [ x, z ] of samples)
    {
        lowX = Math.min(lowX, x)
        highX = Math.max(highX, x)
        lowZ = Math.min(lowZ, z)
        highZ = Math.max(highZ, z)
    }
    const [ left, right ] = [ Math.max(0, low(lowX)), Math.min(count - 1, high(highX)) ]
    const [ top, bottom ] = [ Math.max(from, low(lowZ)), Math.min(to - 1, high(highZ)) ]
    const width = right - left + 1
    if(width <= 0 || bottom < top)
        return

    const best = new Float64Array(width * (bottom - top + 1)).fill(Infinity)
    const nearest = new Int32Array(best.length)
    const ratios = new Float64Array(best.length)

    for(let i = 0; i < segments; i++)
    {
        const a = samples[i]
        const b = samples[(i + 1) % samples.length]
        const [ aX, aZ ] = [ a[0], a[1] ]
        const abX = b[0] - aX
        const abZ = b[1] - aZ
        const lengthSquared = abX * abX + abZ * abZ
        const minX = Math.max(left, low(Math.min(aX, b[0])))
        const maxX = Math.min(right, high(Math.max(aX, b[0])))
        const minZ = Math.max(top, low(Math.min(aZ, b[1])))
        const maxZ = Math.min(bottom, high(Math.max(aZ, b[1])))

        for(let iZ = minZ; iZ <= maxZ; iZ++)
        {
            const z = iZ * step - HALF - aZ
            const row = (iZ - top) * width - left

            for(let iX = minX; iX <= maxX; iX++)
            {
                const x = iX * step - HALF - aX
                let ratio = lengthSquared === 0 ? 0 : (x * abX + z * abZ) / lengthSquared
                ratio = ratio < 0 ? 0 : ratio > 1 ? 1 : ratio
                const deltaX = x - abX * ratio
                const deltaZ = z - abZ * ratio
                const squared = deltaX * deltaX + deltaZ * deltaZ

                if(squared < best[row + iX])
                {
                    best[row + iX] = squared
                    nearest[row + iX] = i
                    ratios[row + iX] = ratio
                }
            }
        }
    }

    for(let iZ = top; iZ <= bottom; iZ++)
    {
        for(let iX = left; iX <= right; iX++)
        {
            const at = (iZ - top) * width + iX - left
            if(best[at] <= rangeSquared)
                callback(iZ * count + iX, Math.sqrt(best[at]), nearest[at], ratios[at])
        }
    }
}

/** Calls back for every node of a grid closer than `range` to a segment of the curve, so several times for most of them */
function eachNear(samples, closed, range, count, step, callback)
{
    const out = { squared: 0, ratio: 0 }
    const rangeSquared = range * range
    const segments = closed ? samples.length : samples.length - 1

    for(let i = 0; i < segments; i++)
    {
        const a = samples[i]
        const b = samples[(i + 1) % samples.length]
        const minX = Math.max(0, Math.ceil((Math.min(a[0], b[0]) - range + HALF) / step))
        const maxX = Math.min(count - 1, Math.floor((Math.max(a[0], b[0]) + range + HALF) / step))
        const minZ = Math.max(0, Math.ceil((Math.min(a[1], b[1]) - range + HALF) / step))
        const maxZ = Math.min(count - 1, Math.floor((Math.max(a[1], b[1]) + range + HALF) / step))

        for(let iZ = minZ; iZ <= maxZ; iZ++)
        {
            for(let iX = minX; iX <= maxX; iX++)
            {
                toSegment(iX * step - HALF, iZ * step - HALF, a, b, out)

                if(out.squared <= rangeSquared)
                    callback(iZ * count + iX, Math.sqrt(out.squared), i, out.ratio)
            }
        }
    }
}

/** Signed distance to a closed outline, positive inside, only right up to `range` */
function outlineField(samples, range)
{
    const field = new Float32Array(FINE_COUNT * FINE_COUNT).fill(FAR)

    eachNearest(samples, true, range, FINE_COUNT, FINE_STEP, (index, distance) => { field[index] = distance })

    for(let iZ = 0; iZ < FINE_COUNT; iZ++)
    {
        const z = iZ * FINE_STEP - HALF + 1e-4
        const crossings = []

        for(let i = 0, j = samples.length - 1; i < samples.length; j = i++)
        {
            const a = samples[i]
            const b = samples[j]
            if((a[1] > z) !== (b[1] > z))
                crossings.push((b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0])
        }

        crossings.sort((a, b) => a - b)

        let passed = 0
        for(let iX = 0; iX < FINE_COUNT; iX++)
        {
            const x = iX * FINE_STEP - HALF
            while(passed < crossings.length && crossings[passed] <= x)
                passed++

            if(passed % 2 === 0)
                field[iZ * FINE_COUNT + iX] *= -1
        }
    }

    return field
}

/** Everything about water: land is positive, sea, river and lake are negative */
function buildShores()
{
    const land = outlineField(coast.mainland, 20)

    // Small bays and tongues of sand
    for(let i = 0; i < land.length; i++)
    {
        const x = (i % FINE_COUNT) * FINE_STEP - HALF
        const z = Math.floor(i / FINE_COUNT) * FINE_STEP - HALF
        if(Math.abs(land[i]) < 12)
            land[i] += (fbm(x * 0.07 + 3, z * 0.07 + 60, 3) - 0.5) * 8
    }

    const add = (samples, half) => eachNearest(samples, false, half + 12, FINE_COUNT, FINE_STEP, (index, distance) =>
    {
        land[index] = Math.max(land[index], half - distance)
    })

    add(coast.trunk, PALM.trunkHalf)
    add(coast.crescent, PALM.crescentHalf)

    for(const frond of coast.fronds)
    {
        const tip = frond[frond.length - 1]
        add(frond, PALM.frondHalf)
        add([ tip, [ tip[0], tip[1] + 0.01 ] ], PALM.tipRadius)
    }

    const river = new Float32Array(FINE_COUNT * FINE_COUNT).fill(FAR)
    eachNear(coast.river, false, 26, FINE_COUNT, FINE_STEP, (index, distance, i, ratio) =>
    {
        const half = mix(coast.river[i][2], coast.river[i + 1][2], ratio)
        river[index] = Math.min(river[index], distance - half)
    })

    const lake = outlineField(coast.lake, 20)
    for(let i = 0; i < lake.length; i++)
        lake[i] *= -1

    return { land, river, lake }
}

/** Shape of the land before roads and water cut into it */
function naturalHeight(x, z, land)
{
    const inland = smoothstep(2, 18, land)
    if(inland === 0)
        return 0

    // Gentle bumps everywhere, calm in the towns
    const calm = Math.min(
        smoothstep(MEDINA.radius, MEDINA.radius + 14, span(x - MEDINA.x, z - MEDINA.z)),
        smoothstep(34, 48, span(x - 18, z - 14))
    )
    let height = calm === 0 ? 0 : Math.max(0, fbm(x * 0.045, z * 0.045, 3) - 0.38) * 2.2 * calm

    // Dunes: long waves, steep on the side away from the wind
    for(const dune of DUNES)
    {
        const amount = smoothstep(dune.radius, dune.radius * 0.35, span(x - dune.x, z - dune.z))
        if(amount > 0)
        {
            const phase = (x * 0.82 + z * 0.4) * 0.3 + fbm(x * 0.035 + 7, z * 0.035, 2) * 9
            const wave = 0.5 + 0.5 * Math.sin(phase + 0.45 * Math.sin(phase))
            height += wave * amount * dune.height * (0.45 + 0.55 * noise(x * 0.05 + 3, z * 0.05 + 8))
        }
    }

    // A round hill for the race track
    height += HILL.height * smoothstep(HILL.radius, 0, span(x - HILL.x, z - HILL.z))

    // Mountains
    for(const mountain of [ MOUNTAIN, SECOND_MOUNTAIN ])
    {
        if(span(x - mountain.x, z - mountain.z) > mountain.radius * 1.2)
            continue

        const wobble = 0.82 + 0.36 * fbm(x * 0.06 + 40, z * 0.06, 3)
        const ratio = span(x - mountain.x, z - mountain.z) / (mountain.radius * wobble)
        if(ratio < 1)
        {
            const foot = Math.pow(1 - ratio, 1.15)
            height += mountain.height * foot * (0.62 + 0.62 * ridges(x * 0.055 + 11, z * 0.055 + 3, 4)) * smoothstep(1, 0.85, ratio)
        }
    }

    return height * inland
}

/** Many times faster than Math.hypot, which looks after numbers we never have */
const span = (x, z) => Math.sqrt(x * x + z * z)

const surroundings = (field, x, z) =>
{
    const iX = clamp(Math.round((x + HALF) / FINE_STEP), 0, FINE_CELLS)
    const iZ = clamp(Math.round((z + HALF) / FINE_STEP), 0, FINE_CELLS)
    return field[iZ * FINE_COUNT + iX]
}

/** Heights along the road: given ones, or the land with the bumps taken out */
function roadProfile(road, natural)
{
    if(road.hasHeights)
        return road.samples.map(sample => sample[2])

    let profile = road.samples.map(([ x, z ]) => surroundings(natural, x, z))
    const count = profile.length
    const reach = 9

    for(let pass = 0; pass < 2; pass++)
    {
        profile = profile.map((_, index) =>
        {
            let sum = 0
            for(let i = -reach; i <= reach; i++)
            {
                const at = road.closed ? (index + i + count) % count : clamp(index + i, 0, count - 1)
                sum += profile[at]
            }
            return sum / (reach * 2 + 1)
        })
    }

    return profile
}

/** Flattens the land under the roads and the places */
function carveRoads(heights, natural)
{
    const sum = new Float32Array(heights.length)
    const weights = new Float32Array(heights.length)
    const edges = new Float32Array(heights.length).fill(FAR)
    const reach = 7

    for(const road of roads)
    {
        const profile = roadProfile(road, natural)

        eachNear(road.samples, road.closed, road.half + reach, FINE_COUNT, FINE_STEP, (index, distance, i, ratio) =>
        {
            const height = mix(profile[i], profile[(i + 1) % profile.length], ratio)
            const weight = Math.exp(- distance * distance / 11)
            sum[index] += height * weight
            weights[index] += weight
            edges[index] = Math.min(edges[index], distance - road.half)
        })
    }

    for(const pad of Object.values(PADS))
    {
        for(let iZ = 0; iZ < FINE_COUNT; iZ++)
        {
            const z = iZ * FINE_STEP - HALF
            if(Math.abs(z - pad.z) > pad.radius + reach)
                continue

            for(let iX = 0; iX < FINE_COUNT; iX++)
            {
                const x = iX * FINE_STEP - HALF
                const outside = span(x - pad.x, z - pad.z) - pad.radius
                if(outside > reach)
                    continue

                const index = iZ * FINE_COUNT + iX
                heights[index] = mix(heights[index], pad.height ?? 0, smoothstep(reach, 0.5, outside))
            }
        }
    }

    for(let i = 0; i < heights.length; i++)
    {
        if(weights[i] > 1e-9)
            heights[i] = mix(heights[i], sum[i] / weights[i], smoothstep(5.5, 0.6, edges[i]))
    }
}

/** Digs sea, river and lake */
function carveWater(heights, shores)
{
    for(let i = 0; i < heights.length; i++)
    {
        const { land, river, lake } = shores
        const sea = smoothstep(1.6, -6, land[i])
        const stream = smoothstep(0.9, -3, Math.min(river[i], lake[i]))

        heights[i] = mix(heights[i], 0, smoothstep(5.5, 0.5, Math.min(river[i], lake[i])))
        heights[i] = mix(heights[i], WATER_DEPTH, Math.max(sea, stream))
    }

    // Shallow place where the dirt track crosses the river
    const track = roads.find(road => road.name === 'wadiTrack')
    eachNearest(track.samples, false, 5, FINE_COUNT, FINE_STEP, (index, distance) =>
    {
        if(shores.river[index] < 3)
            heights[index] = Math.max(heights[index], mix(-0.52, WATER_DEPTH, smoothstep(track.half, 5, distance)))
    })

    // Pool on the mountain
    const [ poolX, poolZ, poolRadius ] = FALL.pool
    for(let iZ = 0; iZ < FINE_COUNT; iZ++)
    {
        const z = iZ * FINE_STEP - HALF
        if(Math.abs(z - poolZ) > 16)
            continue

        for(let iX = 0; iX < FINE_COUNT; iX++)
        {
            const x = iX * FINE_STEP - HALF
            const outside = span(x - poolX, z - poolZ) - poolRadius
            if(outside > 5)
                continue

            const index = iZ * FINE_COUNT + iX
            const bed = FALL.height + 0.5 - smoothstep(0.8, -2, outside) * 1.2
            heights[index] = mix(heights[index], bed, smoothstep(5, 0.8, outside) * smoothstep(1, 5, shores.river[index]))

            // Gap in the rim where the water leaves
            const [ lipX, lipZ ] = FALL.lip
            const reach = span(lipX - poolX, lipZ - poolZ)
            const [ dirX, dirZ ] = [ (lipX - poolX) / reach, (lipZ - poolZ) / reach ]
            const along = (x - poolX) * dirX + (z - poolZ) * dirZ
            const aside = Math.abs((z - poolZ) * dirX - (x - poolX) * dirZ)
            if(along > 0 && along < reach + 0.4)
                heights[index] = Math.min(heights[index], mix(FALL.level - 0.35, 30, smoothstep(1.2, 2.4, aside)))
        }
    }
}

/** Which parts of a road go over the river */
export function findBridges()
{
    const bridges = []
    const river = coast.river
    const out = { squared: 0, ratio: 0 }

    for(const road of roads)
    {
        if(road.kind === 'dirt')
            continue

        let from = -1
        for(let i = 0; i <= road.samples.length; i++)
        {
            let over = false
            if(i < road.samples.length)
            {
                const [ x, z ] = road.samples[i]
                for(let j = 0; j < river.length - 1 && !over; j++)
                {
                    toSegment(x, z, river[j], river[j + 1], out)
                    over = Math.sqrt(out.squared) < river[j][2] + road.half + 0.5
                }
            }

            if(over && from < 0)
                from = i
            if(!over && from >= 0)
            {
                bridges.push({ road: road.name, from, to: i - 1 })
                from = -1
            }
        }
    }

    return bridges
}

function buildHeights(shores)
{
    const heights = new Float32Array(FINE_COUNT * FINE_COUNT)

    for(let iZ = 0; iZ < FINE_COUNT; iZ++)
    {
        for(let iX = 0; iX < FINE_COUNT; iX++)
        {
            const index = iZ * FINE_COUNT + iX
            heights[index] = naturalHeight(iX * FINE_STEP - HALF, iZ * FINE_STEP - HALF, shores.land[index])
        }
    }

    carveRoads(heights, heights.slice())
    carveWater(heights, shores)

    return heights
}

/** Height, slope and hollowness for every node of the ground */
function buildRelief(fine)
{
    const count = HEIGHT_CELLS + 1
    const heights = new Float32Array(count * count)
    const relief = new Uint16Array(count * count * 4)
    const at = (iX, iZ) => fine[clamp(iZ, 0, FINE_CELLS) * FINE_COUNT + clamp(iX, 0, FINE_CELLS)]

    for(let iZ = 0; iZ < count; iZ++)
    {
        for(let iX = 0; iX < count; iX++)
        {
            const index = iZ * count + iX
            const x = iX * 2
            const z = iZ * 2
            const height = at(x, z)
            const around = (at(x - 5, z) + at(x + 5, z) + at(x, z - 5) + at(x, z + 5)) / 4

            heights[index] = height
            relief[index * 4] = toHalf(height)
            relief[index * 4 + 1] = toHalf((at(x - 1, z) - at(x + 1, z)) / (2 * FINE_STEP))
            relief[index * 4 + 2] = toHalf((at(x, z - 1) - at(x, z + 1)) / (2 * FINE_STEP))
            relief[index * 4 + 3] = toHalf(clamp(around - height, -2, 2)) // Positive in hollows, negative on crests
        }
    }

    return { heights, relief }
}

/**
 * Two pictures of what is on the ground, stretched over the whole land:
 * surface: paved, grass, water depth, old town
 * ways: meters to the middle (negative on the left), meters to the edge (positive on the road), dashes (-1 to 1), kind of road
 * Only the rows between `from` and `to`, so that several workers can share the work
 */
export function buildMaps({ fine, shores }, from = 0, to = MAP_RESOLUTION)
{
    const count = MAP_RESOLUTION
    const step = SIZE / count
    const first = from * count
    const size = (to - from) * count
    const surface = new Uint8Array(size * 4)
    const ways = new Uint16Array(size * 4)
    const middle = new Float32Array(size).fill(ROAD_RANGE)
    const edge = new Float32Array(size).fill(- ROAD_RANGE)
    const second = new Float32Array(size).fill(- ROAD_RANGE)
    const dash = new Float32Array(size).fill(-1)
    const kind = new Float32Array(size)
    const sidewalk = new Float32Array(size).fill(- ROAD_RANGE)

    for(const road of roads)
    {
        // Whole number of dashes on closed roads
        const wanted = road.kind === 'race' ? 2.4 : 5
        const dashLength = road.total / Math.round(road.total / wanted)
        const hasSidewalk = [ 'boulevard', 'palmGate', 'crescent' ].includes(road.name)

        eachNearest(road.samples, road.closed, road.half + ROAD_RANGE, count, step, (node, distance, i, ratio) =>
        {
            const index = node - first
            const inside = road.half - distance
            const next = i === road.samples.length - 1 ? road.total : road.lengths[i + 1]

            if(hasSidewalk)
                sidewalk[index] = Math.max(sidewalk[index], inside + 2)

            if(inside > edge[index])
            {
                second[index] = edge[index]
                edge[index] = inside
                // Signed, so the middle line stays sharp between two pixels
                const a = road.samples[i]
                const b = road.samples[(i + 1) % road.samples.length]
                const x = (node % count) * step - HALF - a[0]
                const z = Math.floor(node / count) * step - HALF - a[1]
                middle[index] = (b[0] - a[0]) * z - (b[1] - a[1]) * x < 0 ? - distance : distance
                kind[index] = KINDS[road.kind]
                dash[index] = Math.cos(mix(road.lengths[i], next, ratio) / dashLength * Math.PI * 2)
            }
            else if(inside > second[index])
            {
                second[index] = inside
            }
        }, from, to)
    }

    const pads = Object.values(PADS).filter(pad => pad.paved)
    const byte = (value) => clamp(Math.round(value * 255), 0, 255)

    for(let iZ = from; iZ < to; iZ++)
    {
        for(let iX = 0; iX < count; iX++)
        {
            const index = iZ * count + iX - first
            const x = iX * step - HALF
            const z = iZ * step - HALF

            // Fine fields at this place
            const gridX = Math.min(iX * step / FINE_STEP, FINE_CELLS - 1e-3)
            const gridZ = Math.min(iZ * step / FINE_STEP, FINE_CELLS - 1e-3)
            const cellX = Math.floor(gridX)
            const cellZ = Math.floor(gridZ)
            const read = (field) =>
            {
                const base = cellZ * FINE_COUNT + cellX
                return mix(
                    mix(field[base], field[base + 1], gridX - cellX),
                    mix(field[base + FINE_COUNT], field[base + FINE_COUNT + 1], gridX - cellX),
                    gridZ - cellZ
                )
            }

            const height = read(fine)
            const land = read(shores.land)
            const river = read(shores.river)
            const lake = read(shores.lake)
            const wet = Math.min(river, lake)

            // Paved
            const outside = span(x - MEDINA.x, z - MEDINA.z) - MEDINA.radius
            const town = Math.abs(outside) > 6 ? Number(outside < 0) : smoothstep(1.5, -1.5, outside + (fbm(x * 0.12, z * 0.12, 2) - 0.5) * 9)
            let paved = Math.max(town, smoothstep(-0.15, 0.15, sidewalk[index]))
            for(const pad of pads)
                paved = Math.max(paved, smoothstep(0.2, -0.2, span(x - pad.x, z - pad.z) - pad.radius))
            paved = Math.max(paved, smoothstep(1.9, 1.6, Math.abs(lake - 1.2) + 0.4)) // Quay around the lake
            paved *= smoothstep(-0.28, -0.1, height)

            // Grass: near fresh water and in the parks, never in the desert
            let grass = 0
            if(land > 2.6 && paved < 1 && edge[index] < -0.35)
            {
                const patches = fbm(x * 0.075 + 20, z * 0.075 + 4, 3)
                const room = smoothstep(3.5, 7.5, land) * smoothstep(0.35, 1.3, wet) * smoothstep(6.5, 3.5, height) * (1 - paved) * smoothstep(-0.35, -1.5, edge[index])
                if(room > 0)
                {
                    const desert = smoothstep(52, 82, x + fbm(x * 0.03, z * 0.03, 2) * 24 - 12) * smoothstep(-62, -40, z)
                    grass = room * Math.max(smoothstep(15, 3, wet), smoothstep(0.42, 0.6, patches) * (1 - desert))
                }
                if(land < 40 && x < -36 && z > -20)
                    grass = Math.max(grass, smoothstep(2.6, 3.4, land) * smoothstep(0.4, 0.5, patches) * smoothstep(-0.4, -1, edge[index]) * (1 - paved))
                if(grass > 0)
                    grass *= 1 - worn(x, z, patches)
            }

            const at = index * 4
            surface[at] = byte(paved)
            surface[at + 1] = byte(grass)
            surface[at + 2] = byte(height / WATER_DEPTH)
            surface[at + 3] = byte(town)

            // Under water there is no road, bridges bring their own
            const shown = Math.min(edge[index], (height + 0.2) * 8)
            const crossing = second[index] > -0.6 ? -1 : dash[index]
            ways[at] = toHalf(middle[index])
            ways[at + 1] = toHalf(shown)
            ways[at + 2] = toHalf(crossing)
            ways[at + 3] = toHalf(kind[index])
        }
    }

    return { surface, ways }
}

/** Wheels leave no grass on the way up to a ramp, and nothing grows under one: 0 to 1 */
function worn(x, z, patches)
{
    let worn = 0
    for(const ramp of RAMPS)
    {
        const [ s, c ] = [ Math.sin(ramp.angle), Math.cos(ramp.angle) ]
        const ahead = (x - ramp.x) * s + (z - ramp.z) * c
        const aside = Math.abs((x - ramp.x) * c - (z - ramp.z) * s) - ramp.width / 2
        const behind = - ramp.length / 2 - ahead
        const under = smoothstep(0.75, 0.35, Math.max(aside, ahead - ramp.length / 2))
        worn = Math.max(worn, under * smoothstep(10, 3, behind + Math.max(0, behind) * (patches - 0.5) * 2))
    }

    return worn
}

/** Water: where it flows to, how fast (0 to 1), meters to the shore (0 to 20) */
function buildFlow(shores)
{
    const count = FLOW_RESOLUTION
    const step = SIZE / count
    const flow = new Uint8Array(count * count * 4)

    for(let i = 0; i < count * count; i++)
    {
        const field = Math.round((i % count) * step / FINE_STEP) + Math.round(Math.floor(i / count) * step / FINE_STEP) * FINE_COUNT
        const shore = Math.max(shores.land[field] * -1, Math.max(- shores.river[field], - shores.lake[field]))
        flow.set([ 128, 128, 0, clamp(shore / 20, 0, 1) * 255 ], i * 4)
    }

    eachNearest(coast.river, false, 9, count, step, (index, distance, i, ratio) =>
    {
        const a = coast.river[i]
        const b = coast.river[i + 1]
        const length = span(b[0] - a[0], b[1] - a[1]) || 1
        const half = mix(a[2], b[2], ratio)
        const part = (i + ratio) / coast.river.length
        const strength = smoothstep(half + 1.5, half * 0.3, distance) * smoothstep(1, 0.86, part) * mix(1, 0.55, part)
        flow[index * 4] = 128 + (b[0] - a[0]) / length * 127
        flow[index * 4 + 1] = 128 + (b[1] - a[1]) / length * 127
        flow[index * 4 + 2] = strength * 255
    })

    return flow
}

/** What everything else starts from: where the water is and how high the ground */
export function buildBase()
{
    const shores = buildShores()

    return { shores, fine: buildHeights(shores) }
}

/** The ground without its pictures */
export function buildGround({ shores, fine })
{
    return { ...buildRelief(fine), flow: buildFlow(shores), bridges: findBridges() }
}

export function buildLand()
{
    const base = buildBase()

    return { ...buildGround(base), ...buildMaps(base) }
}

/** The triangle of the ground under a place: height of its corner, slopes towards x and z, place in the cell */
function triangleAt(heights, x, z)
{
    const count = HEIGHT_CELLS + 1
    const gridX = clamp(x + HALF, 0, HEIGHT_CELLS - 1e-3)
    const gridZ = clamp(z + HALF, 0, HEIGHT_CELLS - 1e-3)
    const cellX = Math.floor(gridX)
    const cellZ = Math.floor(gridZ)
    const ratioX = gridX - cellX
    const ratioZ = gridZ - cellZ
    const corner = heights[cellZ * count + cellX]
    const beside = heights[cellZ * count + cellX + 1]
    const below = heights[(cellZ + 1) * count + cellX]
    const across = heights[(cellZ + 1) * count + cellX + 1]

    // Cut like the physics engine cuts them: between the corners beside and below
    return ratioX + ratioZ < 1 ?
        { corner, ratioX, ratioZ, slopeX: beside - corner, slopeZ: below - corner } :
        { corner: beside + below - across, ratioX, ratioZ, slopeX: across - below, slopeZ: across - beside }
}

/** Height of the ground at a place, exactly where the wheels touch it */
export function heightAt(heights, x, z)
{
    const { corner, ratioX, ratioZ, slopeX, slopeZ } = triangleAt(heights, x, z)
    return corner + slopeX * ratioX + slopeZ * ratioZ
}

/** What the pictures say about a place, each from 0 to 1: roads and paved places, dirt roads, meadows */
export function groundAt({ surface, ways }, x, z)
{
    const cell = (value) => Math.min(MAP_RESOLUTION - 1, Math.max(0, Math.floor((value / SIZE + 0.5) * MAP_RESOLUTION)))
    const at = (cell(z) * MAP_RESOLUTION + cell(x)) * 4
    const isOnRoad = ways[at + 1] < 0x8000 // Its first bit is the sign
    const isHard = ways[at + 3] > LOOSE_ROAD

    return {
        hard: isOnRoad && isHard ? 1 : surface[at] / 255,
        track: isOnRoad && !isHard ? 1 : 0,
        green: surface[at + 1] / 255,
    }
}

/** From 0 on loose ground to 1 on roads and paved places. Dirt roads are loose too */
export const pavedAt = (maps, x, z) => groundAt(maps, x, z).hard

/** How much the ground goes down towards x and z */
export function slopeAt(heights, x, z)
{
    const { slopeX, slopeZ } = triangleAt(heights, x, z)
    return [ - slopeX, - slopeZ ]
}
