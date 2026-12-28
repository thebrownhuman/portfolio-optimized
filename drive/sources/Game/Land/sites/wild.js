import { mix, smoothstep } from '../curves.js'
import { along, FALL, HALF, MEDINA, MOUNTAIN, SECOND_MOUNTAIN, road } from '../layout.js'
import { coastGap, freshGap, scatter } from '../places.js'
import { slopeAt } from '../build.js'
import { lantern } from './lamps.js'

const ROCKS = [ '#8a7a6a', '#7b6e63', '#94816c', '#86766a' ]
const RED = [ '#b06a44', '#a8623f', '#ba7850' ]

/** Rocks, camps in the dunes and all that grows */
export function buildWild(site)
{
    buildCliffs(site)
    buildCamps(site)
    plantRows(site)
    plantWild(site)
}

/** Blocks of cliff on the steep sides of the mountain and around the waterfall, boulders by the water */
function buildCliffs(site)
{
    const { kit, height, heights } = site
    const steepness = (x, z) => Math.hypot(...slopeAt(heights, x, z))

    for(const [ x, z ] of scatter({ minX: 30, maxX: 122, minZ: - 122, maxZ: - 38, gap: 3.4, seed: 11 }))
    {
        const steep = steepness(x, z)
        if(steep < 0.62 || !site.fits(x, z, 0, 2.4, 2.4, 0.6))
            continue

        const size = kit.between(0.8, 1.7) * Math.min(steep, 1.2)
        const [ sx, sz ] = [ slopeAt(heights, x, z)[0], slopeAt(heights, x, z)[1] ]
        kit.rock(x, height(x, z) - size * 0.4, z, size * 1.5, size * 1.15, size * 1.1, kit.pick(ROCKS), { ry: Math.atan2(sx, sz) + kit.between(- 0.4, 0.4), steep: kit.random() < 0.5, detail: 3 })
        kit.post(x, height(x, z) - size, z, size * 0.9, size * 1.5)
    }

    // The wall the water falls over
    const [ lipX, lipZ ] = FALL.lip
    const [ footX, footZ ] = FALL.foot
    const across = Math.atan2(footX - lipX, footZ - lipZ)
    const spot = (out, ahead) => [ lipX + Math.cos(across) * out + Math.sin(across) * ahead, lipZ - Math.sin(across) * out + Math.cos(across) * ahead ]
    for(const side of [ - 1, 1 ])
    {
        for(let row = 0; row < 5; row++)
        {
            for(let column = 0; column < 5; column++)
            {
                // Rows lean back towards the top, and end lower the further they are from the water
                const [ x, z ] = spot((2.35 + column * 1.45 + kit.between(- 0.3, 0.3)) * side, 2.3 - row * 0.62 - column * 0.12 + kit.between(- 0.25, 0.25))
                const y = row * 1.75 + kit.between(- 0.2, 0.2)
                if(y > 8.4 - column * 0.9 || y < height(x, z) - 2.6)
                    continue

                const size = kit.between(1.15, 1.5)
                kit.rock(x, y + 0.2, z, size * 1.15, size * 1.1, size, kit.pick(ROCKS), { ry: across + kit.between(- 0.6, 0.6), steep: row < 4 })
            }
        }
    }
    // Stones in the river break the white water
    for(const [ out, ahead, size ] of [ [ - 1.7, 3.6, 0.55 ], [ 1.5, 4.1, 0.7 ], [ 0.5, 5.3, 0.36 ], [ - 1, 6, 0.42 ] ])
    {
        const [ x, z ] = spot(out, ahead)
        kit.rock(x, - 0.35, z, size * 1.3, size, size, kit.pick(ROCKS), { ry: kit.random() * 6 })
        kit.post(x, - 1.6, z, size, 1.6)
    }

    // Boulders along river, lake and sea
    for(const [ x, z ] of scatter({ minX: - HALF, maxX: HALF, minZ: - HALF, maxZ: HALF, gap: 3.4, seed: 23 }))
    {
        const byWater = Math.min(Math.abs(freshGap(x, z) - 0.4), Math.abs(coastGap(x, z) + 0.3))
        if(byWater > 1 || kit.random() < 0.52 || !site.clear(x, z, 1.4) || site.gap(x, z) < 1.2)
            continue

        const size = kit.between(0.35, 1.15) ** 1.4
        kit.rock(x, height(x, z) + size * 0.15, z, size * 1.3, size * 0.9, size, kit.pick(ROCKS), { ry: kit.random() * 6, detail: size > 0.7 ? 2 : 1 })
        if(size > 0.5)
            kit.post(x, height(x, z) - 0.2, z, size * 0.95, size * 0.95)
    }

    // Red stones stand in the desert
    for(const [ x, z ] of scatter({ minX: 52, maxX: 116, minZ: - 34, maxZ: 66, gap: 11, seed: 31 }))
    {
        if(!site.fits(x, z, 0, 4.4, 4.4, 1.2) || kit.random() < 0.35)
            continue

        const size = kit.between(1.1, 2.3)
        site.take(x, z, 0, size * 2.4, size * 2.4)
        kit.rock(x, height(x, z) + size * 0.5, z, size * 1.3, size * 1.5, size, kit.pick(RED), { ry: kit.random() * 6, steep: true })
        kit.rock(x + size * 1.3, height(x, z) + size * 0.1, z + size * 0.6, size * 0.6, size * 0.5, size * 0.6, kit.pick(RED), { ry: kit.random() * 6 })
        kit.post(x, height(x, z) - 0.5, z, size, size * 2)
    }
}

/** Black tents of the desert people with carpets and a fire */
function buildCamps(site)
{
    const { kit, height } = site
    for(const [ x, z, ry ] of [ [ 105, 29, - 0.9 ], [ 100, 59, 0.3 ], [ 71, - 14, 0.5 ], [ 101, - 27, 0.9 ] ])
    {
        site.take(x, z, ry, 9, 9)
        kit.at(x, height(x, z), z, ry, () => camp(kit))
    }
}

function camp(kit)
{
    for(const [ x, z, turn, color ] of [ [ 0, - 2, 0, '#4a3a30' ], [ - 3.6, 1.2, 0.9, '#a8492e' ] ])
    {
        kit.at(x, 0, z, turn, () =>
        {
            const [ w, d ] = [ 2.1, 1.5 ]
            // Roof over a ridge, low at the back
            const ridge = [ [ - w, 2, 0 ], [ w, 2, 0 ] ]
            kit.cloth([ - w - 0.3, 1.35, d + 0.3 ], [ w + 0.3, 1.35, d + 0.3 ], ridge[1], ridge[0], 0.1, color, 5)
            kit.cloth(ridge[0], ridge[1], [ w + 0.4, 0, - d - 0.8 ], [ - w - 0.4, 0, - d - 0.8 ], 0.14, color, 5)
            for(const side of [ - 1, 1 ])
            {
                kit.cloth([ w * side, 1.95, 0 ], [ (w + 0.3) * side, 1.35, d + 0.3 ], [ (w + 0.7) * side, 0, d * 0.6 ], [ (w + 0.7) * side, 0, - d ], 0.03, color, 3)
                kit.cylinder((w + 0.25) * side, 0, d + 0.25, 0.04, 0.05, 1.4, '#6b4a2f', 'wood', { sides: 5 })
                kit.tube([ [ (w + 0.3) * side, 1.36, d + 0.3 ], [ (w + 1.1) * side, 0, d + 1.4 ] ], 0.014, '#cbb58c', 'plain', 3)
            }
            kit.box(0, 0.01, 0.4, 3.4, 0.05, 2.4, '#a8322a', 'cloth')
            for(let i = 0; i < 4; i++)
                kit.box(- 1.2 + i * 0.8, 0.06, - 0.3, 0.55, 0.22, 0.4, [ '#d08a24', '#2f5f8f', '#6b2d4f', '#3f7a5c' ][i], 'cloth', { ry: kit.random() - 0.5 })
            lantern(kit, 0, 1.4, 0.05, 0.34)
            kit.lamp(0, 1.5, 0.5, 5, '#ffa04d', 1)
            kit.block(0, 0, - 0.8, w * 2, 1.8, 1.6)
        })
    }

    // Fire
    for(let i = 0; i < 9; i++)
    {
        const angle = i / 9 * Math.PI * 2
        kit.rock(0.8 + Math.cos(angle) * 0.62, 0.08, 1.9 + Math.sin(angle) * 0.62, 0.2, 0.16, 0.18, '#6d645c', { detail: 1 })
    }
    for(let i = 0; i < 5; i++)
        kit.box(0.8 + Math.cos(i * 1.25) * 0.16, 0, 1.9 + Math.sin(i * 1.25) * 0.16, 0.12, 0.75, 0.12, '#3a2a1e', 'wood', { ry: - i * 1.25, rz: 0.5 })
    kit.lathe(0.8, 0.05, 1.9, [ [ 0.24, 0 ], [ 0.2, 0.2 ], [ 0.02, 0.6 ] ], '#ff7a1c', 'glow', { sides: 6 })
    kit.lamp(0.8, 0.6, 1.9, 8, '#ff8a35', 1.7)
}

/** Palms in rows along the coast road, the boulevard and the trunk of the palm island */
function plantRows(site)
{
    const { kit, height } = site
    for(const [ name, gap, from, to, sides, out ] of [
        [ 'corniche', 6.5, 0, 1, [ 1, - 1 ], 1.7 ], [ 'boulevard', 7, 0, 1, [ 1, - 1 ], 1.8 ], [ 'palmGate', 5.4, 0.24, 0.98, [ 1, - 1 ], 1.7 ],
        [ 'crescent', 5.6, 0.02, 0.98, [ - 1, 1 ], 1.2 ], [ 'medinaRoad', 7, 0, 1, [ 1, - 1 ], 1.5 ], [ 'raceGate', 6, 0, 1, [ 1, - 1 ], 1.6 ], [ 'desertRoad', 9, 0.2, 1, [ 1, - 1 ], 1.8 ],
        ...[ 0, 1, 2, 3, 4, 5 ].map(i => [ `frond${i}`, 5, 0.3, 0.98, [ 1, - 1 ], 1 ]),
    ])
    {
        const { total, half } = road(name)
        const count = Math.floor(total * (to - from) / gap)
        for(let i = 0; i < count; i++)
        {
            for(const side of sides)
            {
                const { x, z, angle } = along(name, from + (i + 0.5 + side * 0.22) / count * (to - from), (half + out) * side + kit.between(- 0.2, 0.2))
                const y = height(x, z)
                if(y > 3 || !site.fits(x, z, angle, 0.7, 0.7, 0.25))
                    continue

                site.take(x, z, angle, 1, 1)
                kit.plant('palm', x, y, z, kit.between(0.78, 1.2))
                kit.post(x, y, z, 0.2, 3)
            }
        }
    }
}

/** What grows by itself: everything where it likes the ground */
function plantWild(site)
{
    const { kit, height, heights } = site
    const all = { minX: - HALF + 2, maxX: HALF - 2, minZ: - HALF + 2, maxZ: HALF - 2 }
    const desert = (x, z) => smoothstep(48, 66, x) * smoothstep(- 44, - 30, z) * (1 - smoothstep(62, 72, z))
    const mountain = (x, z) => Math.max(1 - Math.hypot(x - MOUNTAIN.x, z - MOUNTAIN.z) / (MOUNTAIN.radius + 8), 1 - Math.hypot(x - SECOND_MOUNTAIN.x, z - SECOND_MOUNTAIN.z) / (SECOND_MOUNTAIN.radius + 6), 0)
    const oasis = (x, z) => Math.max(0, 1 - Math.hypot(x - 18, (z + 66) * 0.9) / 34)
    const inTown = (x, z) => Math.hypot(x - MEDINA.x, z - MEDINA.z) < MEDINA.radius + 1

    // Nobody can race behind a tree: none stands between the track and the camera, which looks from +x and +z
    const { samples, half } = road('circuit')
    const hidesRace = (x, z) => samples.some(([ sx, sz ]) => [ 0, 4, 8 ].some(away => Math.hypot(x - away * Math.SQRT1_2 - sx, z - away * Math.SQRT1_2 - sz) < half + 2))

    const put = (name, x, z, scale, reach, trunk = 0) =>
    {
        const y = height(x, z)
        if(!site.fits(x, z, 0, reach, reach, 0.4))
            return

        site.take(x, z, 0, reach, reach)
        kit.plant(name, x, y, z, scale)
        if(trunk)
            kit.post(x, y - 0.3, z, trunk * scale, 3 * scale)
    }

    // Palm grove around the river north of the lake
    for(const [ x, z ] of scatter({ ...all, gap: 4.2, seed: 41 }))
    {
        const wet = oasis(x, z)
        if(kit.random() < wet * 1.5 && !inTown(x, z))
            put('palm', x, z, kit.between(0.75, 1.35), 1.1, 0.2)
    }

    // Leafy trees in the south west, pines on the mountain
    for(const [ x, z ] of scatter({ ...all, gap: 6.4, seed: 43 }))
    {
        const [ dry, high ] = [ desert(x, z), mountain(x, z) ]
        if(inTown(x, z) || x < - 34)
            continue

        if(high > 0.1)
        {
            if(kit.random() < 0.75 && Math.hypot(...slopeAt(heights, x, z)) < 0.7)
                put('pine', x, z, kit.between(0.8, 1.35), 2, 0.22)
        }
        else if(dry < 0.2 && kit.random() < 0.55)
        {
            const scale = kit.between(0.8, 1.2)
            if(!hidesRace(x, z))
                put('tree', x, z, scale, 2.4, 0.24)
        }
    }

    for(const [ x, z ] of scatter({ ...all, gap: 5.5, seed: 47 }))
    {
        if(desert(x, z) > 0.55 && kit.random() < 0.4)
            put('cactus', x, z, kit.between(0.7, 1.25), 0.9, 0.24)
    }

    for(const [ x, z ] of scatter({ ...all, gap: 2.7, seed: 53 }))
    {
        const chance = mix(0.5, 0.06, desert(x, z)) * (inTown(x, z) ? 0.35 : 1) * (mountain(x, z) > 0.3 ? 0.35 : 1)
        if(kit.random() < chance)
            put('bush', x, z, kit.between(0.45, 1), 1)
    }

    for(const [ x, z ] of scatter({ ...all, gap: 2.6, seed: 59 }))
    {
        if(desert(x, z) < 0.3 && mountain(x, z) < 0.35 && !inTown(x, z) && kit.random() < 0.4)
            put('flower', x, z, kit.between(0.7, 1.2), 1.9)
    }
}
