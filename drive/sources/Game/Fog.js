import { cameraPosition, color, Fn, If, mix, positionWorld, rangeFogFactor, uniform, vec2, viewportUV } from 'three/tsl'
import { Game } from './Game.js'
import { createSky } from './Land/sky.js'
import { lerp } from './utilities/maths.js'

export class Fog
{
    constructor()
    {
        this.game = Game.getInstance()
        
        this.colorA = uniform(color('#ff0000'))
        this.colorB = uniform(color('#0000ff'))
        this.radialCenter = uniform(vec2(0, 0))
        this.radialStart = uniform(0)
        this.radialEnd = uniform(1)

        const colorMix = vec2(viewportUV.xy).sub(this.radialCenter).length().smoothstep(this.radialStart, this.radialEnd)
        const flat = mix(this.colorA, this.colorB, colorMix)
        const { open } = this.game.view.drive

        // From above it is one colour, on the road it is the sky behind
        this.color = Fn(() =>
        {
            const result = flat.toVar()

            If(open.greaterThan(0), () =>
            {
                result.assign(mix(result, this.getSky().hazeNode(positionWorld.sub(cameraPosition).normalize()), open))
            })

            return result
        })()

        this.game.scene.backgroundNode = Fn(() =>
        {
            const result = flat.toVar()

            If(open.greaterThan(0), () =>
            {
                result.assign(mix(result, this.getSky().pictureNode, open))
            })

            return result
        })()

        this.near = uniform(this.game.view.optimalArea.nearDistance)
        this.far = uniform(this.game.view.optimalArea.farDistance)
        this.strength = rangeFogFactor(this.near, this.far)
        // this.strength = float(1)

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 10)

        // Debug
        if(this.game.debug.active)
        {
            const debugPanel = this.game.debug.panel.addFolder({
                title: '☁️ Fog',
                expanded: false,
            })
            debugPanel.addBinding(this.radialCenter, 'value', { value: 'offset', min: 0, max: 1 })
        }
    }

    getSky()
    {
        this.sky ??= createSky()
        return this.sky
    }

    update()
    {
        // Apply day cycles values
        const amplitude = this.game.view.optimalArea.farDistance - this.game.view.optimalArea.nearDistance
        this.colorA.value.copy(this.game.dayCycles.properties.fogColorA.value)
        this.colorB.value.copy(this.game.dayCycles.properties.fogColorB.value)
        this.game.atmosphere.tint(this.colorA.value)
        this.game.atmosphere.tint(this.colorB.value)

        const { drive, optimalArea, reach } = this.game.view
        const { fogNearRatio, fogFarRatio } = this.game.dayCycles.properties
        const clear = 1 - this.game.atmosphere.overcast * 0.4

        this.near.value = lerp((optimalArea.nearDistance + fogNearRatio.value * amplitude) * reach, (15 + fogNearRatio.value * 70) * clear, drive.weight)
        this.far.value = lerp((optimalArea.nearDistance + fogFarRatio.value * amplitude) * reach, fogFarRatio.value * 145 * clear, drive.weight)

        this.sky?.update()
    }
}