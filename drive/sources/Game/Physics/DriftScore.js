export const DRIFT_SCORE = {
    minStrength: 0.5, // Of the slide
    minSlip: 0.09,    // Radians
    maxSlip: 0.55,    // Wider than that is a spin
    rate: 22,         // Points for a second at speed 1 and an angle of one radian
    patience: 0.9,    // Game time without a slide before the points are counted
    minimum: 60,      // Less than that isn't worth showing
    chain: 5,         // Every so many units of game time in one slide, the multiplier goes up
    maxMultiplier: 5,
}

/**
 * Points for sliding: faster, wider and longer is better. Slides that follow each other are one
 */
export class DriftScore
{
    constructor(settings = DRIFT_SCORE)
    {
        this.settings = settings
        this.best = 0
        this.reset()
    }

    reset()
    {
        this.points = 0
        this.duration = 0
        this.idle = 0
    }

    get multiplier()
    {
        return Math.min(this.settings.maxMultiplier, 1 + Math.floor(this.duration / this.settings.chain))
    }

    /**
     * @param {number} delta Game time since the last update
     * @param {{ strength: number, slipAngle: number, speed: number }} slide
     * @returns {number} Points of the slide that has just ended, or 0
     */
    update(delta, { strength, slipAngle, speed })
    {
        const { minStrength, minSlip, maxSlip, rate, patience, minimum } = this.settings
        const angle = Math.abs(slipAngle)

        if(strength > minStrength && angle > minSlip)
        {
            this.duration += delta
            this.idle = 0
            this.points += speed * Math.min(angle, maxSlip) * rate * this.multiplier * delta
            return 0
        }

        if(this.points === 0)
            return 0

        this.idle += delta
        if(this.idle < patience)
            return 0

        const points = Math.round(this.points)
        this.reset()

        if(points < minimum)
            return 0

        this.best = Math.max(this.best, points)
        return points
    }
}
