import { Game } from './Game.js'
import { LiveElement } from './utilities/LiveElement.js'
import { KMH } from './utilities/maths.js'

const SEATS = { top: 'View from above', behind: 'Behind the car', bonnet: 'On the bonnet' }

/**
 * Speed and drift, in the corner of the screen
 */
export class Hud extends LiveElement
{
    constructor()
    {
        const game = Game.getInstance()
        super(game.domElement.querySelector('.js-hud'))

        this.game = game
        this.speed = this.find('.js-hud-speed')
        this.flood = this.find('.js-hud-flood')
        this.drift = this.find('.js-hud-drift')
        this.points = this.find('.js-hud-points')
        this.multiplier = this.find('.js-hud-multiplier')
        this.seat = this.find('.js-hud-seat')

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

    update()
    {
        const { xzSpeed, flood } = this.game.physicalVehicle
        const { driftScore } = this.game.player

        this.set(this.speed, `${Math.round(xzSpeed * KMH)}`)

        this.fill(this.flood, flood.level)
        this.toggle('is-flooding', flood.level > 0)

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
