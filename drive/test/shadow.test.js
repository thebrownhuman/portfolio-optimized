import { describe, expect, it } from 'vitest'
import { getShadowOffset, getTent } from '../sources/Game/utilities/softShadow.js'

/** A number that calculates like a shader node */
const node = (value) => ({
    value,
    mul: (other) => node(value * (other.value ?? other)),
    add: (other) => node(value + (other.value ?? other)),
    sub: (other) => node(value - (other.value ?? other)),
    div: (other) => node(value / (other.value ?? other)),
})

/** How much light arrives along one axis when everything left of the edge is lit, with the smooth compare of the graphics card */
const getLight = (position, edge) =>
{
    const base = Math.floor(position + 0.5)
    const { weights, places } = getTent(node(position + 0.5 - base))
    const compare = (x) =>
    {
        const left = Math.floor(x - 0.5)
        const share = x - 0.5 - left
        return (left < edge ? 1 - share : 0) + (left + 1 < edge ? share : 0)
    }

    return weights.reduce((sum, weight, i) => sum + weight.value * compare(base - 0.5 + places[ i ].value), 0) / 12
}

describe('shadows', () =>
{
    it('start at the tyre and not next to it', () =>
    {
        expect(getShadowOffset(33.2, 2048)).toBeLessThan(0.04)
    })

    it('keep more distance when their pixels are larger', () =>
    {
        expect(getShadowOffset(33.2, 512)).toBeCloseTo(getShadowOffset(33.2, 2048) * 4)
    })

    it('get dark evenly at the edge, without steps and without grain', () =>
    {
        let last = getLight(0, 10)
        expect(last).toBeCloseTo(1)

        for(let position = 0; position < 20; position += 0.05)
        {
            const light = getLight(position, 10)
            expect(light).toBeLessThanOrEqual(last + 1e-6)
            expect(last - light).toBeLessThan(0.02)
            last = light
        }

        expect(last).toBeCloseTo(0)
    })
})
