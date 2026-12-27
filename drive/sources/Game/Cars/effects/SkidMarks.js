import * as THREE from 'three/webgpu'
import { attribute, Fn, positionWorld, smoothstep, uniform, uv, varying, vec3, vec4 } from 'three/tsl'
import { Game } from '../../Game.js'

const COUNT = 700 // Pieces of rubber on the ground, the oldest one goes first
const STEP = 0.28 // Meters
const LIFE = 50 // Seconds of game time

/**
 * Rubber left on the road by the tyres that slide
 */
export class SkidMarks
{
    constructor()
    {
        this.game = Game.getInstance()
        this.time = uniform(0)
        this.next = 0
        this.lastMark = - Infinity
        this.wheels = [] // Where the mark of each wheel stopped
        this.direction = new THREE.Vector3()

        this.setMesh()
    }

    setMesh()
    {
        const positions = new Float32Array(COUNT * 4 * 3)
        const uvs = new Float32Array(COUNT * 4 * 2)
        const index = new Uint16Array(COUNT * 6)
        for(let i = 0; i < COUNT; i++)
        {
            uvs.set([ 0, 0, 1, 0, 0, 1, 1, 1 ], i * 8)
            index.set([ 0, 1, 2, 2, 1, 3 ].map((j) => i * 4 + j), i * 6)
        }

        this.positions = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage)
        this.marks = new THREE.BufferAttribute(new Float32Array(COUNT * 4 * 2).fill(- 1000), 2).setUsage(THREE.DynamicDrawUsage) // Time, strength

        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', this.positions)
        geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
        geometry.setAttribute('mark', this.marks)
        geometry.setIndex(new THREE.BufferAttribute(index, 1))

        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: - 2, polygonOffsetUnits: - 2 })
        const mark = attribute('mark', 'vec2')
        const paved = varying(this.game.terrain.terrainNode(positionWorld.xz).r)

        material.outputNode = Fn(() =>
        {
            const fade = smoothstep(LIFE, LIFE * 0.6, this.time.sub(mark.x))
            const across = uv().x.sub(0.5).abs().mul(2)
            const treads = across.mul(9).sin().mul(0.14).add(0.86)
            const soft = smoothstep(1, 0.72, across)
            return vec4(vec3(0.022, 0.02, 0.024), mark.y.max(0).mul(fade).mul(soft).mul(treads).mul(paved).mul(0.85))
        })()

        this.mesh = new THREE.Mesh(geometry, material)
        this.mesh.frustumCulled = false
        this.mesh.renderOrder = 1
        this.mesh.visible = false
        this.game.scene.add(this.mesh)
    }

    /**
     * @param {{ point: THREE.Vector3, strength: number }[]} wheels Strength is 0 where the tyre rolls
     */
    update(wheels, width)
    {
        this.time.value += this.game.ticker.deltaScaled

        wheels.forEach(({ point, strength }, i) =>
        {
            const last = this.wheels[i]

            if(strength < 0.05)
            {
                this.wheels[i] = null
                return
            }

            if(!last)
            {
                this.wheels[i] = { point: point.clone(), strength: 0, left: null, right: null }
                return
            }

            const distance = last.point.distanceTo(point)
            if(distance < STEP)
                return

            // Too far away for one piece: the car has been moved
            if(distance > 4)
            {
                this.wheels[i] = null
                return
            }

            this.direction.subVectors(point, last.point).setY(0).normalize().multiplyScalar(width / 2)
            const { x, z } = this.direction
            const y = point.y + 0.025
            const left = [ point.x + z, y, point.z - x ]
            const right = [ point.x - z, y, point.z + x ]

            // Starts from the edge of the previous piece, without a gap
            const from = last.point
            const lastLeft = last.left ?? [ from.x + z, from.y + 0.025, from.z - x ]
            const lastRight = last.right ?? [ from.x - z, from.y + 0.025, from.z + x ]

            const { next } = this
            this.positions.array.set([ ...lastLeft, ...lastRight, ...left, ...right ], next * 12)
            this.marks.array.set([ this.time.value, last.strength, this.time.value, last.strength, this.time.value, strength, this.time.value, strength ], next * 8)
            this.positions.addUpdateRange(next * 12, 12)
            this.marks.addUpdateRange(next * 8, 8)
            this.positions.needsUpdate = true
            this.marks.needsUpdate = true

            this.next = (next + 1) % COUNT
            this.lastMark = this.time.value
            this.wheels[i] = { point: point.clone(), strength, left, right }
        })

        this.mesh.visible = this.time.value - this.lastMark < LIFE
    }
}
