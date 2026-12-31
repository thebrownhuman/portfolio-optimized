import { describe, expect, it } from 'vitest'
import { cars, getBody } from '../sources/data/cars.js'
import { BLAST, getBlastDistance } from '../sources/Game/utilities/blast.js'
import { remapClamp } from '../sources/Game/utilities/maths.js'

const [ RADIUS, STRENGTH ] = [ 5, 8 ] // Of a crate, as in Fireballs.js
const getPush = (distance) => remapClamp(distance, 1, RADIUS, 1, 0) * STRENGTH

/** A blast so many metres away from the bodywork of a car that looks along x, on one of its sides */
const getSides = (car, gap) =>
{
    const { size, x = 0 } = getBody(car)
    return [
        { x: x + size[0] + gap, z: 0 },
        { x: x - size[0] - gap, z: 0 },
        { x, z: size[2] + gap },
        { x, z: - size[2] - gap },
    ]
}
const ahead = { x: 1, z: 0 }

describe('blast', () =>
{
    it('is as strong for every car, on every side', () =>
    {
        for(const car of cars)
            for(const side of getSides(car, 0.5))
                expect(getBlastDistance(side, ahead, getBody(car)), car.id).toBeCloseTo(0.5 + BLAST.middle)
    })

    it('brings slow motion to every car up to three metres away, and not from far', () =>
    {
        for(const car of cars)
        {
            for(const side of getSides(car, 3))
                expect(getPush(getBlastDistance(side, ahead, getBody(car))), car.id).toBeGreaterThan(BLAST.slowMotion)
            for(const side of getSides(car, 3.5))
                expect(getPush(getBlastDistance(side, ahead, getBody(car))), car.id).toBeLessThan(BLAST.slowMotion)
        }
    })

    it('pushes the first car about as hard as from its middle', () =>
    {
        const body = getBody(cars[0])
        const nose = { x: 2.1, z: 0 }
        expect(getPush(getBlastDistance(nose, ahead, body))).toBeCloseTo(getPush(2.1), 0)
    })

    it('turns with the car', () =>
    {
        const body = getBody(cars[4])
        const angle = 0.8
        const forward = { x: Math.cos(angle), z: Math.sin(angle) }
        const far = body.size[0] + 1
        expect(getBlastDistance({ x: forward.x * far, z: forward.z * far }, forward, body)).toBeCloseTo(1 + BLAST.middle)
        expect(getBlastDistance({ x: - forward.z * far, z: forward.x * far }, forward, body)).toBeCloseTo(far - body.size[2] + BLAST.middle)
    })

    it('takes a car that stands on its tail', () =>
    {
        expect(getBlastDistance({ x: 1, z: 1 }, { x: 0, z: 0 }, getBody(cars[0]))).toBe(BLAST.middle)
    })
})
