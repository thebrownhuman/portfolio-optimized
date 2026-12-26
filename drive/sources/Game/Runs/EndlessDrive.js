export const ENDLESS = {
    seconds: 18,  // To begin with
    most: 30,     // No more than that in the tank of time
    gate: 48,     // Metres from one gate to the next
    pace: 10,     // Metres in a second that are fast enough at first
    harder: 260,  // Every so many metres, the pace goes up by one
    stop: 5,      // Seconds for a place of the résumé
}

/** Drive until the time is over. Every gate and every place gives some of it back, always a bit less */
export class EndlessDrive
{
    constructor(settings = ENDLESS)
    {
        this.settings = settings
        this.start()
        this.isRunning = false
    }

    start()
    {
        this.isRunning = true
        this.left = this.settings.seconds
        this.metres = 0
        this.stops = 0
    }

    stop()
    {
        this.isRunning = false
    }

    get pace()
    {
        return this.settings.pace + this.metres / this.settings.harder
    }

    add(seconds)
    {
        this.left = Math.min(this.settings.most, this.left + seconds)
        return seconds
    }

    /** Through a gate, `metres` after the one before. Returns the seconds it was worth */
    passGate(metres)
    {
        const seconds = metres / this.pace
        this.metres += metres
        return this.add(seconds)
    }

    reachStop()
    {
        this.stops++
        return this.add(this.settings.stop)
    }

    /** Is it over? */
    update(delta)
    {
        if(!this.isRunning)
            return false

        this.left = Math.max(0, this.left - delta)
        this.isRunning = this.left > 0
        return !this.isRunning
    }
}
