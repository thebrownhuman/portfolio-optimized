import { abs, dot, exp, float, floor, fract, fwidth, If, max, min, mix, normalize, positionWorld, sin, smoothstep, texture, time, vec2, vec3 } from 'three/tsl'
import { Game } from '../Game.js'
import { bumped, ramp, random, splat } from './Nature.js'
import { SIZE } from './layout.js'
import { MAP_RESOLUTION } from './build.js'

/** Coverage of a painted line around zero, as sharp as the screen allows */
const line = (distance, half) =>
{
    const soft = fwidth(distance).max(0.012)
    return smoothstep(half.sub(soft), half.add(soft), abs(distance)).oneMinus()
}

/**
 * The ground: sand, earth, rock, meadow soil, stone, roads, rain and snow in layers. Each layer brings
 * its colour, its roughness and its bumps, and lies on the one before by whichever of the two stands higher.
 * Nothing is drawn by hand, so edges are ragged and never repeat.
 * What lies under a road or isn't there at all is skipped: this is the most expensive surface of the game.
 */
export function groundSurface()
{
    const game = Game.getInstance()
    const { land, nature, terrain, atmosphere } = game

    const spot = positionWorld.xz
    const relief = terrain.reliefNode(spot).toVar()
    const height = relief.r
    const fields = terrain.surfaceNode(spot).toVar()
    const way = terrain.waysNode(spot).toVar()
    const kind = texture(land.ways, floor(spot.div(SIZE).add(0.5).mul(MAP_RESOLUTION)).add(0.5).div(MAP_RESOLUTION)).level(0).a.toVar()
    const wheels = terrain.wheelsNode(spot).toVar()

    const n1 = nature.clouds(spot.mul(0.019)).toVar()
    const n2 = nature.clouds(spot.mul(0.093)).toVar()
    const n3 = nature.clouds(spot.mul(0.41)).toVar()
    const n4 = nature.clouds(spot.mul(1.7)).toVar()
    const t1 = nature.rock(spot.mul(0.113)).toVar()
    const t2 = nature.rock(spot.mul(0.47)).toVar()
    const grit = nature.rock(spot.mul(1.9)).a

    const edge = way.g
    const isStone = kind.step(0.16).mul(kind.step(0.5).oneMinus()).toVar()
    const isRace = kind.step(0.5).mul(kind.step(0.83).oneMinus()).toVar()
    const isDirt = kind.step(0.16).oneMinus().toVar()
    const isTar = kind.step(0.5).toVar()
    const ragged = edge.add(n2.g.sub(0.5).mul(0.5)).add(n3.r.sub(0.5).mul(0.3)).toVar()

    // How much of the ground is hidden for good
    const paved = fields.r.smoothstep(0.4, 0.6).toVar()
    const setts = edge.smoothstep(-0.05, 0.08).mul(isStone).toVar()
    const asphalt = edge.smoothstep(-0.06, 0.06).mul(isTar).toVar()
    const isOpen = max(paved, setts, asphalt).lessThan(0.999)

    const slope = normalize(vec3(relief.g, 1, relief.b)).toVar()
    const steep = slope.y.oneMinus()
    const shore = height.add(0.3) // Above the water

    const color = vec3(0).toVar()
    const roughness = float(0.95).toVar()
    const bump = float(0).toVar()

    // How high the topmost layer stands within its own bumps, 0 to 1
    const high = n3.r.mul(0.7).add(n4.a.mul(0.3)).toVar()

    const lay = (share, layer) =>
    {
        color.assign(mix(color, layer.color, share))
        roughness.assign(mix(roughness, layer.roughness ?? roughness, share))
        bump.assign(mix(bump, layer.bump ?? bump, share))
        high.assign(mix(high, layer.high ?? high, share))
    }

    const sandy = float(0).toVar()
    const green = float(0).toVar()
    const groove = float(0).toVar()

    If(isOpen, () =>
    {
        // Earth: warm clay with darker hollows and grit, split where it has dried out
        const split = n1.g.add(n2.r.sub(0.5).mul(0.4)).smoothstep(0.6, 0.76).mul(ramp(0.09, 0.02, t1.b)).mul(atmosphere.wetness.oneMinus())
        color.assign(mix(vec3(0.34, 0.165, 0.075), vec3(0.62, 0.36, 0.18), n1.r.mul(0.65).add(n2.r.mul(0.35)).smoothstep(0.2, 0.8)))
        color.mulAssign(n3.r.mul(0.34).add(n4.a.mul(0.22)).add(0.72).mul(split.mul(0.5).oneMinus()))
        bump.assign(n3.r.mul(0.034).add(n4.a.mul(0.010)).sub(split.mul(0.022)))

        // Sand: along the water and all over the desert, with ripples of the wind
        const desert = ramp(34, 66, spot.x.add(n1.r.sub(0.5).mul(30))).mul(ramp(-70, -46, spot.y))
        const beach = ramp(1.15, 0.5, shore.add(n2.r.sub(0.5).mul(0.7)))
        const ripple = sin(spot.x.mul(1.9).add(spot.y.mul(3.1)).add(n2.r.mul(14))).mul(0.5).add(0.5)
        sandy.assign(splat(max(desert, beach, n1.r.smoothstep(0.5, 0.72)), high, ripple.mul(0.6).add(n4.a.mul(0.2))))
        lay(sandy, {
            color: mix(vec3(0.60, 0.385, 0.205), vec3(0.83, 0.59, 0.345), n2.r.mul(0.7).add(ripple.mul(0.3))).mul(n4.a.mul(0.24).add(0.82)),
            roughness: 0.92,
            bump: ripple.mul(0.026).add(n4.a.mul(0.009)),
            high: ripple.mul(0.6),
        })

        // Bare rock: on every steep flank and all over the mountain, in layers
        const mountain = height.add(n1.g.sub(0.5).mul(3)).smoothstep(2.6, 5.2)
        const flank = max(steep.add(n2.g.sub(0.5).mul(0.05)).smoothstep(0.07, 0.17).mul(desert.mul(0.75).oneMinus()), mountain.mul(0.8))
        const strata = nature.rock(vec2(spot.x.mul(0.02).add(spot.y.mul(0.013)), height.mul(0.31).add(n2.r.mul(0.12)))).g
        const rocky = splat(flank, high, strata.mul(0.6).add(t2.r.mul(0.4))).toVar()
        lay(rocky.mul(0.95), {
            color: mix(vec3(0.20, 0.135, 0.105), vec3(0.50, 0.365, 0.27), strata).mul(t2.r.mul(0.75).add(0.5)),
            roughness: 0.86,
            bump: strata.mul(0.06).add(t2.r.mul(0.06)).add(t1.r.mul(0.05)),
            high: strata,
        })

        // Stones of a hand's breadth, half sunk in
        const stony = n2.g.add(n1.b.sub(0.5).mul(0.25)).add(flank.mul(0.16)).smoothstep(0.5, 0.74).mul(desert.mul(0.8).oneMinus())
        const stone = splat(stony.mul(0.6), high, t1.a.mul(1.5)).mul(t1.a.smoothstep(0.12, 0.3))
        lay(stone.mul(0.92), {
            color: mix(vec3(0.24, 0.18, 0.145), vec3(0.48, 0.38, 0.30), n3.a).mul(n4.r.mul(0.5).add(t1.a.mul(0.3)).add(0.5)),
            roughness: 0.82,
            bump: t1.a.mul(0.085).add(n4.r.mul(0.006)).add(0.03),
            high: t1.a,
        })

        // Meadow soil under the blades
        green.assign(splat(fields.g.add(n3.g.sub(0.5).mul(0.35)).smoothstep(0.12, 0.55), high, n3.g))
        lay(green.mul(0.92), {
            color: nature.meadowNode(spot).mul(n3.r.mul(0.35).add(0.5)),
            roughness: 0.95,
            bump: bump.add(n4.a.mul(0.012)),
        })

        // Loose gravel along roads and river banks
        const verge = edge.add(n2.r.sub(0.5).mul(1.6)).smoothstep(-1.7, -0.2).mul(0.85).mul(desert.mul(0.5).oneMinus())
        const bank = ramp(0.34, 0.12, abs(shore)).mul(n2.g.smoothstep(0.4, 0.65)).mul(0.8)
        const loose = max(verge, bank)
        lay(splat(loose, high, t2.a).mul(t2.a.add(loose.mul(0.1)).smoothstep(0.02, 0.2)).mul(0.9), {
            color: mix(vec3(0.25, 0.20, 0.17), vec3(0.56, 0.47, 0.39), nature.clouds(spot.mul(0.9)).a).mul(t2.a.mul(0.75).add(0.45)),
            roughness: 0.8,
            bump: bump.mul(0.4).add(t2.a.mul(0.034)),
            high: t2.a,
        })

        // Tyres press loose ground down
        groove.assign(wheels.mul(fields.r.oneMinus()).mul(edge.smoothstep(-0.3, 0.3).mul(kind.smoothstep(0.1, 0.2)).oneMinus()))
        color.mulAssign(mix(vec3(1), vec3(0.62, 0.56, 0.53), groove.mul(0.85)))
        bump.mulAssign(groove.mul(0.7).oneMinus())
        bump.subAssign(groove.mul(0.045))
    })

    If(paved.greaterThan(0), () =>
    {
        // Paving: slabs of sandstone in rows, none like the next. Old town: small ones in terracotta
        const town = fields.a
        const slabSize = mix(vec2(1.6, 1.1), vec2(0.72, 0.5), town.step(0.5))
        const slabPlace = spot.div(slabSize).toVar()
        const row = floor(slabPlace.y)
        slabPlace.x.addAssign(random(vec2(row, 3)).mul(1.7))
        const slab = floor(slabPlace)
        const inSlab = fract(slabPlace)
        const toJoint = min(inSlab, inSlab.oneMinus()).mul(slabSize)
        const chip = t2.r.sub(0.3).mul(0.05).max(0)
        const joint = min(min(toJoint.x, toJoint.y), toJoint.x.add(toJoint.y).mul(0.7).sub(0.03)).sub(0.022).sub(chip)
        const whole = joint.smoothstep(0, 0.025)
        const worn = ramp(0.09, 0, joint)
        const slabTone = random(slab.add(5))
        const slabColor = mix(
            mix(vec3(0.45, 0.375, 0.29), vec3(0.64, 0.55, 0.44), slabTone),
            mix(vec3(0.36, 0.155, 0.09), vec3(0.56, 0.31, 0.19), slabTone),
            town
        ).mul(n3.r.mul(0.24).add(n4.r.mul(0.16)).add(t2.g.mul(0.16)).add(0.72)).mul(worn.mul(0.16).add(1))
        lay(paved, {
            color: mix(vec3(0.20, 0.145, 0.10).mul(n4.a.mul(0.5).add(0.6)), slabColor, whole),
            roughness: mix(float(0.95), n3.r.mul(0.2).add(0.58), whole),
            bump: whole.mul(n4.r.mul(0.008).add(n3.g.mul(0.008)).add(random(slab.add(2)).mul(0.012)).add(0.035)).sub(worn.mul(worn).mul(0.018)),
            high: 0.5,
        })
    })

    If(isDirt.greaterThan(0).and(ragged.greaterThan(-0.5)), () =>
    {
        // Dirt road: two ruts that wheels have packed hard, a strip of stones and grass between them
        const rut = exp(abs(way.r).sub(0.95).add(n2.b.sub(0.5).mul(0.3)).mul(2.6).pow2().negate())
        lay(ragged.smoothstep(-0.5, 0.4).mul(isDirt).mul(0.92), {
            color: mix(vec3(0.33, 0.19, 0.105), vec3(0.62, 0.42, 0.26), n2.r.mul(0.45).add(n3.r.mul(0.25)).add(rut.mul(0.35)))
                .mul(n4.a.mul(0.28).add(0.76)).mul(t2.a.smoothstep(0.5, 0.8).mul(rut.oneMinus()).mul(0.3).oneMinus()),
            roughness: 0.9,
            bump: bump.mul(rut.mul(0.6).oneMinus()).add(t2.a.mul(0.02).mul(rut.oneMinus())).sub(rut.mul(0.05)),
        })
    })

    If(setts.greaterThan(0), () =>
    {
        // Stone road: rounded setts, polished in the middle
        const sett = nature.rock(spot.mul(0.19)).b
        const settTop = sett.smoothstep(0.03, 0.2)
        const settTone = nature.clouds(floor(spot.mul(2.4)).mul(0.37)).a
        lay(setts, {
            color: mix(vec3(0.13, 0.095, 0.07), mix(vec3(0.33, 0.27, 0.225), vec3(0.50, 0.42, 0.345), settTone).mul(n3.r.mul(0.3).add(0.8)), settTop),
            roughness: mix(float(0.95), float(0.52), settTop),
            bump: settTop.mul(0.05).add(n4.r.mul(0.004)),
            high: settTop,
        })
    })

    If(isTar.greaterThan(0).and(edge.greaterThan(-1)), () =>
    {
        // Asphalt: grit, lighter wheel lanes, cracks, mended squares, dust blown in from the sides
        const lane = abs(way.r).sub(1.55)
        const rolled = exp(lane.mul(lane).mul(-3))
        const isCity = isTar.mul(isRace.oneMinus())
        const square = spot.mul(vec2(0.17, 0.23))
        const corner = abs(fract(square).sub(0.5))
        const mended = random(floor(square).add(3)).step(0.88).mul(max(corner.x, corner.y).step(0.38).oneMinus()).mul(isCity)
        const seam = mended.mul(max(corner.x, corner.y).smoothstep(0.36, 0.375))
        const crack = ramp(0.055, 0.012, nature.rock(spot.mul(0.061).add(n2.rg.sub(0.5).mul(0.02))).b)
            .mul(n1.r.mul(0.5).add(n2.g.mul(0.5)).smoothstep(0.5, 0.68)).mul(mended.oneMinus()).mul(isCity)
        const tar = vec3(0.082, 0.078, 0.082).mul(n4.a.mul(0.5).add(n2.r.mul(0.28)).add(grit.mul(0.3)).add(0.5)).toVar()
        tar.addAssign(vec3(0.10, 0.09, 0.085).mul(grit.smoothstep(0.55, 0.9)).mul(n4.a.smoothstep(0.45, 0.8)).mul(isRace.mul(0.6).oneMinus()))
        tar.mulAssign(rolled.mul(0.24).add(1).mul(mended.mul(0.28).oneMinus()).mul(max(crack, seam).mul(0.5).oneMinus()))
        tar.mulAssign(isRace.mul(0.3).oneMinus())

        // Paint: dashes in the middle and lines along the edges, red and white kerbs on the race track
        const wear = n3.r.mul(0.55).add(n4.a.mul(0.45)).smoothstep(0.62, 0.72).oneMinus().mul(0.9)
        const dashes = line(way.r, float(0.085)).mul(way.b.smoothstep(0.35, 0.42))
        const sides = line(edge.sub(0.34), float(0.06))
        const paint = max(dashes.mul(isCity), sides.mul(isCity), line(edge.sub(1.05), float(0.07)).mul(isRace)).mul(wear)
        tar.assign(mix(tar, vec3(0.66, 0.64, 0.58), paint))

        const kerb = ramp(0.86, 0.82, edge).mul(isRace)
        tar.assign(mix(tar, mix(vec3(0.62, 0.60, 0.56), vec3(0.50, 0.035, 0.025), way.b.smoothstep(-0.06, 0.06)).mul(n3.r.mul(0.35).add(0.7)), kerb))

        const dust = ramp(1.3, -0.1, ragged).mul(isCity)
        tar.assign(mix(tar, vec3(0.50, 0.32, 0.17).mul(n3.r.mul(0.5).add(0.6)), dust.mul(0.5).mul(grit.mul(0.6).oneMinus())))

        lay(asphalt, {
            color: tar,
            roughness: grit.mul(0.06).add(0.84).sub(rolled.mul(0.12)).sub(seam.mul(0.25)).sub(paint.mul(0.25)).sub(kerb.mul(0.3)),
            bump: grit.mul(0.009).mul(rolled.mul(0.5).oneMinus()).add(n4.a.mul(0.004)).sub(crack.mul(0.02)).add(mended.mul(0.006)).add(kerb.mul(0.06)).add(0.045),
            high: 0.5,
        })
        const rubber = wheels.mul(isTar).mul(edge.step(0))
        color.mulAssign(rubber.mul(0.35).oneMinus())

        // Damp earth beside the asphalt
        color.mulAssign(ramp(0.7, 0, abs(edge.add(0.25))).mul(0.28).mul(isTar).mul(fields.r.oneMinus()).oneMinus())
    })

    // Dark and shiny where waves run up
    const reach = sin(time.mul(0.55).add(n1.r.mul(9))).mul(0.06)
    const wet = ramp(0.3, 0.08, shore.add(n2.r.sub(0.5).mul(0.16)).add(reach)).toVar()
    color.mulAssign(wet.mul(0.5).oneMinus())
    roughness.assign(mix(roughness, 0.3, wet))
    bump.mulAssign(wet.mul(0.6).oneMinus())

    // Rain soaks everything, and fills the hollows
    const pool = float(0).toVar()
    const paving = max(fields.r, edge.smoothstep(-0.1, 0.2).mul(isDirt.oneMinus())).toVar()

    If(atmosphere.wetness.greaterThan(0.01), () =>
    {
        const soaked = atmosphere.wetness
        color.mulAssign(soaked.mul(wet.oneMinus()).mul(0.42).oneMinus())
        roughness.assign(mix(roughness, roughness.mul(0.5), soaked))

        // A blurred copy of the noise gives round puddles instead of speckles. Their edge is smooth, as water runs together
        const hollow = nature.clouds(spot.mul(vec2(0.036, 0.052))).level(3).r.mul(0.7)
            .add(nature.clouds(spot.mul(0.11).add(0.4)).level(3).g.mul(0.3))
            .add(paving.mul(0.03)).sub(sandy.mul(paving.oneMinus()).mul(0.2)).sub(green.mul(0.3)).add(groove.mul(0.03))
        const brim = float(0.66).sub(soaked.mul(0.085))
        const flat = ramp(0.02, 0.008, steep).mul(wet.oneMinus()).mul(soaked).toVar()
        pool.assign(hollow.smoothstep(brim, brim.add(0.01)).mul(flat))

        // It gets deeper to the middle, and the ground around it is soaked
        color.mulAssign(hollow.smoothstep(brim.sub(0.045), brim).mul(flat).mul(0.25).oneMinus())
        color.mulAssign(hollow.smoothstep(brim, brim.add(0.08)).mul(flat).mul(0.5).oneMinus())
        roughness.assign(mix(roughness, 0.06, pool))
    })

    const snow = float(0).toVar()

    If(nature.snows(height), () =>
    {
        // Snow lies in soft heaps. Wheels press it to a grey crust, roads are ploughed
        const cut = wheels.smoothstep(0.25, 0.75)
        const ploughed = edge.add(n2.g.sub(0.5).mul(0.6)).smoothstep(-0.35, 0.3)
        const heap = ramp(0.75, 0.2, abs(edge.add(0.4))).mul(cut.oneMinus())
        snow.assign(nature.snowNode(spot, height)
            .mul(shore.smoothstep(0.1, 0.34))
            .mul(steep.smoothstep(0.24, 0.42).oneMinus())
            .mul(cut.mul(mix(float(0.55), float(0.8), n3.g)).oneMinus())
            .mul(ploughed.mul(mix(float(0.25), float(0.95), n2.r.mul(0.7).add(n3.g.mul(0.3)).smoothstep(0.34, 0.72))).oneMinus()))
        color.assign(mix(color, mix(nature.snowColorNode(n3.r.mul(0.6).add(n4.a.mul(0.4))), vec3(0.40, 0.45, 0.54), cut.mul(0.8)), snow.smoothstep(0.05, 0.6)))
        roughness.assign(mix(roughness, 0.72, snow))
        bump.assign(mix(bump, n2.r.mul(0.16).add(n3.r.mul(0.022)).add(n4.a.mul(0.004)).add(heap.mul(0.13)).sub(cut.mul(0.09)).add(0.1), snow))
        pool.mulAssign(snow.oneMinus())
    })

    // Water is flat. Its edge is no step in the ground either, or a puddle looks like a hole
    const normal = normalize(mix(bumped(slope, bump), vec3(0, 1, 0), pool))
    const occlusion = relief.a.clamp(0, 1).mul(0.45).oneMinus()

    return {
        color,
        normal,
        roughness,
        occlusion,

        finish: (outputColor, { open, sun, toEye }) =>
        {
            // Crystals in the snow
            If(snow.greaterThan(0.01), () =>
            {
                outputColor.addAssign(sun.mul(nature.sparkleNode(spot, toEye, 17)).mul(open).mul(snow).mul(2.4))
            })

            // A puddle is a mirror: the sky, lamps, houses, palms and the car
            If(pool.greaterThan(0), () =>
            {
                const ripples = nature.ringsNode(spot).mul(0.5).add(vec2(n3.g, n3.a).sub(0.5).mul(0.05))
                const surface = normalize(vec3(ripples.x, 1, ripples.y))
                const bounce = toEye.negate().reflect(surface)

                // The camera looks down steeply. What it would see up there is the darkest part of the sky, so it gets some from further down
                const sky = nature.skyNode(vec3(bounce.x, bounce.y.mul(0.55), bounce.z)).toVar()
                const beyond = positionWorld.add(vec3(bounce.x, 0, bounce.z).mul(2.4))
                sky.addAssign(game.lighting.lampNode(beyond, vec3(0, 1, 0)).mul(0.3))

                const image = game.world.mirror.nodeAbove(sky.mul(vec3(0.84, 0.97, 1.14)), ripples)
                const shine = dot(surface, toEye).max(0).oneMinus().pow(4).mul(0.55).add(0.42).min(0.9)
                outputColor.assign(mix(outputColor, image, shine.mul(pool)))

                // The sun itself
                const glint = bounce.dot(game.lighting.directionUniform).max(0).pow(420)
                outputColor.addAssign(sun.mul(glint).mul(open).mul(pool).mul(3))
            })

            // Sun bundled by the waves onto the bed of shallow water
            If(shore.lessThan(0), () =>
            {
                const drift = time.mul(0.035)
                const net = min(nature.rock(spot.mul(0.075).add(drift)).b, nature.rock(spot.mul(0.092).sub(drift.mul(0.8)).yx).b)
                const caustic = ramp(0.16, 0.0, net).pow2().mul(shore.negate().smoothstep(0.03, 0.4)).mul(shore.smoothstep(-1.3, -0.5))
                outputColor.addAssign(color.mul(sun).mul(caustic).mul(open).mul(1.4))
            })
        },
    }
}

