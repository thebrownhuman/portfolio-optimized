import { abs, cross, dFdx, dFdy, dot, Fn, fract, luminance, max, mix, normalize, positionView, positionWorld, screenCoordinate, screenSize, screenUV, select, sign, sin, smoothstep, step, texture, time, uniform, vec2, vec3 } from 'three/tsl'
import * as THREE from 'three/webgpu'
import { Game } from '../Game.js'
import { MOUNTAIN } from './layout.js'
import { SNOW_LINE } from './underfoot.js'

/** Smooth step between two plain numbers, that may also go down */
export const ramp = (from, to, value) => from < to ? smoothstep(from, to, value) : smoothstep(to, from, value).oneMinus()

/** Repeatable random number for a place */
export const random = Fn(([ position ]) => fract(sin(dot(position, vec2(12.9898, 78.233))).mul(43758.5453)))

/**
 * How much of the upper of two materials shows, from its share and the bumps of both (0 to 1).
 * The one that stands higher wins: pebbles look out of the sand, soil stays in the joints
 */
export const splat = Fn(([ share, lower, upper ]) =>
{
    const below = share.oneMinus().add(lower.mul(0.5))
    const above = share.add(upper.mul(0.5))
    const top = max(below, above).sub(0.16)
    const belowRest = max(below.sub(top), 0)
    const aboveRest = max(above.sub(top), 0)

    return select(share.lessThanEqual(0), 0, aboveRest.div(belowRest.add(aboveRest)))
})

/** Tilts a surface the way its bumps would, from how their height changes on the screen */
export const bumped = Fn(([ normal, height ]) =>
{
    const alongX = dFdx(positionWorld)
    const alongY = dFdy(positionWorld)
    const across1 = cross(alongY, normal)
    const across2 = cross(normal, alongX)
    const size = dot(alongX, across1)
    const slope = dFdx(height).mul(across1).add(dFdy(height).mul(across2)).mul(sign(size))

    return normalize(abs(size).mul(normal).sub(slope))
})

const place = new THREE.Vector3()

/** What the weather and the seasons do to every surface, shared by all shaders */
export class Nature
{
    constructor()
    {
        this.game = Game.getInstance()

        this.cover = uniform(0) // How much of the lowland is white, 0 to 1
        this.snowLine = uniform(SNOW_LINE)
        this.skyLow = uniform(this.game.dayCycles.properties.skyLow.value)
        this.opening = uniform(new THREE.Vector2(0.1, 0.24)) // What is in the way disappears up to here and from here on it doesn't, in heights of the screen
        this.overcast = uniform(0) // How grey the sky is, 0 to 1
        this.carOnScreen = uniform(new THREE.Vector4(0.5, 0.5, 20, 0)) // Place on the screen, distance to the camera, height
        this.skyHigh = uniform(this.game.dayCycles.properties.skyHigh.value)

        this.setNodes()

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 9)
    }

    /** Soft clouds, finer clouds, cells, grain */
    clouds(position)
    {
        return texture(this.game.land.clouds, position)
    }

    /** Turbulence, bent clouds, distance to the next crack, pebbles */
    rock(position)
    {
        return texture(this.game.land.rock, position)
    }

    setNodes()
    {
        /** What stands between the camera and the car opens up around it: 0 or 1 for each pixel. Only the edge is a fine pattern, no dots stay behind in the middle */
        this.openNode = Fn(() =>
        {
            const toCar = screenUV.sub(this.carOnScreen.xy).mul(vec2(screenSize.x.div(screenSize.y), 1)).length()
            const hides = toCar.smoothstep(this.opening.x, this.opening.y).oneMinus()
                .mul(step(positionView.z.negate().add(1.6), this.carOnScreen.z))
                .mul(step(this.carOnScreen.w.add(0.35), positionWorld.y))
            const dither = fract(fract(screenCoordinate.x.mul(0.06711056).add(screenCoordinate.y.mul(0.00583715))).mul(52.9829189))

            return step(hides.mul(1.5).sub(0.25), dither)
        })

        this.greyNode = Fn(([ sky ]) => mix(sky, vec3(0.9, 0.96, 1.06).mul(luminance(sky).mul(0.72)), this.overcast.mul(0.8)))
        this.skyNode = Fn(([ direction ]) => this.greyNode(mix(this.skyLow, this.skyHigh, direction.y.smoothstep(0, 0.6))))

        /** How much snow lies at a place, 0 to 1. It comes and goes in patches, and stays on the mountain */
        this.snowNode = Fn(([ position, height ]) =>
        {
            const patchy = this.clouds(position.mul(0.043)).r.mul(0.74).add(this.clouds(position.mul(0.27).add(0.2)).g.mul(0.26))
            // On top of towers and palms it melts like in the street
            const onMountain = ramp(MOUNTAIN.radius + 14, MOUNTAIN.radius + 4, position.sub(vec2(MOUNTAIN.x, MOUNTAIN.z)).length())
            const always = smoothstep(this.snowLine.sub(1.4), this.snowLine.add(1.6), height.add(patchy.sub(0.5).mul(3))).mul(onMountain)
            const edge = mix(1.02, 0.02, max(this.cover, always))

            return smoothstep(edge, edge.add(0.16), patchy)
        })

        /** Could there be any at that height? */
        this.snows = (height) => this.cover.greaterThan(0).or(height.greaterThan(this.snowLine.sub(3)))

        this.snowColorNode = Fn(([ grain ]) => vec3(0.72, 0.74, 0.78).mul(grain.mul(0.2).add(0.88)))

        /** Colour of a meadow, the same for the blades and for the soil under them */
        this.meadowNode = Fn(([ position ]) =>
        {
            const wide = this.clouds(position.mul(0.011)).r
            const small = this.clouds(position.mul(0.047).add(0.3)).r
            const green = mix(vec3(0.085, 0.17, 0.030), vec3(0.23, 0.31, 0.055), wide.smoothstep(0.25, 0.75))

            return mix(green, vec3(0.42, 0.36, 0.085), small.smoothstep(0.52, 0.85).mul(0.55))
        })

        /** Slope of the rings that raindrops leave on water */
        this.ringsNode = Fn(([ position ]) =>
        {
            const sum = vec2(0).toVar()

            for(let i = 0; i < 2; i++)
            {
                const place = position.mul(1.15 + i * 0.6).add(i * 7.3)
                const cell = place.floor()
                const age = time.mul(1.1 + i * 0.17).add(random(cell.add(i)).mul(5))
                const drop = age.floor()
                const offset = vec2(random(cell.add(drop)), random(cell.yx.add(drop.mul(1.7)))).sub(0.5).mul(0.5)
                const toDrop = place.fract().sub(0.5).sub(offset)
                const far = toDrop.length()
                const fromRing = far.sub(age.fract().mul(0.36))
                const strength = ramp(0.07, 0, abs(fromRing)).mul(age.fract().oneMinus()).mul(age.fract().smoothstep(0, 0.1))

                sum.addAssign(toDrop.div(max(far, 0.01)).mul(sin(fromRing.mul(70))).mul(strength))
            }

            return sum.mul(this.game.atmosphere.rain)
        })

        /** Single crystals that catch the sun, others when you move on */
        this.sparkleNode = Fn(([ position, toEye, scale ]) =>
        {
            const place = position.mul(scale)
            const spark = random(place.floor())
            const turned = fract(spark.mul(57).add(dot(toEye, vec3(9, 5, 7))))

            return step(0.965, spark)
                .mul(turned.smoothstep(0.86, 1))
                .mul(ramp(0.5, 0.15, place.fract().sub(0.5).length()))
        })
    }

    update()
    {
        // Same signal as the snow that piles up on the ground: -1 is none, 0.5 is thick
        const elevation = this.game.world?.snow?.elevation.value ?? - 1
        this.cover.value = Math.max(0, Math.min(1, elevation + 0.6))

        this.overcast.value = this.game.atmosphere.overcast

        // On the road the camera is among the trees, and the car large
        const { weight, hidden } = this.game.view.drive
        this.opening.value.set(0.1 + weight * (0.45 + hidden * 0.9), 0.24 + weight * (0.66 + hidden * 1.1))

        const car = this.game.physicalVehicle?.position
        if(car)
        {
            const { camera } = this.game.view
            place.copy(car).applyMatrix4(camera.matrixWorldInverse)
            const distance = - place.z
            place.applyMatrix4(camera.projectionMatrix)
            this.carOnScreen.value.set(place.x * 0.5 + 0.5, 0.5 - place.y * 0.5, distance, car.y - 0.9)
        }
    }
}

