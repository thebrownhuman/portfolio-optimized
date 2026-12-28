import { clamp, lerp } from '../utilities/maths.js'

const damp = (from, to, speed, delta) => lerp(from, to, 1 - Math.exp(- speed * delta))

/**
 * What the engine sounds like: its revs climb with the speed of the car, drop with each gear and rise again.
 * The recording is the same for every car, played between the two rates of `car.sound`
 */
export class EngineSound
{
    /** Where each gear ends, as a share of the top speed */
    static GEARS = [ 0.14, 0.3, 0.55, 1 ]

    constructor()
    {
        this.gear = 0
        this.revs = 0
        this.volume = 0
        this.rate = 1
        this.nitro = 0
        this.time = 0
    }

    shift(share)
    {
        const { GEARS } = EngineSound

        while(this.gear < GEARS.length - 1 && share > GEARS[this.gear])
            this.gear++

        // Goes down later than it went up, or it would hesitate between the two
        while(this.gear > 0 && share < GEARS[this.gear - 1] * 0.8)
            this.gear--
    }

    update(delta, { car, speed, throttle, isBurning, flood })
    {
        this.time += delta

        const share = clamp(Math.abs(speed) / car.engine.topSpeedBoost, 0, 1)
        const load = Math.min(1, Math.abs(throttle))
        this.shift(share)

        const turning = share / EngineSound.GEARS[this.gear]
        const revs = clamp(Math.max(load * 0.4, turning * (0.7 + load * 0.3)), 0, 1)
        this.revs = damp(this.revs, revs, revs > this.revs ? 7 : 11, delta)

        const { low, high, volume: loudness } = car.sound
        const alive = flood.failed ? 0 : 1 - flood.level * (0.3 + 0.3 * Math.sin(this.time * 34)) // Coughs
        const volume = Math.min(0.75, (0.18 + load * 0.2 + this.revs * 0.24 + (isBurning ? 0.06 : 0)) * loudness) * alive
        this.volume = damp(this.volume, volume, volume > this.volume ? 10 : 4, delta)
        this.nitro = damp(this.nitro, isBurning ? 0.15 : 0, 4, delta)

        this.rate = flood.failed ? low : lerp(low, high, this.revs) * (1 + this.nitro)

        return this
    }
}
