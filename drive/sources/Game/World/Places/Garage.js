import * as THREE from 'three/webgpu'
import gsap from 'gsap'
import { Game } from '../../Game.js'
import { GARAGE } from '../../Land/content.js'
import { CarPicker } from '../../Cars/CarPicker.js'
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
        this.game.scene.add(this.statues)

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

        // They never move
        this.statues.updateMatrixWorld(true)
        this.statues.traverse((child) =>
        {
            child.matrixAutoUpdate = false
            child.matrixWorldAutoUpdate = false
        })

        // Without a freeze when they appear
        const { renderer } = this.game.rendering
        return renderer.compileAsync(this.statues, this.game.view.camera, this.game.scene).catch(() => null).then(() =>
        {
            this.areStatuesReady = true
        })
    }

    setView()
    {
        this.look = { position: new THREE.Vector3(), target: new THREE.Vector3(), duration: 0.9 }

        // Three quarters from the front, from the open side of the showroom
        this.look.from = (index) =>
        {
            const { position, angle } = this.bays[index]
            const { distance, height, look, side = Math.sign(Math.PI / 4 - angle) } = this.cars.list[index].shot
            const turned = angle + side * 0.36

            return {
                position: new THREE.Vector3(Math.sin(turned) * distance, height, Math.cos(turned) * distance).add(position),
                target: new THREE.Vector3(0, look, 0).add(position),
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
        ])

        const on = (name, callback) => inputs.events.on(name, (action) => action.active && callback())

        on('garage', () => this.isOpen ? this.close() : this.go())
        on('garagePrevious', () => this.browse(this.index - 1))
        on('garageNext', () => this.browse(this.index + 1))
        on('garageChoose', () => this.choose())
        on('garageClose', () => this.close())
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
            this.game.player.respawn('garage', () => this.game.ticker.wait(1, () => this.open()))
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
        this.picker.setCar(this.index, this.cars.list[this.index] === this.cars.current)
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
