import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { findVisible } from '../sources/Game/utilities/visible.js'

const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
camera.updateMatrixWorld()
const { planes } = new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix)

const balls = new Float32Array([
    0, 0, - 10, 1,     // Ahead
    0, 0, 10, 1,       // Behind
    0, 0, 0.5, 1,      // Around the camera
    50, 0, - 10, 1,    // To the side
    0, 0, - 150, 1,    // Too far
])
const start = () => new Uint32Array(5).map((_, i) => i)

describe('findVisible', () =>
{
    it('finds what is in the frustum, even if only in part', () =>
    {
        const found = start()
        expect(findVisible(balls, [ planes ], found, 5)).toEqual({ count: 2, isChanged: true })
        expect([ ...found.slice(0, 2) ]).toEqual([ 0, 2 ])
    })

    it('says when nothing has changed', () =>
    {
        const found = start()
        const { count } = findVisible(balls, [ planes ], found, 5)
        expect(findVisible(balls, [ planes ], found, count)).toEqual({ count, isChanged: false })
    })

    it('takes what any of the frustums holds, once', () =>
    {
        const everywhere = [ { normal: new THREE.Vector3(0, 0, 1), constant: 1000 } ]
        const found = start()
        expect(findVisible(balls, [ planes, everywhere ], found, 5)).toEqual({ count: 5, isChanged: false })
        expect([ ...found ]).toEqual([ 0, 1, 2, 3, 4 ])
    })
})
