/**
 * From the best picture to the fastest one. `level` is what the rest of the game knows as quality,
 * `scale` the part of the pixels of the screen that is drawn, along each side.
 */
export const STEPS = [
    { level: 0, scale: 1 },
    { level: 0, scale: 0.85 },
    { level: 0, scale: 0.72 },
    { level: 1, scale: 0.72 },
    { level: 1, scale: 0.6 },
    { level: 1, scale: 0.5 },
]

/** Below that many pixels for each one of the page, text on signs falls apart */
const MIN_PIXEL_RATIO = 0.6

const WINDOW = 1000      // Milliseconds that are looked at together
const PAUSE = 250        // Longer than that, the page was hidden or busy with something else
const GRAPHICS = { slow: 15.5, fast: 8 } // Milliseconds the graphics card works on one frame
const SHARE = 0.4        // Part of the time between two frames in which the card has to work to be what they wait for
const INTERVAL_SLOW = 19 // Milliseconds between two frames, when the card doesn't tell
const PATIENCE = { slow: 2, fast: 6, again: 30 } // Windows in a row before anything changes
const ENOUGH = 4         // Answers of the card in one window

const median = (values) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)]

export function getPixelRatio(pixelRatio, scale)
{
    return Math.min(pixelRatio, Math.max(MIN_PIXEL_RATIO, pixelRatio * scale))
}

/** The step to begin with, from what was found out the last time */
export function parseStep(saved, fallback)
{
    const step = saved === null ? NaN : Number(saved)
    return Number.isInteger(step) && step >= 0 && step < STEPS.length ? step : fallback
}

/**
 * Watches how long the frames take and finds the best picture that stays smooth.
 */
export class Pacer
{
    constructor(step = 0)
    {
        this.step = step
        this.best = 0 // Going back up past the step that was too slow takes a lot longer
        this.clear()
    }

    clear()
    {
        this.slow = 0
        this.fast = 0
        this.start()
    }

    start()
    {
        this.time = 0
        this.intervals = []
        this.works = []
    }

    /**
     * One more frame: milliseconds since the last one and, when known, milliseconds of work for the
     * graphics card. Returns true when the step has changed.
     */
    add(interval, work = null)
    {
        if(interval > PAUSE)
        {
            this.start()
            return false
        }

        this.time += interval
        this.intervals.push(interval)
        if(work !== null)
            this.works.push(work)

        if(this.time < WINDOW)
            return false

        const change = this.judge()
        this.start()

        const step = Math.min(Math.max(this.step + change, 0), STEPS.length - 1)
        if(step === this.step)
            return false

        if(step > this.step)
            this.best = this.step + 1

        this.step = step
        this.clear()
        return true
    }

    /** How many steps to go down (positive) or up */
    judge()
    {
        const isMeasured = this.works.length >= ENOUGH
        const work = isMeasured ? median(this.works) : null
        const interval = median(this.intervals)

        // A slow processor isn't helped by fewer pixels, so the time between frames only counts without the other.
        // Nor is a card that slows itself down to save power, as it does when the processor gives it little to do
        const isSlow = isMeasured ? work > Math.max(GRAPHICS.slow, interval * SHARE) : interval > INTERVAL_SLOW
        const isFast = isMeasured && work < GRAPHICS.fast

        this.slow = isSlow ? this.slow + 1 : 0
        this.fast = isFast ? this.fast + 1 : 0

        if(this.slow >= PATIENCE.slow)
            return work > GRAPHICS.slow * 2 ? 3 : work > GRAPHICS.slow * 1.5 ? 2 : 1

        if(this.fast >= (this.step > this.best ? PATIENCE.fast : PATIENCE.again))
            return - 1

        return 0
    }
}
