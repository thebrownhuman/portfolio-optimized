import * as THREE from 'three/webgpu'
import gsap from 'gsap'
import { Game } from '../../Game.js'
import { GARAGE } from '../../Land/content.js'
import { CarPicker } from '../../Cars/CarPicker.js'
import { CarTuner } from '../../Cars/CarTuner.js'
import { getRaise } from '../../Cars/tuning.js'
import { getWheelY } from '../../../data/cars.js'
import { Player } from '../../Player.js'
import { Board, write } from './Board.js'
import { addButton, addVisit } from './tools.js'

const LOAD_DISTANCE = 75
const SHOW_DISTANCE = 46
const HERE = 12 // Close enough to look at the cars without being taken there

/**
 * Showroom with all the cars, where the player picks the one to drive
 */
export class Garage
{
    constructor()
    {
        this.game = Game.getInstance()
        this.cars = this.game.cars
        this.isOpen = false
        this.index = 0
        this.elapsed = 0

        this.setGround()
        this.setSign()
        this.setStatues()
        this.setView()
        this.setPicker()
        this.setTuner()
        this.setButton()
        this.setInputs()

        this.game.ticker.events.on('tick', () => this.update(), 6)
    }

    setGround()
    {
        const { land } = this.game
        const toVector = ({ x, z }) => new THREE.Vector3(x, land.getHeight(x, z), z)

        this.middle = toVector(GARAGE.middle)
        this.stand = toVector(GARAGE.stand)
        this.bays = GARAGE.bays.map((bay) => ({ position: toVector(bay), angle: bay.angle }))
    }

    setSign()
    {
        const { sign } = GARAGE

        this.sign = new Board({ ...sign, y: this.middle.y + sign.y }, 180, (context, width, height) =>
        {
            context.fillStyle = '#161a22'
            context.fillRect(0, 0, width, height)
            write(context, 'GARAGE', width / 2, height * 0.54, height * 0.74, { color: '#ffc46b', align: 'center' })
        })
    }

    setStatues()
    {
        this.statues = new THREE.Group()
        this.statues.visible = false
        this.cars.group.add(this.statues)

        let loading = null

        // All the bodies, only once somebody comes near
        this.load = () =>
        {
            loading ??= Promise.all(this.cars.list.map((car) => this.cars.load(car))).then(() => this.addStatues())
            return loading
        }
    }

    addStatues()
    {
        this.cars.list.forEach((car, i) =>
        {
            const { position, angle } = this.bays[i]
            const statue = this.cars.getStatue(car)
            statue.position.copy(position)
            statue.position.y += 0.045
            statue.rotation.y = angle - Math.PI / 2 // Its nose, +x, to the middle
            this.statues.add(statue)
        })

        this.statues.updateMatrixWorld(true)
        this.freeze(this.statues, true)

        // Without a freeze when they appear
        const { renderer } = this.game.rendering
        return renderer.compileAsync(this.statues, this.game.view.camera, this.game.scene).catch(() => null).then(() =>
        {
            this.areStatuesReady = true
        })
    }

    /**
     * They only move while somebody tunes them
     */
    freeze(object, isFrozen)
    {
        object.traverse((child) =>
        {
            child.matrixAutoUpdate = !isFrozen
            child.matrixWorldAutoUpdate = !isFrozen
        })
    }

    setView()
    {
        this.look = { position: new THREE.Vector3(), target: new THREE.Vector3(), duration: 0.9 }

        // Three quarters from the front, from the open side of the showroom
        this.look.from = (index) =>
        {
            const { position, angle } = this.bays[index]
            const car = this.cars.list[index]
            const { distance, height, look, side = Math.sign(Math.PI / 4 - angle) } = car.shot
            const turned = angle + side * 0.36
            const raise = getRaise(car, this.cars.tunings[car.id])

            return {
                position: new THREE.Vector3(Math.sin(turned) * distance, height + raise, Math.cos(turned) * distance).add(position),
                target: new THREE.Vector3(0, look + raise, 0).add(position),
            }
        }

        this.look.go = (index, duration = this.look.duration) =>
        {
            const { position, target } = this.look.from(index)
            for(const [ from, to ] of [ [ this.look.position, position ], [ this.look.target, target ] ])
                gsap.to(from, { x: to.x, y: to.y, z: to.z, duration, ease: 'power2.inOut', overwrite: true })
        }

        const offset = new THREE.Vector3()
        this.look.update = () =>
        {
            const { cinematic, ratioOverflow } = this.game.view

            // Slowly to and fro, further away on narrow screens
            offset.subVectors(this.look.position, this.look.target)
            offset.applyAxisAngle(THREE.Object3D.DEFAULT_UP, Math.sin(this.elapsed * 0.45) * 0.1)
            offset.multiplyScalar(1 + ratioOverflow * 0.9)
            cinematic.target.copy(this.look.target)
            cinematic.position.copy(this.look.target).add(offset)
        }
    }

    setPicker()
    {
        this.picker = new CarPicker(this.cars.list)
        this.picker.events.on('browse', (index) => this.browse(index))
        this.picker.events.on('choose', () => this.choose())
        this.picker.events.on('close', () => this.close())
    }

    setTuner()
    {
        this.tuner = new CarTuner()
        this.tuner.events.on('toggle', () => this.tuner.open(!this.tuner.isOpen))
        this.tuner.events.on('change', (tuning, name) =>
        {
            const car = this.cars.list[this.index]
            this.cars.setTuning(car, tuning)
            this.picker.setTuning(tuning)

            if(name === 'height' || name === 'stiffness')
                this.moveStatue(this.index, name === 'stiffness')

            if(name === 'height')
                this.look.go(this.index)
        })
    }

    /**
     * Shows how high a car sits now, and how its springs swing
     */
    moveStatue(index, isPushed)
    {
        const statue = this.statues.children[index]
        if(!statue)
            return

        const car = this.cars.list[index]
        const { stiffness } = this.cars.tunings[car.id]
        const { wheels } = this.cars.getTuned(car)
        const y = getWheelY(wheels)
        const { setWheelY, stance } = statue.userData

        gsap.killTweensOf(stance)
        gsap.fromTo(stance, { y: isPushed ? Math.min(wheels.top, y + 0.09) : stance.y }, {
            y,
            duration: isPushed ? 1.5 - stiffness * 0.14 : 0.5,
            ease: isPushed ? 'elastic.out(1, 0.35)' : 'back.out(1.6)',
            onUpdate: () =>
            {
                setWheelY(stance.y)
                this.freeze(statue, false)
                statue.updateMatrixWorld(true)
                this.freeze(statue, true)
            },
        })
    }

    setButton()
    {
        addButton(this.stand.clone().add(new THREE.Vector3(0, 1.4, 0)), 'Choose a car', () => this.open())
        addVisit('garage', [ this.middle ], 9)
    }

    setInputs()
    {
        const { inputs } = this.game

        inputs.addActions([
            { name: 'garage', categories: [ 'wandering', 'garage' ], keys: [ 'Keyboard.KeyG' ] },
            { name: 'garagePrevious', categories: [ 'garage' ], keys: [ 'Keyboard.ArrowLeft', 'Keyboard.KeyA', 'Gamepad.left', 'Gamepad.l1' ] },
            { name: 'garageNext', categories: [ 'garage' ], keys: [ 'Keyboard.ArrowRight', 'Keyboard.KeyD', 'Gamepad.right', 'Gamepad.r1' ] },
            { name: 'garageChoose', categories: [ 'garage' ], keys: [ 'Keyboard.Enter', 'Keyboard.Space', 'Gamepad.cross' ] },
            { name: 'garageClose', categories: [ 'garage' ], keys: [ 'Keyboard.Escape', 'Gamepad.circle' ] },
            { name: 'garageTune', categories: [ 'garage' ], keys: [ 'Keyboard.KeyT', 'Gamepad.triangle' ] },
            { name: 'garageUp', categories: [ 'garage' ], keys: [ 'Keyboard.ArrowUp', 'Keyboard.KeyW', 'Gamepad.up' ] },
            { name: 'garageDown', categories: [ 'garage' ], keys: [ 'Keyboard.ArrowDown', 'Keyboard.KeyS', 'Gamepad.down' ] },
            { name: 'garageReset', categories: [ 'garage' ], keys: [ 'Keyboard.KeyR', 'Gamepad.square' ] },
        ])

        const on = (name, callback) => inputs.events.on(name, (action) => action.active && callback())

        on('garage', () =>
        {
            if(this.isOpen)
                this.close()
            else if(!inputs.filters.has('garage')) // Not on the way there already
                this.go()
        })
        on('garageChoose', () => this.choose())

        // The same keys pick a car or move a slider
        const { tuner } = this
        on('garagePrevious', () => tuner.isOpen ? tuner.step(- 1) : this.browse(this.index - 1))
        on('garageNext', () => tuner.isOpen ? tuner.step(1) : this.browse(this.index + 1))
        on('garageClose', () => tuner.isOpen ? tuner.open(false) : this.close())
        on('garageTune', () => tuner.open(!tuner.isOpen))
        on('garageUp', () => tuner.isOpen && tuner.select(tuner.index - 1))
        on('garageDown', () => tuner.isOpen && tuner.select(tuner.index + 1))
        on('garageReset', () => tuner.isOpen && tuner.restore())
    }

    /**
     * One tick later, or the key that opens and closes would also do what it does on the other side
     */
    setFilter(name)
    {
        const { inputs, ticker } = this.game

        ticker.wait(1, () =>
        {
            inputs.filters.clear()
            inputs.filters.add(name)
        })
    }

    getDistance({ x, z })
    {
        return Math.hypot(x - this.middle.x, z - this.middle.z)
    }

    /**
     * From anywhere on the island
     */
    go()
    {
        if(this.getDistance(this.game.player.position) < HERE)
            this.open()
        else
        {
            // Its keys count from here on
            this.setFilter('garage')
            this.game.player.respawn('garage', () => this.game.ticker.wait(1, () => this.open()))
        }
    }

    open()
    {
        if(this.isOpen)
            return

        this.isOpen = true
        this.load()

        const { interactivePoints, view } = this.game
        this.setFilter('garage')
        this.game.player.state = Player.STATE_PARKED
        interactivePoints.temporaryHide()

        const { position, target } = this.look.from(this.cars.list.indexOf(this.cars.current))
        this.look.position.copy(position)
        this.look.target.copy(target)
        view.cinematic.start(position, target)

        this.browse(this.cars.list.indexOf(this.cars.current), 0)
        this.picker.show()
    }

    browse(index, duration)
    {
        const { length } = this.cars.list
        this.index = (index + length) % length
        this.look.go(this.index, duration)

        const car = this.cars.list[this.index]
        const tuning = this.cars.tunings[car.id]
        this.picker.setCar(this.index, car === this.cars.current, tuning)
        this.tuner.setTuning(tuning)
    }

    async choose()
    {
        const car = this.cars.list[this.index]

        // Only once, while the body is still on its way
        if(!this.isOpen || this.isChanging)
            return

        if(car !== this.cars.current)
        {
            this.isChanging = true
            this.game.achievements.setProgress('cars', this.cars.current.id)

            try
            {
                await this.cars.change(car)

                // There is room for the biggest one
                const { position, rotation } = this.game.respawns.getByName('garage')
                this.game.physicalVehicle.moveTo(position, rotation)
            }
            finally
            {
                this.isChanging = false
            }

            this.celebrate(car)
        }

        this.close()
    }

    celebrate(car)
    {
        const { position } = this.game.player
        const { confetti } = this.game.world

        gsap.delayedCall(0.7, () =>
        {
            confetti?.pop(position.clone().add(new THREE.Vector3(1.5, - 1, - 1.5)))
            confetti?.pop(position.clone().add(new THREE.Vector3(- 1.5, - 1, 1.5)))
        })

        this.game.achievements.setProgress('cars', car.id)
    }

    close()
    {
        if(!this.isOpen)
            return

        this.isOpen = false

        const { interactivePoints, view } = this.game
        this.setFilter('wandering')
        this.game.player.state = Player.STATE_DEFAULT
        interactivePoints.recover()
        view.cinematic.end()
        this.picker.hide()
        this.tuner.open(false)
        this.cars.refit()
    }

    update()
    {
        const distance = this.getDistance(this.game.view.focusPoint.position)

        if(distance < LOAD_DISTANCE)
            this.load()

        this.statues.visible = !!this.areStatuesReady && (this.isOpen || distance < SHOW_DISTANCE)

        // Or the car of the player would stand in the way of the camera
        this.game.world.visualVehicle.parts.chassis.visible = !this.isOpen

        if(this.isOpen)
        {
            this.elapsed += this.game.ticker.delta
            this.look.update()
        }
    }
}
