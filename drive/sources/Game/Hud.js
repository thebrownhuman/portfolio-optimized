import { Game } from './Game.js'

// Game units per second of game time to km/h of real time
const KMH = 2 * 3.6

const SEATS = { top: 'View from above', behind: 'Behind the car', bonnet: 'On the bonnet' }

/**
 * Speed, nitro and drift, in the corner of the screen
 */
export class Hud
{
    constructor()
    {
        this.game = Game.getInstance()

        this.element = this.game.domElement.querySelector('.js-hud')
        this.speed = this.element.querySelector('.js-hud-speed')
        this.nitro = this.element.querySelector('.js-hud-nitro')
        this.flood = this.element.querySelector('.js-hud-flood')
        this.drift = this.element.querySelector('.js-hud-drift')
        this.points = this.element.querySelector('.js-hud-points')
        this.multiplier = this.element.querySelector('.js-hud-multiplier')
        this.seat = this.element.querySelector('.js-hud-seat')
        this.shown = new Map()

        this.game.view.drive.events.on('change', (seat) =>
        {
            this.set(this.seat, SEATS[seat])
        })

        this.game.player.events.on('driftEnd', (points) =>
        {
            this.set(this.points, `+${points.toLocaleString('en')}`)
            this.set(this.multiplier, '')
            this.drift.classList.remove('is-counted')
            void this.drift.offsetWidth // Starts the animation again
            this.drift.classList.add('is-counted')
        })

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 12)
    }

    /**
     * Touches the page only when there is something new to show
     */
    set(element, text)
    {
        if(this.shown.get(element) === text)
            return

        this.shown.set(element, text)
        element.textContent = text
    }

    toggle(name, value)
    {
        if(this.shown.get(name) === value)
            return

        this.shown.set(name, value)
        this.element.classList.toggle(name, value)
    }

    /** Bars, from 0 to 1 */
    fill(element, share)
    {
        const rounded = Math.round(share * 100) / 100
        if(this.shown.get(element) === rounded)
            return

        this.shown.set(element, rounded)
        element.style.transform = `scaleX(${rounded})`
    }

    update()
    {
        const { xzSpeed, nitro, flood } = this.game.physicalVehicle
        const { driftScore } = this.game.player

        this.set(this.speed, `${Math.round(xzSpeed * KMH)}`)

        this.fill(this.nitro, nitro.tank.fuel / nitro.tank.capacity)
        this.fill(this.flood, flood.level)
        this.toggle('is-flooding', flood.level > 0)

        this.toggle('is-burning', nitro.burning)
        this.toggle('is-empty', !nitro.burning && nitro.tank.fuel < nitro.tank.settings.start)

        const drifting = driftScore.points >= driftScore.settings.minimum
        this.toggle('is-drifting', drifting)

        if(drifting)
        {
            this.drift.classList.remove('is-counted')
            this.set(this.points, (Math.round(driftScore.points / 10) * 10).toLocaleString('en'))
            this.set(this.multiplier, driftScore.multiplier > 1 ? `×${driftScore.multiplier}` : '')
        }
    }
}
