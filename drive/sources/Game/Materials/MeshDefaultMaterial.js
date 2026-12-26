import * as THREE from 'three/webgpu'
import { Game } from '../Game.js'
import { cameraPosition, cameraViewMatrix, Fn, color, float, frontFacing, If, max, mix, normalWorld, positionWorld, vec3, vec4 } from 'three/tsl'

/**
 * One light model for the whole world: sun, sky, light thrown back by the ground, lamps,
 * highlights and haze. `surface` can stand in for the plain nodes: a function called while the
 * shader is built, that returns { color, normal, roughness, metalness, occlusion, alpha, finish }.
 */
export class MeshDefaultMaterial extends THREE.MeshLambertNodeMaterial
{
    static revealDiscardNodeBuilder = (game, outputColor) =>
    {
        return Fn(([ outputColor ]) =>
        {
            const distanceToCenter = positionWorld.xz.sub(game.reveal.position2Uniform).length()
            distanceToCenter.greaterThan(game.reveal.distance).discard()

            const revealMix = distanceToCenter.step(game.reveal.distance.sub(game.reveal.thickness))
            // const revealMix = game.reveal.distance.sub(distanceToCenter).oneMinus().max(0).pow(4)
            const revealColor = game.reveal.color.mul(game.reveal.intensity)
            return mix(outputColor.rgb, revealColor, revealMix)
        })(outputColor)
    }
    
    constructor(parameters = {})
    {
        super()

        this.game = Game.getInstance()

        this.depthWrite = parameters.depthWrite ?? true
        this.depthTest = parameters.depthTest ?? true
        this.side = parameters.side ?? THREE.FrontSide
        this.wireframe = parameters.wireframe ?? false
        this.transparent = parameters.transparent ?? false
        this.shadowSide = parameters.shadowSide ?? THREE.FrontSide

        this.hasCoreShadows = parameters.hasCoreShadows ?? true
        this.hasDropShadows = parameters.hasDropShadows ?? true
        this.hasCloudShadows = parameters.hasCloudShadows ?? this.hasDropShadows
        this.hasLightBounce = parameters.hasLightBounce ?? true
        this.hasFog = parameters.hasFog ?? true
        this.hasWater = parameters.hasWater ?? true
        this.hasReveal = parameters.hasReveal ?? true
        this.hasHighlights = parameters.hasHighlights ?? true
        this.hasSnow = parameters.hasSnow ?? false

        this._colorNode = parameters.colorNode ?? color(0xffffff)
        this._normalNode = parameters.normalNode ?? null
        this._alphaNode = parameters.alphaNode ?? float(1)
        this._shadowNode = parameters.shadowNode ?? float(0)
        this._roughnessNode = parameters.roughnessNode ?? float(0.75)
        this._metalnessNode = parameters.metalnessNode ?? float(0)
        this._thinNode = parameters.thinNode ?? null
        this._surface = parameters.surface ?? null
        this.alphaTest = parameters.alphaTest ?? 0.1

        // Three takes this one in view space. Normals of the geometry have to stay away from it, or they get turned twice
        if(this._normalNode)
            this.normalNode = this._normalNode.transformDirection(cameraViewMatrix)
        
        /**
         * Shadow catcher
         * Catch shadow as a float and remove it from initial pipeline
         */
        const catchedShadow = float(1).toVar()

        if(this.hasDropShadows)
        {
            this.receivedShadowNode = Fn(([ shadow ]) => 
            {
                catchedShadow.mulAssign(shadow.r)
                return float(1)
            })
        }

        /**
         * Output node
         */
        this.outputNode = Fn(() =>
        {
            const { lighting, nature, terrain } = this.game
            const surface = this._surface?.() ?? {}

            const baseColor = vec3(surface.color ?? this._colorNode).toVar()
            const roughness = float(surface.roughness ?? this._roughnessNode).toVar()
            const metalness = float(surface.metalness ?? this._metalnessNode)
            const occlusion = float(surface.occlusion ?? 1)

            // Normal orientation. The one of the geometry is turned already
            const normal = vec3(surface.normal ?? this._normalNode ?? normalWorld).toVar()
            if(this._normalNode && !surface.normal && (this.side === THREE.DoubleSide || this.side === THREE.BackSide))
            {
                If(frontFacing.not(), () => { normal.mulAssign(-1) })
            }

            // Snow on everything that faces up
            if(this.hasSnow)
            {
                If(nature.snows(positionWorld.y), () =>
                {
                    const grain = nature.clouds(positionWorld.xz.mul(0.41)).g
                    const lies = nature.snowNode(positionWorld.xz, positionWorld.y).mul(normal.y.add(grain.sub(0.5).mul(0.3)).smoothstep(0.5, 0.72))
                    baseColor.assign(mix(baseColor, nature.snowColorNode(grain), lies))
                    roughness.assign(mix(roughness, 0.8, lies))
                })
            }

            // Water
            if(this.hasWater)
            {
                // Wet up to where the waves reach
                const soaked = positionWorld.y.sub(this.game.water.surfaceElevationUniform).smoothstep(0.04, 0.16).oneMinus()
                baseColor.mulAssign(soaked.mul(0.45).oneMinus())
                roughness.assign(mix(roughness, 0.3, soaked))
            }

            // How much of the sun arrives: own shape, things in between, clouds
            const sun = lighting.colorUniform.mul(lighting.intensityUniform)
            const toEye = cameraPosition.sub(positionWorld).normalize()
            const facing = normal.dot(lighting.directionUniform)
            const open = max(
                this.hasDropShadows ? catchedShadow.oneMinus() : float(0),
                this.hasCloudShadows ? this.game.atmosphere.cloudShadowNode(lighting.directionUniform) : float(0),
                this._shadowNode
            ).clamp(0, 1).oneMinus().toVar()
            const direct = (this.hasCoreShadows ? facing.max(0) : float(0.8)).mul(open).toVar()

            // Leaves, blades and petals let some of it through
            if(this._thinNode)
                direct.addAssign(facing.negate().max(0).mul(open).mul(this._thinNode))

            // Light of the sky from above, light thrown back by the ground from below
            const upward = normal.y.mul(0.5).add(0.5)
            const ambient = mix(lighting.bounceColor, lighting.ambientColor, upward).mul(lighting.ambientIntensity).toVar()

            if(this.hasLightBounce)
            {
                const elevation = positionWorld.y.sub(terrain.heightNode(positionWorld.xz)).max(0)
                const near = lighting.lightBounceDistance.sub(elevation).div(lighting.lightBounceDistance).max(0).pow2()
                const ground = terrain.colorNode(terrain.terrainNode(positionWorld.xz))
                ambient.mulAssign(near.mul(upward.oneMinus()).mul(0.6).oneMinus())
                ambient.addAssign(ground.mul(sun).mul(upward.oneMinus()).mul(near).mul(lighting.lightBounceMultiplier))
            }

            const outputColor = baseColor.mul(sun.mul(direct).add(ambient.mul(occlusion)).add(lighting.lampNode(positionWorld, normal))).toVar()

            // Highlights of the sun and the sky
            if(this.hasHighlights)
            {
                const reflectance = mix(vec3(0.04), baseColor, metalness)
                const half = toEye.add(lighting.directionUniform).normalize()
                const rough = roughness.mul(roughness).max(0.02)
                const spread = rough.mul(rough)
                const slope = normal.dot(half).max(0).pow2().mul(spread.sub(1)).add(1)
                const gloss = spread.div(slope.mul(slope).mul(4).mul(max(0.1, half.dot(toEye).pow2())).mul(roughness.mul(4).add(2))).min(6)
                const rim = normal.dot(toEye).clamp(0, 1).oneMinus().pow(5)
                const mirrored = nature.skyNode(toEye.negate().reflect(normal))

                outputColor.mulAssign(metalness.mul(0.85).oneMinus())
                outputColor.addAssign(sun.mul(gloss).mul(reflectance).mul(direct).mul(4))
                outputColor.addAssign(mirrored.mul(mix(reflectance, vec3(1), rim)).mul(roughness.oneMinus().pow2()).mul(occlusion).mul(open.mul(0.5).add(0.5)))
            }

            surface.finish?.(outputColor, { open, sun, toEye, normal })

            // Fog
            if(this.hasFog)
                outputColor.assign(this.game.fog.strength.mix(outputColor, this.game.fog.color))

            // Alpha test discard
            const alpha = float(surface.alpha ?? this._alphaNode).toVar()
            alpha.lessThan(this.alphaTest).discard()

            // Reveal
            if(this.hasReveal)
                outputColor.assign(MeshDefaultMaterial.revealDiscardNodeBuilder(this.game, outputColor))

            // Output
            return vec4(outputColor, alpha)
        })()
    }
}