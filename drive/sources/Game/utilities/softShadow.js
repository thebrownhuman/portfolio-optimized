import { add, Fn, reference, texture, vec2 } from 'three/tsl'

/**
 * How far a surface moves away from its own shadow, in metres: one pixel of the shadow map.
 * More than that and the shadow of a tyre starts next to the tyre, so that the car seems to float.
 */
export const getShadowOffset = (amplitude, mapSize) => amplitude * 2 / mapSize

/**
 * Where to look along one axis, and how much each place counts: a tent five pixels wide in three looks.
 * "part" is the place between two pixels, 0 to 1.
 */
export function getTent(part)
{
    const weights = [ part.mul(- 3).add(4), part.mul(0).add(7), part.mul(3).add(1) ]
    const places = [
        part.mul(- 2).add(3).div(weights[ 0 ]).sub(2),
        part.add(3).div(weights[ 1 ]),
        part.div(weights[ 2 ]).add(2),
    ]

    return { weights, places }
}

/**
 * Soft edges without grain. The filter of three.js turns its samples by another angle in every pixel,
 * which shows as speckles on the road and on the paint of the cars.
 */
export const softShadow = Fn(({ depthTexture, shadowCoord, shadow }) =>
{
    const mapSize = reference('mapSize', 'vec2', shadow)
    const position = shadowCoord.xy.mul(mapSize).toVar()
    const base = position.add(0.5).floor().toVar()
    const part = position.add(0.5).sub(base).toVar()
    const x = getTent(part.x)
    const y = getTent(part.y)
    const looks = []

    for(let j = 0; j < 3; j++)
    {
        for(let i = 0; i < 3; i++)
        {
            const place = base.sub(0.5).add(vec2(x.places[ i ], y.places[ j ])).div(mapSize)
            looks.push(texture(depthTexture, place).compare(shadowCoord.z).mul(x.weights[ i ]).mul(y.weights[ j ]))
        }
    }

    return add(...looks).div(144)
})
