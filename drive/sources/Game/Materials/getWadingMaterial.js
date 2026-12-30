import { abs, cameraPosition, exp, Fn, mix, positionWorld, time, vec4 } from 'three/tsl'
import { Game } from '../Game.js'
import { waveNode } from '../Land/water.js'

const ABSORPTION = 1.25 // Per metre of water between the eye and the thing
const RIM = 0.05 // Half of the line of foam where the water touches it, in metres

const copies = new WeakMap()

/**
 * The same material for things that go into the water. They have to be drawn after the water, see Cars.group:
 * the more of it is above them, the less of them comes through.
 */
export function getWadingMaterial(material)
{
    if(!copies.has(material))
    {
        const copy = material.clone()
        copy.transparent = true
        copy.forceSinglePass = true
        copy.outputNode = Fn(() =>
        {
            const { lighting, nature, water, world } = Game.getInstance()

            const output = vec4(material.outputNode).toVar()
            const depth = water.surfaceElevationUniform.add(waveNode(positionWorld.xz)).sub(positionWorld.y).toVar()
            const toEye = cameraPosition.sub(positionWorld).normalize()

            const ripple = nature.clouds(positionWorld.xz.mul(0.22).add(time.mul(0.03))).r.sub(0.5).mul(0.05)
            const rim = abs(depth.add(ripple)).smoothstep(0, RIM).oneMinus().mul(world.waterSurface.iceRatio.oneMinus())
            const foam = lighting.ambientColor.mul(lighting.ambientIntensity).add(lighting.colorUniform.mul(lighting.intensityUniform).mul(0.3))
            output.rgb.assign(mix(output.rgb, foam, rim.mul(0.3)))

            return vec4(output.rgb, output.a.mul(exp(depth.max(0).div(toEye.y.max(0.35)).mul(- ABSORPTION))))
        })()

        copies.set(material, copy)
        copies.set(copy, copy)
    }

    return copies.get(material)
}
