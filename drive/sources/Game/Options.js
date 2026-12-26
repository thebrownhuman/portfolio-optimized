import { timeChoices, weatherChoices } from '../data/climate.js'
import { Game } from './Game.js'

export class Options
{
    constructor()
    {
        this.game = Game.getInstance()
        this.element = this.game.menu.items.get('options').contentElement

        this.setSound()
        this.setQuality()
        this.setSeat()
        this.setClimate()
        this.setRespawn()
        this.setReset()
        this.setRenderer()
        this.setServer()
    }

    setSound()
    {
        const element = this.element.querySelector('.js-audio-toggle')

        element.addEventListener('click', this.game.audio.mute.toggle)
    }

    setQuality()
    {
        const element = this.element.querySelector('.js-quality-toggle')
        const text = element.querySelector('span')
        const labels = { auto: 'Auto', high: 'High', low: 'Low' }
        const modes = Object.keys(labels)
        text.textContent = labels[this.game.quality.mode]

        element.addEventListener('click', () =>
        {
            this.game.quality.setMode(modes[(modes.indexOf(this.game.quality.mode) + 1) % modes.length])
            text.textContent = labels[this.game.quality.mode]
        })
    }

    setSeat()
    {
        const { drive } = this.game.view
        const element = this.element.querySelector('.js-seat-toggle')
        const text = element.querySelector('span')
        const labels = { top: 'Above', behind: 'Behind', bonnet: 'Bonnet' }

        const show = () => text.textContent = labels[drive.wanted]
        show()

        drive.events.on('change', show)
        element.addEventListener('click', () => drive.next())
    }

    setClimate()
    {
        const setChoices = (selector, choices, onChange) =>
        {
            const element = this.element.querySelector(selector)
            const text = element.querySelector('span')
            let index = 0

            element.addEventListener('click', () =>
            {
                index = (index + 1) % choices.length
                text.textContent = choices[index].label
                onChange(choices[index])
            })
        }

        setChoices('.js-weather-choice', weatherChoices, (choice) => this.game.weather.choose(choice.values))
        setChoices('.js-time-choice', timeChoices, (choice) => this.game.dayCycles.choose(choice.progress))
    }

    setRespawn()
    {
        const element = this.element.querySelector('.js-respawn')

        element.addEventListener('click', () =>
        {
            this.game.player.respawn()
            this.game.menu.close()
        })
    }

    setReset()
    {
        const element = this.element.querySelector('.js-reset')

        element.addEventListener('click', () =>
        {
            this.game.reset()
            this.game.menu.close()
        })
    }

    setRenderer()
    {        
        if(this.game.rendering.renderer.backend.isWebGLBackend)
        {
            const element = this.element.querySelector('.js-renderer')
            element.classList.remove('is-success')
            element.classList.add('is-danger')

            const text = element.querySelector('span')
            text.textContent = 'WebGL'

            const tooltip = element.querySelector('.js-tooltip')
            tooltip.innerHTML = /* html */`Your browser is <strong>not compatible</strong> with WebGPU resulting in performance loss`
        }
    }

    setServer()
    {
        const element = this.element.querySelector('.js-server')
        const text = element.querySelector('span')
        const tooltip = element.querySelector('.js-tooltip')
        
        const update = (connected) =>
        {
            if(connected)
            {
                element.classList.add('is-success')
                element.classList.remove('is-danger')
                
                text.textContent = 'Online'

                tooltip.innerHTML = /* html */`Enjoy the <strong>multiplayer</strong> features`
            }
            else
            {
                element.classList.remove('is-success')
                element.classList.add('is-danger')
                text.textContent = 'Offline'

                tooltip.innerHTML = /* html */`Should be back soon`
            }
        }

        update(this.game.server.connected)

        this.game.server.events.on('connected', () =>
        {
            update(true)
        })
        this.game.server.events.on('disconnected', () =>
        {
            update(false)
        })
    }
}