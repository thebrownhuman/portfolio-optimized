import * as THREE from 'three/webgpu'
import { float, mix, normalLocal, normalWorld, positionLocal, smoothstep, vec3 } from 'three/tsl'
import gsap from 'gsap'
import { Game } from '../../Game.js'
import { Inputs } from '../../Inputs/Inputs.js'
import { CAMP, FACING, NAME, placeBoards } from '../../Land/content.js'
import { bumped } from '../../Land/Nature.js'
import { PADS } from '../../Land/layout.js'
import { MeshDefaultMaterial } from '../../Materials/MeshDefaultMaterial.js'
import { CAP_HEIGHT, getGlyphAdvance, getGlyphGeometry } from '../Areas/glyphs.js'
import { Board, write } from './Board.js'
import { Campfire } from './Campfire.js'
import { addButton, addVisit } from './tools.js'

/** Where the drive starts: the name in big letters, map, controls and a fire */
export class Landing
{
    constructor()
    {
        this.game = Game.getInstance()
        this.isIn = true

        this.setLetters()
        this.setBoard()
        this.setMap()
        this.setControls()
        this.setFire()
        this.setAchievements()
    }

    above(place, up = 1.2)
    {
        return new THREE.Vector3(place.x, this.game.land.getHeight(place.x, place.z) + up, place.z)
    }

    setLetters()
    {
        const { land, lighting, nature, objects, audio } = this.game
        const { rows, size, depth, places } = NAME

        const material = new MeshDefaultMaterial({
            surface: () =>
            {
                // Painted concrete: cream in front, terracotta at the sides, chipped and dusty
                const front = smoothstep(0.6, 0.8, normalLocal.z.abs())
                const pores = nature.rock(positionLocal.xy.mul(0.31).add(positionLocal.z)).r
                const dust = nature.clouds(positionLocal.xy.mul(0.23)).r
                const chipped = smoothstep(0.62, 0.7, pores.add(dust.mul(0.2)).sub(0.08))
                const paint = mix(vec3(0.62, 0.17, 0.06), vec3(0.93, 0.86, 0.7), front)

                return {
                    color: mix(paint.mul(dust.mul(0.3).add(0.8)), vec3(0.42, 0.38, 0.33), chipped.mul(0.7)),
                    roughness: float(0.62).add(chipped.mul(0.3)),
                    normal: bumped(normalWorld, pores.mul(0.012).sub(chipped.mul(0.008))),
                    finish: (outputColor) => outputColor.addAssign(vec3(1, 0.62, 0.28).mul(front.mul(0.32).add(0.05)).mul(lighting.lampsIntensity)),
                }
            },
        })

        const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), FACING)
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(turn)
        const tall = CAP_HEIGHT * size

        this.letters = rows.flatMap((row, i) =>
        {
            const place = this.above(places[i], tall / 2 + 0.02)
            let x = - [ ...row ].reduce((sum, character) => sum + getGlyphAdvance(character), 0) / 2

            return [ ...row ].map(character =>
            {
                const advance = getGlyphAdvance(character)
                const geometry = getGlyphGeometry(character, depth / size, [ 0, 0 ]).clone().scale(size, size, size)
                geometry.computeBoundingBox()
                const wide = geometry.boundingBox.max.x - geometry.boundingBox.min.x

                const position = place.clone().addScaledVector(right, (x + advance / 2) * size)
                x += advance

                return objects.add(
                    { model: new THREE.Mesh(geometry, material), updateMaterials: false, castShadow: true, receiveShadow: true, parent: this.game.scene },
                    {
                        type: 'dynamic',
                        position,
                        rotation: turn.clone(),
                        friction: 0.7,
                        restitution: 0.1,
                        mass: 0.05,
                        sleeping: true,
                        colliders: [ { shape: 'cuboid', parameters: [ wide * 0.475, tall / 2, depth * 0.475 ], category: 'object' } ],
                        contactThreshold: 5,
                        onCollision: (force, hit) => audio.groups.get('hitBrick').playRandomNext(force, hit),
                    }
                )
            })
        })
    }

    setBoard()
    {
        const [ place ] = placeBoards('landing', (x, z) => this.game.land.getHeight(x, z))

        this.board = new Board(place, 180, (context, width, height) =>
        {
            context.fillStyle = '#12302f'
            context.fillRect(0, 0, width, height)
            context.strokeStyle = '#d9a441'
            context.lineWidth = height * 0.01
            context.strokeRect(height * 0.05, height * 0.05, width - height * 0.1, height * 0.9)

            const [ left, fit ] = [ width * 0.075, width * 0.85 ]
            write(context, 'Software engineer', left, height * 0.23, height * 0.18, { color: '#fff7e6', fit })
            write(context, 'GE HealthCare, Bengaluru', left, height * 0.42, height * 0.115, { color: '#f0b94f', fit })

            // What is where
            const hints = [ [ 'Snow mountain', 'career' ], [ 'Lake promenade', 'projects' ], [ 'Palm island', 'contact' ], [ 'Old town', 'skills' ] ]
            hints.forEach(([ where, what ], i) =>
            {
                const [ x, y ] = [ i % 2 ? width * 0.505 : left, height * (0.65 + Math.floor(i / 2) * 0.17) ]
                const wide = write(context, `${where}:`, x, y, height * 0.078, { color: '#9fe0d2', fit: width * 0.27 })
                write(context, what, x + wide + height * 0.025, y, height * 0.078, { color: '#e6ddca', light: true })
            })
        })
    }

    setMap()
    {
        addButton(this.above(CAMP.map), 'Map', () =>
        {
            this.game.inputs.interactiveButtons.clearItems()
            this.game.modals.open('map')
        })
    }

    setControls()
    {
        const { inputs, menu } = this.game

        const button = addButton(this.above(CAMP.controls), 'Controls', () =>
        {
            inputs.interactiveButtons.clearItems()
            menu.open('controls')
            button.hide()
        }, 'left')

        const page = menu.items.get('controls')
        page.events.on('close', () => button.show())
        page.events.on('open', () =>
        {
            const tabs = {
                [Inputs.MODE_GAMEPAD]: 'gamepad',
                [Inputs.MODE_MOUSEKEYBOARD]: 'mouse-keyboard',
                [Inputs.MODE_TOUCH]: 'touch',
            }
            if(tabs[inputs.mode])
                page.tabs.goTo(tabs[inputs.mode])
        })
    }

    /** The fire puts everything back to where it was */
    setFire()
    {
        this.campfire = new Campfire(this.above(CAMP.fire, 0.1))

        addButton(this.above(CAMP.fire, 1.5), 'Res(e)t', () =>
        {
            this.game.reset()
            gsap.delayedCall(2, () => this.campfire.flare())
        })
    }

    setAchievements()
    {
        const middle = this.above(PADS.landing, 0)
        addVisit('landing', [ middle ], PADS.landing.radius)

        const zone = this.game.zones.create('cylinder', middle, PADS.landing.radius + 6)
        zone.events.on('enter', () => { this.isIn = true })
        zone.events.on('leave', () =>
        {
            this.isIn = false
            this.game.achievements.setProgress('landingLeave', 1)
        })
    }
}
