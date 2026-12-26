import { abs, attribute, float, floor, fract, max, min, mix, positionWorld, select, step, varying, vec2, vec3 } from 'three/tsl'
import { Game } from '../Game.js'
import { bumped, ramp, random } from './Nature.js'
import { STUFF } from './kit.js'

/**
 * Surface of everything the kit builds. One shader for all of it: each piece says what it is made of,
 * and plaster falls off, paint wears at the edges, panes light up at night, all without a picture file.
 */
export function solidSurface()
{
    const { nature, lighting } = Game.getInstance()

    const tint = attribute('tint', 'vec4')
    const base = tint.rgb.mul(tint.rgb).toVar()
    const stuff = attribute('stuff', 'vec4').mul(255).round().toVar()
    const chance = stuff.y.div(255).toVar()
    const skin = attribute('skin', 'vec4')
    const spot = skin.xy
    const half = skin.zw
    const is = (...names) => names
        .map(name => select(abs(stuff.x.sub(STUFF[name])).lessThan(0.5), float(1), float(0)))
        .reduce((a, b) => a.add(b))

    const normal = varying(attribute('normal', 'vec4').xyz).normalize().toVar()

    // Pictures every stuff reads in its own way
    const place = spot.add(chance.mul(37))
    const wide = nature.clouds(place.mul(0.075)).toVar()
    const fine = nature.clouds(place.mul(0.62)).toVar()
    const cracked = nature.rock(place.mul(0.19)).toVar()
    const lengthwise = select(half.x.greaterThan(half.y), spot, spot.yx)
    const fibre = nature.clouds(vec2(lengthwise.x.mul(0.045), lengthwise.y.mul(1.1)).add(chance.mul(11))).toVar()

    const toEdge = min(half.x.sub(abs(spot.x)), half.y.sub(abs(spot.y)))
    const worn = ramp(0.07, 0, toEdge.add(fine.r.sub(0.5).mul(0.12))).toVar()
    const above = spot.y.add(half.y) // Metres above the foot of the piece
    const foot = select(half.y.lessThan(900), ramp(1.3, 0, above.add(wide.g.sub(0.5).mul(1.4))), float(0))

    const color = base.mul(wide.r.mul(0.3).add(0.85)).toVar()
    const height = fine.g.mul(0.012).toVar()
    const roughness = float(0.82).toVar()
    const metalness = float(0).toVar()
    const glow = vec3(0).toVar()
    const mirror = float(0).toVar()

    // Bricks and blocks: rows, joints, each a little different
    const blocks = (width, tall) =>
    {
        const row = floor(above.div(tall))
        const across = spot.x.div(width).add(row.mul(0.5))
        const cell = vec2(floor(across), row)
        const inside = min(min(fract(across), fract(across).oneMinus()).mul(width), min(fract(above.div(tall)), fract(above.div(tall)).oneMinus()).mul(tall))
        return { tone: random(cell.add(chance.mul(19))), joint: ramp(0.035, 0.012, inside.add(fine.r.sub(0.5).mul(0.02))) }
    }
    const brick = blocks(0.42, 0.17)
    const block = blocks(0.95, 0.46)

    // Plaster, washed and patched, that has come off in places and shows the bricks
    {
        const on = is('plaster')
        const gone = wide.g.add(foot.mul(0.16)).add(worn.mul(0.1)).smoothstep(0.65, 0.675).mul(normal.y.smoothstep(0.4, 0.6).oneMinus())
        const mud = vec3(0.36, 0.17, 0.09).mul(brick.tone.mul(0.5).add(0.7)).mul(brick.joint.mul(0.55).oneMinus())
        const wash = base.mul(wide.r.mul(0.42).add(0.76)).mul(cracked.r.mul(0.16).add(0.92)).mul(vec3(1).sub(foot.mul(vec3(0.24, 0.3, 0.38))))
        color.assign(mix(color, mix(wash, mud, gone), on))
        height.assign(mix(height, gone.oneMinus().mul(0.035).add(fine.r.mul(0.02)).sub(brick.joint.mul(gone).mul(0.02)), on))
    }

    // Rammed earth in layers, with the holes the beams of the scaffold left
    {
        const on = is('mud')
        const layer = ramp(0.05, 0, abs(fract(above.div(0.85)).sub(0.5)).sub(0.5).abs().mul(0.85).add(fine.r.sub(0.5).mul(0.03)))
        const hole = fract(vec2(spot.x.div(1.25).add(floor(above.div(0.85)).mul(0.5)), above.div(0.85))).sub(0.5).mul(vec2(1.25, 0.85)).length()
        const dark = ramp(0.075, 0.05, hole)
        color.assign(mix(color, base.mul(wide.r.mul(0.5).add(0.72)).mul(layer.mul(0.25).oneMinus()).mul(dark.mul(0.8).oneMinus()).mul(cracked.r.mul(0.3).add(0.85)), on))
        height.assign(mix(height, fine.r.mul(0.035).sub(layer.mul(0.02)).sub(dark.mul(0.05)), on))
    }

    // Wood: fibre along the plank, pale where hands and weather rub
    {
        const on = is('wood')
        color.assign(mix(color, base.mul(fibre.g.mul(0.9).add(0.5)).add(worn.mul(0.06)), on))
        height.assign(mix(height, fibre.g.mul(0.012), on))
        roughness.assign(mix(roughness, 0.68, on))
    }

    // Hewn stone
    {
        const on = is('stone')
        const tone = base.mul(block.tone.mul(0.32).add(0.8)).mul(cracked.r.mul(0.3).add(0.82))
        color.assign(mix(color, tone.mul(block.joint.mul(0.5).oneMinus()).add(worn.mul(0.05)), on))
        height.assign(mix(height, fine.r.mul(0.02).sub(block.joint.mul(0.03)), on))
        roughness.assign(mix(roughness, 0.74, on))
    }

    // Cliffs in layers
    {
        const on = is('rock')
        const layers = nature.clouds(vec2(positionWorld.x.add(positionWorld.z).mul(0.02), positionWorld.y.mul(0.19).add(wide.r.mul(0.22)))).g
        const crack = ramp(0.06, 0, cracked.b)
        const green = normal.y.add(wide.g.sub(0.5)).smoothstep(0.55, 0.85).mul(ramp(9, 5, positionWorld.y)).mul(nature.clouds(positionWorld.xz.mul(0.05)).b.smoothstep(0.4, 0.6))
        const stone = base.mul(layers.mul(0.8).add(0.52)).mul(crack.mul(0.45).oneMinus())
        color.assign(mix(color, mix(stone, vec3(0.13, 0.19, 0.04).mul(fine.g.add(0.5)), green.mul(0.85)), on))
        height.assign(mix(height, fine.r.mul(0.05).add(layers.mul(0.12)).sub(crack.mul(0.05)), on))
        roughness.assign(mix(roughness, 0.86, on))
    }

    // Asphalt of the bridges, dashes in the middle
    {
        const on = is('road')
        const grit = nature.rock(spot.mul(0.55)).a
        const paint = max(ramp(0.1, 0.07, abs(spot.x)).mul(step(0.5, fract(spot.y.div(4)))), ramp(0.08, 0.05, abs(abs(spot.x).sub(half.x.sub(0.34))))).mul(ramp(0.7, 0.5, fine.r))
        color.assign(mix(color, mix(vec3(0.075, 0.072, 0.076).mul(fine.b.mul(0.5).add(grit.mul(0.5)).add(0.55)), vec3(0.62, 0.6, 0.55), paint), on))
        height.assign(mix(height, grit.mul(0.009), on))
        roughness.assign(mix(roughness, 0.84, on))
    }

    // Roofs of palm leaves
    {
        const on = is('thatch')
        const straw = nature.clouds(vec2(spot.x.mul(1.3), spot.y.mul(0.07)).add(chance.mul(5)))
        const layers = fract(spot.y.mul(1.6).add(fine.r.mul(0.35)))
        color.assign(mix(color, base.mul(straw.g.mul(1.1).add(0.3)).mul(layers.mul(0.4).add(0.7)), on))
        height.assign(mix(height, straw.g.mul(0.05).add(layers.mul(0.05)), on))
        roughness.assign(mix(roughness, 0.95, on))
    }

    // Metal: brushed, brown where it is wet
    {
        const on = is('metal')
        const rust = wide.b.add(worn.mul(0.2)).add(foot.mul(0.12)).smoothstep(0.62, 0.72).mul(0.5)
        color.assign(mix(color, mix(base.mul(fibre.r.mul(0.24).add(0.88)), vec3(0.19, 0.075, 0.03), rust), on))
        roughness.assign(mix(roughness, rust.mul(0.4).add(0.34), on))
        metalness.assign(mix(metalness, rust.oneMinus().mul(0.75), on))
    }

    // Towers. Panes between frames, some lit in the evening, each hangs a little different
    {
        const on = is('glass')
        const pane = vec2(0.72, 1.15)
        const grid = vec2(spot.x, above).div(pane)
        const id = floor(grid)
        const inPane = min(fract(grid), fract(grid).oneMinus()).mul(pane)
        const frame = max(ramp(0.055, 0.035, inPane.x), ramp(0.1, 0.075, inPane.y))
        const luck = random(id.add(chance.mul(71)))
        const lit = step(0.56, random(id.mul(vec2(1, 3.7)).add(chance.mul(13)).floor()))
        const lamp = mix(vec3(1, 0.66, 0.30), vec3(0.72, 0.86, 1), step(0.8, luck))
        const room = fract(grid).y.smoothstep(0, 0.9).mul(0.7).add(0.3)
        color.assign(mix(color, mix(base.mul(luck.mul(0.35).add(0.75)), vec3(0.32, 0.33, 0.35), frame), on))
        glow.addAssign(lamp.mul(lit).mul(room).mul(luck.mul(0.9).add(0.35)).mul(frame.oneMinus()).mul(lighting.lampsIntensity).mul(0.95).mul(on))
        height.assign(mix(height, frame.mul(0.03).add(luck.mul(0.012).mul(fract(grid).x)), on))
        roughness.assign(mix(roughness, mix(0.12, 0.5, frame), on))
        mirror.addAssign(frame.oneMinus().mul(on))
    }

    // Walls with rows of windows
    {
        const on = is('windows')
        const cell = vec2(1.05, 1.25)
        const grid = vec2(spot.x, above).div(cell)
        const id = floor(grid)
        const inside = abs(fract(grid).sub(0.5)).mul(cell)
        const open = step(inside.x, 0.31).mul(step(inside.y, 0.4)).mul(step(0.3, above))
        const sill = step(inside.x, 0.37).mul(step(inside.y, 0.46)).sub(open)
        const luck = random(id.add(chance.mul(53)))
        const wall = base.mul(wide.r.mul(0.24).add(0.86)).mul(vec3(1).sub(foot.mul(0.2)))
        const streak = nature.clouds(vec2(spot.x.mul(0.9), above.mul(0.03))).g.smoothstep(0.5, 0.75).mul(0.14)
        color.assign(mix(color, mix(mix(wall.mul(streak.oneMinus()), base.mul(1.15), sill.max(0)), vec3(0.03, 0.05, 0.07), open), on))
        glow.addAssign(vec3(1, 0.62, 0.28).mul(step(0.55, luck)).mul(luck).mul(open).mul(lighting.lampsIntensity).mul(on))
        height.assign(mix(height, open.mul(-0.06).add(fine.g.mul(0.01)), on))
        roughness.assign(mix(roughness, mix(0.8, 0.12, open), on))
        mirror.addAssign(open.mul(0.7).mul(on))
    }

    // Zellige: stars of eight points between crosses, every tile glazed by hand
    {
        const on = is('tile')
        const p = fract(spot.div(0.62)).sub(0.5)
        const a = abs(p)
        const star = max(step(max(a.x, a.y), 0.29), step(a.x.add(a.y), 0.41))
        const ring = max(step(max(a.x, a.y), 0.33), step(a.x.add(a.y), 0.465)).sub(star)
        const core = step(max(max(a.x, a.y), a.x.add(a.y).mul(0.72)), 0.12)
        const luck = random(floor(spot.div(0.155)))
        const glaze = mix(mix(vec3(0.72, 0.67, 0.56), base, star), vec3(0.8, 0.45, 0.08), core)
        color.assign(mix(color, mix(glaze, vec3(0.55, 0.5, 0.42), ring).mul(luck.mul(0.35).add(0.75)), on))
        height.assign(mix(height, ring.mul(-0.01).add(luck.mul(0.004)), on))
        roughness.assign(mix(roughness, 0.22, on))
    }

    // Cloth with stripes, the sun comes through
    const cloth = is('cloth').toVar()
    {
        const stripe = step(0.5, fract(spot.x.div(0.85))).mul(step(0.35, chance))
        color.assign(mix(color, mix(base, vec3(0.78, 0.71, 0.58), stripe).mul(fibre.r.mul(0.25).add(0.85)), cloth))
        roughness.assign(mix(roughness, 0.95, cloth))
    }

    // Windows and doors of the old town: carved lattice in front of a lit room
    {
        const on = is('pane')
        const lattice = fract(vec2(spot.x.add(spot.y), spot.x.sub(spot.y)).div(0.2)).sub(0.5)
        const bars = max(ramp(0.3, 0.42, abs(lattice.x).oneMinus().sub(0.45).abs()), step(0.36, max(abs(lattice.x), abs(lattice.y))))
        const wood = max(bars, step(toEdge, 0.07))
        color.assign(mix(color, mix(vec3(0.02, 0.016, 0.012), base.mul(fibre.g.mul(0.7).add(0.6)), wood), on))
        glow.addAssign(vec3(1, 0.5, 0.17).mul(step(0.3, chance)).mul(wood.oneMinus()).mul(lighting.lampsIntensity).mul(1.7).mul(on))
        height.assign(mix(height, wood.mul(0.03), on))
        roughness.assign(mix(roughness, 0.6, on))
    }

    // Lamps
    {
        const on = is('glow')
        color.assign(mix(color, base.mul(0.7), on))
        glow.addAssign(base.mul(lighting.lampsIntensity.mul(5).add(0.12)).mul(on))
    }

    // Writing that shines out of a metal skin
    {
        const on = is('screen')
        const line = nature.rock(vec2(spot.x.mul(0.055), spot.y.mul(0.045))).b.toVar()
        const script = ramp(0.055, 0.03, line).mul(nature.clouds(spot.mul(0.05)).r.smoothstep(0.32, 0.42))
        color.assign(mix(color, mix(base, vec3(0.02, 0.03, 0.04), script), on))
        glow.addAssign(vec3(0.75, 0.9, 1).mul(script).mul(lighting.lampsIntensity.mul(1.5)).mul(on))
        roughness.assign(mix(roughness, 0.3, on))
        metalness.assign(mix(metalness, 0.6, on))
        height.assign(mix(height, script.mul(-0.04), on))
    }

    // Snow stays on whatever looks up
    const snow = nature.snowNode(positionWorld.xz, positionWorld.y).mul(normal.y.add(fine.r.sub(0.5).mul(0.3)).smoothstep(0.5, 0.72)).toVar()
    color.assign(mix(color, nature.snowColorNode(fine.r), snow))
    roughness.assign(mix(roughness, 0.75, snow))
    metalness.mulAssign(snow.oneMinus())
    glow.mulAssign(snow.oneMinus())
    height.assign(mix(height, fine.r.mul(0.03).add(0.05), snow))

    return {
        color,
        normal: bumped(normal, height),
        roughness,
        metalness,
        occlusion: float(1).sub(foot.mul(0.25)),
        alpha: nature.openNode(),

        finish: (outputColor, { open, sun, toEye, normal: facing }) =>
        {
            // Glass shows the sky. Seen from above it would only show the street, which looks dull: turn it up.
            // Low down stands the dark outline of the houses across the street
            const bounce = toEye.negate().reflect(facing)
            const lifted = vec3(bounce.x, abs(bounce.y).mul(0.75).add(above.mul(0.02)).add(0.03), bounce.z).normalize()
            const skyline = nature.clouds(vec2(bounce.x.add(bounce.z).mul(0.35).add(spot.x.mul(0.012)), chance)).r.mul(9).add(0.5)
            const sky = nature.skyNode(lifted).mul(base.mul(0.9).add(0.45)).mul(above.smoothstep(skyline.sub(0.4), skyline.add(0.4)).mul(0.62).add(0.38))
            outputColor.assign(mix(outputColor, sky, mirror.mul(0.8)))

            outputColor.addAssign(base.mul(sun).mul(open).mul(cloth).mul(0.22))
            outputColor.addAssign(glow)
        },
    }
}
