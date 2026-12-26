import * as THREE from 'three/webgpu'
import { Fn, instancedBufferAttribute, mix, smoothstep, texture, uniform, uv, varying, vec3, vec4 } from 'three/tsl'
import { Game } from '../../Game.js'

const COUNT = 72
const LIFE = 2.6 // Seconds of game time
const INTERVAL = 0.075

/**
 * Clouds behind the tyres that slide: white on tarmac, dust elsewhere.
 * A puff is written once, when it appears. The shader does the rest from its age
 */
export class TyreSmoke
{
    constructor()
    {
        this.game = Game.getInstance()
        this.time = uniform(0)
        this.next = 0
        this.wait = 0
        this.lastBirth = - Infinity

        this.setMesh()
    }

    setMesh()
    {
        // Place and time of birth, then speed and size
        this.births = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4).fill(- 1000), 4).setUsage(THREE.DynamicDrawUsage)
        this.moves = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4).setUsage(THREE.DynamicDrawUsage)

        const birth = instancedBufferAttribute(this.births)
        const move = instancedBufferAttribute(this.moves)
        const age = this.time.sub(birth.w).div(LIFE).clamp(0, 1)
        const { lighting, terrain, noises, wind } = this.game

        const material = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false })

        // Thrown out, then slowed down by the air and taken by the wind
        const travel = age.oneMinus().pow(3).oneMinus()
        material.positionNode = Fn(() =>
        {
            const drift = wind.direction.mul(age.mul(age)).mul(1.2)
            return birth.xyz.add(move.xyz.mul(travel)).add(vec3(drift.x, age.mul(0.9), drift.y))
        })()
        material.scaleNode = travel.mul(1.9).add(0.35).mul(move.w)
        material.rotationNode = birth.x.mul(7).add(birth.z.mul(5)).add(age.mul(move.w))

        const hue = varying(Fn(() =>
        {
            const ground = terrain.terrainNode(birth.xz)
            const dust = mix(terrain.colorNode(ground).mul(1.25), vec3(0.86, 0.87, 0.9), ground.r.max(0.15))
            const light = lighting.colorUniform.mul(lighting.intensityUniform).mul(0.36).add(lighting.ambientColor.mul(lighting.ambientIntensity))
            return dust.mul(light)
        })())
        const thick = varying(age.smoothstep(0, 0.08).mul(age.oneMinus().max(0).pow(1.6)).mul(0.78))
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
     * @param {THREE.Vector3[]} points Where tyres slide on the ground
     * @param {number} strength From 0 to 1
     * @param {THREE.Vector3} velocity Of the car, per second of game time
     */
    update(points, strength, velocity)
    {
        const delta = this.game.ticker.deltaScaled
        this.time.value += delta
        this.wait -= delta

        if(strength > 0.05 && this.wait <= 0)
        {
            this.wait = INTERVAL

            for(const { x, y, z } of points)
            {
                const i = this.next * 4
                const spread = () => (Math.random() - 0.5) * 1.1

                this.births.array.set([ x + spread() * 0.25, y + 0.12, z + spread() * 0.25, this.time.value ], i)
                this.moves.array.set([ velocity.x * 0.16 + spread(), 0.35 + Math.random() * 0.3, velocity.z * 0.16 + spread(), (0.65 + Math.random() * 0.6) * (0.45 + strength * 0.75) ], i)
                this.births.addUpdateRange(i, 4)
                this.moves.addUpdateRange(i, 4)
                this.next = (this.next + 1) % COUNT
            }

            this.births.needsUpdate = true
            this.moves.needsUpdate = true
            this.lastBirth = this.time.value
        }

        this.mesh.visible = this.time.value - this.lastBirth < LIFE
    }
}
