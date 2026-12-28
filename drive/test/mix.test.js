import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cars } from '../sources/data/cars.js'
import { getLevel, MIX } from '../sources/data/mix.js'
import { EngineSound } from '../sources/Game/Cars/EngineSound.js'

const at = (path) => new URL(`../static/${path}`, import.meta.url)

/** Loudness of a 16 bit recording, in dB */
const getLoudness = (path) =>
{
    const file = readFileSync(at(path))
    const start = file.indexOf('data') + 8
    let sum = 0
    let count = 0
    for(let i = start; i + 1 < file.length; i += 2, count++)
        sum += (file.readInt16LE(i) / 32768) ** 2

    return 10 * Math.log10(sum / count)
}

describe('the mix', () =>
{
    it('only names folders that exist', () =>
    {
        for(const folder of Object.keys(MIX))
            expect(existsSync(at(`sounds/${folder}`)), folder).toBe(true)
    })

    it('takes the folder closest to the file', () =>
    {
        expect(getLevel('sounds/circuit/countdown/one.mp3')).toBe(MIX['circuit/countdown'])
        expect(getLevel('sounds/circuit/finish/one.mp3')).toBe(MIX.circuit)
        expect(getLevel('sounds/somewhere/else.mp3')).toBe(MIX[''])
    })

    it('keeps every car well above its tyres and the water', () =>
    {
        const heard = (path, volume) => getLoudness(path) + 20 * Math.log10(volume * getLevel(path))
        const tyres = heard('sounds/vehicle/tyres/tyre-slide-loop.wav', 0.35)
        const water = heard('sounds/vehicle/water/water-loop.wav', 0.5)

        for(const car of cars)
        {
            const engine = new EngineSound()
            for(let i = 0; i < 120; i++)
                engine.update(1 / 60, { car, speed: 12, throttle: 1, isBurning: false, flood: { level: 0, failed: false } })

            const loudness = heard('sounds/vehicle/engine/engine-loop.wav', engine.volume)
            expect(loudness - tyres, car.id).toBeGreaterThan(10)
            expect(loudness - water, car.id).toBeGreaterThan(6)
        }
    })
})
