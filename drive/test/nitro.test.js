import { describe, expect, it } from 'vitest'
import { NITRO, NitroTank } from '../sources/Game/Physics/nitro.js'

const idle = { wanted: false, drift: 0, inAir: false }

describe('NitroTank', () =>
{
    it('burns while wanted and stops empty', () =>
    {
        const tank = new NitroTank()
        let burned = 0

        for(let i = 0; i < 2000; i++)
            burned += tank.update(1 / 30, { ...idle, wanted: true }) ? 1 / 30 : 0

        expect(burned).toBeGreaterThan(1 / NITRO.burn - 0.2)
        expect(burned).toBeLessThan(1 / NITRO.burn + 2)
        expect(tank.fuel).toBeGreaterThanOrEqual(0)
        expect(tank.burning).toBe(false)
    })

    it('needs a new press once empty', () =>
    {
        const tank = new NitroTank()
        while(tank.update(1 / 30, { ...idle, wanted: true })) { /* until empty */ }

        for(let i = 0; i < 3000; i++)
            expect(tank.update(1 / 30, { ...idle, wanted: true })).toBe(false)

        tank.update(1 / 30, idle)
        expect(tank.update(1 / 30, { ...idle, wanted: true })).toBe(true)
    })

    it('fills by itself, faster in a drift and in the air, never above the top', () =>
    {
        const fill = (inputs) =>
        {
            const tank = new NitroTank()
            tank.fuel = 0
            for(let i = 0; i < 60; i++)
                tank.update(1 / 30, { ...idle, ...inputs })
            return tank.fuel
        }

        expect(fill({})).toBeGreaterThan(0)
        expect(fill({ drift: 1 })).toBeGreaterThan(fill({}) * 5)
        expect(fill({ inAir: true })).toBeGreaterThan(fill({}) * 3)

        const tank = new NitroTank()
        for(let i = 0; i < 60; i++)
            tank.update(1, { ...idle, drift: 1 })
        expect(tank.fuel).toBe(1)
    })

    it('lasts longer in a car with a bigger tank', () =>
    {
        const last = (capacity) =>
        {
            const tank = new NitroTank(capacity)
            let time = 0
            while(tank.update(1 / 30, { ...idle, wanted: true })) time += 1 / 30
            return time
        }

        expect(last(2)).toBeGreaterThan(last(1) * 1.9)
    })
})
