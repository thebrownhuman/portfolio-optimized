import * as THREE from 'three/webgpu'
import { cameraPosition, Fn, instancedArray, mix, positionLocal, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
import gsap from 'gsap'
import { Game } from '../../Game.js'

const SPARKS = 26

/** Flames in a turbulence texture, and sparks that go with the wind */
export class Campfire
{
    constructor(position)
    {
        this.game = Game.getInstance()
        this.position = position
        this.strength = uniform(1)
        this.time = uniform(0)

        this.setFlames()
        this.setSparks()

        this.game.ticker.events.on('tick', () =>
        {
            this.time.value += this.game.ticker.deltaScaled
        })
    }

    setFlames()
    {
        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })

        material.positionNode = Fn(() =>
        {
            // The sheet always turns to the camera and leans with the wind
            const toCamera = cameraPosition.xz.sub(vec2(position.x, position.z)).normalize()
            const across = vec2(toCamera.y, toCamera.x.negate())
            const up = positionLocal.y
            const flat = across.mul(positionLocal.x).add(this.game.wind.direction.mul(up.mul(up)).mul(0.16))

            return vec3(flat.x, up.mul(this.strength.mul(0.4).add(0.6)), flat.y)
        })()

        material.outputNode = Fn(() =>
        {
            const place = uv()
            const flow = texture(this.game.noises.perlin, vec2(place.x.mul(0.34), place.y.mul(0.3).sub(this.time.mul(0.42)))).r
            const fine = texture(this.game.noises.voronoi, vec2(place.x.mul(0.5).add(flow.mul(0.16)), place.y.mul(0.42).sub(this.time.mul(0.7)))).g

            const wide = place.x.sub(0.5).add(flow.sub(0.5).mul(place.y).mul(0.55)).abs().mul(2)
            const body = place.y.oneMinus().max(0).pow(0.7).mul(0.78)
            const flame = smoothstep(0, 0.42, body.sub(wide).sub(fine.mul(place.y).mul(0.75))).mul(smoothstep(0, 0.08, place.y))

            const heat = mix(vec3(1, 0.16, 0.02), vec3(1, 0.72, 0.24), flame.mul(place.y.oneMinus()))
            return vec4(heat.mul(flame).mul(2.6), flame)
        })()

        const { position } = this
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.7, 1, 8).translate(0, 0.85, 0), material)
        mesh.position.copy(position)
        mesh.frustumCulled = false
        mesh.renderOrder = 2
        this.game.scene.add(mesh)
    }

    setSparks()
    {
        const starts = new Float32Array(SPARKS * 3)
        const sizes = new Float32Array(SPARKS)
        for(let i = 0; i < SPARKS; i++)
        {
            const [ angle, radius ] = [ Math.random() * Math.PI * 2, Math.random() ** 1.5 * 0.5 ]
            starts.set([ Math.cos(angle) * radius, Math.random(), Math.sin(angle) * radius ], i * 3)
            sizes[i] = 0.02 + Math.random() * 0.045
        }

        const start = instancedArray(starts, 'vec3').toAttribute()
        const size = instancedArray(sizes, 'float').toAttribute()
        const life = start.y.add(this.time.mul(start.y.mul(0.16).add(0.1))).fract()

        const material = new THREE.SpriteNodeMaterial()
        material.positionNode = Fn(() =>
        {
            const drift = this.game.wind.direction.mul(life.mul(life)).mul(1.4)
            const swing = vec2(life.mul(11).add(start.x.mul(20)).sin(), life.mul(9).add(start.z.mul(20)).cos()).mul(0.14)
            const flat = start.xz.add(drift).add(swing)

            return vec3(flat.x, life.mul(this.strength.mul(2.2).add(1)).add(0.25), flat.y)
        })()
        material.scaleNode = size.mul(smoothstep(0, 0.1, life)).mul(smoothstep(0.55, 1, life).oneMinus())
        material.outputNode = vec4(mix(vec3(6, 2.6, 0.7), vec3(3, 0.5, 0.05), life), 1)

        const mesh = new THREE.Mesh(new THREE.CircleGeometry(0.5, 6), material)
        mesh.count = SPARKS
        mesh.position.copy(this.position)
        mesh.frustumCulled = false
        this.game.scene.add(mesh)
    }

    flare()
    {
        gsap.fromTo(this.strength, { value: 3 }, { value: 1, duration: 4, ease: 'power2.out', overwrite: true })
    }
}
