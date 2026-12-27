import * as THREE from 'three/webgpu'
import { attribute, Fn, mix, positionLocal, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Game } from '../../Game.js'

const SHEETS = 3

/**
 * Jets of fire at the exhausts while the nitro burns
 */
export class NitroFlames
{
    constructor()
    {
        this.game = Game.getInstance()
        this.strength = uniform(0)
        this.time = uniform(0)

        this.setMaterial()

        this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material)
        this.mesh.frustumCulled = false
        this.mesh.renderOrder = 3
        this.mesh.visible = false
    }

    setMaterial()
    {
        this.material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })

        const mouth = attribute('mouth', 'vec4') // Position of the exhaust, and a random number

        this.material.positionNode = Fn(() =>
        {
            // Short when it lights up, and never still
            const flicker = this.time.mul(41).add(mouth.w.mul(9)).sin().mul(0.07).add(this.time.mul(67).add(mouth.w.mul(5)).sin().mul(0.05))
            const length = this.strength.mul(flicker.add(1))

            return mouth.xyz.add(positionLocal.sub(mouth.xyz).mul(length))
        })()

        this.material.outputNode = Fn(() =>
        {
            const place = uv() // Across, and from the exhaust to the tip
            const flow = texture(this.game.noises.perlin, vec2(place.x.mul(0.3).add(mouth.w), place.y.mul(0.25).sub(this.time.mul(1.1)))).r
            const across = place.x.sub(0.5).add(flow.sub(0.5).mul(place.y).mul(0.4)).abs().mul(2)

            const width = place.y.oneMinus().max(0).pow(0.6).mul(smoothstep(0, 0.06, place.y).mul(0.4).add(0.6))
            const flame = smoothstep(0, 0.5, width.sub(across))
            const core = smoothstep(0.25, 0.75, width.mul(place.y.mul(1.7).oneMinus()).sub(across))

            // Shock diamonds, as behind a jet
            const diamonds = place.y.mul(24).sub(this.time.mul(6)).sin().mul(0.5).add(0.5).mul(place.y.oneMinus().max(0))

            const hue = mix(vec3(0.16, 0.42, 1), vec3(1, 0.34, 0.08), place.y.smoothstep(0.35, 0.95))
            const light = hue.mul(flame).mul(1.9).add(vec3(0.7, 0.88, 1).mul(core).mul(diamonds.mul(2.6).add(1.6)))

            return vec4(light.mul(this.strength), flame)
        })()
    }

    setCar(car, chassis)
    {
        const sheets = []

        car.exhausts.forEach(([ x, y, z ], i) =>
        {
            for(let j = 0; j < SHEETS; j++)
            {
                const geometry = new THREE.PlaneGeometry(0.42 * car.flame, 1.7 * car.flame, 1, 6)
                    .translate(0, 0.85 * car.flame, 0)
                    .rotateY(j / SHEETS * Math.PI)
                    .rotateZ(Math.PI / 2 - car.exhaustAngle)
                    .translate(x, y, z)

                const mouth = new Float32Array(geometry.attributes.position.count * 4)
                for(let k = 0; k < mouth.length; k += 4)
                    mouth.set([ x, y, z, i * 0.37 ], k)

                geometry.setAttribute('mouth', new THREE.BufferAttribute(mouth, 4))
                sheets.push(geometry)
            }
        })

        this.mesh.geometry.dispose()
        this.mesh.geometry = mergeGeometries(sheets)
        chassis.add(this.mesh)
    }

    update(burning)
    {
        const delta = this.game.ticker.deltaScaled
        this.time.value += delta * 0.5
        this.strength.value += ((burning ? 1 : 0) - this.strength.value) * Math.min(1, delta * (burning ? 9 : 7))
        this.mesh.visible = this.strength.value > 0.02
    }
}
