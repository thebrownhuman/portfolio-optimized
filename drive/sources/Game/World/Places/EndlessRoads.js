import * as THREE from 'three/webgpu'
import { color, float, Fn, instancedBufferAttribute, positionGeometry, sin, smoothstep, step, uniform, uv, vec4 } from 'three/tsl'
import { Game } from '../../Game.js'
import { DEPARTURE } from '../../Land/content.js'
import { getDeck } from '../../Land/sites/bridges.js'
import { PADS, roads } from '../../Land/layout.js'
import { EndlessDrive } from '../../Runs/EndlessDrive.js'
import { getRecord, setRecord } from '../../Runs/records.js'
import { RoadGraph } from '../../Runs/RoadGraph.js'
import { joinWay, Route } from '../../Runs/Route.js'
import { StopDeck } from '../../Runs/stops.js'
import { KMH } from '../../utilities/maths.js'
import { Board, write } from './Board.js'
import { addButton } from './tools.js'

const ARROWS = { count: 21, gap: 3, first: 2 }  // Metres, the first ones have to be in the picture from above
const CLOSE = 45         // Metres, there it does not lead to when it can choose
const LOST = 24          // Metres next to the way until there is a new one
const LAST_GATE = 26     // The one before a place is at least that far away from it
const HIGH = 2.7         // Gates
const NOT_FOR_IT = [ 'circuit', 'testStrip', 'driftPark', 'parkGate' ]

const number = (value) => Math.round(value).toLocaleString('en')

/**
 * Endless drive over all the roads: arrows and gates lead from one place of the résumé to the next,
 * for as long as there is time left
 */
export class EndlessRoads
{
    constructor(panel)
    {
        this.game = Game.getInstance()
        this.panel = panel
        this.run = new EndlessDrive()
        this.deck = new StopDeck()

        this.graph = new RoadGraph(roads.filter(({ name }) => !NOT_FOR_IT.includes(name)), { pads: Object.values(PADS) })
        for(const stop of this.deck.stops)
            stop.spot = this.graph.closest(stop.x, stop.z)

        this.setHeights()
        this.setSounds()
        this.setArrows()
        this.setGates()
        this.setSign()

        this.game.ticker.events.on('tick', () => this.update(), 6)
    }

    /** Of the asphalt, over the river it is on a bridge */
    setHeights()
    {
        const { land } = this.game
        const getHeight = (x, z) => land.getHeight(x, z)
        const decks = land.bridges.map(bridge => ({ name: bridge.road, ...getDeck(getHeight, bridge) }))

        this.getY = ({ x, z, road, index }) =>
        {
            const deck = decks.find(({ name, start, count }) => name === road.name && index >= start && index <= start + count)
            return Math.max(land.getHeight(x, z), deck ? deck.getY(index - deck.start) : - Infinity)
        }
    }

    setSounds()
    {
        const register = (path, volume) => this.game.audio.register({
            path: `sounds/circuit/${path}`, autoplay: false, loop: false, volume, antiSpam: 0.1,
            onPlay: (item, rate = 1) => item.rate = rate,
        })

        this.sounds = {
            start: register('countdown/Game Start Countdown 31-2.mp3', 0.4),
            gate: register('checkpoint/Win Score 1.mp3', 0.35),
            end: register('finish/Big Win Fanfare 2.mp3', 0.45),
        }
    }

    /** Lie on the road and light up one after the other */
    setArrows()
    {
        const shape = new THREE.Shape()
        const [ wide, long, thick ] = [ 0.95, 0.75, 0.62 ]
        shape.moveTo(0, long)
        shape.lineTo(wide, 0)
        shape.lineTo(wide, - thick)
        shape.lineTo(0, long - thick)
        shape.lineTo(- wide, - thick)
        shape.lineTo(- wide, 0)

        // Drawn from above, its point to +z
        const geometry = new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2)
        this.arrowPlaces = new THREE.InstancedBufferAttribute(new Float32Array(ARROWS.count * 2), 2)
        this.arrowPlaces.setUsage(THREE.DynamicDrawUsage)

        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false })
        material.polygonOffset = true
        material.polygonOffsetFactor = - 4
        material.polygonOffsetUnits = - 4
        material.outputNode = Fn(() =>
        {
            const [ metres, alpha ] = [ instancedBufferAttribute(this.arrowPlaces).x, instancedBufferAttribute(this.arrowPlaces).y ]
            const wave = sin(metres.mul(0.35).sub(this.game.ticker.elapsedUniform.mul(9))).mul(0.5).add(0.5).pow(3)
            return vec4(color('#32ffc1').mul(wave.mul(1.5).add(0.75)), alpha.mul(wave.mul(0.4).add(0.55)))
        })()

        this.arrows = new THREE.InstancedMesh(geometry, material, ARROWS.count)
        this.arrows.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
        this.arrows.frustumCulled = false
        this.arrows.visible = false
        this.arrows.renderOrder = 3
        this.game.scene.add(this.arrows)
    }

    /** Two posts of light with stripes in between: the next one, and the one after it */
    setGates()
    {
        const geometry = new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0)

        this.gates = [ 1, 0.4 ].map((strength) =>
        {
            const tint = uniform(color('#32ffc1'))
            const width = uniform(4)
            const material = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false })
            material.outputNode = Fn(() =>
            {
                const up = uv().y
                const inside = float(1).sub(positionGeometry.x.abs()).mul(width) // Metres from the post
                const post = step(inside, 0.16)
                const stripes = smoothstep(0.42, 0.5, inside.sub(up.mul(HIGH)).add(this.game.ticker.elapsedUniform.mul(0.9)).fract())
                const curtain = stripes.mul(up.oneMinus().pow(2)).mul(0.5)
                return vec4(tint.mul(post.mul(1.4).add(1)), post.mul(up.oneMinus().mul(0.7).add(0.3)).max(curtain).mul(strength))
            })()

            const mesh = new THREE.Mesh(geometry, material)
            mesh.visible = false
            mesh.renderOrder = 4
            this.game.scene.add(mesh)

            return {
                mesh,
                place: ({ x, y, z, half, angle }, isStop) =>
                {
                    width.value = Math.min(half + 0.6, 6)
                    tint.value.set(isStop ? '#ffb13c' : '#32ffc1').multiplyScalar(1.6)
                    mesh.position.set(x, y - 0.1, z)
                    mesh.rotation.y = angle
                    mesh.scale.set(width.value, isStop ? HIGH * 1.7 : HIGH, 1)
                },
            }
        })
    }

    setSign()
    {
        const { land } = this.game
        const y = land.getHeight(DEPARTURE.x, DEPARTURE.z)

        this.sign = new Board({ ...DEPARTURE, y: y + DEPARTURE.clearance }, 200, (context, width, height) =>
        {
            const best = getRecord('endless')

            context.fillStyle = '#0d2c26'
            context.fillRect(0, 0, width, height)
            write(context, 'ENDLESS DRIVE', width / 2, height * 0.24, height * 0.24, { color: '#7dffd6', align: 'center', fit: width * 0.88 })
            write(context, 'Follow the arrows through my résumé', width / 2, height * 0.51, height * 0.125, { color: '#e6ddca', align: 'center', fit: width * 0.88, light: true })
            write(context, best ? `Best ${number(best)} m` : 'How far do you get?', width / 2, height * 0.77, height * 0.17, { color: '#ffd68a', align: 'center', fit: width * 0.88 })
        })

        addButton(this.sign.before(1.5, 0.9), 'Endless drive', () => this.start())
    }

    start()
    {
        this.panel.take(this, () => this.end())
        this.run.start()
        this.deck.reset()
        this.hasMoved = false
        this.routedAt = - Infinity
        this.gatesInRow = 0

        this.chooseStop()
        this.sounds.start.play()
        this.show()
    }

    end()
    {
        this.run.stop()
        this.arrows.visible = false
        for(const { mesh } of this.gates)
            mesh.visible = false
    }

    get heading()
    {
        const { forward } = this.game.physicalVehicle
        const size = Math.hypot(forward.x, forward.z) || 1
        return [ forward.x / size, forward.z / size ]
    }

    chooseStop()
    {
        const { x, z } = this.game.player.position
        const known = this.graph.explore(x, z, this.heading)
        this.target = this.deck.draw(({ spot }) => this.graph.costTo(known, spot), stop => Math.hypot(stop.x - x, stop.z - z) < CLOSE)
        this.setRoute(known)
    }

    setRoute(known = null)
    {
        const { x, z } = this.game.player.position
        known ??= this.graph.explore(x, z, this.heading)

        this.route = new Route(joinWay({ x, z }, this.graph.getWay(known, this.target.spot)), this.getY)
        this.routedAt = this.game.ticker.elapsed

        // Even gaps, the last gate is the place itself
        const { gate } = this.run.settings
        this.next = []
        for(let metres = gate; metres < this.route.total - LAST_GATE; metres += gate)
            this.next.push({ metres, worth: gate })
        this.next.push({ metres: this.route.total, worth: this.route.total - (this.next.at(- 1)?.metres ?? 0), isStop: true })
        this.placeGates()
    }

    placeGates()
    {
        this.gates.forEach(({ mesh, place }, i) =>
        {
            const gate = this.next[i]
            mesh.visible = !!gate
            if(gate)
                place(this.route.at(gate.metres - 0.01), gate.isStop)
        })
    }

    placeArrows(gone)
    {
        const { count, gap, first } = ARROWS
        const start = Math.ceil((gone + first) / gap) * gap
        const far = first + count * gap

        for(let i = 0; i < count; i++)
        {
            const metres = start + i * gap
            const ahead = metres - gone
            const place = this.route.at(metres)
            const [ low, high ] = [ this.route.at(metres - 0.6), this.route.at(metres + 0.6) ]
            const isThere = metres < this.route.total

            dummy.position.set(place.x, place.y + 0.09, place.z)
            dummy.rotation.set(- Math.atan2(high.y - low.y, 1.2), place.angle, 0, 'YXZ')
            dummy.scale.setScalar(isThere ? 1 : 0)
            dummy.updateMatrix()
            this.arrows.setMatrixAt(i, dummy.matrix)
            this.arrowPlaces.setXY(i, metres, Math.min((ahead - first) / gap, (far - ahead) / (gap * 5), 1))
        }

        this.arrows.instanceMatrix.needsUpdate = true
        this.arrowPlaces.needsUpdate = true
        this.arrows.visible = true
    }

    /** Along the way, through gates, and back to it when the car took another one */
    follow()
    {
        const { x, z } = this.game.player.position
        const { metres, off } = this.route.locate(x, z)

        if(off > LOST)
        {
            if(this.game.ticker.elapsed - this.routedAt > 1)
                this.setRoute()
            return
        }

        while(this.run.isRunning && this.next.length && metres > this.next[0].metres - 2)
        {
            const { worth, isStop } = this.next.shift()
            this.run.passGate(worth)
            this.gatesInRow++
            this.sounds.gate.play(isStop ? 1.6 : 0.9 + (this.gatesInRow % 6) * 0.08)

            if(isStop)
            {
                this.run.reachStop()
                this.panel.say(this.target.title, this.target.text)
                this.chooseStop()
                return
            }
            this.placeGates()
        }

        this.placeArrows(metres)

        // From above and from the seat only what is ahead can be seen
        const { angle } = this.route.at(metres + 4)
        const [ forwardX, forwardZ ] = this.heading
        this.isBehind = forwardX * Math.sin(angle) + forwardZ * Math.cos(angle) < - 0.3
    }

    show()
    {
        const { left, metres, stops, settings } = this.run
        const next = Math.max(0, this.route.total - this.route.lengths[this.route.last])
        const progress = `${number(metres)} m, ${stops} ${stops === 1 ? 'place' : 'places'}`

        this.panel.show(this, {
            title: `${this.target.title}, ${number(Math.round(next / 10) * 10)} m`,
            value: left.toFixed(1),
            note: this.isBehind ? 'Turn around, the arrows are behind you' : this.hasMoved ? progress : 'Follow the arrows, the time starts when you do',
            share: left / settings.most,
            isLow: left < 6,
        })
    }

    finish()
    {
        const { metres, stops } = this.run
        const best = getRecord('endless') ?? 0
        const isBest = metres > best

        if(isBest)
        {
            setRecord('endless', Math.round(metres))
            this.sign.paint()
            this.game.world.confetti?.pop(this.game.player.position.clone())
        }

        this.end()
        this.sounds.end.play()
        this.panel.show(this, {
            title: 'Time is over',
            value: `${number(metres)} m`,
            note: `${stops} ${stops === 1 ? 'place' : 'places'} of my résumé, ${isBest ? 'new best' : `best ${number(best)} m`}`,
        })
        this.panel.release(this, 15, () => this.start())
    }

    update()
    {
        const { ticker, inputs, physicalVehicle } = this.game

        // The race has its own clock, menus stop this one
        if(!this.run.isRunning)
            return
        if(inputs.filters.has('racing'))
        {
            this.end()
            this.panel.release(this)
            return
        }
        if(!inputs.filters.has('wandering'))
            return

        this.hasMoved ||= physicalVehicle.xzSpeed * KMH > 5
        this.follow()

        if(this.hasMoved && this.run.update(ticker.delta))
            this.finish()
        else
            this.show()
    }
}

const dummy = new THREE.Object3D()
