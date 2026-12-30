import { uniform } from 'three/tsl'
import { Events } from './Events.js'
import { Game } from './Game.js'
import gsap from 'gsap'

export class Ticker
{
    constructor()
    {
        this.game = Game.getInstance()

        this.elapsed = 0
        this.delta = 1 / 60
        this.maxDelta = 1 / 20 // Slower than that, the game slows down instead of jumping
        this.defaultScale = 2 // Without slow motion, how much faster than real time the game runs
        this.scale = this.defaultScale
        this.deltaScaled = this.delta * this.scale
        this.elapsedScaled = 0
        this.waits = []
        this.lastDeltas = []

        // While the world is being built only the start screen moves
        this.isBuilding = false
        this.lastBreath = performance.now()

        this.elapsedUniform = uniform(this.elapsed)
        this.deltaUniform = uniform(this.delta)
        this.elapsedScaledUniform = uniform(this.elapsedScaled)
        this.deltaScaledUniform = uniform(this.deltaScaled)

        this.events = new Events()
    }

    update(elapsed)
    {
        const elapsedSeconds = elapsed / 1000
        this.delta = Math.min(elapsedSeconds - this.elapsed, this.maxDelta)
        this.elapsed = elapsedSeconds
        this.deltaScaled = this.delta * this.scale
        this.elapsedScaled += this.deltaScaled

        this.lastDeltas.unshift(this.delta)
        const arrayLength = this.lastDeltas.length
        const count = 30
        if(arrayLength > count)
        {
            this.lastDeltas.splice(count, arrayLength - count)
        }
        this.deltaAverage = this.lastDeltas.reduce((total, value) => total + value) / arrayLength


        this.elapsedUniform.value = this.elapsed
        this.deltaUniform.value = this.delta
        this.elapsedScaledUniform.value = this.elapsedScaled
        this.deltaScaledUniform.value = this.deltaScaled

        if(this.isBuilding)
        {
            this.events.trigger('build')
            return
        }

        for(let i = 0; i < this.waits.length; i++)
        {
            const wait = this.waits[i]
            wait[0]--

            if(wait[0] === 0)
            {
                wait[1]()
                this.waits.splice(i, 1)
                i--
            }
        }
        
        this.events.trigger('tick')
    }

    /** For long work in small parts: lets the page draw a frame when the last one is a while ago */
    async breathe(budget = 12)
    {
        // Hidden pages draw nothing
        if(document.hidden || performance.now() - this.lastBreath < budget)
            return

        // No frame comes while the graphics card is busy with shaders, so there is no point in waiting for it
        await new Promise((resolve) =>
        {
            const timeout = setTimeout(resolve, 30)
            requestAnimationFrame(() =>
            {
                clearTimeout(timeout)
                setTimeout(resolve)
            })
        })

        this.lastBreath = performance.now()
    }

    wait(frames, callback)
    {
        this.waits.push([ frames, callback ])
    }
}