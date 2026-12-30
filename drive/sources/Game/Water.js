import { uniform } from 'three/tsl'
import { Game } from './Game.js'
import { flowAt, getSwell, getWave, getWaveRise, WAVES } from './Land/waves.js'

const STILL = { x: 0, z: 0, reach: 1 }
const CREST = WAVES.reduce((sum, { height }) => sum + height, 0)

/** Where the water is and how it moves. World/WaterSurface.js is what it looks like */
export class Water
{
    constructor()
    {
        this.game = Game.getInstance()

        this.surfaceElevation = -0.3
        this.depthElevation = -1.5

        this.surfaceElevationUniform = uniform(this.surfaceElevation)
        this.surfaceThicknessUniform = uniform(0.013)
        this.time = uniform(0) // Of the waves, in real seconds
        this.swell = uniform(getSwell(0))

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 1)

        // Debug
        if(this.game.debug.active)
        {
            const debugPanel = this.game.debug.panel.addFolder({
                title: '💧 Water',
                expanded: false,
            })
            debugPanel.addBinding(this.surfaceElevationUniform, 'value', { label: 'surfaceElevation', min: -1, max: 0, step: 0.001 })
            debugPanel.addBinding(this.surfaceThicknessUniform, 'value', { label: 'amplitude', min: 0, max: 0.5, step: 0.001 })
            debugPanel.addBinding(this.swell, 'value', { label: 'swell', readonly: true })
        }
    }

    /** Current in metres per second of game time, and how much of the waves gets there */
    getFlow(x, z)
    {
        const flow = this.game.land?.flow
        return flow ? flowAt(flow.image.data, x, z) : STILL
    }

    /** Height of the surface there. `reach` from `getFlow` saves reading it again for places next to each other */
    getLevel(x, z, { reach } = this.getFlow(x, z))
    {
        return this.surfaceElevation + (reach > 0 ? getWave(x, z, this.time.value) * reach * this.swell.value : 0)
    }

    /** Nothing above this gets wet */
    getHighest()
    {
        return this.surfaceElevation + CREST * this.swell.value
    }

    /** How fast it goes up there, in metres per second of game time */
    getRise(x, z, { reach } = this.getFlow(x, z))
    {
        return reach > 0 ? getWaveRise(x, z, this.time.value) * reach * this.swell.value / this.game.ticker.defaultScale : 0
    }

    update()
    {
        const { ticker, weather, world } = this.game

        this.time.value = ticker.elapsedScaled / ticker.defaultScale

        // Under ice there are none
        this.swell.value = getSwell(weather?.wind.value ?? 0) * (1 - (world?.waterSurface?.iceRatio.value ?? 0))
    }
}
