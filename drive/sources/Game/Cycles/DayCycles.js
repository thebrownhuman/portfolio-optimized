import * as THREE from 'three/webgpu'
import { Cycles } from './Cycles.js'

const color = (value) => new THREE.Color(value)
const grade = (red, green, blue) => new THREE.Color(red, green, blue)

/**
 * Four kinds of light. Sun low and warm, sky cool, ground throwing its own colour back:
 * the mix of the three is what makes a picture look like a photo.
 */
const presets = {
    day:
    {
        revealColor: color('#ffcf8a'), revealIntensity: 6, electricField: 0, temperature: 5,
        lightColor: color('#ffdcae'), lightIntensity: 1.42, shadowColor: color('#6f7fb8'),
        ambientColor: color('#a9bdf5'), bounceColor: color('#e2a27a'), ambientIntensity: 0.42,
        skyLow: color('#ffdcb8'), skyHigh: color('#5fa9d6'),
        fogColorA: color('#f3d9bd'), fogColorB: color('#a9cbe0'), fogNearRatio: 0.45, fogFarRatio: 2.4,
        shallow: color('#35c4b5'), deep: color('#0a5f84'), foam: color('#fff6e6'),
        gradeDark: grade(0.93, 0.99, 1.08), gradeBright: grade(1.05, 1.02, 0.94), lamps: 0,
    },
    dusk:
    {
        revealColor: color('#ff9a5c'), revealIntensity: 5.55, electricField: 0.25, temperature: 0,
        lightColor: color('#ff8f52'), lightIntensity: 1.3, shadowColor: color('#4b3f8e'),
        ambientColor: color('#9a86ea'), bounceColor: color('#f0786c'), ambientIntensity: 0.36,
        skyLow: color('#ff9a6e'), skyHigh: color('#5b4a9c'),
        fogColorA: color('#ff9e74'), fogColorB: color('#8a6bb4'), fogNearRatio: 0.35, fogFarRatio: 2.2,
        shallow: color('#d58a86'), deep: color('#43407f'), foam: color('#ffd9c4'),
        gradeDark: grade(0.95, 0.94, 1.14), gradeBright: grade(1.07, 0.99, 0.89), lamps: 0.55,
    },
    night:
    {
        revealColor: color('#8fb4ff'), revealIntensity: 8, electricField: 1, temperature: -7.5,
        lightColor: color('#8fa6ff'), lightIntensity: 0.42, shadowColor: color('#1c2260'),
        ambientColor: color('#5666c8'), bounceColor: color('#4a3f86'), ambientIntensity: 0.27,
        skyLow: color('#33306c'), skyHigh: color('#070a24'),
        fogColorA: color('#272a5e'), fogColorB: color('#10143a'), fogNearRatio: 0.3, fogFarRatio: 2,
        shallow: color('#1f66a8'), deep: color('#0a1448'), foam: color('#a3b8ff'),
        gradeDark: grade(0.86, 0.97, 1.18), gradeBright: grade(1.06, 1, 0.91), lamps: 1,
    },
    dawn:
    {
        revealColor: color('#ffb59a'), revealIntensity: 4.85, electricField: 0.25, temperature: 0,
        lightColor: color('#ffb286'), lightIntensity: 1.1, shadowColor: color('#6a5aa0'),
        ambientColor: color('#a79cf0'), bounceColor: color('#f79a8c'), ambientIntensity: 0.38,
        skyLow: color('#ffc4b0'), skyHigh: color('#7f97d8'),
        fogColorA: color('#ffc9b4'), fogColorB: color('#9fa6dc'), fogNearRatio: 0.35, fogFarRatio: 2.2,
        shallow: color('#7fc4c4'), deep: color('#2f6796'), foam: color('#ffeade'),
        gradeDark: grade(0.99, 0.95, 1.08), gradeBright: grade(1.06, 0.99, 0.93), lamps: 0.3,
    },
}

export class DayCycles extends Cycles
{
    constructor()
    {
        const forcedProgress = import.meta.env.VITE_DAY_CYCLE_PROGRESS ? parseFloat(import.meta.env.VITE_DAY_CYCLE_PROGRESS) : null
        super('🕜 Day Cycles', 4 * 60, forcedProgress, false)
    }

    get presets()
    {
        return presets
    }

    getKeyframesDescriptions()
    {
        // Debug
        if(this.game.debug.active)
        {
            this.debugPanel.addBinding(this, 'duration', { min: 1, max: 60 * 10, step: 1 })

            for(const presetKey in presets)
            {
                const preset = presets[presetKey]
                const presetsDebugPanel = this.debugPanel.addFolder({
                    title: presetKey,
                    expanded: true,
                })

                this.game.debug.addThreeColorBinding(presetsDebugPanel, preset.revealColor, 'revealColor')
                presetsDebugPanel.addBinding(preset, 'revealIntensity', { min: 0, max: 20, step: 0.001 })
                this.game.debug.addThreeColorBinding(presetsDebugPanel, preset.lightColor, 'lightColor')
                presetsDebugPanel.addBinding(preset, 'lightIntensity', { min: 0, max: 20 })
                this.game.debug.addThreeColorBinding(presetsDebugPanel, preset.ambientColor, 'ambientColor')
                presetsDebugPanel.addBinding(preset, 'ambientIntensity', { min: 0, max: 2, step: 0.01 })
                this.game.debug.addThreeColorBinding(presetsDebugPanel, preset.bounceColor, 'bounceColor')
                this.game.debug.addThreeColorBinding(presetsDebugPanel, preset.skyLow, 'skyLow')
                this.game.debug.addThreeColorBinding(presetsDebugPanel, preset.skyHigh, 'skyHigh')
                this.game.debug.addThreeColorBinding(presetsDebugPanel, preset.fogColorA, 'fogColorA')
                this.game.debug.addThreeColorBinding(presetsDebugPanel, preset.fogColorB, 'fogColorB')
                presetsDebugPanel.addBinding(preset, 'fogNearRatio', { label: 'near', min: -2, max: 2, step: 0.001 })
                presetsDebugPanel.addBinding(preset, 'fogFarRatio', { label: 'far', min: -2, max: 2, step: 0.001 })
            }
        }

        return [
            [
                { properties: presets.day, stop: 0.0 }, // day
                { properties: presets.day, stop: 0.15 }, // day
                { properties: presets.dusk, stop: 0.25 }, // Dusk
                { properties: presets.night, stop: 0.35 }, // Night
                { properties: presets.night, stop: 0.6 }, // Night
                { properties: presets.dawn, stop: 0.8 }, // Dawn
                { properties: presets.day, stop: 0.9 }, // day
            ]
        ]
    }

    getIntervalDescriptions()
    {
        return [
            { name: 'night', start: 0.25, end: 0.7 },
            { name: 'deepNight', start: 0.35, end: 0.6 },
        ]
    }
}