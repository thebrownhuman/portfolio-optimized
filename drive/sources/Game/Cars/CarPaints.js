import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, color, Fn, min, mix, normalWorld, positionLocal, positionWorld, screenCoordinate, texture, uniform, uv, vec2, vec4 } from 'three/tsl'
import { Game } from '../Game.js'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'
import { CarDirt } from '../World/CarDirt.js'
import { cars } from '../../data/cars.js'

/**
 * Paints of the bodywork, shared by every car
 */
export class CarPaints
{
    constructor()
    {
        this.game = Game.getInstance()

        this.choices = {}
        this.colors = {}
        this.dirt = new CarDirt()

        const createPaint = (name, colorA, colorB) =>
        {
            const debugPanel = this.game.materials.debugPanel?.addFolder({ title: `${name}Paint` })
            this.colors[name] = colorA
            this.choices[name] = this.game.materials.createGradient(`${name}Paint`, colorA, colorB, debugPanel, (node) => this.dirt.getNode(this.getScratched(node)), this.dirt.getRoughness(0.3))
        }

        // Colours the cars come with
        for(const car of cars)
        {
            if(car.paint)
                createPaint(car.id, ...car.paint)
        }

        // Rewards
        createPaint('blue', '#38a3ff', '#2a2fc4')
        createPaint('red', '#ff3a3a', '#721551')
        createPaint('orange', '#ff940d', '#af0071')
        createPaint('white', '#ffffff', '#b5b5b5')
        createPaint('black', '#626262', '#262526')

        // Flames
        {
            const material = this.choices.red.clone()
            const baseOutput = material.outputNode
            const colorA = uniform(color('#ff9c20'))
            const colorB = uniform(color('#ff0000'))
            const emissiveStrength = uniform(7.75)

            material.outputNode = Fn(() =>
            {
                // Flames
                {
                    const newUv = uv(1).toVar()
                    const uv3 = newUv.sub(vec2(0, this.game.ticker.elapsedScaledUniform.mul(-0.075))).mul(vec2(0.96 * 1.3, 0.35 * 1.3))
                    const noise3 = texture(this.game.noises.voronoi, uv3).r

                    const uv4 = newUv.sub(vec2(0, this.game.ticker.elapsedScaledUniform.mul(-0.041))).mul(vec2(1.28 * 1.3, 0.75 * 1.3))
                    const noise4 = texture(this.game.noises.voronoi, uv4).r

                    const noiseFinal = min(noise3, noise4)
                    const stepTreshold = newUv.y.oneMinus()
                    const flameMix = noiseFinal.step(stepTreshold)

                    const flameColor = mix(colorA, colorB, newUv.y).mul(emissiveStrength)

                    baseOutput.rgb.assign(mix(baseOutput.rgb, flameColor, flameMix))
                }


                return baseOutput
            })()

            this.choices.flames = material

            // Debug
            if(this.game.debug.active && this.game.materials.debugPanel)
            {
                const debugPanel = this.game.materials.debugPanel.addFolder({
                    title: 'flames',
                    expanded: true,
                })
                this.game.debug.addThreeColorBinding(debugPanel, colorA.value, 'flamesColorA')
                this.game.debug.addThreeColorBinding(debugPanel, colorB.value, 'flamesColorB')
                debugPanel.addBinding(emissiveStrength, 'value', { label: 'emissiveStrength', min: 1, max: 10, step: 0.001 })
            }
        }
        
        // Abyssal
        {
            const material = new THREE.MeshBasicMaterial({ wireframe: false })
            const fresnelColor = uniform(color('#6053ff'))
            const fresnelIntensity = uniform(30)
            const starsIntensity = uniform(10)

            material.outputNode = Fn(() =>
            {
                const starsUv = screenCoordinate.div(256).fract()
                const starsColor = texture(this.game.resources.behindTheSceneStarsTexture, starsUv).rgb.pow(2).mul(starsIntensity)
				
                const viewDirection = positionWorld.sub( cameraPosition ).normalize();
                const fresnel = viewDirection.dot(normalWorld).remapClamp(-0.2, -0.4, 1, 0)
                
                const fresnelFinalColor = fresnelColor.mul(fresnelIntensity)
                const finalColor = mix(starsColor, fresnelFinalColor, fresnel)

                finalColor.assign(MeshDefaultMaterial.revealDiscardNodeBuilder(this.game, finalColor))

                return vec4(finalColor, 1)
            })()

            this.choices.abyssal = material

            // Debug
            if(this.game.debug.active && this.game.materials.debugPanel)
            {
                const debugPanel = this.game.materials.debugPanel.addFolder({
                    title: 'abyssal',
                    expanded: true,
                })
                this.game.debug.addThreeColorBinding(debugPanel, fresnelColor.value, 'fresnelColor')
                debugPanel.addBinding(fresnelIntensity, 'value', { label: 'fresnelIntensity', min: 1, max: 40, step: 0.001 })
                debugPanel.addBinding(starsIntensity, 'value', { label: 'starsIntensity', min: 1, max: 40, step: 0.001 })
            }
        }
    }

    /** Bare metal where a crash took the paint off, in long scratches */
    getScratched(paintNode)
    {
        const { perlin } = this.game.noises
        const wear = attribute('wear', 'float')
        const place = positionLocal.zy.add(positionLocal.x.mul(vec2(0.83, 0.12)))
        const long = texture(perlin, place.mul(vec2(0.42, 3.1))).r
        const fine = texture(perlin, place.mul(vec2(1.7, 1.3))).r
        const grain = long.mul(0.65).add(fine.mul(0.35))
        const bare = grain.smoothstep(wear.oneMinus(), wear.oneMinus().add(0.08)).mul(wear.smoothstep(0.02, 0.1))

        return mix(paintNode, mix(color('#4b454f'), color('#c9c3c4'), fine), bare.mul(0.9))
    }

    /**
     * The default reward leaves each car in its own colours
     */
    getName(car, rewardName = 'blue')
    {
        if(rewardName === 'blue' && car.paint)
            return car.id

        return this.choices[rewardName] ? rewardName : 'blue'
    }

    getMaterial(car, rewardName)
    {
        return this.choices[this.getName(car, rewardName)]
    }

    /** Of the splinters that fly off */
    getColor(car, rewardName)
    {
        const name = this.getName(car, rewardName)
        return this.colors[name] ?? { flames: '#ff3a3a', abyssal: '#6053ff' }[name]
    }
}
