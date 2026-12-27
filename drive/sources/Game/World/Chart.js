import * as THREE from 'three/webgpu'
import { attribute, color, float, Fn, fwidth, mix, positionWorld, smoothstep, uniform, vec4 } from 'three/tsl'
import { Game } from '../Game.js'
import { buildChart, INKS } from '../Land/chart.js'

/** The map drawn in gold on night blue: what lies there until the real world covers it from the car outwards */
export class Chart
{
    constructor()
    {
        this.game = Game.getInstance()

        this.drawn = uniform(0)
        this.group = new THREE.Group()
        this.game.scene.add(this.group)

        const chart = buildChart()
        this.setPlate()
        this.setLand(chart)
        this.setLines(chart)
    }

    /** Leaves out what the real world covers already, `glow` is the light its edge throws on the paper */
    cover()
    {
        const { reveal } = this.game
        const far = positionWorld.xz.sub(reveal.position2Uniform).length().sub(reveal.distance)
        far.lessThan(0).discard()

        return far.div(- 7).exp().mul(reveal.distance.smoothstep(0, 10))
    }

    /** Night blue with the star and cross pattern of Moroccan tiles */
    setPlate()
    {
        const material = new THREE.MeshBasicNodeMaterial({ depthWrite: false })
        material.outputNode = Fn(() =>
        {
            const glow = this.cover()

            const tile = positionWorld.xz.div(17).fract().sub(0.5).abs()
            const square = tile.x.max(tile.y)
            const diamond = tile.x.add(tile.y).mul(Math.SQRT1_2)
            const star = square.min(diamond).sub(Math.SQRT1_2 * 0.5).abs()
            const line = smoothstep(0, fwidth(star).mul(1.5).add(0.006), star).oneMinus()

            const middle = positionWorld.xz.length()
            const light = middle.smoothstep(60, 330).oneMinus()
            const paper = mix(color('#05060d'), color('#14152b'), light)

            return vec4(paper.add(color('#d89a55').mul(line).mul(light).mul(0.055)).add(this.game.reveal.color.mul(glow).mul(0.35)), 1)
        })()

        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000).rotateX(- Math.PI * 0.5), material)
        mesh.position.y = - 0.6
        mesh.renderOrder = - 3
        this.group.add(mesh)
    }

    /** The land a little lighter than the sea */
    setLand({ mainland, palm })
    {
        const outline = (points) => new THREE.Shape(points.map(([ x, z ]) => new THREE.Vector2(x, - z)))

        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })
        material.outputNode = Fn(() =>
        {
            this.cover()

            return vec4(color('#6b4a3a'), this.drawn.smoothstep(0.35, 0.95).mul(0.22))
        })()

        const mesh = new THREE.Mesh(new THREE.ShapeGeometry([ mainland, ...palm ].map(outline)).rotateX(- Math.PI * 0.5), material)
        mesh.position.y = - 0.4
        mesh.renderOrder = - 2
        this.group.add(mesh)
    }

    setLines({ position, stroke, index })
    {
        const flat = new Float32Array(position.length / 2 * 3)
        for(let i = 0; i < position.length / 2; i++)
        {
            flat[i * 3] = position[i * 2]
            flat[i * 3 + 2] = position[i * 2 + 1]
        }

        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', new THREE.BufferAttribute(flat, 3))
        geometry.setAttribute('stroke', new THREE.BufferAttribute(stroke, 3))
        geometry.setIndex(new THREE.BufferAttribute(index, 1))

        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
        material.outputNode = Fn(() =>
        {
            const glow = this.cover()

            const [ when, side, kind ] = [ attribute('stroke').x, attribute('stroke').y, attribute('stroke').z ]
            const ago = this.drawn.mul(1.02).sub(when)
            ago.lessThan(0).discard()

            const is = (name) => kind.sub(INKS[name]).abs().lessThan(0.5).select(float(1), float(0))
            const ink = color('#ffb454').mul(is('road')).mul(1.15)
                .add(color('#ffe6c0').mul(is('coast')).mul(0.95))
                .add(color('#58c4ff').mul(is('water')).mul(1.1))
                .add(color('#c08d5c').mul(is('height')).mul(0.6))

            // The pen is hot, and lines close to the real world light up again
            const heat = ago.mul(- 55).exp().mul(this.drawn.smoothstep(0.985, 1).oneMinus()).mul(9)
            const soft = side.abs().smoothstep(0.55, 1).oneMinus()

            return vec4(ink.mul(heat.add(1).add(glow.mul(2))), soft)
        })()

        const mesh = new THREE.Mesh(geometry, material)
        mesh.renderOrder = - 1
        this.group.add(mesh)
    }

    destroy()
    {
        for(const mesh of this.group.children)
        {
            mesh.geometry.dispose()
            mesh.material.dispose()
        }

        this.group.removeFromParent()
    }
}
