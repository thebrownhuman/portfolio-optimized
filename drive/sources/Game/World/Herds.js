import * as THREE from 'three/webgpu'
import { Game } from '../Game.js'
import { findVisible } from '../utilities/visible.js'

const MARGIN = 0.6 // Metres, for the wind and for the shadows, which are one frame behind

/**
 * Plants are many and stand still. Of each kind, only the ones on the screen and the ones that may
 * throw a shadow on it are drawn.
 */
export class Herds
{
    constructor()
    {
        this.game = Game.getInstance()

        this.list = []
        this.matrix = new THREE.Matrix4()
        this.seen = new THREE.Frustum()
        this.shaded = new THREE.Frustum()

        // After camera and light
        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 13)
    }

    /** `attributes`: whatever else there is one of for each instance */
    add(mesh, attributes = [])
    {
        const { instanceMatrix } = mesh
        const { center, radius } = mesh.geometry.boundingSphere ?? (mesh.geometry.computeBoundingSphere(), mesh.geometry.boundingSphere)
        const reach = center.length() + radius

        const balls = new Float32Array(mesh.count * 4)
        for(let i = 0; i < mesh.count; i++)
        {
            this.matrix.fromArray(instanceMatrix.array, i * 16)
            balls.set(this.matrix.elements.slice(12, 15), i * 4)
            balls[i * 4 + 3] = reach * this.matrix.getMaxScaleOnAxis() + MARGIN
        }

        const parts = [ instanceMatrix, ...attributes ].map(attribute => ({ attribute, all: attribute.array.slice() }))
        for(const { attribute } of parts)
            attribute.setUsage(THREE.DynamicDrawUsage)

        this.list.push({ mesh, balls, parts, found: new Uint32Array(mesh.count).map((_, i) => i), count: mesh.count })
    }

    update()
    {
        const { camera, drive } = this.game.view
        const { light } = this.game.lighting

        this.seen.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem)

        // On the road, nothing is left of a plant behind the haze
        if(drive.weight === 1)
            this.seen.planes[4].constant -= Math.max(0, camera.far - this.game.fog.far.value - 10)

        light.updateMatrixWorld()
        light.target.updateMatrixWorld()
        light.shadow.updateMatrices(light)
        const { camera: sun } = light.shadow
        this.shaded.setFromProjectionMatrix(this.matrix.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse), sun.coordinateSystem)

        const frustums = [ this.seen.planes, this.shaded.planes ]
        for(const herd of this.list)
        {
            const { count, isChanged } = findVisible(herd.balls, frustums, herd.found, herd.count)
            if(!isChanged)
                continue

            herd.count = count
            herd.mesh.count = count

            for(const { attribute, all } of herd.parts)
            {
                const { array, itemSize } = attribute
                for(let i = 0; i < count; i++)
                {
                    const from = herd.found[i] * itemSize
                    for(let j = 0; j < itemSize; j++)
                        array[i * itemSize + j] = all[from + j]
                }
                attribute.clearUpdateRanges()
                attribute.addUpdateRange(0, count * itemSize)
                attribute.needsUpdate = true
            }
        }
    }
}
