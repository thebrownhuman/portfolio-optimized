import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, float, Fn, If, max, normalWorld, positionWorld, uniform, uv, vec3, vec4 } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Game } from '../../Game.js'
import { getEasing, getHeadLights } from '../../utilities/climate.js'

const AIR = 9 // Length of the light that shows in the air

/**
 * Head and tail lamps of the car the player drives. What they throw on the world is worked out
 * in the light model that everything shares, not with lights of three: no shadows, no other shaders
 * when they go on, and nearly free by day.
 */
export class HeadLights
{
    constructor()
    {
        this.game = Game.getInstance()

        this.power = uniform(0)
        this.braking = uniform(0)

        // The middle between both lamps, and where they look
        this.position = uniform(new THREE.Vector3())
        this.forward = uniform(new THREE.Vector3(1, 0, 0))
        this.side = uniform(new THREE.Vector3(0, 0, 1))
        this.up = uniform(new THREE.Vector3(0, 1, 0))

        this.color = uniform(new THREE.Color())
        this.spread = uniform(0.5)
        this.reach = uniform(30)
        this.length = uniform(2.8) // Between head and tail lamps

        this.place = new THREE.Vector3()
    }

    /** What the lamps throw on a place */
    lightNode(position, normal)
    {
        return Fn(() =>
        {
            const light = vec3(0).toVar()

            If(this.power.greaterThan(0.005), () =>
            {
                const local = position.sub(this.position).toVar()
                const along = local.dot(this.forward).toVar()
                const across = local.dot(this.side).toVar()
                const height = local.dot(this.up).toVar()

                If(along.greaterThan(0).and(along.lessThan(this.reach)), () =>
                {
                    // Two cones that become one further away
                    const width = along.mul(0.34).add(0.14)
                    const cone = (side) =>
                    {
                        const share = across.sub(this.spread.mul(side)).div(width)
                        return share.mul(share).negate().exp()
                    }

                    // A little of it goes everywhere
                    const spill = across.div(along.mul(0.9).add(1)).pow2().negate().exp().mul(0.16)

                    // Most of it goes below the horizon, where the road is
                    const slope = height.div(along.add(0.4))
                    const beam = slope.smoothstep(- 1.15, - 0.25).mul(slope.smoothstep(- 0.02, 0.34).oneMinus())

                    // A road is lit at a very flat angle, and has to be bright anyway
                    const facing = normal.dot(local.normalize().negate()).add(0.22).mul(1.7).clamp(0, 1)
                    const far = along.div(this.reach).oneMinus()

                    light.assign(this.color.mul(cone(1).add(cone(- 1)).add(spill)).mul(beam).mul(facing).mul(far.mul(far)).mul(along.smoothstep(0, 0.6)))
                })
                .Else(() =>
                {
                    // Red pool behind the car
                    const behind = along.add(this.length).negate()
                    const distance = behind.sub(0.4).pow2().mul(0.5).add(across.pow2().mul(0.45)).add(height.add(0.4).pow2().mul(0.5))
                    light.assign(vec3(1, 0.06, 0.03).mul(distance.negate().exp()).mul(behind.smoothstep(- 0.1, 0.5)).mul(this.braking.mul(0.9).add(0.22)))
                })

                light.mulAssign(this.power)
            })

            return light
        })()
    }

    /** Dust and rain in front of the lamps */
    setAir()
    {
        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })

        material.outputNode = Fn(() =>
        {
            const { atmosphere, nature, reveal, terrain } = this.game
            positionWorld.xz.sub(reveal.position2Uniform).length().greaterThan(reveal.distance).discard()

            const toEye = cameraPosition.sub(positionWorld).normalize()
            const soft = normalWorld.dot(toEye).abs().pow(2)
            const dust = nature.clouds(positionWorld.xz.add(positionWorld.y).mul(0.13)).r.mul(0.9).add(0.35)
            const near = uv().y.max(0).pow(2.4)

            // Gone before it cuts into the ground
            const above = positionWorld.y.sub(terrain.heightNode(positionWorld.xz)).smoothstep(0, 0.5)
            const thick = float(0.13).add(atmosphere.rain.mul(0.12))

            return vec4(this.color.mul(near).mul(soft).mul(dust).mul(above).mul(thick).mul(this.power), 1)
        })()

        this.air = new THREE.Mesh(new THREE.BufferGeometry(), material)
        this.air.frustumCulled = false
        this.air.renderOrder = 4
        this.air.visible = false
    }

    setCar({ lamps, trails }, chassis)
    {
        if(!this.air)
            this.setAir()

        const [ x, y, z ] = lamps.at

        this.place.set(x, y, 0)
        this.spread.value = z
        this.reach.value = lamps.reach
        this.length.value = x - trails[0]
        this.color.value.set(lamps.color)

        // A cone at every lamp, the ones on the roof as well
        const cones = [ lamps.at, ...(lamps.roof ? [ lamps.roof ] : []) ].flatMap(([ x, y, z ]) => (z ? [ - z, z ] : [ 0 ]).map((side) =>
            new THREE.CylinderGeometry(0.09, 1.5, AIR, 24, 1, true)
                .translate(0, - AIR * 0.5, 0)
                .rotateZ(Math.PI * 0.5 - 0.06)
                .scale(1, 0.6, 1)
                .translate(x, y, side)
        ))

        this.air.geometry.dispose()
        this.air.geometry = mergeGeometries(cones)
        chassis.add(this.air)

        this.chassis = chassis
    }

    /** Once the car is where it has to be */
    update()
    {
        const { atmosphere, lighting, player, ticker } = this.game

        const power = getHeadLights({ lamps: lighting.lampsIntensity.value, rain: atmosphere.rain.value })
        this.power.value += (power - this.power.value) * getEasing(ticker.delta, 6)
        if(Math.abs(power - this.power.value) < 0.002)
            this.power.value = power

        this.braking.value += ((player.braking ? 1 : 0) - this.braking.value) * getEasing(ticker.delta, 18)
        this.air.visible = this.power.value > 0.02

        this.chassis.updateMatrixWorld()
        this.position.value.copy(this.place).applyMatrix4(this.chassis.matrixWorld)
        this.chassis.matrixWorld.extractBasis(this.forward.value, this.up.value, this.side.value)
    }
}

/** Glass of the lamps: every piece in its own colour, brighter in the dark */
export const createLampMaterial = (game) =>
{
    const { power } = game.lighting.headLights
    const material = new THREE.MeshBasicNodeMaterial()

    material.outputNode = Fn(() =>
    {
        const { reveal } = game
        positionWorld.xz.sub(reveal.position2Uniform).length().greaterThan(reveal.distance).discard()

        // White in the middle, the colour towards the edge. A roughness of 0 leaves the middle out
        const hot = max(uv().sub(0.5).length().mul(2).clamp(0, 1), attribute('finish', 'vec2').x.lessThan(0.1).select(1, 0))
        const tint = attribute('color', 'vec3')

        return vec4(tint.mul(hot.mul(0.5).add(0.5)).add(hot.oneMinus().pow(3).mul(0.5)).mul(power.mul(1.6).add(1.5)), 1)
    })()

    return material
}
