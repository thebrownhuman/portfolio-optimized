import * as THREE from 'three/webgpu'
import { cameraPosition, Fn, normalWorld, positionWorld, texture, uv, vec3, vec4 } from 'three/tsl'
import { Game } from '../Game.js'
import { SIZE } from '../Land/layout.js'
import { solidSurface } from '../Land/solid.js'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'

/** Everything built on the land: towers, old town, bridges, stands, tents, lamps and rocks */
export class Town
{
    constructor()
    {
        this.game = Game.getInstance()
        this.data = this.game.land.town

        this.setLight()
        this.setMeshes()
        this.setPhysical()
        this.setBeams()
    }

    /** What all lamps together throw on a place */
    setLight()
    {
        const { land, lighting, terrain } = this.game

        this.game.lamps = {
            lightNode: (position, normal) =>
            {
                const glow = texture(land.glow, position.xz.div(SIZE).add(0.5)).rgb
                const above = position.y.sub(terrain.heightNode(position.xz))

                return glow.mul(glow).mul(2)
                    .mul(above.smoothstep(1.5, 8).oneMinus())
                    .mul(normal.y.mul(0.25).add(0.75))
                    .mul(lighting.lampsIntensity)
                    .mul(3)
            }
        }
    }

    setMeshes()
    {
        this.material = new MeshDefaultMaterial({ surface: solidSurface, hasSnow: false })
        this.group = new THREE.Group()

        for(const chunk of this.data.chunks)
        {
            const geometry = new THREE.BufferGeometry()
            geometry.setAttribute('position', new THREE.BufferAttribute(chunk.position, 3))
            geometry.setAttribute('normal', new THREE.BufferAttribute(chunk.normal, 4, true))
            geometry.setAttribute('tint', new THREE.BufferAttribute(chunk.tint, 4, true))
            geometry.setAttribute('stuff', new THREE.BufferAttribute(chunk.stuff, 4, true))
            geometry.setAttribute('skin', new THREE.BufferAttribute(chunk.skin, 4))
            geometry.setIndex(new THREE.BufferAttribute(chunk.index, 1))
            geometry.computeBoundingSphere()

            const mesh = new THREE.Mesh(geometry, this.material)
            mesh.castShadow = true
            mesh.receiveShadow = true
            mesh.matrixAutoUpdate = false
            this.group.add(mesh)
        }

        this.game.world.mirror.addTown(this.group.children.map(mesh => mesh.geometry))

        this.game.scene.add(this.group)
    }

    setPhysical()
    {
        const up = new THREE.Vector3(0, 1, 0)

        this.game.objects.add(
            null,
            {
                type: 'fixed',
                friction: 0.25,
                restitution: 0.1,
                colliders: this.data.colliders.map(({ shape, size, parameters, x, y, z, ry, category }) => ({
                    shape,
                    parameters: parameters ?? size,
                    position: { x: x ?? 0, y: y ?? 0, z: z ?? 0 },
                    quaternion: new THREE.Quaternion().setFromAxisAngle(up, ry ?? 0),
                    category: category ?? 'object',
                })),
                onCollision: (force, position) =>
                {
                    this.game.audio.groups.get('hitDefault').playRandomNext(force, position)
                }
            }
        )
    }

    /** Light that hangs in the air under the street lamps */
    setBeams()
    {
        const { beams } = this.data
        const count = beams.length / 5
        if(!count)
            return

        const geometry = new THREE.CylinderGeometry(0.06, 1, 1, 20, 1, true)
        geometry.translate(0, - 0.5, 0)

        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
        material.outputNode = Fn(() =>
        {
            const { reveal } = this.game
            positionWorld.xz.sub(reveal.position2Uniform).length().greaterThan(reveal.distance).discard()

            const toEye = cameraPosition.sub(positionWorld).normalize()
            const soft = normalWorld.dot(toEye).abs().pow(1.6)
            const dust = this.game.nature.clouds(positionWorld.xz.add(positionWorld.y).mul(0.09)).r.mul(0.7).add(0.5)
            // Smoothed edges read a bit beyond the shape: below 0 there is no power, and the screen would go black
            const strength = uv().y.max(0).pow(2.2).mul(soft).mul(dust).mul(this.game.lighting.lampsIntensity).mul(0.32)

            return vec4(vec3(1, 0.76, 0.46).mul(strength), 1)
        })()

        this.beams = new THREE.InstancedMesh(geometry, material, count)
        const object = new THREE.Object3D()
        for(let i = 0; i < count; i++)
        {
            const [ x, y, z, radius, height ] = beams.subarray(i * 5, i * 5 + 5)
            object.position.set(x, y, z)
            object.scale.set(radius, height, radius)
            object.updateMatrix()
            this.beams.setMatrixAt(i, object.matrix)
        }
        this.beams.frustumCulled = false
        this.beams.renderOrder = 3
        this.game.scene.add(this.beams)

        this.game.ticker.events.on('tick', () =>
        {
            this.beams.visible = this.game.lighting.lampsIntensity.value > 0.02
        }, 10)
    }
}
