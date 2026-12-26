import { clamp } from '../utilities/maths.js'

// Rates are parts of a full tank per second of game time (see Ticker.scale)
export const NITRO = {
    burn: 0.13,     // Empties a full tank in about four real seconds
    trickle: 0.012, // Fills by itself, slowly
    drift: 0.17,    // Fills with a full slide
    air: 0.09,      // Fills while flying
    start: 0.08,    // Not worth lighting below that
}

/**
 * Fuel of the nitro, without any effect
 */
export class NitroTank
{
    constructor(capacity = 1, settings = NITRO)
    {
        this.capacity = capacity
        this.settings = settings
        this.fuel = 1
        this.burning = false
        this.released = true
    }

    /**
     * @param {number} delta Game time since the last update
     * @param {{ wanted: boolean, drift: number, inAir: boolean }} inputs Drift goes from 0 to 1
     * @returns {boolean} Is burning
     */
    update(delta, { wanted, drift, inAir })
    {
        const { burn, trickle, drift: driftFill, air, start } = this.settings

        if(!wanted)
        {
            this.burning = false
            this.released = true
        }
        else if(!this.burning && this.released && this.fuel >= start)
        {
            this.burning = true
            this.released = false
        }

        if(this.burning)
        {
            this.fuel -= burn / this.capacity * delta

            if(this.fuel <= 0)
                this.burning = false
        }
        else
            this.fuel += (trickle + driftFill * clamp(drift, 0, 1) + (inAir ? air : 0)) * delta

        this.fuel = clamp(this.fuel, 0, 1)

        return this.burning
    }
}
