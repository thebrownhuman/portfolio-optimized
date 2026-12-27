import * as THREE from 'three/webgpu'
import { Fn, hash, If, mix, positionWorld, texture, uniform, vec2, vec3 } from 'three/tsl'
import { Game } from './Game.js'
import { getEasing, getWetness } from './utilities/climate.js'
import { remapClamp } from './utilities/maths.js'

const FLASH_COLOR = new THREE.Color('#cdd8ff')

/**
 * What the weather does to the look of the island: shadows of drifting clouds, wet ground
 * with puddles, grey light under rain and lightning that lights everything up.
 * Everything is driven by a few uniforms and skipped by the shaders while there is nothing to see.
 */
export class Atmosphere
{
    constructor()
    {
        this.game = Game.getInstance()

        this.overcast = 0
        this.grey = new THREE.Color()

        if(this.game.debug.active)
        {
            this.debugPanel = this.game.debug.panel.addFolder({
                title: '🌥️ Atmosphere',
                expanded: false,
            })
        }

        this.setCloudShadows()
        this.setWetGround()
        this.setFlash()

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 8)
    }

    setCloudShadows()
    {
        this.cloudShadows = {}
        this.cloudShadows.strength = uniform(0)
        this.cloudShadows.offset = uniform(vec2(0))
        this.cloudShadows.frequency = uniform(0.011)
        this.cloudShadows.edgeLow = uniform(0.5)
        this.cloudShadows.edgeHigh = uniform(0.68)

        this.cloudShadowNode = Fn(([lightDirection]) =>
        {
            // Follow the light down to the ground, so walls and trees get the same shadow as their feet
            const slope = lightDirection.xz.div(lightDirection.y.max(0.3))
            const position = positionWorld.xz.sub(slope.mul(positionWorld.y))
            const clouds = texture(this.game.noises.perlin, position.mul(this.cloudShadows.frequency).add(this.cloudShadows.offset)).r

            return clouds.smoothstep(this.cloudShadows.edgeLow, this.cloudShadows.edgeHigh).mul(this.cloudShadows.strength)
        })

        if(this.game.debug.active)
        {
            this.debugPanel.addBinding(this.cloudShadows.strength, 'value', { label: 'cloudStrength', readonly: true })
            this.debugPanel.addBinding(this.cloudShadows.frequency, 'value', { label: 'cloudFrequency', min: 0, max: 0.05, step: 0.001 })
            this.debugPanel.addBinding(this.cloudShadows.edgeLow, 'value', { label: 'cloudEdgeLow', min: 0, max: 1, step: 0.01 })
            this.debugPanel.addBinding(this.cloudShadows.edgeHigh, 'value', { label: 'cloudEdgeHigh', min: 0, max: 1, step: 0.01 })
        }
    }

    setWetGround()
    {
        this.wetness = uniform(0)
        this.rain = uniform(0)

        const darkness = uniform(0.35)
        const puddleReflection = uniform(0.6)
        const puddleEdge = uniform(0.68)

        this.groundNode = Fn(([baseColor, terrainData]) =>
        {
            const groundColor = baseColor.toVar()

            If(this.wetness.greaterThan(0.01), () =>
            {
                const land = terrainData.b.remapClamp(0, 0.12, 1, 0)
                const wet = this.wetness.mul(land)

                // Soaked
                groundColor.mulAssign(wet.mul(darkness).oneMinus())

                // Puddles fill up from the middle and mirror the sky
                const hollow = texture(this.game.noises.perlin, positionWorld.xz.mul(vec2(0.036, 0.052))).r
                const edge = puddleEdge.sub(this.wetness.mul(0.12))
                const puddle = hollow.smoothstep(edge, edge.add(0.025)).mul(wet).mul(terrainData.g.oneMinus())
                groundColor.assign(mix(groundColor, this.game.fog.color, puddle.mul(puddleReflection)))

                // Rings of the drops
                const drops = texture(this.game.noises.voronoi, positionWorld.xz.mul(0.3))
                const cell = hash(drops.b.mul(123456))
                const ring = drops.r.sub(this.game.wind.localTime.mul(6).add(cell)).mod(1)
                const thickness = drops.g.remapClamp(0.14, 1, 0, 1).mul(0.3)
                const visible = this.rain.step(hash(drops.b.mul(654321))).oneMinus()
                groundColor.addAssign(ring.step(thickness).mul(visible).mul(puddle.mul(0.35).add(land.mul(0.05))))
            })

            return groundColor
        })

        if(this.game.debug.active)
        {
            this.debugPanel.addBinding(this.wetness, 'value', { label: 'wetness', readonly: true })
            this.debugPanel.addBinding(darkness, 'value', { label: 'wetDarkness', min: 0, max: 1, step: 0.01 })
            this.debugPanel.addBinding(puddleReflection, 'value', { label: 'puddleReflection', min: 0, max: 1, step: 0.01 })
            this.debugPanel.addBinding(puddleEdge, 'value', { label: 'puddleEdge', min: 0, max: 1, step: 0.01 })
        }
    }

    setFlash()
    {
        this.flash = {}
        this.flash.value = 0
        this.flash.power = 0
        this.flash.again = 0

        // Who asked for less motion gets the bolt and the thunder, not the flashing
        this.flash.calm = window.matchMedia('(prefers-reduced-motion: reduce)')
    }

    /** A bolt hit the ground there */
    strike(coordinates)
    {
        if(this.flash.calm.matches)
            return

        const distance = Math.hypot(coordinates.x - this.game.player.position.x, coordinates.z - this.game.player.position.z)

        this.flash.power = remapClamp(distance, 5, 60, 1, 0.3)
        this.flash.value = this.flash.power
        this.flash.again = 0.13
    }

    /** Colour of a light under the current sky: greyer in the rain, pale blue for the moment of a flash */
    tint(color, flashStrength = 0.5)
    {
        if(this.overcast > 0)
        {
            const luminance = color.r * 0.2126 + color.g * 0.7152 + color.b * 0.0722
            this.grey.setRGB(luminance * 0.92, luminance * 0.98, luminance * 1.12)
            color.lerp(this.grey, this.overcast * 0.5)
        }

        if(this.flash.value > 0)
            color.lerp(FLASH_COLOR, this.flash.value * flashStrength)

        return color
    }

    /** How strong a light is under the current sky */
    getIntensity(intensity)
    {
        return intensity * (1 - this.overcast * 0.2) * (1 + this.flash.value * 1.4)
    }

    updateFlash(delta)
    {
        const flash = this.flash

        // Two pulses at most, then dark: never a flicker
        if(flash.again > 0)
        {
            flash.again -= delta

            if(flash.again <= 0)
                flash.value = Math.max(flash.value, flash.power * 0.8)
        }

        flash.value = flash.value < 0.004 ? 0 : flash.value * Math.exp(- delta * 7.5)
    }

    update()
    {
        const { weather, ticker } = this.game
        const delta = ticker.deltaScaled
        const snow = Math.max(0, weather.snow.value)
        const rain = weather.rain.value * (1 - snow)
        const thaw = weather.snow.value < 0 && this.game.world?.snow?.elevation.value > -0.9 ? 0.5 : 0

        this.rain.value = rain * rain
        this.wetness.value = getWetness(this.wetness.value, Math.max(rain, thaw), delta)
        this.overcast += (weather.rain.value - this.overcast) * getEasing(delta, 1)

        // Single clouds throw shadows, a closed sky doesn't
        this.cloudShadows.strength.value = remapClamp(weather.clouds.value, -1, 0.6, 0.2, 0.6) * (1 - this.overcast)
        const drift = delta * (0.0008 + weather.wind.value * 0.0016)
        this.cloudShadows.offset.value.x += drift
        this.cloudShadows.offset.value.y += drift * 0.55

        this.updateFlash(ticker.delta)
    }
}
