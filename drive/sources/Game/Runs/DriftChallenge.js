export const DRIFT_CHALLENGE = {
    seconds: 30,
    away: 3, // Seconds outside before it is over
    medals: [ [ 'Gold', 8000 ], [ 'Silver', 5000 ], [ 'Bronze', 2000 ] ],
}

/** As many points as possible in a short time, only at the drift park */
export class DriftChallenge
{
    constructor(settings = DRIFT_CHALLENGE)
    {
        this.settings = settings
        this.isRunning = false
        this.start()
        this.isRunning = false
    }

    start()
    {
        this.isRunning = true
        this.left = this.settings.seconds
        this.counted = 0
        this.sliding = 0
        this.outside = 0
    }

    stop()
    {
        this.isRunning = false
    }

    /** With the slide that still goes on */
    get score()
    {
        return Math.round(this.counted + this.sliding)
    }

    get medal()
    {
        return this.settings.medals.find(([ , points ]) => this.score >= points)?.[0] ?? null
    }

    /** A slide has ended */
    count(points)
    {
        if(!this.isRunning)
            return

        this.counted += points
        this.sliding = 0
    }

    /**
     * @param {{ sliding: number, isInside: boolean }} state Points of the current slide
     * @returns {boolean} Is it over?
     */
    update({ sliding, isInside }, delta)
    {
        if(!this.isRunning)
            return false

        this.sliding = isInside ? sliding : 0
        this.outside = isInside ? 0 : this.outside + delta
        this.left = Math.max(0, this.left - delta)

        if(this.left > 0 && this.outside < this.settings.away)
            return false

        this.isRunning = false
        return true
    }
}
