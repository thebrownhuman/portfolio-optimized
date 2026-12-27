import * as THREE from 'three/webgpu'
import { Game } from './Game.js'
import { HEIGHT_CELLS, MAP_RESOLUTION } from './Land/build.js'
import { HALF, SIZE } from './Land/layout.js'
import { Fn, mix, normalize, texture, uniform, vec2, vec3, vec4 } from 'three/tsl'

export class Terrain
{
    constructor()
    {
        this.game = Game.getInstance()

        this.size = SIZE

        if(this.game.debug.active)
        {
            this.debugPanel = this.game.debug.panel.addFolder({
                title: '🏔️ Terrain Data',
                expanded: false,
            })
        }

        this.setGradient()
        this.setNodes()

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 10)
    }

    /** Colours of the places that have no light of the world, like the achievements board */
    setGradient()
    {
        this.colors = [
            { stop: 0.1, value: '#ffa94e' },
            { stop: 0.3, value: '#5bc2b9' },
            { stop: 0.9, value: '#13375f' },
        ]
    }

    setNodes()
    {
        const { land, nature, tracks } = this.game

        this.tracksDelta = uniform(vec2(0))

        const mapUv = (position) => position.add(HALF + SIZE / MAP_RESOLUTION * 0.5).div(SIZE)

        /** Height, slope along x, slope along z, how deep in a hollow */
        this.reliefNode = (position) => texture(land.relief, position.add(HALF + 0.5).div(HEIGHT_CELLS + 1)).level(0)

        this.heightNode = (position) => this.reliefNode(position).r

        this.normalNode = Fn(([ position ]) =>
        {
            const relief = this.reliefNode(position)
            return normalize(vec3(relief.g, 1, relief.b))
        })

        /** Paved, grass, water depth, old town */
        this.surfaceNode = (position) => texture(land.surface, mapUv(position)).level(0)

        /** Meters to the middle of the road, meters to its edge (positive on the road), dashes, kind */
        this.waysNode = (position) => texture(land.ways, mapUv(position)).level(0)

        /** Where wheels have been: 0 to 1 */
        this.tracksNode = (position) => texture(
            tracks.renderTarget.texture,
            position.add(tracks.halfSize).sub(this.tracksDelta).div(tracks.size)
        ).level(0)
        this.wheelsNode = (position) => this.tracksNode(position).r

        /** Paved, grass that still stands, water depth */
        this.terrainNode = Fn(([ position ]) =>
        {
            const data = this.surfaceNode(position)
            return vec4(data.r, data.g.mul(this.wheelsNode(position).oneMinus()), data.b, data.a)
        })

        /** Simple colour of the ground, for the light it throws back */
        this.colorNode = Fn(([ terrainData ]) =>
        {
            const sand = mix(vec3(0.70, 0.47, 0.27), vec3(0.42, 0.34, 0.27), terrainData.r)
            const land = mix(sand, vec3(0.17, 0.25, 0.05), terrainData.g)
            const wet = mix(vec3(0.12, 0.42, 0.40), vec3(0.02, 0.10, 0.16), terrainData.b.smoothstep(0.3, 1))
            const ground = mix(land, wet, terrainData.b.smoothstep(0.18, 0.26))

            return mix(ground, vec3(0.72, 0.74, 0.78), nature.cover.mul(0.8))
        })
    }
    
    update()
    {
        // Tracks delta
        this.tracksDelta.value.set(
            this.game.tracks.focusPoint.x,
            this.game.tracks.focusPoint.y
        )
    }
}