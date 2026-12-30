import { clamp } from '../utilities/maths.js'

// Per second of game time (see Ticker.scale). The power cells of the car go down as fast
export const CHARGE_RATE = 1.2

/**
 * The boost button pumps the power cells down one after the other. Once all of them are in, the nitro lights
 * up and burns for as long as the button and the throttle are held
 */
export class Nitro
{
    constructor()
    {
        this.charge = 0 // From 0 to 1
        this.burning = false
    }

    /**
     * @param {number} delta Game time since the last update
     * @param {{ boosting: number, accelerating: number, failed: boolean }} inputs `failed` is an engine full of water
     * @returns {boolean} Is burning
     */
    update(delta, { boosting, accelerating, failed })
    {
        this.charge = clamp(this.charge + (boosting ? 1 : - 1) * CHARGE_RATE * delta, 0, 1)
        this.burning = Boolean(boosting) && accelerating > 0 && !failed && (this.burning || this.charge === 1)

        return this.burning
    }
}
