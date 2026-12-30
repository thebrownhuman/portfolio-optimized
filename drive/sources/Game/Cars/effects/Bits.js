import * as THREE from 'three/webgpu'
import { atan, cameraViewMatrix, color, Fn, instancedBufferAttribute, mix, select, smoothstep, step, texture, uniform, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import { Game } from '../../Game.js'

const COUNT = 320
const GRAVITY = 9.81

/** What it is */
export const EARTH = 0
export const DROP = 1
export const FLAKE = 0.5 // Snow
export const SPARK = 2
export const CHIP = 3 // Paint of the car

/**
 * Small things that fly in a curve and fall down again: drops of water, clods of earth and snow, sparks and splinters.
 * Written once like the puffs
 */
export class Bits
{
    constructor()
    {
        this.game = Game.getInstance()
        this.time = uniform(0)
        this.paint = uniform(color('#38a3ff'))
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
        const isDrop = look.x.equal(DROP)
        const isSpark = look.x.equal(SPARK)
        const isChip = look.x.equal(CHIP)
        const { lighting, terrain, noises } = this.game

        const material = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false })

        material.positionNode = birth.xyz.add(move.xyz.mul(seconds)).sub(vec3(0, seconds.mul(seconds).mul(GRAVITY / 2), 0))

        // Water comes apart on its way, earth doesn't
        // and sparks are lines along their way
        const way = cameraViewMatrix.mul(vec4(move.xyz.sub(vec3(0, seconds.mul(GRAVITY), 0)), 0)).xy
        material.scaleNode = vec2(select(isSpark, way.length().mul(0.9).add(1), 1), 1).mul(move.w).mul(select(isDrop, age.mul(1.6).add(0.6), 1)).mul(step(age, 0.999))
        material.rotationNode = select(isSpark, atan(way.y, way.x), birth.x.mul(9).add(birth.z.mul(7)).add(seconds.mul(move.x)))

        const hue = varying(Fn(() =>
        {
            const earth = terrain.colorNode(terrain.terrainNode(birth.xz)).mul(0.62)
            const light = lighting.colorUniform.mul(lighting.intensityUniform).mul(0.4).add(lighting.ambientColor.mul(lighting.ambientIntensity))
            const loose = mix(earth, vec3(0.8, 0.9, 0.95), look.x.mul(2).min(1))
            const glow = mix(vec3(9, 4.6, 1.5), vec3(5, 0.9, 0.12), age)
            return select(isSpark, glow, select(isChip, this.paint, loose).mul(light))
        })())
        const kind = varying(select(look.x.greaterThan(1.5), 0, look.x))
        const solid = varying(select(isSpark, 1, 0)) // Without holes and shades
        const thick = varying(age.oneMinus().max(0).pow(select(isDrop, 0.9, 0.25)))
        const seed = varying(birth.xz.mul(0.71).add(birth.w))

        material.outputNode = Fn(() =>
        {
            const place = uv()
            const shape = texture(noises.perlin, place.mul(0.4).add(seed)).r
            const round = place.sub(0.5).length().add(shape.sub(0.5).mul(0.45))
            const drops = smoothstep(0.46, 0.18, round).mul(shape.smoothstep(0.3, 0.62)).mul(0.85)
            const clod = smoothstep(0.3, 0.24, round)
            const line = smoothstep(0.5, 0.1, place.sub(0.5).length())
            return vec4(hue.mul(mix(shape.mul(0.5).add(0.75), 1, solid)), mix(mix(clod, drops, kind), line, solid).mul(thick))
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
