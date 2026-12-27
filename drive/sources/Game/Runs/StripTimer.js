/** What the clock at the test strip measures: seconds of real time, positions in metres, speeds in km/h */
export const STRIP_TIMER = {
    still: 1.5,    // Slower than that is standing
    patience: 20,  // Longer than that isn't a run any more
    beside: 3,     // Metres next to the road where it still counts
    round: 100,    // km/h
}

/**
 * Stand still in the box and it is ready, drive off and the clock runs, up to the finish.
 * Knows nothing about the world, `update()` says when something has changed.
 */
export class StripTimer
{
    static WAITING = 'waiting'
    static READY = 'ready'
    static RUNNING = 'running'

    constructor({ start, finish, box, z, half }, settings = STRIP_TIMER)
    {
        this.lane = { start, finish, box, z, half }
        this.settings = settings
        this.last = null
        this.reset()
    }

    reset()
    {
        this.state = StripTimer.WAITING
        this.time = 0
        this.hundred = null
        this.speed = 0
    }

    isInBox(x, z)
    {
        const { start, box, z: middle, half } = this.lane
        return x > start - box && x < start && Math.abs(z - middle) < half * 0.6
    }

    /** @returns {'ready' | 'go' | 'finish' | 'cancel' | null} */
    update({ x, z, speed }, delta)
    {
        const last = this.last ?? { x, speed }
        this.last = { x, speed }

        // It only rocked on its springs or changed its mind when it stands in the box again
        const isStanding = speed <= this.settings.still && this.isInBox(x, z)

        if(isStanding && this.state !== StripTimer.READY)
        {
            this.reset()
            this.state = StripTimer.READY
            return 'ready'
        }

        if(this.state === StripTimer.RUNNING)
            return this.run({ x, z, speed }, last, delta)

        if(isStanding || this.state === StripTimer.WAITING)
            return null

        // Pushed out of the box
        if(!this.isInBox(x, z))
        {
            this.reset()
            return 'cancel'
        }

        this.state = StripTimer.RUNNING
        return 'go'
    }

    run({ x, z, speed }, last, delta)
    {
        const { start, finish, box, z: middle, half } = this.lane
        const { patience, beside, round } = this.settings

        // Between two frames it can be metres: the moment in between counts
        const between = (from, to, value) => this.time + delta * (to > from ? Math.min(Math.max((value - from) / (to - from), 0), 1) : 1)

        if(this.hundred === null && speed >= round)
            this.hundred = between(last.speed, speed, round)

        if(x >= finish)
        {
            this.time = between(last.x, x, finish)
            this.speed = speed
            this.state = StripTimer.WAITING
            return 'finish'
        }

        this.time += delta

        if(this.time > patience || x < start - box - 1 || Math.abs(z - middle) > half + beside)
        {
            this.reset()
            return 'cancel'
        }

        return null
    }
}
