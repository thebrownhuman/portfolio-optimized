import * as THREE from 'three/webgpu'
import gsap from 'gsap'
import { Game } from '../Game.js'
import { clamp, lerp } from '../utilities/maths.js'
import { Chart } from './Chart.js'

/** How long the camera takes from the sky to the car */
export const FLIGHT = 4.2

/** Only what is on it shows while the world is being built */
export const INTRO_LAYER = 1

/** What there is to wait for, in this order, and about how much of the time each takes */
const PARTS = {
    files: { share: 0.3, text: 'Packing the cars' },
    land: { share: 0.25, text: 'Shaping the island' },
    world: { share: 0.1, text: 'Building the town' },
    light: { share: 0.35, text: 'Turning on the lights' },
}

/**
 * The way in: the map draws itself while things load, the real world opens around the car like through
 * a round window, and on "Drive" it spreads over the map while the camera comes down in one long turn.
 */
export class Intro
{
    constructor()
    {
        this.game = Game.getInstance()

        this.loaded = { files: 0, land: 0, world: 0, light: 0 }
        this.isReady = false
        this.chart = new Chart()
        this.chart.group.traverse(child => child.layers.enable(INTRO_LAYER))

        // The sun, too: shaders are made for the lights there are
        const { light } = this.game.lighting
        light.layers.enable(INTRO_LAYER)
        light.shadow.camera.layers.enable(INTRO_LAYER)

        this.setLabel()
        this.setCamera()

        // Before the view (7)
        this.update = this.update.bind(this)
        this.game.ticker.events.on('tick', this.update, 6)
        this.game.ticker.events.on('build', this.update, 6)
    }

    setLabel()
    {
        const element = this.game.domElement.querySelector('.js-intro')

        this.label = {
            element,
            bar: element.querySelector('.js-intro-bar'),
            text: element.querySelector('.js-intro-text'),
            percentage: element.querySelector('.js-intro-percentage'),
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

    /** How much of one of the parts is done, 0 to 1 */
    updateProgress(part, progress)
    {
        this.loaded[part] = progress
    }

    /** Something is missing without which there is no game. Works before there is an intro, too */
    static fail(domElement)
    {
        const element = domElement.querySelector('.js-intro')
        if(!element)
            return

        element.classList.add('is-failed')
        element.querySelector('.js-intro-text').textContent = 'Something did not load. Are you online?'
        element.querySelector('.js-intro-retry').addEventListener('click', () => location.reload())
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
        const { element, start } = this.label

        element.classList.add('is-ready')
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
        view.drive.start()
    }

    update()
    {
        const { view, ticker, reveal } = this.game

        // Pen: not faster than the eye, and the last lines come when everything stands
        const { drawn } = this.chart
        this.loaded.land = this.game.land.progress

        const names = Object.keys(PARTS)
        const loaded = names.reduce((sum, name) => sum + this.loaded[name] * PARTS[name].share, 0)
        const wanted = this.isReady ? 1 : loaded * 0.97
        const slowest = this.isReady ? 0.3 : 0.02
        drawn.value = Math.min(drawn.value + clamp((wanted - drawn.value) * 3, slowest, 0.7) * ticker.delta, wanted)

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
            this.label.percentage.textContent = `${percentage}%`
            this.label.text.textContent = PARTS[names.find(name => this.loaded[name] < 1) ?? names.at(-1)].text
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
        this.game.ticker.events.off('build', this.update)
        this.game.audio.events.off('muteChange', this.label.onMute)
        this.label.sound.removeEventListener('click', this.label.onSound)
        this.label.element.remove()
        this.game.reveal.thickness.value = 0.05
        this.chart.destroy()
    }
}
