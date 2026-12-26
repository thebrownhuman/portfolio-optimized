import { alea } from 'seedrandom'
import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, cross, Fn, positionGeometry, time, uniform, varying, vec2, vec3, vec4 } from 'three/tsl'
import { Game } from '../Game.js'
import { ramp } from '../Land/Nature.js'
import { remapClamp } from '../utilities/maths.js'

const LENGTH = 30

/**
 * Light you can see in the air: soft cards along the direction of the sun, that stand on a grid
 * which goes along with the camera. They show in the morning, in the evening and when it is damp.
 */
export class SunRays
{
    constructor()
    {
        this.game = Game.getInstance()

        this.strength = uniform(0)
        this.centre = uniform(new THREE.Vector2())
        this.span = uniform(60)

        this.setMesh()

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 10)
    }

    setMesh()
    {
        const { lighting, nature } = this.game
        const count = this.game.quality.level === 0 ? 34 : 14
        const rng = new alea('rays')

        const geometry = new THREE.InstancedBufferGeometry()
        geometry.setAttribute('position', new THREE.Float32BufferAttribute([ - 1, 0, 0, 1, 0, 0, 1, 1, 0, - 1, 1, 0 ], 3))
        geometry.setIndex([ 0, 1, 2, 0, 2, 3 ])
        geometry.instanceCount = count
        geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(count * 4).map(() => rng()), 4))

        // Each keeps its place in the world while the camera passes, and turns up again on the other side
        const seed = attribute('seed', 'vec4')
        const place = seed.xy.mul(this.span).sub(this.centre).mod(this.span).sub(this.span.mul(0.5))
        const foot = vec3(place.x.add(this.centre.x), - 0.3, place.y.add(this.centre.y))
        const sun = lighting.directionUniform
        const middle = foot.add(sun.mul(LENGTH * 0.35))
        const across = cross(sun, cameraPosition.sub(middle).normalize()).normalize()
        const width = seed.z.mul(2.4).add(0.9)

        const at = varying(vec3(positionGeometry.xy, seed.w))
        const edge = varying(ramp(0.5, 0.36, place.x.abs().max(place.y.abs()).div(this.span)))
        const ground = varying(foot.xz)

        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
        material.positionNode = foot.add(across.mul(positionGeometry.x).mul(width)).add(sun.mul(positionGeometry.y).mul(LENGTH))
        material.outputNode = Fn(() =>
        {
            const soft = at.x.abs().oneMinus().smoothstep(0, 1).pow(1.5)
            const streaks = nature.clouds(vec2(at.x.mul(0.07).add(at.z), time.mul(0.006).add(at.z.mul(3)))).g.smoothstep(0.3, 0.7).mul(0.75).add(0.25)
            const comes = nature.clouds(ground.mul(0.013).add(time.mul(0.004))).r.smoothstep(0.42, 0.62)
            const height = at.y.smoothstep(0, 0.1).mul(ramp(0.85, 0.25, at.y))

            return vec4(lighting.colorUniform.mul(soft).mul(streaks).mul(comes).mul(height).mul(edge).mul(this.strength), 1)
        })()

        this.mesh = new THREE.Mesh(geometry, material)
        this.mesh.frustumCulled = false
        this.mesh.renderOrder = 4
        this.game.scene.add(this.mesh)
    }

    update()
    {
        const { view, lighting, weather, atmosphere, reveal } = this.game
        const { position, radius } = view.optimalArea

        // Low sun or damp air. Nothing at night and under a grey sky
        const { lamps } = this.game.dayCycles.properties
        const dusk = 1 - Math.abs(lamps.value - 0.42) / 0.42
        const damp = remapClamp(weather.humidity.value, 0.5, 1, 0, 0.6)
        this.strength.value = Math.max(0, 0.35 + dusk * 0.65 + damp) * Math.max(0, 1 - lamps.value * 1.1) * (1 - atmosphere.overcast) * 0.2 * (reveal.distance.value > 300 ? 1 : 0)
        this.centre.value.set(position.x, position.z)
        this.span.value = radius * 2.2
        this.mesh.visible = this.strength.value > 0.005 && lighting.directionUniform.value.y > 0.05
    }
}
