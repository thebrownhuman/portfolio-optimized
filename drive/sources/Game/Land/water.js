import { abs, clamp, cos, dot, exp, float, fract, max, mix, normalize, positionWorld, pow, sin, smoothstep, texture, time, vec2, vec3 } from 'three/tsl'
import { Game } from '../Game.js'
import { ramp } from './Nature.js'
import { SIZE } from './layout.js'
import { CALM, WAVES } from './waves.js'

/** The picture of buildFlow in build.js at a place */
const flowNode = (spot) =>
{
    const { flow } = Game.getInstance().land
    return texture(flow, spot.div(SIZE).add(0.5 + 0.5 / flow.image.width)).level(0)
}

/** The same waves as in waves.js, that everything floats on. `measure` is sin for their height and cos for their slope */
const sumWaves = (spot, start, measure) =>
{
    const { water } = Game.getInstance()

    return WAVES.reduce((sum, { x, z, height, pace }) => sum.add(measure(spot.x.mul(x).add(spot.y.mul(z)).sub(water.time.mul(pace)), { x, z, height })), start)
}

const reachNode = (flow) => flow.a.mul(20).smoothstep(...CALM).mul(flow.b.oneMinus()).mul(Game.getInstance().water.swell)

/** Metres above still water */
export const waveNode = (spot) => sumWaves(spot, float(0), (phase, { height }) => sin(phase).mul(height)).mul(reachNode(flowNode(spot)))

const SWELL_LIGHT = 2.8 // Slope of the swell to that of the small waves, see the normal

/**
 * Sea, lake and river. Colour by depth, waves from drifting noise, the sky (and with `mirror` the
 * world) reflected in them, a path of light under a low sun, foam where waves break and where the
 * river runs over stones. `ice` closes it from the shores inwards when it freezes.
 */
export function waterSurface({ ice, shallowNode, deepNode, foamNode, mirror = null })
{
    const { nature, terrain, atmosphere, lighting, water } = Game.getInstance()

    const spot = positionWorld.xz
    const depth = positionWorld.y.sub(terrain.heightNode(spot)).max(0).toVar()
    const flow = flowNode(spot).toVar()
    const toShore = flow.a.mul(20)
    const river = flow.b
    const current = flow.rg.sub(128 / 255).mul(2)

    // Two copies of the ripples drift downstream in turn, each fading out before it has stretched too far
    const turn = time.mul(0.22)
    const swap = abs(fract(turn).mul(2).sub(1))
    const placeA = spot.sub(current.mul(fract(turn)).mul(6.5))
    const placeB = spot.sub(current.mul(fract(turn.add(0.5))).mul(6.5)).add(17.3)
    const low = mix(nature.clouds(placeA.mul(0.13)), nature.clouds(placeB.mul(0.13)), swap)
    const high = mix(nature.clouds(placeA.mul(0.37)), nature.clouds(placeB.mul(0.37)), swap)

    // Open water: three sizes of waves crossing each other
    const wideWaves = nature.clouds(spot.mul(0.031).add(time.mul(vec2(0.010, 0.006)))).toVar()
    const waves = nature.clouds(spot.mul(0.083).sub(time.mul(vec2(0.013, 0.017)))).toVar()
    const fineWaves = nature.clouds(spot.mul(0.27).add(time.mul(vec2(0.03, -0.021)))).toVar()
    const calm = mix(float(0.55), float(1), toShore.smoothstep(1, 9)) // Harbours and the lake lie still
    const slope = wideWaves.rg.sub(0.5).mul(1.1)
        .add(waves.gr.sub(0.5).mul(0.9))
        .add(fineWaves.rg.sub(0.5).mul(0.55))
        .mul(calm).toVar()
    slope.assign(mix(slope, low.rg.sub(0.5).mul(1.7).add(high.gr.sub(0.5).mul(1.1)), river))

    // The swell that carries everything
    const swell = sumWaves(spot, vec2(0), (phase, { x, z, height }) => cos(phase).mul(height).mul(vec2(x, z))).mul(reachNode(flow))
    slope.subAssign(swell.mul(SWELL_LIGHT))

    const frozen = ice.mul(ramp(1.25, 0.05, depth.sub(ice.mul(1.2)).max(0))).mul(river.oneMinus()).smoothstep(0.45, 0.55).toVar()
    const rings = nature.ringsNode(spot).mul(0.5)
    const normal = normalize(vec3(
        slope.x.mul(0.36).add(rings.x),
        1,
        slope.y.mul(0.36).add(rings.y)
    )).toVar()
    const iceBumps = nature.clouds(spot.mul(0.21)).toVar()
    normal.assign(normalize(mix(normal, vec3(iceBumps.r.sub(0.5).mul(0.08), 1, iceBumps.g.sub(0.5).mul(0.08)), frozen)))

    // Foam: a fringe where the water ends, broken lines rolling in, lace on the shallows, white water in the river
    const rag = nature.clouds(spot.mul(0.09).add(time.mul(0.006))).r.toVar()
    const fine = nature.clouds(spot.mul(0.42).sub(time.mul(0.012))).g.toVar()
    const fringe = ramp(0.13, 0.02, depth.add(rag.sub(0.5).mul(0.16))).mul(fine.smoothstep(0.32, 0.55))
    const wave = fract(toShore.add(rag.sub(0.5).mul(4)).mul(0.24).add(time.mul(0.085)))
    const rolling = wave.smoothstep(0, 0.03).mul(ramp(0.17, 0.05, wave)).mul(fine.add(rag.mul(0.35)).smoothstep(0.5, 0.68))
        .mul(ramp(8, 1.5, toShore)).mul(river.oneMinus()).mul(calm)
    const lace = ramp(0.08, 0.015, nature.rock(spot.mul(0.12).add(time.mul(0.008))).b).mul(ramp(0.7, 0.1, depth)).mul(0.35).mul(fine)
    const churn = river.mul(ramp(0.9, 0.2, depth)).mul(high.g.mul(0.6).add(low.b.mul(0.4)).smoothstep(0.53, 0.68))

    // Behind the car: white where it has just been, then two lines that run apart
    const wake = terrain.tracksNode(spot).g.toVar()
    const wakeLines = wake.smoothstep(0.02, 0.16).mul(ramp(0.5, 0.2, wake))
    const wakeFoam = wakeLines.mul(0.75).add(wake.smoothstep(0.45, 0.85)).mul(fine.add(rag.mul(0.25)).smoothstep(0.42, 0.66))

    const foam = clamp(fringe.add(rolling.mul(0.8)).add(lace).add(churn.mul(0.7)).add(wakeFoam), 0, 1).mul(frozen.oneMinus()).toVar()

    const thick = exp(depth.mul(-2.1)).oneMinus().toVar()
    const alpha = float(0).toVar()

    return {
        color: vec3(0),
        normal,
        alpha,

        finish: (outputColor, { open, sun, toEye }) =>
        {
            const shaded = open.mul(0.35).add(0.65)

            const color = mix(shallowNode, deepNode, thick).toVar()
            color.addAssign(shallowNode.mul(max(slope.x.add(slope.y), 0)).mul(0.3).mul(thick.mul(0.5).oneMinus())) // Light in the crests
            color.mulAssign(shaded)

            // Ice: milky, with cracks and trapped air
            const cracks = ramp(0.05, 0.0, nature.rock(spot.mul(0.07)).b).add(ramp(0.03, 0.0, nature.rock(spot.mul(0.19).add(0.4)).b).mul(0.5))
            const frost = iceBumps.b.smoothstep(0.35, 0.8)
            const iceColor = mix(vec3(0.16, 0.30, 0.38), vec3(0.62, 0.72, 0.78), frost.mul(0.7).add(cracks.mul(0.6)).clamp(0, 1))
                .mul(sun.mul(0.55).mul(open).add(lighting.ambientColor.mul(lighting.ambientIntensity)))
            color.assign(mix(color, iceColor, frozen))

            const fresnel = pow(dot(normal, toEye).max(0).oneMinus(), 5).mul(0.97).add(0.03).toVar()
            const bounce = toEye.negate().reflect(normal).toVar()
            bounce.y.assign(abs(bounce.y))
            const sky = nature.skyNode(bounce).toVar()
            if(mirror)
                sky.assign(mirror(sky, slope))
            color.assign(mix(color, sky, fresnel.mul(mirror ? 1.5 : 1).add(0.05).clamp(0, 0.85)))

            // Path of light under a low sun or moon, and single sparks on the ripples
            const half = normalize(lighting.directionUniform.add(toEye))
            const fineNormal = normalize(normal.add(vec3(fine.sub(0.5), 0, rag.sub(0.5)).mul(0.35)))
            const spark = pow(dot(fineNormal, half).max(0), 420).mul(5).add(pow(dot(normal, half).max(0), 60).mul(0.12))
            color.addAssign(sun.mul(spark).mul(open).mul(foam.oneMinus()))

            const foamLight = foamNode.mul(shaded)
            color.assign(mix(color, foamLight, foam))
            color.addAssign(lighting.lampNode(positionWorld, normal).mul(0.12))

            outputColor.assign(color)
            alpha.assign(max(thick.mul(1.15).add(0.26).add(fresnel).clamp(0, 1).mul(depth.smoothstep(0, 0.05)), max(foam, frozen.mul(0.93).mul(depth.smoothstep(0, 0.02)))))
        },
    }
}
