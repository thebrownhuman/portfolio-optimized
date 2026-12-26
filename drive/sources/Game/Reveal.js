import * as THREE from 'three/webgpu'
import { color, uniform, vec2 } from 'three/tsl'
import { Game } from './Game.js'
import gsap from 'gsap'
import { FLIGHT } from './World/Intro.js'

/** Radius of the window on the start screen */
const WINDOW = 41

export class Reveal
{
    constructor()
    {
        this.game = Game.getInstance()
        
        this.step = -1
        const respawn = this.game.respawns.getDefault()
        this.position = respawn.position.clone()
        this.position2Uniform = uniform(vec2(this.position.x, this.position.z))
        this.distance = uniform(0)
        this.thickness = uniform(0.05)
        this.color = uniform(color('#e88eff'))
        this.intensity = uniform(5.5)
        this.intensityMultiplier = 1
        this.sound = this.game.audio.register({
            path: 'sounds/reveal/reveal-1.mp3',
            autoplay: false,
            loop: false,
            volume: 0.5,
            preload: true
        })

        if(this.game.debug.active)
        {
            this.debugPanel = this.game.debug.panel.addFolder({
                title: '📜 Reveal',
                expanded: false,
            })

            this.debugPanel.addBinding(this.distance, 'value', { label: 'distance', min: 0, max: 20, step: 0.01 })
            this.debugPanel.addBinding(this.thickness, 'value', { label: 'thickness', min: 0, max: 1, step: 0.001 })
            // this.game.debug.addThreeColorBinding(this.debugPanel, this.color.value, 'color')
            this.debugPanel.addBinding(this.intensity, 'value', { label: 'intensity', min: 1, max: 20, step: 0.001 })
        }

        // Past the start screen, once. A page that is loaded again, or a copy of its address, waits there
        this.isSkipped = /skip/i.test(location.hash)
        if(this.isSkipped)
            history.replaceState(null, '', location.pathname + location.search)

        this.update = this.update.bind(this)
        this.game.ticker.events.on('tick', this.update, 10)
    }

    updateStep(step)
    {
        const { intro } = this.game.world
        const { isSkipped } = this

        // Everything stands: a round window in the map opens around the car
        if(step === 0)
        {
            intro.ready(() =>
            {
                if(isSkipped)
                {
                    this.updateStep(1)
                    return
                }

                gsap.to(this.distance, { value: WINDOW, ease: 'back.out(1.4)', duration: 1.8, overwrite: true })
                intro.waitForStart(() => this.updateStep(1))
            })
        }

        // Off we go: the world spreads over the map
        else if(step === 1)
        {
            // Audio
            this.game.audio.init()
            this.sound.play()

            // Reveal
            gsap.to(
                this.distance,
                {
                    value: 330,
                    ease: 'power2.in',
                    duration: isSkipped ? 0.3 : FLIGHT * 0.6,
                    overwrite: true,
                    onComplete: () =>
                    {
                        this.distance.value = 99999
                    }
                }
            )

            // View
            this.game.view.focusPoint.isTracking = true
            this.game.view.focusPoint.magnet.active = false

            intro.fly(isSkipped ? 0.4 : FLIGHT, () => this.updateStep(2))

            // Inputs
            this.game.inputs.filters.clear()
            this.game.inputs.filters.add('wandering')
        }
        else if(step === 2)
        {
            this.game.interactivePoints.recover()
            
            this.game.world.start()
            intro.destroy()
            this.game.world.intro = null

            this.game.overlay.moveOnTop()

            this.game.server.start()

            this.game.menu.preopen()

            this.game.ticker.events.off('tick', this.update)
        }

        this.step = step
    }

    update()
    {
        this.color.value.copy(this.game.dayCycles.properties.revealColor.value)
        this.intensity.value = this.game.dayCycles.properties.revealIntensity.value * this.intensityMultiplier
    }
}