import { alea } from 'seedrandom'
import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, cameraViewMatrix, cameraProjectionMatrix, float, Fn, fract, max, mix, positionLocal, positionWorld, step, time, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import { Game } from '../Game.js'
import { FALL, WATER_LEVEL } from '../Land/layout.js'
import { ramp } from '../Land/Nature.js'

const GRAVITY = 9.8
const TOP = FALL.level
/** Seconds from the lip down to the river, and how fast the water leaves the lip to land at the foot */
const DROP = Math.sqrt(2 * (TOP - WATER_LEVEL) / GRAVITY)
/** The water is drawn from this many seconds before the lip */
const RUN_UP = 0.9
const WIDTH = 1.5

const [ lipX, lipZ ] = FALL.lip
const [ footX, footZ ] = FALL.foot
const LEAP = Math.hypot(footX - lipX, footZ - lipZ)
const [ outX, outZ ] = [ (footX - lipX) / LEAP, (footZ - lipZ) / LEAP ]

/** The pool on the mountain and the water that jumps out of it, with mist, drops and a rainbow */
export class Waterfall
{
    constructor()
    {
        this.game = Game.getInstance()

        const { lighting } = this.game
        this.light = lighting.colorUniform.mul(lighting.intensityUniform).mul(0.24).add(lighting.ambientColor.mul(lighting.ambientIntensity).mul(0.55))

        this.group = new THREE.Group()
        this.setPool()
        this.setSheets()
        this.setSpray()
        this.setBow()
        this.game.scene.add(this.group)

        this.game.ticker.events.on('tick', () =>
        {
            const { view, reveal } = this.game
            const { position, radius } = view.optimalArea
            const isNear = Math.hypot(position.x - footX, position.z - footZ) < radius * Math.max(view.reach, 1 + view.drive.weight * 9) + 22
            this.group.visible = isNear && Math.hypot(reveal.position.x - footX, reveal.position.z - footZ) < reveal.distance.value
        }, 10)
    }

    addMesh(geometry, material, order)
    {
        const mesh = new THREE.Mesh(geometry, material)
        mesh.renderOrder = order
        mesh.frustumCulled = false
        this.group.add(mesh)

        return mesh
    }

    setPool()
    {
        const { nature, terrain } = this.game
        const [ x, z, radius ] = FALL.pool

        const geometry = new THREE.CircleGeometry(radius + 1.6, 40)
        geometry.rotateX(- Math.PI * 0.5)
        geometry.translate(x, TOP, z)

        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
        material.outputNode = Fn(() =>
        {
            const spot = positionWorld.xz
            const depth = float(TOP).sub(terrain.heightNode(spot)).max(0)
            const drift = vec2(outX, outZ).mul(time.mul(0.05))
            const [ low, high ] = [ nature.clouds(spot.mul(0.12).sub(drift)), nature.clouds(spot.mul(0.4).sub(drift.mul(2.4))) ]
            const slope = low.rg.sub(0.5).add(high.gr.sub(0.5).mul(0.7))
            const normal = vec3(slope.x.mul(0.4), 1, slope.y.mul(0.4)).normalize()
            const toEye = cameraPosition.sub(positionWorld).normalize()
            const bounce = toEye.negate().reflect(normal)
            const fresnel = normal.dot(toEye).max(0).oneMinus().pow(5).add(0.06)
            const foam = ramp(0.16, 0.03, depth.add(high.r.sub(0.5).mul(0.12)))

            const water = mix(vec3(0.1, 0.42, 0.4), vec3(0.015, 0.14, 0.19), depth.smoothstep(0, 0.8)).mul(this.light)
            const shown = mix(water, nature.skyNode(vec3(bounce.x, bounce.y.abs(), bounce.z)), fresnel.min(0.8))

            return vec4(mix(shown, this.light.mul(0.95), foam.mul(0.7)), depth.smoothstep(0, 0.14).mul(0.9))
        })()

        this.addMesh(geometry, material, 1)
    }

    /** Two sheets of falling water. `place`: metres across, seconds since the lip, which sheet */
    setSheets()
    {
        const { nature } = this.game
        const [ across, down ] = [ 14, 40 ]
        const position = []
        const place = []
        const index = []

        for(let sheet = 0; sheet < 2; sheet++)
        {
            const first = position.length / 3
            for(let j = 0; j <= down; j++)
            {
                const t = - RUN_UP + j / down * (RUN_UP + DROP + 0.03)
                const way = LEAP / DROP * t
                const fall = Math.max(0, t)
                for(let i = 0; i <= across; i++)
                {
                    const u = i / across * 2 - 1
                    const side = u * WIDTH * (1 - 0.1 * fall)
                    const out = way + (1 - u * u) * 0.16 - sheet * (0.08 + 0.28 * fall)
                    position.push(
                        lipX + outX * out - outZ * side,
                        TOP + 0.03 - GRAVITY / 2 * fall * fall - sheet * 0.05,
                        lipZ + outZ * out + outX * side
                    )
                    place.push(side, t, sheet)
                    if(i < across && j < down)
                    {
                        const k = first + j * (across + 1) + i
                        index.push(k, k + across + 1, k + 1, k + 1, k + across + 1, k + across + 2)
                    }
                }
            }
        }

        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
        geometry.setAttribute('place', new THREE.Float32BufferAttribute(place, 3))
        geometry.setIndex(index)

        const at = attribute('place', 'vec3')
        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })

        // Every drop keeps its place in the pattern while it falls, so gravity stretches the pattern
        const fallen = at.y.max(0)
        const lump = nature.clouds(vec2(at.x.mul(0.16).add(at.z.mul(0.37)), at.y.sub(time).mul(0.33))).level(0).r.sub(0.5)
        material.positionNode = positionLocal
            .add(vec3(outX, 0, outZ).mul(lump.mul(fallen.mul(0.9).add(0.2))))
            .add(vec3(- outZ, 0, outX).mul(lump.mul(fallen).mul(0.35)))

        material.outputNode = Fn(() =>
        {
            const born = at.y.sub(time)
            const fall = at.y.div(DROP).clamp(0, 1)
            // Strings wander a little sideways, so they are not ruled lines
            const x = at.x.add(nature.clouds(vec2(at.x.mul(0.3), born.mul(0.5))).r.sub(0.5).mul(0.35))
            const wide = nature.clouds(vec2(x.mul(0.34).add(at.z.mul(0.31)), born.mul(0.27))).g
            const fine = nature.clouds(vec2(x.mul(1.05).add(at.z.mul(0.57)), born.mul(0.62))).r
            const body = wide.mul(0.55).add(fine.mul(0.45))

            // Whole at the lip, torn into strings and drops further down
            const low = fall.mul(0.13).add(0.3)
            const hold = body.add(fall.oneMinus().mul(0.1)).add(at.z.mul(0.07)).smoothstep(low, low.add(0.24))
            const side = ramp(WIDTH, WIDTH - 0.4, at.x.abs().add(fine.sub(0.5).mul(0.5)))
            const white = fall.smoothstep(0, 0.35).mul(0.6).add(body.smoothstep(0.45, 0.62).mul(0.6)).clamp(0, 1)
            const start = at.y.smoothstep(- RUN_UP, - RUN_UP + 0.4)
            const tint = mix(vec3(0.24, 0.5, 0.5), vec3(0.93, 0.98, 1), white).mul(this.light)

            return vec4(tint, mix(body.smoothstep(0.45, 0.6).mul(0.4).add(0.35), hold.mul(0.84).add(0.12), at.y.smoothstep(- 0.1, 0.12)).mul(side).mul(start))
        })()

        this.addMesh(geometry, material, 2)
    }

    /** Mist and drops: cards that look at the camera, moved by the shader alone */
    setSpray()
    {
        const { nature, wind } = this.game
        const [ mist, drops ] = this.game.quality.level === 0 ? [ 30, 200 ] : [ 14, 70 ]
        const count = mist + drops
        const rng = new alea('spray')

        const geometry = new THREE.InstancedBufferGeometry()
        geometry.setAttribute('position', new THREE.Float32BufferAttribute([ - 1, - 1, 0, 1, - 1, 0, 1, 1, 0, - 1, 1, 0 ], 3))
        geometry.setAttribute('uv', new THREE.Float32BufferAttribute([ 0, 0, 1, 0, 1, 1, 0, 1 ], 2))
        geometry.setIndex([ 0, 1, 2, 0, 2, 3 ])
        geometry.instanceCount = count
        geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(count * 4).map(() => rng()), 4))
        geometry.setAttribute('drop', new THREE.InstancedBufferAttribute(new Float32Array(count).map((_, i) => i < mist ? 0 : 1), 1))

        const seed = attribute('seed', 'vec4')
        const drop = attribute('drop', 'float')
        const foot = vec3(footX, WATER_LEVEL, footZ)
        const [ out, aside ] = [ vec3(outX, 0, outZ), vec3(- outZ, 0, outX) ]
        const breeze = wind.offsetNode(vec2(footX, footZ))

        const age = fract(time.mul(seed.x.mul(0.1).add(0.13)).add(seed.y))
        const cloud = foot
            .add(aside.mul(seed.z.sub(0.5).mul(3.2)))
            .add(out.mul(seed.w.sub(0.35).mul(1.6).add(age.mul(0.9))))
            .add(vec3(breeze.x, 0, breeze.y).mul(age).mul(1.6))
            .add(vec3(0, seed.x.mul(1.7).add(1.3).mul(age).add(0.2), 0))
        const cloudSize = age.mul(1.5).add(0.5)
        const cloudAlpha = age.smoothstep(0, 0.18).mul(age.oneMinus().pow(2)).mul(0.34)

        const life = seed.x.mul(0.4).add(0.5)
        const flown = fract(time.div(life).mul(0.8).add(seed.y)).mul(life)
        const turn = seed.z.mul(6.283)
        const splash = foot
            .add(aside.mul(seed.w.sub(0.5).mul(2.4).add(turn.cos().mul(flown).mul(1.6))))
            .add(out.mul(turn.sin().mul(flown).mul(1.4).add(0.1)))
            .add(vec3(0, life.mul(4.9).mul(flown).mul(seed.w.mul(0.4).add(0.75)).sub(flown.mul(flown).mul(4.9)), 0))
        const splashSize = seed.x.mul(0.03).add(0.018)

        const centre = mix(cloud, splash, drop)
        const size = mix(cloudSize, splashSize, drop)
        const alpha = varying(mix(cloudAlpha, step(WATER_LEVEL, centre.y).mul(0.85), drop))
        const [ isDrop, luck ] = [ varying(drop), varying(seed.x.mul(7)) ]

        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
        material.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(centre, 1)).add(vec4(attribute('position', 'vec3').xy.mul(size), 0, 0)))
        material.outputNode = Fn(() =>
        {
            const spot = uv().sub(0.5).mul(2)
            const far = spot.length()
            const puff = ramp(1, 0, far).mul(nature.clouds(spot.mul(0.16).add(luck).add(time.mul(0.02))).r.add(0.15).smoothstep(0.2, 0.7))

            return vec4(this.light.mul(vec3(0.95, 0.99, 1)), mix(puff, ramp(1, 0.5, far), isDrop).mul(alpha))
        })()

        this.addMesh(geometry, material, 3)
    }

    /** Only while the sun shines, and only where there is mist */
    setBow()
    {
        const { nature, atmosphere, lighting } = this.game
        const geometry = new THREE.RingGeometry(2.4, 3, 56, 1, 0.12, Math.PI - 0.4)

        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
        const at = varying(positionLocal.xy)
        material.outputNode = Fn(() =>
        {
            const share = at.length().sub(2.4).div(0.6)
            const along = at.y.atan(at.x)
            const hue = mix(float(4.7), float(0), share).add(vec3(0, 4, 2)).mod(6).sub(3).abs().sub(1).clamp(0, 1)
            const mist = nature.clouds(at.mul(0.11).add(time.mul(vec2(0.012, - 0.02)))).r.add(0.25)
            const shape = share.smoothstep(0, 0.25).mul(ramp(1, 0.7, share)).mul(along.smoothstep(0.1, 0.6)).mul(ramp(2.8, 2.1, along))
            const day = max(lighting.lampsIntensity, atmosphere.rain).oneMinus().clamp(0, 1)

            return vec4(hue.mul(lighting.colorUniform).mul(shape).mul(mist).mul(day).mul(0.24), 1)
        })()

        const bow = this.addMesh(geometry, material, 3)
        bow.position.set(footX + outX * 0.8, WATER_LEVEL - 0.1, footZ + outZ * 0.8)
        bow.rotation.set(- 0.3, 0.5, 0)
    }
}
