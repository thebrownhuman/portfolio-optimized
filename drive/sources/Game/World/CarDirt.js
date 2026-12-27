import { color, Fn, If, mix, positionLocal, texture, uniform, vec2 } from 'three/tsl'
import { Game } from '../Game.js'
import { getMud } from '../utilities/climate.js'
import { getWheelY } from '../../data/cars.js'

/**
 * Mud on the paint: thrown up from below while driving, much more of it on wet ground,
 * washed off by rain and at once by driving through water.
 */
export class CarDirt
{
    constructor()
    {
        this.game = Game.getInstance()

        // The cars of the garage share the paint, but are clean
        this.amount = 0
        this.mud = uniform(0).onObjectUpdate(({ object }) => object.userData.isClean ? 0 : this.amount)

        this.light = uniform(color('#a9713f'))
        this.dark = uniform(color('#6b3f2a'))

        // Heights on the bodywork between which the mud thins out
        this.top = uniform(1.1)
        this.bottom = uniform(-0.2)

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 9)
    }

    wash()
    {
        this.amount = 0
    }

    /** From the ground to a bit above the shoulders of the car */
    setHeights({ wheels })
    {
        this.bottom.value = getWheelY(wheels) + wheels.radius * 1.4
        this.top.value = this.bottom.value + 1.3
    }

    /** Puts the mud on top of a paint */
    getNode(paintNode)
    {
        return Fn(() =>
        {
            const finalColor = paintNode.toVar()

            If(this.mud.greaterThan(0.02), () =>
            {
                const position = positionLocal.zy.add(positionLocal.x.mul(vec2(0.31, 0.17)))
                const coarse = texture(this.game.noises.perlin, position.mul(0.23)).r
                const fine = texture(this.game.noises.perlin, position.mul(0.9)).r

                const cover = this.mud.mul(positionLocal.y.remapClamp(this.bottom, this.top, 1.1, 0.1))
                const mask = coarse.mul(0.6).add(fine.mul(0.4)).smoothstep(cover.oneMinus(), cover.oneMinus().add(0.05))

                finalColor.assign(mix(finalColor, mix(this.dark, this.light, fine), mask))
            })

            return finalColor
        })()
    }

    /** Mud takes the shine off a paint */
    getRoughness(clean)
    {
        return mix(clean, 0.8, this.mud.mul(1.6).min(1))
    }

    update()
    {
        const { physicalVehicle, atmosphere, ticker, water } = this.game

        this.amount = getMud(
            this.amount,
            {
                distance: physicalVehicle.wheels.inContactCount > 0 ? physicalVehicle.xzSpeed * ticker.deltaScaled : 0,
                wetness: atmosphere.wetness.value,
                rain: atmosphere.rain.value,
                inWater: physicalVehicle.position.y < water.surfaceElevation + 0.6
            },
            ticker.deltaScaled
        )
    }
}
