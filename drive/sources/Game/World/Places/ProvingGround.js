import * as THREE from 'three/webgpu'
import { color, uniform, vec4 } from 'three/tsl'
import { Game } from '../../Game.js'
import { DRIFT, STRIP } from '../../Land/content.js'
import { DriftChallenge } from '../../Runs/DriftChallenge.js'
import { getRecord, setRecord } from '../../Runs/records.js'
import { StripTimer } from '../../Runs/StripTimer.js'
import { KMH } from '../../utilities/maths.js'
import { Board, write } from './Board.js'
import { addButton } from './tools.js'

const number = (value) => Math.round(value).toLocaleString('en')
const seconds = (value) => `${value.toFixed(2)} s`

/** Test strip that measures every car, and the drift park with its half a minute for points */
export class ProvingGround
{
    constructor(panel)
    {
        this.game = Game.getInstance()
        this.panel = panel

        this.setSounds()
        this.setLights()
        this.setCones()
        this.setStrip()
        this.setDrift()

        this.game.ticker.events.on('tick', () => this.update(), 6)
    }

    above({ x, z }, up)
    {
        return new THREE.Vector3(x, this.game.land.getHeight(x, z) + up, z)
    }

    setSounds()
    {
        const register = (path, volume) => this.game.audio.register({ path: `sounds/circuit/${path}`, autoplay: false, loop: false, volume, antiSpam: 0.1 })

        this.sounds = {
            ready: register('countdown/Game Start Countdown 31-1.mp3', 0.35),
            go: register('countdown/Game Start Countdown 31-2.mp3', 0.4),
            finish: register('checkpoint/Win Score 1.mp3', 0.5),
            best: register('finish/Big Win Fanfare 2.mp3', 0.45),
        }
    }

    /** Amber as long as a car stands ready, green once it goes */
    setLights()
    {
        const { x, z, heights, radius } = STRIP.lights
        const geometry = new THREE.SphereGeometry(radius, 18, 12)

        const [ green, amber ] = heights.map((height) =>
        {
            const glow = uniform(color('#000000'))
            const material = new THREE.MeshBasicNodeMaterial()
            material.outputNode = vec4(glow.add(0.012), 1)

            const mesh = new THREE.Mesh(geometry, material)
            mesh.position.copy(this.above({ x, z }, height))
            this.game.scene.add(mesh)

            return glow.value
        })

        this.showLight = (name = null) =>
        {
            amber.set(name === 'amber' ? '#ff9a1f' : '#000000').multiplyScalar(4)
            green.set(name === 'green' ? '#1dff6a' : '#000000').multiplyScalar(3)
        }
    }

    setCones()
    {
        const cone = this.game.resources.areasModel.scene.getObjectByName('refObjectsPhysicalDynamic001')

        this.cones = STRIP.cones.map((place, i) =>
        {
            const model = cone.clone()
            model.rotation.y = i

            return this.game.objects.addFromModel(model, {}, {
                position: this.above(place, 1),
                rotation: model.quaternion,
                sleeping: true,
                mass: cone.userData.mass,
            })
        })
    }

    setStrip()
    {
        this.strip = new StripTimer(STRIP)
        this.lightLeft = 0

        const { board } = STRIP
        this.stripBoard = new Board({ ...board, y: this.above(board, board.clearance).y }, 170, (context, width, height) =>
        {
            const best = getRecord('strip') ?? {}
            const columns = [ 0.07, 0.53, 0.74, 0.94 ].map(part => part * width)
            const line = (y, size, texts, colors) => texts.forEach((text, i) =>
                write(context, text, columns[i], y * height, size * height, { color: colors[i] ?? colors[0], align: i ? 'right' : 'left' }))

            context.fillStyle = '#161a22'
            context.fillRect(0, 0, width, height)
            write(context, 'TEST STRIP', columns[0], height * 0.13, height * 0.13, { color: '#ffc46b', fit: width * 0.42 })
            write(context, 'Stop in the box, then go', columns[3], height * 0.14, height * 0.056, { color: '#e6ddca', align: 'right', light: true, fit: width * 0.42 })
            line(0.29, 0.058, [ 'Best', '0-100', `${STRIP.finish - STRIP.start} m`, 'km/h' ], [ '#9fe0d2' ])

            this.game.cars.list.forEach(({ id, name }, i) =>
            {
                const y = 0.4 + i * 0.12
                context.fillStyle = i % 2 ? '#161a22' : '#222836'
                context.fillRect(width * 0.04, (y - 0.057) * height, width * 0.92, height * 0.114)

                const { hundred, time, speed } = best[id] ?? {}
                line(y, 0.078, [ name, hundred ? seconds(hundred) : '-', time ? seconds(time) : '-', speed ? number(speed) : '-' ], [ '#ffffff', '#e6ddca', '#ffd68a', '#e6ddca' ])
            })
        })
    }

    setDrift()
    {
        this.drift = new DriftChallenge()

        const { board, button } = DRIFT
        this.driftBoard = new Board({ ...board, y: this.above(board, board.clearance).y }, 170, (context, width, height) =>
        {
            const best = getRecord('drift')

            context.fillStyle = '#2a1016'
            context.fillRect(0, 0, width, height)
            write(context, 'DRIFT PARK', width * 0.07, height * 0.18, height * 0.2, { color: '#ffd68a' })
            write(context, `Hold C and slide. ${this.drift.settings.seconds} seconds, as many points as you can.`, width * 0.07, height * 0.37, height * 0.075, { color: '#f3dcd2', fit: width * 0.86, light: true })

            write(context, best ? `Best ${number(best)}` : 'No best yet', width * 0.07, height * 0.61, height * 0.17, { color: '#ffffff', fit: width * 0.86 })
            this.drift.settings.medals.forEach(([ name, points ], i) =>
                write(context, `${name} ${number(points)}`, width * (0.07 + i * 0.3), height * 0.85, height * 0.085, { color: [ '#ffcf4a', '#d5dbe2', '#e0935a' ][i], fit: width * 0.28 }))
        })

        addButton(this.above(button, 1.4), 'Drift for points', () => this.startDrift())

        this.game.player.events.on('driftEnd', (points) => this.drift.count(points))
    }

    startDrift()
    {
        this.panel.take(this, () => this.drift.stop())
        this.drift.start()
        this.hasMoved = false
        this.sounds.ready.play()
        this.showDrift()
    }

    isInPark({ x, z })
    {
        const [ left, right ] = DRIFT.islands
        const middle = Math.min(Math.max(x, left.x), right.x)
        return Math.hypot(x - middle, z - DRIFT.z) < DRIFT.radius + 1.5
    }

    showDrift()
    {
        const { score, left, settings } = this.drift
        this.panel.show(this, {
            title: 'Drift park',
            value: number(score),
            note: this.hasMoved ? `${Math.ceil(left)} seconds left` : 'The time starts when you do',
            share: left / settings.seconds,
            isLow: left < 6,
        })
    }

    updateDrift()
    {
        if(!this.drift.isRunning)
            return

        const { physicalVehicle, player, ticker } = this.game
        const { points, settings } = player.driftScore

        this.hasMoved ||= physicalVehicle.xzSpeed * KMH > 5
        const isOver = this.hasMoved && this.drift.update({
            sliding: points >= settings.minimum ? points : 0,
            isInside: this.isInPark(player.position),
        }, ticker.delta)

        this.showDrift()
        if(isOver)
            this.finishDrift()
    }

    finishDrift()
    {
        const { score, medal, settings } = this.drift
        const isBest = score > (getRecord('drift') ?? 0)
        const next = settings.medals.findLast(([ , points ]) => points > score)

        if(isBest)
        {
            setRecord('drift', score)
            this.driftBoard.paint()
        }

        const said = [ medal && `${medal}!`, isBest && 'New best.', next && `${number(next[1] - score)} more for ${next[0].toLowerCase()}.` ]
        this.panel.show(this, { title: 'Drift park', value: number(score), note: said.filter(Boolean).join(' ') })
        this.panel.release(this, 12, () => this.startDrift())
        this.celebrate(medal && isBest)
    }

    celebrate(isBest)
    {
        this.sounds[isBest ? 'best' : 'finish'].play()
        if(isBest)
            this.game.world.confetti?.pop(this.game.player.position.clone())
    }

    updateStrip()
    {
        const { physicalVehicle, player, ticker, cars } = this.game

        this.lightLeft -= ticker.delta
        if(this.lightLeft <= 0 && this.strip.state === StripTimer.WAITING)
            this.showLight()

        // Not while something else is going on
        if(!this.panel.isFreeFor(this) || this.drift.isRunning)
        {
            this.strip.reset()
            return
        }

        const event = this.strip.update({ x: player.position.x, z: player.position.z, speed: physicalVehicle.xzSpeed * KMH }, ticker.delta)
        const title = `Test strip, ${cars.current.name}`

        if(event === 'ready')
        {
            this.panel.take(this, () => this.strip.reset())
            this.panel.show(this, { title, value: 'Ready', note: 'Go when you like, the clock starts with you' })
            this.sounds.ready.play()
            this.showLight('amber')
        }
        else if(event === 'go')
        {
            this.sounds.go.play()
            this.showLight('green')
            this.lightLeft = 3
            for(const cone of this.cones)
                this.game.objects.resetObject(cone)
        }
        else if(event === 'cancel')
            this.panel.release(this)
        else if(event === 'finish')
            this.finishStrip(title)

        if(this.strip.state === StripTimer.RUNNING)
        {
            const { time, hundred } = this.strip
            this.panel.show(this, { title, value: seconds(time), note: hundred ? `0 to 100 in ${seconds(hundred)}` : `${number(physicalVehicle.xzSpeed * KMH)} km/h` })
        }
    }

    finishStrip(title)
    {
        const { time, hundred, speed } = this.strip
        const all = getRecord('strip') ?? {}
        const { id } = this.game.cars.current
        const best = all[id]
        const isBest = !best || time < best.time

        if(isBest || (hundred && !(best.hundred <= hundred)))
        {
            all[id] = {
                time: Math.min(time, best?.time ?? Infinity),
                hundred: Math.min(hundred ?? Infinity, best?.hundred ?? Infinity),
                speed: Math.max(speed, best?.speed ?? 0),
            }
            if(!Number.isFinite(all[id].hundred))
                all[id].hundred = null
            setRecord('strip', all)
            this.stripBoard.paint()
        }

        const facts = [ `${number(speed)} km/h at the finish`, hundred && `0 to 100 in ${seconds(hundred)}`, best && (isBest ? 'New best' : `Best ${seconds(best.time)}`) ]
        this.panel.show(this, { title, value: seconds(time), note: facts.filter(Boolean).join(', ') })
        this.panel.release(this, 9)
        this.celebrate(best && isBest)
    }

    update()
    {
        if(!this.game.inputs.filters.has('wandering'))
            return

        this.updateDrift()
        this.updateStrip()
    }
}
