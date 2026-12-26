import { float, floor, Fn, fract, mix, positionLocal, sin, step, time, uniform, vec2, vec3 } from 'three/tsl'
import { Game } from '../Game.js'
import { ramp, random } from './Nature.js'

/**
 * The sky somebody sees who looks ahead instead of down: haze at the horizon, sun or moon, clouds and stars.
 * What stands far away fades into the same colours
 */
export function createSky()
{
    const { lighting, nature } = Game.getInstance()

    const cover = uniform(0.3) // Clouds
    const grey = nature.overcast
    const flash = uniform(0) // Lightning

    const lightning = vec3(0.5, 0.56, 0.75).mul(flash)
    const weatherNode = Fn(([ sky ]) => nature.greyNode(sky).add(lightning))

    /** Without sun and clouds, for whatever disappears in the distance */
    const hazeNode = Fn(([ direction ]) =>
    {
        const toSun = direction.dot(lighting.directionUniform).max(0)
        const glow = lighting.colorUniform.mul(toSun.pow(5).mul(0.2)).mul(grey.oneMinus()).mul(lighting.intensityUniform.min(1))
        return nature.skyNode(direction).add(lightning).add(glow)
    })

    const pictureNode = Fn(() =>
    {
        const { colorUniform, directionUniform, intensityUniform, lampsIntensity } = lighting
        const direction = positionLocal.normalize().toVar()
        const above = direction.y.max(0).toVar()
        const sky = hazeNode(direction).toVar()
        sky.assign(mix(sky, weatherNode(nature.skyHigh), above.smoothstep(0.01, 0.3)))
        const clear = grey.oneMinus()
        const toSun = direction.dot(directionUniform).toVar()

        // Stars
        const place = direction.mul(64)
        const cell = floor(place)
        const luck = random(cell.xy.add(cell.z.mul(17.3))).toVar()
        const twinkle = sin(time.mul(1.7).add(luck.mul(900))).mul(0.3).add(0.7)
        const star = step(0.975, luck).mul(ramp(0.34, 0.05, fract(place).sub(0.5).length())).mul(twinkle).mul(above.smoothstep(0.03, 0.3))
        sky.addAssign(vec3(0.85, 0.9, 1).mul(star).mul(lampsIntensity.smoothstep(0.5, 1)).mul(clear).mul(luck.sub(0.975).mul(60).add(0.3)))

        // Sun or moon
        const disc = toSun.smoothstep(0.9991, 0.9994)
        const halo = toSun.max(0).pow(180).mul(0.45)
        sky.addAssign(colorUniform.mul(disc.mul(5).add(halo)).mul(intensityUniform.min(1)).mul(clear))

        // Clouds on a flat ceiling, closer together towards the horizon
        const spot = direction.xz.div(above.add(0.14)).mul(0.055).add(time.mul(vec2(0.0011, 0.0004))).toVar()
        const shape = nature.clouds(spot).r.mul(0.62).add(nature.clouds(spot.mul(3.1).add(0.37)).g.mul(0.38)).toVar()
        const lit = shape.sub(nature.clouds(spot.add(directionUniform.xz.mul(0.022))).r.mul(0.62).add(0.19)).mul(3.2).add(0.55).clamp(0, 1)
        const edge = mix(float(0.68), float(0.26), cover).toVar()
        const body = shape.smoothstep(edge, edge.add(0.15)).mul(above.smoothstep(0.015, 0.16))
        const dark = weatherNode(mix(nature.skyLow, nature.skyHigh, 0.35)).mul(0.82)
        const bright = weatherNode(colorUniform.mul(intensityUniform.min(1.05)).mul(0.62).add(nature.skyLow.mul(0.42)))
        sky.assign(mix(sky, mix(dark, bright, lit), body.mul(0.88)))

        return sky
    })()

    const update = () =>
    {
        const { atmosphere, weather } = Game.getInstance()
        cover.value = Math.min(1, Math.max(0, 0.48 + weather.clouds.value * 0.36 + atmosphere.overcast * 0.5))
        flash.value = atmosphere.flash.value * 0.8
    }

    return { hazeNode, pictureNode, update }
}
