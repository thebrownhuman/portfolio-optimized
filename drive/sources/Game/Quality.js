import { Events } from './Events.js'
import { Game } from './Game.js'
import { Pacer, parseStep, STEPS } from './utilities/performance.js'

/**
 * How much of the picture the machine can keep smooth. On its own by default, or as the player says.
 */
export class Quality
{
    static MODES = [ 'auto', 'high', 'low' ]

    constructor()
    {
        this.game = Game.getInstance()

        this.events = new Events() // `change` with the level, `scale` with the part of the pixels that is drawn

        const isMobile = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
        const saved = localStorage.getItem('quality')
        this.mode = Quality.MODES.includes(saved) ? saved : 'auto'

        this.pacer = new Pacer(parseStep(localStorage.getItem('qualityStep'), isMobile ? 3 : 0))
        this.level = 0 // 0 = highest quality
        this.scale = 1
        this.apply()

        // Debug
        if(this.game.debug.active)
        {
            const debugPanel = this.game.debug.panel.addFolder({
                title: '⚙️ Quality',
                expanded: false,
            })

            this.game.debug.addButtons(
                debugPanel,
                Object.fromEntries(Quality.MODES.map((mode) => [ mode, () => this.setMode(mode) ])),
                'mode'
            )
        }
    }

    setMode(mode)
    {
        this.mode = mode
        localStorage.setItem('quality', mode)
        this.pacer.clear()
        this.apply()
    }

    /** See Pacer.add. Only counts once the player drives, loading is slow everywhere */
    measure(interval, work)
    {
        if(this.mode !== 'auto' || !this.isMeasuring)
            return

        if(this.pacer.add(interval, work))
        {
            localStorage.setItem('qualityStep', this.pacer.step)
            this.apply()
        }
    }

    start()
    {
        this.isMeasuring = true
        this.pacer.clear()
    }

    apply()
    {
        const { level, scale } = {
            auto: STEPS[this.pacer.step],
            high: STEPS[0],
            low: STEPS[3],
        }[this.mode]

        if(scale !== this.scale)
        {
            this.scale = scale
            this.events.trigger('scale', [ scale ])
        }

        if(level !== this.level)
        {
            this.level = level
            this.events.trigger('change', [ level ])
        }
    }
}
