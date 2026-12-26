import * as THREE from 'three/webgpu'
import { float, instanceIndex, min, mix, normalWorld, smoothstep, texture, uv, varying, vec2, vec3 } from 'three/tsl'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import skills from '../../../data/lab.js'
import { Game } from '../../Game.js'
import { InstancedGroup } from '../../InstancedGroup.js'
import { CRATES, FACING } from '../../Land/content.js'
import { bumped, ramp } from '../../Land/Nature.js'
import { PADS } from '../../Land/layout.js'
import { MeshDefaultMaterial } from '../../Materials/MeshDefaultMaterial.js'
import { fontsReady, write } from './Board.js'
import { addButton, addVisit } from './tools.js'

const COLUMNS = 4
const ROWS = Math.ceil(skills.length / COLUMNS)
const CELL = 256

/** Heap of crates in the old town, a skill on each. Made to be driven into */
export class Skills
{
    constructor()
    {
        this.game = Game.getInstance()

        this.setPrints()
        this.setMaterial()
        this.setCrates()

        const { x, z } = CRATES.middle
        const ground = this.game.land.getHeight(x, z)
        addButton(new THREE.Vector3(x + 2.3, ground + 1.2, z + 2.3), 'Skills', () => window.open(skills[0].url, '_blank', 'noopener'))
        addVisit('lab', [ new THREE.Vector3(x, ground, z) ], PADS.lab.radius)
    }

    /** All logos on one picture */
    setPrints()
    {
        const canvas = document.createElement('canvas')
        canvas.width = COLUMNS * CELL
        canvas.height = ROWS * CELL
        const context = canvas.getContext('2d')
        context.fillStyle = '#10151f'
        context.fillRect(0, 0, canvas.width, canvas.height)

        this.prints = new THREE.CanvasTexture(canvas)
        this.prints.colorSpace = THREE.SRGBColorSpace
        this.prints.anisotropy = 8
        this.prints.flipY = false

        skills.forEach(({ title, image }, i) =>
        {
            const [ x, y ] = [ i % COLUMNS * CELL, Math.floor(i / COLUMNS) * CELL ]
            const picture = new Image()
            picture.src = `lab/images/${image}`
            Promise.all([ picture.decode(), fontsReady ]).then(() =>
            {
                // The logo is in the middle of a wide picture
                const side = picture.height * 0.86
                context.drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, x, y - CELL * 0.05, CELL, CELL)
                context.fillStyle = '#10151fd9'
                context.fillRect(x, y + CELL * 0.77, CELL, CELL * 0.23)
                write(context, title, x + CELL / 2, y + CELL * 0.85, CELL * 0.12, { align: 'center', fit: CELL * 0.72 })
                this.prints.needsUpdate = true
            }).catch(() => null)
        })
    }

    setMaterial()
    {
        const { lighting, nature } = this.game

        // Place on the picture: a face of a crate is one cell of it
        const cell = float(instanceIndex)
        const across = cell.mod(COLUMNS).add(uv().x.clamp(0.002, 0.998)).div(COLUMNS)
        const down = cell.div(COLUMNS).floor().add(uv().y.oneMinus().clamp(0.002, 0.998)).div(ROWS)
        const print = texture(this.prints, varying(vec2(across, down)))
        const seed = varying(cell.mul(0.37))

        this.material = new MeshDefaultMaterial({
            surface: () =>
            {
                const place = uv()
                const edge = min(min(place.x, place.x.oneMinus()), min(place.y, place.y.oneMinus()))
                const grain = nature.clouds(vec2(place.x.mul(2.3), place.y.mul(0.35)).add(seed))
                const dirt = nature.clouds(place.mul(0.6).add(seed.mul(1.7)))

                // Wooden frame around a painted panel, worn at its edges
                const frame = smoothstep(0.1, 0.112, edge).oneMinus()
                const worn = ramp(0.035, 0, edge.sub(dirt.g.mul(0.03)))
                const wood = mix(vec3(0.2, 0.105, 0.045), vec3(0.43, 0.26, 0.13), grain.r).mul(mix(1, 1.5, worn))
                const height = frame.mul(0.045).add(grain.g.mul(0.006).mul(frame))

                return {
                    color: mix(print.rgb.mul(mix(0.72, 1, dirt.r)), wood, frame),
                    roughness: mix(float(0.38), float(0.82), frame),
                    normal: bumped(normalWorld, height),
                    occlusion: mix(smoothstep(0.1, 0.16, edge).mul(0.35).add(0.65), 1, frame),
                    finish: (outputColor) => outputColor.addAssign(print.rgb.mul(frame.oneMinus()).mul(lighting.lampsIntensity.mul(0.42).add(0.05))),
                }
            },
        })
    }

    setCrates()
    {
        const { land, objects, audio, achievements } = this.game
        const { size, middle, heap } = CRATES
        const half = size / 2
        const step = size * 1.02

        const box = new THREE.Mesh(new RoundedBoxGeometry(size, size, size, 2, 0.06), this.material)
        box.castShadow = true
        box.receiveShadow = true
        box.frustumCulled = false

        const [ cos, sin ] = [ Math.cos(FACING), Math.sin(FACING) ]

        this.references = heap.map(([ right, up, away ]) =>
        {
            const reference = new THREE.Object3D()
            reference.position.set(
                middle.x + (right * cos - away * sin) * step,
                0,
                middle.z + (- right * sin - away * cos) * step
            )
            reference.position.y = land.getHeight(middle.x, middle.z) + half + up * size + 0.02
            reference.rotation.y = FACING
            reference.needsUpdate = true
            return reference
        })

        this.references.forEach((reference, i) =>
        {
            const start = reference.position.clone()

            const crate = objects.add(
                { model: reference, updateMaterials: false, parent: null },
                {
                    type: 'dynamic',
                    position: start,
                    rotation: reference.quaternion.clone(),
                    friction: 0.6,
                    restitution: 0.12,
                    mass: 0.05,
                    sleeping: true,
                    colliders: [ { shape: 'cuboid', parameters: [ half, half, half ], category: 'object' } ],
                    contactThreshold: 4,
                    onCollision: (force, position) =>
                    {
                        audio.groups.get('hitBrick').playRandomNext(force, position)

                        const { x, z } = crate.physical.body.translation()
                        if(Math.hypot(x - start.x, z - start.z) > half)
                            achievements.setProgress('lab', skills[i].title)
                    },
                }
            )
        })

        this.instances = new InstancedGroup(this.references, box)
        this.game.ticker.events.on('tick', () =>
        {
            for(const { userData } of this.references)
            {
                const { body } = userData.object.physical
                if(!body.isSleeping() && body.isEnabled())
                    userData.object.visual.object3D.needsUpdate = true
            }
        }, 12)
    }
}
