import { Game } from '../Game.js'
import { InteractivePoints } from '../InteractivePoints.js'
import { LiveElement } from '../utilities/LiveElement.js'

/**
 * Clock, points and what comes next, in the middle above. Only one run at a time has it:
 * who takes it ends the one before.
 */
export class RunPanel
{
    constructor()
    {
        this.game = Game.getInstance()
        this.owner = null

        this.live = new LiveElement(this.game.domElement.querySelector('.js-run'))
        this.title = this.live.find('.js-run-title')
        this.value = this.live.find('.js-run-value')
        this.note = this.live.find('.js-run-note')
        this.bar = this.live.find('.js-run-bar')

        this.said = new LiveElement(this.game.domElement.querySelector('.js-run-said'))
        this.saidTitle = this.said.find('.js-run-said-title')
        this.saidText = this.said.find('.js-run-said-text')
        this.saidLeft = 0

        this.setAgain()

        this.game.ticker.events.on('tick', () => this.update(), 12)
    }

    /** Right after a run the same button starts it again, unless the car stands at something else */
    setAgain()
    {
        this.again = null

        const start = () => this.again?.()

        this.live.element.addEventListener('click', start)
        this.game.inputs.events.on('interact', (action) =>
        {
            if(action.active && this.game.interactivePoints.activeItem?.state !== InteractivePoints.STATE_OPEN)
                start()
        })
    }

    isFreeFor(owner)
    {
        return !this.owner || this.owner === owner || this.left !== Infinity
    }

    take(owner, onLost)
    {
        if(this.owner && this.owner !== owner)
            this.onLost()

        this.owner = owner
        this.onLost = onLost
        this.left = Infinity
        this.again = null
    }

    show(owner, { title, value, note, share = null, isLow = false })
    {
        if(owner !== this.owner)
            return

        this.live.set(this.title, title)
        this.live.set(this.value, value)
        this.live.set(this.note, note)
        this.live.toggle('has-bar', share !== null)
        this.live.toggle('is-low', isLow)
        if(share !== null)
            this.live.fill(this.bar, share)
    }

    /** Stays for some seconds with what it says, `again` can start another run in that time */
    release(owner, seconds = 0, again = null)
    {
        if(owner !== this.owner)
            return

        this.left = seconds
        this.again = again
    }

    /** Subtitle at the bottom */
    say(title, text, seconds = 7)
    {
        this.said.set(this.saidTitle, title)
        this.said.set(this.saidText, text)
        this.saidLeft = seconds
    }

    update()
    {
        const { delta } = this.game.ticker

        if(this.owner && this.left !== Infinity)
        {
            this.left -= delta
            if(this.left <= 0)
            {
                this.owner = null
                this.again = null
            }
        }

        this.saidLeft = Math.max(0, this.saidLeft - delta)

        this.live.toggle('is-visible', !!this.owner)
        this.live.toggle('has-again', !!this.again)
        this.said.toggle('is-visible', this.saidLeft > 0)
    }
}
