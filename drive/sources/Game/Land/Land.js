import * as THREE from 'three/webgpu'
import { buildLand, FLOW_RESOLUTION, HEIGHT_CELLS, heightAt, MAP_RESOLUTION, slopeAt } from './build.js'
import { cloudPicture, rockPicture } from './pictures.js'
import { SIZE } from './layout.js'
import { coastGap } from './places.js'
import { buildTown, GLOW_RESOLUTION } from './town.js'

/** Holds the land: heights for wheels and props, pictures for the shaders */
export class Land
{
    constructor()
    {
        this.size = SIZE
        this.cells = HEIGHT_CELLS
        this.promise = this.load()
    }

    async load()
    {
        const data = await this.build()

        this.heights = data.heights
        this.bridges = data.bridges

        const rows = HEIGHT_CELLS + 1
        this.relief = this.getTexture(data.relief, rows, THREE.HalfFloatType)
        this.surface = this.getTexture(data.surface, MAP_RESOLUTION, THREE.UnsignedByteType)
        this.ways = this.getTexture(data.ways, MAP_RESOLUTION, THREE.HalfFloatType)
        this.flow = this.getTexture(data.flow, FLOW_RESOLUTION, THREE.UnsignedByteType)
        this.town = data.town
        this.glow = this.getTexture(data.town.glow, GLOW_RESOLUTION, THREE.UnsignedByteType)
        this.clouds = this.getPattern(data.clouds)
        this.rock = this.getPattern(data.rock)

        return this
    }

    build()
    {
        return new Promise((resolve) =>
        {
            const buildHere = () =>
            {
                const land = buildLand()
                resolve({ ...land, town: buildTown(land), clouds: cloudPicture(), rock: rockPicture() })
            }

            try
            {
                const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })

                worker.addEventListener('message', (event) =>
                {
                    worker.terminate()
                    resolve(event.data)
                })
                worker.addEventListener('error', buildHere)
            }
            catch
            {
                buildHere()
            }
        })
    }

    getTexture(data, resolution, type)
    {
        const texture = new THREE.DataTexture(data, resolution, resolution, THREE.RGBAFormat, type)
        texture.minFilter = THREE.LinearFilter
        texture.magFilter = THREE.LinearFilter
        texture.needsUpdate = true

        return texture
    }

    /** Picture that repeats, sharp from close and calm from far */
    getPattern(data)
    {
        const resolution = Math.sqrt(data.length / 4)
        const texture = this.getTexture(data, resolution, THREE.UnsignedByteType)
        texture.wrapS = THREE.RepeatWrapping
        texture.wrapT = THREE.RepeatWrapping
        texture.minFilter = THREE.LinearMipmapLinearFilter
        texture.generateMipmaps = true
        texture.anisotropy = 4

        return texture
    }

    getHeight(x, z)
    {
        return heightAt(this.heights, x, z)
    }

    /** Metres to the sea, below 0 in it */
    getSeaGap(x, z)
    {
        return coastGap(x, z)
    }

    /** Spots of something that is there many times, see stunts.js */
    place(items)
    {
        return items.map(({ x, z, foot, up, angle }) =>
        {
            const spot = new THREE.Object3D()
            spot.position.set(x, this.getHeight(foot.x, foot.z) + up, z)
            spot.rotation.y = angle
            spot.needsUpdate = true

            return spot
        })
    }

    /** Direction that points away from the ground */
    getNormal(x, z, target = new THREE.Vector3())
    {
        const slope = slopeAt(this.heights, x, z)
        return target.set(slope[0], 1, slope[1]).normalize()
    }
}
