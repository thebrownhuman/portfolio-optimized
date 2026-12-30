import * as THREE from 'three/webgpu'
import { Fn, instancedBufferAttribute, mix, select, smoothstep, step, texture, uniform, uv, varying, vec3, vec4 } from 'three/tsl'
import { Game } from '../../Game.js'

const COUNT = 320
const GRAVITY = 9.81

/** What it is */
export const EARTH = 0
export const DROP = 1
export const FLAKE = 0.5 // Snow

/**
 * Small things that fly in a curve and fall down again: drops of water, clods of earth and snow.
 * Written once like the puffs
 */
export class Bits
{
    constructor()
    {
        this.game = Game.getInstance()
        this.time = uniform(0)
        this.next = 0
        this.end = 0

        this.setMesh()
    }

    setMesh()
    {
        const create = (fill = 0) => new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4).fill(fill), 4).setUsage(THREE.DynamicDrawUsage)

        this.births = create(- 1000) // Place and time
        this.moves = create() // Speed and size
        this.looks = create(1) // Kind, seconds it lasts

        const birth = instancedBufferAttribute(this.births)
        const move = instancedBufferAttribute(this.moves)
        const look = instancedBufferAttribute(this.looks)
        const seconds = this.time.sub(birth.w)
        const age = seconds.div(look.y).clamp(0, 1)
        const isDrop = look.x.greaterThan(0.5)
        const { lighting, terrain, noises } = this.game

        const material = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false })

        material.positionNode = birth.xyz.add(move.xyz.mul(seconds)).sub(vec3(0, seconds.mul(seconds).mul(GRAVITY / 2), 0))

        // Water comes apart on its way, earth doesn't
        material.scaleNode = move.w.mul(select(isDrop, age.mul(1.6).add(0.6), 1)).mul(step(age, 0.999))
        material.rotationNode = birth.x.mul(9).add(birth.z.mul(7)).add(seconds.mul(move.x))

        const hue = varying(Fn(() =>
        {
            const earth = terrain.colorNode(terrain.terrainNode(birth.xz)).mul(0.62)
            const light = lighting.colorUniform.mul(lighting.intensityUniform).mul(0.4).add(lighting.ambientColor.mul(lighting.ambientIntensity))
            return mix(earth, vec3(0.8, 0.9, 0.95), look.x.mul(2).min(1)).mul(light)
        })())
        const kind = varying(look.x)
        const thick = varying(age.oneMinus().max(0).pow(select(isDrop, 0.9, 0.25)))
        const seed = varying(birth.xz.mul(0.71).add(birth.w))

        material.outputNode = Fn(() =>
        {
            const place = uv()
            const shape = texture(noises.perlin, place.mul(0.4).add(seed)).r
            const round = place.sub(0.5).length().add(shape.sub(0.5).mul(0.45))
            const drops = smoothstep(0.46, 0.18, round).mul(shape.smoothstep(0.3, 0.62)).mul(0.85)
            const clod = smoothstep(0.3, 0.24, round)
            return vec4(hue.mul(shape.mul(0.5).add(0.75)), mix(clod, drops, kind).mul(thick))
        })()

        this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material)
        this.mesh.count = COUNT
        this.mesh.frustumCulled = false
        this.mesh.renderOrder = 2
        this.mesh.visible = false
        this.game.scene.add(this.mesh)
    }

    add({ x, y, z }, speed, { size = 0.1, kind = EARTH, life = 0.9 } = {})
    {
        const i = this.next * 4
        this.next = (this.next + 1) % COUNT

        this.births.array.set([ x, y, z, this.time.value ], i)
        this.moves.array.set([ ...speed, size ], i)
        this.looks.array.set([ kind, life, 0, 0 ], i)

        for(const attribute of [ this.births, this.moves, this.looks ])
        {
            attribute.addUpdateRange(i, 4)
            attribute.needsUpdate = true
        }

        this.end = Math.max(this.end, this.time.value + life)
    }

    update()
    {
        this.time.value += this.game.ticker.deltaScaled
        this.mesh.visible = this.time.value < this.end
    }
}
