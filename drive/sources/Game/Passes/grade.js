import { Fn, luminance, mix, uniform, vec4 } from 'three/tsl'

/**
 * Colour grade of a film: dark and bright parts of the picture each lean towards a colour,
 * which follows the time of day. Two multiplications per pixel, no extra pass.
 */
export const grade = (node, dayCycles) =>
{
    // Same objects as the ones the cycles update, so there is nothing to copy
    const dark = uniform(dayCycles.properties.gradeDark.value)
    const bright = uniform(dayCycles.properties.gradeBright.value)

    return Fn(() =>
    {
        const base = vec4(node).toVar()
        return vec4(base.rgb.mul(mix(dark, bright, luminance(base.rgb).smoothstep(0.05, 0.75))), base.a)
    })()
}
