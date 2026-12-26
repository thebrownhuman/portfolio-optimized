import * as THREE from 'three/webgpu'
import gsap from 'gsap'
import { Game } from '../Game.js'
import { clamp, lerp } from '../utilities/maths.js'
import { Chart } from './Chart.js'

/** How long the camera takes from the sky to the car */
export const FLIGHT = 4.2

/**
 * The way in: the map draws itself while things load, the real world opens around the car like through
 * a round window, and on "Drive" it spreads over the map while the camera comes down in one long turn.
 */
export class Intro
{
    constructor()
    {
        this.game = Game.getInstance()

        this.loaded = 0
        this.isReady = false
        this.chart = new Chart()

        this.setLabel()
        this.setCamera()

        // Before the view (7)
        this.update = this.update.bind(this)
        this.game.ticker.events.on('tick', this.update, 6)
    }

    setLabel()
    {
        const element = this.game.domElement.querySelector('.js-intro')

        this.label = {
            element,
            bar: element.querySelector('.js-intro-bar'),
            start: element.querySelector('.js-intro-start'),
            sound: element.querySelector('.js-intro-sound'),
        }

        this.label.onSound = (event) =>
        {
            event.stopPropagation()
            this.game.audio.mute.toggle()
        }

        this.label.sound.addEventListener('click', this.label.onSound)
        this.label.onMute = (isMuted) => this.label.sound.setAttribute('aria-pressed', isMuted ? 'false' : 'true')
        this.label.onMute(this.game.audio.mute.active)
        this.game.audio.events.on('muteChange', this.label.onMute)
    }

    /** High in the south, so that north is up like on every map. The whole island has to fit */
    setCamera()
    {
        const { view, rendering } = this.game

        this.flight = { progress: 0, center: new THREE.Vector3(), phi: 0.3, theta: 0 }
        this.spherical = new THREE.Spherical()

        view.cinematic.active = true
        view.cinematic.progress = 1
        rendering.cheapDOFPass.strength.value = 0
    }

    /** Share of the files that are here */
    updateProgress(progress)
    {
        this.loaded = progress
    }

    /** Everything stands: finish the drawing, then open the window */
    ready(callback)
    {
        this.isReady = true
        this.onDrawn = callback

        this.game.world.floor.showAll(true)
        this.game.world.waterSurface.showAll(true)
    }

    /** Enter, a click anywhere, or a button of a gamepad */
    waitForStart(callback)
    {
        const { element, start, bar } = this.label

        element.classList.add('is-ready')
        bar.setAttribute('aria-valuenow', 100)
        start.disabled = false
        start.focus({ preventScroll: true })

        this.game.inputs.addActions([
            { name: 'introStart', categories: [ 'intro' ], keys: [ 'Gamepad.cross', 'Gamepad.start', 'Keyboard.Enter', 'Keyboard.Space', 'Keyboard.ArrowUp', 'Keyboard.ArrowDown', 'Keyboard.ArrowLeft', 'Keyboard.ArrowRight', 'Keyboard.KeyW', 'Keyboard.KeyA', 'Keyboard.KeyS', 'Keyboard.KeyD' ] },
        ])

        const begin = () =>
        {
            this.game.inputs.events.off('introStart', begin)
            element.removeEventListener('click', begin)
            callback()
        }

        this.game.inputs.events.on('introStart', begin)
        element.addEventListener('click', begin)
    }

    fly(duration, callback)
    {
        this.label.element.classList.add('is-leaving')

        const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

        gsap.to(this.flight, {
            progress: 1,
            duration: isCalm ? 0.01 : duration,
            ease: 'power2.inOut',
            onComplete: () =>
            {
                this.land()
                callback()
            }
        })
    }

    /** Back to the ordinary camera, which is exactly where the flight ended */
    land()
    {
        const { view, rendering, world } = this.game

        view.cinematic.active = false
        view.cinematic.progress = 0
        view.setReach(1)
        gsap.to(rendering.cheapDOFPass.strength, { value: 1, duration: 1.5, ease: 'power2.inOut', overwrite: true })

        world.floor.showAll(false)
        world.waterSurface.showAll(false)

        this.game.quality.start()
    }

    update()
    {
        const { view, ticker, reveal } = this.game

        // Pen: not faster than the eye, and the last lines come when everything stands
        const { drawn } = this.chart
        const wanted = this.isReady ? 1 : this.loaded * 0.85
        drawn.value = Math.min(drawn.value + clamp((wanted - drawn.value) * 3, 0.02, 0.5) * ticker.delta, wanted)

        if(this.isReady && drawn.value >= 1 && this.onDrawn)
        {
            this.onDrawn()
            this.onDrawn = null
        }

        const percentage = Math.round(drawn.value * 100)
        if(percentage !== this.percentage)
        {
            this.percentage = percentage
            this.label.bar.style.setProperty('--progress', drawn.value)
            this.label.bar.setAttribute('aria-valuenow', percentage)
        }

        if(!view.cinematic.active)
            return

        // Camera: a steady zoom, every second the same share closer
        const { flight, spherical } = this
        const { progress } = flight
        const near = view.spherical.radius.current
        const lens = Math.tan(THREE.MathUtils.degToRad(view.defaultCamera.fov * 0.5)) * 2
        const { aspect } = view.defaultCamera
        const height = Math.max(262, 272 / aspect)
        const far = height / lens

        // The name stands on the left of a wide screen and at the bottom of a narrow one
        flight.center.set(- 3 - clamp((height * aspect - 260) * 0.33, 0, 72), 0, 8 + Math.max(height - 262, 0) * 0.2)

        const idle = (1 - progress) * Math.sin(ticker.elapsed * 0.25) * 0.035

        spherical.radius = near * Math.pow(far / near, 1 - progress)
        spherical.phi = lerp(flight.phi, view.spherical.phi, progress)
        spherical.theta = lerp(flight.theta, view.spherical.theta, progress) + idle

        const away = (spherical.radius - near) / (far - near)
        view.cinematic.target.copy(view.focusPoint.smoothedPosition).lerp(flight.center, away)
        view.cinematic.position.setFromSpherical(spherical).add(view.cinematic.target)
        view.setReach(spherical.radius / near)
        reveal.thickness.value = 0.05 * view.reach
    }

    destroy()
    {
        this.game.ticker.events.off('tick', this.update)
        this.game.audio.events.off('muteChange', this.label.onMute)
        this.label.sound.removeEventListener('click', this.label.onSound)
        this.label.element.remove()
        this.game.reveal.thickness.value = 0.05
        this.chart.destroy()
    }
}
