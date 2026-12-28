import { describe, expect, it } from 'vitest'
import { cars } from '../sources/data/cars.js'
import { EngineSound } from '../sources/Game/Cars/EngineSound.js'

const car = cars[0]
const top = car.engine.topSpeedBoost
const settle = (engine, state, seconds = 2) =>
{
    let result = null
    for(let i = 0; i < seconds * 60; i++)
        result = engine.update(1 / 60, { car, speed: 0, throttle: 0, isBurning: false, flood: { level: 0, failed: false }, ...state })
    return { ...result }
}

describe('the engine', () =>
{
    it('can be heard while the car stands', () =>
    {
        const { volume, rate } = settle(new EngineSound(), {})
        expect(volume).toBeGreaterThan(0.12)
        expect(rate).toBeCloseTo(car.sound.low, 1)
    })

    it('goes up with the speed, also without the throttle', () =>
    {
        const slow = settle(new EngineSound(), { speed: top * 0.02 })
        const fast = settle(new EngineSound(), { speed: top * 0.12 })
        expect(fast.rate).toBeGreaterThan(slow.rate + 0.1)
        expect(fast.volume).toBeGreaterThan(slow.volume)
    })

    it('gets louder under load', () =>
    {
        const coasting = settle(new EngineSound(), { speed: top * 0.3 })
        const pulling = settle(new EngineSound(), { speed: top * 0.3, throttle: 1 })
        expect(pulling.volume).toBeGreaterThan(coasting.volume + 0.1)
    })

    it('drops at each change of gear and climbs again', () =>
    {
        const engine = new EngineSound()
        const rates = []
        for(let i = 0; i < 600; i++)
            rates.push(settle(engine, { speed: top * i / 600, throttle: 1 }, 1 / 60).rate)

        const isFalling = rates.map((rate, i) => i > 0 && rate < rates[i - 1])
        const drops = isFalling.filter((falls, i) => falls && !isFalling[i - 1])
        expect(drops.length).toBe(EngineSound.GEARS.length - 1)
    })

    it('does not go back and forth between two gears', () =>
    {
        const engine = new EngineSound()
        const gears = new Set()
        settle(engine, { speed: top * (EngineSound.GEARS[0] + 0.01), throttle: 1 })
        for(let i = 0; i < 200; i++)
        {
            settle(engine, { speed: top * (EngineSound.GEARS[0] + Math.sin(i) * 0.01), throttle: 1 }, 1 / 60)
            gears.add(engine.gear)
        }
        expect(gears.size).toBe(1)
    })

    it('sings higher while the nitro burns', () =>
    {
        const without = settle(new EngineSound(), { speed: top * 0.5, throttle: 1 })
        const burning = settle(new EngineSound(), { speed: top * 0.5, throttle: 1, isBurning: true })
        expect(burning.rate).toBeGreaterThan(without.rate + 0.03)
    })

    it('stays within what the car can sing, backwards too', () =>
    {
        for(const speed of [ - 6, 0, top, top * 2 ])
        {
            const { volume, rate } = settle(new EngineSound(), { speed, throttle: Math.sign(speed), isBurning: true })
            expect(rate).toBeLessThanOrEqual(car.sound.high * 1.15 + 1e-6)
            expect(rate).toBeGreaterThanOrEqual(car.sound.low - 1e-6)
            expect(volume).toBeLessThanOrEqual(0.75)
        }
    })

    it('is silent once it is full of water', () =>
    {
        const { volume } = settle(new EngineSound(), { flood: { level: 1, failed: true } }, 4)
        expect(volume).toBeLessThan(0.01)
    })
})
