import * as THREE from 'three/webgpu'
import { cameraPosition, Fn, instancedBufferAttribute, mix, select, smoothstep, step, texture, uniform, uv, varying, vec3, vec4 } from 'three/tsl'
import { Game } from '../../Game.js'

const COUNT = 320

/** Colour of a puff: the ground it comes from, or how light its grey is */
export const DUST = - 1
export const SOOT = 0.05
export const STEAM = 0.85

/**
 * Clouds of all kinds around the car: smoke of tyres that slide, dust, exhaust, steam.
 * A puff is written once, when it appears. The shader does the rest from its age
 */
export class Puffs
{
    constructor()
    {
        this.game = Game.getInstance()
        this.time = uniform(0)
        this.next = 0
        this.end = 0 // When the last one is gone

        this.setMesh()
    }

    setMesh()
    {
        const create = (fill = 0) => new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4).fill(fill), 4).setUsage(THREE.DynamicDrawUsage)

        this.births = create(- 1000) // Place and time
        this.moves = create() // Speed and size
        this.looks = create(1) // Tone, seconds it lasts, metres it rises, how thick it is

        const birth = instancedBufferAttribute(this.births)
        const move = instancedBufferAttribute(this.moves)
        const look = instancedBufferAttribute(this.looks)
        const age = this.time.sub(birth.w).div(look.y).clamp(0, 1)
        const { lighting, terrain, noises, wind } = this.game

        const material = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false })

        // Thrown out, then slowed down by the air and taken by the wind
        const travel = age.oneMinus().pow(3).oneMinus()
        material.positionNode = Fn(() =>
        {
            const drift = wind.direction.mul(age.mul(age)).mul(1.2)
            return birth.xyz.add(move.xyz.mul(travel)).add(vec3(drift.x, age.mul(look.z), drift.y))
        })()
        material.scaleNode = travel.mul(1.9).add(0.35).mul(move.w).mul(step(age, 0.999)) // Those that are gone cost nothing
        material.rotationNode = birth.x.mul(7).add(birth.z.mul(5)).add(age.mul(move.w))

        const hue = varying(Fn(() =>
        {
            const ground = terrain.terrainNode(birth.xz)
            const dust = mix(terrain.colorNode(ground).mul(1.25), vec3(0.86, 0.87, 0.9), ground.r.max(0.15))
            const light = lighting.colorUniform.mul(lighting.intensityUniform).mul(0.36).add(lighting.ambientColor.mul(lighting.ambientIntensity))
            return select(look.x.lessThan(0), dust, vec3(look.x)).mul(light)
        })())
        const near = birth.xyz.sub(cameraPosition).length().smoothstep(1.6, 4.2) // Never a curtain in front of the camera
        const thick = varying(age.smoothstep(0, 0.08).mul(age.oneMinus().max(0).pow(1.6)).mul(look.w).mul(near))
        const seed = varying(birth.xz.mul(0.37))

        material.outputNode = Fn(() =>
        {
            const place = uv()
            const puffs = texture(noises.perlin, place.mul(0.32).add(seed)).r
            const round = smoothstep(0.5, 0.1, place.sub(0.5).length().add(puffs.sub(0.5).mul(0.22)))
            return vec4(hue.mul(puffs.mul(0.35).add(0.8)), round.mul(thick))
        })()

        this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material)
        this.mesh.count = COUNT
        this.mesh.frustumCulled = false
        this.mesh.renderOrder = 2
        this.mesh.visible = false
        this.game.scene.add(this.mesh)
    }

    /**
     * @param {THREE.Vector3} place
     * @param {number[]} speed
     */
    add({ x, y, z }, speed, { size = 1, tone = DUST, life = 2.6, rise = 0.9, density = 0.78 } = {})
    {
        const i = this.next * 4
        this.next = (this.next + 1) % COUNT

        this.births.array.set([ x, y, z, this.time.value ], i)
        this.moves.array.set([ ...speed, size ], i)
        this.looks.array.set([ tone, life, rise, density ], i)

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
