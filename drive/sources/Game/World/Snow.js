import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, cos, Fn, fract, max, mix, positionGeometry, sin, smoothstep, step, uniform, varying, vec2, vec3, vec4 } from 'three/tsl'
import { Game } from '../Game.js'
import { clamp, remapClamp } from '../utilities/maths.js'

const COUNT = 3600
const BOX = [ 60, 26, 52 ] // Meters around the car

/**
 * Snowfall: round flakes that sink and swing one by one, and how much of the land is white.
 * How snow looks on the ground and on things is in Land/Nature.js, every material uses it.
 */
export class Snow
{
    constructor()
    {
        this.game = Game.getInstance()

        this.achievementAchieved = this.game.achievements.groups.get('weatherSnow')?.items[0].achieved
        this.elevation = uniform(-1) // -1 is none, 0.5 is thick
        this.falling = uniform(0) // 0 to 1
        this.focus = uniform(new THREE.Vector3())
        this.right = uniform(new THREE.Vector3())
        this.up = uniform(new THREE.Vector3())
        this.time = uniform(0)

        if(this.game.debug.active)
        {
            this.debugPanel = this.game.debug.panel.addFolder({
                title: '⛇ Snow',
                expanded: false,
            })
        }

        this.elevationBinding = this.game.debug.addManualBinding(
            this.debugPanel,
            this.elevation,
            'value',
            { label: 'elevation', min: -1, max: 1, step: 0.001 },
            () => this.getElevation()
        )

        this.setFlakes()

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 10)
    }

    getElevation()
    {
        const { rain, temperature } = this.game.weather
        const pileUp = remapClamp(rain.value, 0.05, 0.3, 0, 1) * remapClamp(temperature.value, 0, -5, 0, 1)
        const melt = remapClamp(temperature.value, 0, 10, 0, -1)

        return remapClamp(pileUp + melt, -1, 1, -1, 0.5)
    }

    setFlakes()
    {
        const seeds = Float32Array.from({ length: COUNT * 4 }, () => Math.random())

        const geometry = new THREE.InstancedBufferGeometry()
        geometry.instanceCount = COUNT
        geometry.setAttribute('position', new THREE.Float32BufferAttribute([ -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0 ], 3))
        geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4))
        geometry.setIndex([ 0, 1, 2, 0, 2, 3 ])

        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
        const seed = attribute('seed', 'vec4')
        const soft = varying(vec2()) // Out of focus, distance to the ground
        const card = varying(positionGeometry.xy)

        material.positionNode = Fn(() =>
        {
            const box = vec3(...BOX)
            const sink = this.time.mul(seed.w.mul(1.5).add(1.7))
            const above = box.y.mul(fract(seed.y.add(sink.div(box.y))).oneMinus())

            // The wind carries them along, and each one swings from side to side on its own
            const swing = this.time.mul(seed.z.add(0.8)).add(seed.x.mul(40))
            const cell = seed.xz.mul(box.xz)
                .add(this.time.mul(vec2(1.7, 0.7)))
                .add(vec2(sin(swing), cos(swing.mul(0.8))).mul(seed.w.mul(0.5).add(0.25)))
            const spot = cell.add(box.xz.mul(this.focus.xz.sub(cell).div(box.xz).add(0.5).floor()))
            const center = vec3(spot.x, this.focus.y.sub(4).add(above), spot.y)

            // Flakes right in front of the camera are out of focus
            const blur = smoothstep(2, 9, cameraPosition.distance(center)).oneMinus()
            const shown = step(fract(seed.x.mul(17.3).add(seed.z.mul(5.1))), this.falling)
            const size = seed.w.mul(seed.w).mul(0.06).add(0.035).mul(shown).mul(blur.mul(1.5).add(1))
            soft.assign(vec2(blur, above))

            return center.add(this.right.mul(positionGeometry.x).add(this.up.mul(positionGeometry.y)).mul(size))
        })()

        material.outputNode = Fn(() =>
        {
            const { lighting, nature } = this.game
            const alpha = smoothstep(mix(0.45, 0, soft.x), 1, card.length()).oneMinus().mul(mix(0.95, 0.28, soft.x))
            alpha.lessThan(0.01).discard()

            const light = nature.skyLow.mul(0.42)
                .add(lighting.ambientColor.mul(lighting.ambientIntensity))
                .add(lighting.colorUniform.mul(lighting.intensityUniform).mul(0.3))

            return vec4(max(light, 0.05), alpha)
        })()

        this.mesh = new THREE.Mesh(geometry, material)
        this.mesh.frustumCulled = false
        this.mesh.renderOrder = 5
        this.game.scene.add(this.mesh)
    }

    update()
    {
        this.elevationBinding.update()

        const { focusPoint, camera } = this.game.view

        // The higher you climb, the more it snows, whatever the weather is down at the sea
        const storm = Math.pow(clamp(this.game.weather.snow.value, 0, 1), 0.5)
        const altitude = remapClamp(focusPoint.smoothedPosition.y, 3, 8, 0, 0.55)
        this.falling.value = Math.max(storm, altitude)
        this.mesh.visible = this.falling.value > 0.01

        if(this.mesh.visible)
        {
            this.time.value += this.game.ticker.deltaScaled
            this.focus.value.copy(focusPoint.smoothedPosition)
            this.right.value.setFromMatrixColumn(camera.matrixWorld, 0)
            this.up.value.setFromMatrixColumn(camera.matrixWorld, 1)
        }

        if(!this.achievementAchieved && this.game.reveal.step === 2 && this.elevation.value > 0)
        {
            this.achievementAchieved = true
            this.game.achievements.setProgress('weatherSnow', 1)
        }
    }
}
