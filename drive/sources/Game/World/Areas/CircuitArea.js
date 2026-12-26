import * as THREE from 'three/webgpu'
import gsap from 'gsap'
import { add, color, float, Fn, normalGeometry, positionGeometry, rotateUV, sin, uniform, uv, vec2, vec4 } from 'three/tsl'
import { Game } from '../../Game.js'
import { InputFlag } from '../../InputFlag.js'
import { FACING, TRACK } from '../../Land/content.js'
import { along, PADS } from '../../Land/layout.js'
import { Player } from '../../Player.js'
import { segmentCircleIntersection } from '../../utilities/maths.js'
import { timeToRaceString, timeToReadableString } from '../../utilities/time.js'
import { Board, write } from '../Places/Board.js'
import { addButton, addVisit } from '../Places/tools.js'

/** How far the middle of a gate is above the road */
const GATE_MIDDLE = 0.87

/** Race on our own track. `model`: what the folio brought for its own, some of it stands here too */
export class CircuitArea
{
    static STATE_PENDING = 1
    static STATE_STARTING = 2
    static STATE_RUNNING = 3
    static STATE_ENDING = 4

    constructor(model)
    {
        this.game = Game.getInstance()
        this.land = this.game.land
        this.model = model

        // Debug
        if(this.game.debug.active)
        {
            this.debugPanel = this.game.debug.panel.addFolder({
                title: '🛞 Circuit',
                expanded: false,
            })
        }

        this.state = CircuitArea.STATE_PENDING

        this.setSounds()
        this.setStartPosition()
        this.setStartingLights()
        this.setTimer()
        this.setCheckpoints()
        this.setResetObjects()
        this.setInteractivePoint()
        this.setStartAnimation()
        this.setRespawn()
        this.setBounds()
        this.setAirDancers()
        this.setMenu()
        this.setEndModal()
        this.setResetTime()
        this.setLeaderboard()
        this.setPodium()
        this.setData()

        addVisit('circuit', [ this.onGround(PADS.paddock) ], PADS.paddock.radius + 4)

        this.game.ticker.events.on('tick', () => this.update(), 10)
    }

    setSounds()
    {
        this.sounds = {}

        this.sounds.countdown1 = this.game.audio.register({
            path: 'sounds/circuit/countdown/Game Start Countdown 31-1.mp3',
            autoplay: false,
            loop: false,
            volume: 0.5,
            antiSpam: 0.1
        })

        this.sounds.countdown2 = this.game.audio.register({
            path: 'sounds/circuit/countdown/Game Start Countdown 31-2.mp3',
            autoplay: false,
            loop: false,
            volume: 0.5,
            antiSpam: 0.1
        })

        this.sounds.checkpoint = this.game.audio.register({
            path: 'sounds/circuit/checkpoint/Win Score 1.mp3',
            autoplay: false,
            loop: false,
            volume: 0.5,
            antiSpam: 0.1,
            onPlay: (item, reachedCount) =>
            {
                item.rate = 1 + (reachedCount - 1) * 0.06
            }
        })

        this.sounds.finish = this.game.audio.register({
            path: 'sounds/circuit/finish/Big Win Fanfare 2.mp3',
            autoplay: false,
            loop: false,
            volume: 0.5,
            antiSpam: 0.1
        })

        this.sounds.applause = this.game.audio.register({
            path: 'sounds/circuit/applause/huge win.mp3',
            autoplay: false,
            loop: false,
            volume: 0.5,
            antiSpam: 0.1
        })
    }

    onGround({ x, z }, up = 0)
    {
        return new THREE.Vector3(x, this.land.getHeight(x, z) + up, z)
    }

    setStartPosition()
    {
        const place = along('circuit', TRACK.grid)

        this.startPosition = {}
        this.startPosition.position = this.onGround(place, 1)
        this.startPosition.rotation = place.angle - Math.PI * 0.5
    }

    setStartingLights()
    {
        const { x, z, angle } = along('circuit', TRACK.line)
        const geometry = new THREE.SphereGeometry(TRACK.lights.radius, 20, 14)

        this.startingLights = {}
        this.startingLights.items = TRACK.lights.across.map((across) =>
        {
            const glow = uniform(color('#000000'))
            const material = new THREE.MeshBasicNodeMaterial()
            material.outputNode = vec4(glow.add(0.012), 1)

            const mesh = new THREE.Mesh(geometry, material)
            mesh.position.copy(this.onGround({ x: x + Math.cos(angle) * across, z: z - Math.sin(angle) * across }))
            mesh.position.y = this.land.getHeight(x, z) + TRACK.lights.height
            this.game.scene.add(mesh)

            return glow.value
        })

        // As many lamps as asked for, red until the race is on
        this.startingLights.show = (count, isGreen = false) =>
        {
            this.startingLights.items.forEach((light, i) =>
                light.set(i >= count ? '#000000' : isGreen ? '#1dff6a' : '#ff2410').multiplyScalar(isGreen ? 3 : 4)
            )
        }
    }

    setTimer()
    {
        this.timer = {}

        this.timer.visible = true
        this.timer.startTime = 0
        this.timer.elapsedTime = 0
        this.timer.running = false
        this.timer.group = this.model.getObjectByName('refTimer')
        this.timer.group.rotation.y = Math.PI * 0.1
        this.timer.group.visible = false
        this.timer.defaultPosition = this.onGround(TRACK.timer, 2.5)
        this.game.materials.updateObject(this.timer.group)
        this.game.scene.add(this.timer.group)

        // Digits
        {
            this.timer.digits = {}
            this.timer.digits.ratio = 6
            this.timer.digits.height = 32
            this.timer.digits.width = 32 * 6
            
            // Canvas
            const font = `700 ${this.timer.digits.height}px "Nunito"`

            const canvas = document.createElement('canvas')
            canvas.style.position = 'fixed'
            canvas.style.zIndex = 999
            canvas.style.top = 0
            canvas.style.left = 0
            // document.body.append(canvas)

            const context = canvas.getContext('2d')
            context.font = font

            canvas.width = this.timer.digits.height * this.timer.digits.ratio
            canvas.height = this.timer.digits.height

            context.fillStyle = '#000000'
            context.fillRect(0, 0, canvas.width, canvas.height)

            context.font = font
            context.fillStyle = '#ffffff'
            context.textAlign = 'center'
            context.textBaseline = 'middle'
            context.fillText('00:00:000', this.timer.digits.width * 0.5, this.timer.digits.height * 0.5)
            this.timer.digits.context = context

            // Texture
            const texture = new THREE.Texture(canvas)
            texture.minFilter = THREE.LinearFilter
            texture.magFilter = THREE.LinearFilter
            texture.generateMipmaps = false

            this.timer.digits.texture = texture

            // Digits
            const geometry = new THREE.PlaneGeometry(this.timer.digits.ratio, 1)
            const material = new THREE.MeshBasicNodeMaterial({
                alphaMap: this.timer.digits.texture,
                alphaTest: 0.5
            })
            const mesh = new THREE.Mesh(geometry, material)
            mesh.scale.setScalar(0.5)
            this.timer.group.add(mesh)
        }

        // Write
        this.timer.write = (text) =>
        {
            this.timer.digits.context.fillStyle = '#000000'
            this.timer.digits.context.fillRect(0, 0, this.timer.digits.width, this.timer.digits.height)
            
            this.timer.digits.context.fillStyle = '#ffffff'
            this.timer.digits.context.fillText(text, this.timer.digits.width * 0.5, this.timer.digits.height * 0.5)

            this.timer.digits.texture.needsUpdate = true
        }

        // Show
        this.timer.show = () =>
        {
            this.timer.visible = true

            this.timer.write('00:00:000')

            this.timer.group.position.copy(this.game.player.position)
            this.timer.group.position.y += 1.7
            this.timer.group.scale.setScalar(1)

            this.timer.group.visible = true
        }

        // Hide
        this.timer.hide = () =>
        {
            const value = { scale: 1 }

            gsap.to(
                value,
                {
                    scale: 0,
                    duration: 1,
                    ease: 'back.in(2)',
                    onUpdate: () =>
                    {
                        this.timer.group.scale.setScalar(value.scale)
                    },
                    // onComplete: () =>
                    // {
                    //     this.timer.group.visible = false
                    // }
                }
            )
            
            this.timer.visible = false
        }

        // Start
        this.timer.start = () =>
        {
            this.timer.running = true

            this.timer.startTime = this.game.ticker.elapsed
        }

        // End
        this.timer.end = () =>
        {
            this.timer.running = false
            this.timer.elapsedTime = this.game.ticker.elapsed - this.timer.startTime

            const formatedTime = timeToRaceString(this.timer.elapsedTime)
            this.timer.write(formatedTime)

            // End modal
            this.endModal.timeElement.textContent = formatedTime
        }

        // Update
        this.timer.update = () =>
        {
            // Group > Follow car
            const target = this.timer.defaultPosition.clone()

            if(this.state !== CircuitArea.STATE_PENDING)
            {
                target.copy(this.game.player.position)
                target.x -= 2
                target.y += 1.7
                target.z += 1
            }
            
            this.timer.group.position.lerp(target, this.game.ticker.deltaScaled * 5)

            // Digits
            if(this.timer.running)
            {
                this.timer.elapsedTime = this.game.ticker.elapsed - this.timer.startTime
                this.timer.write(timeToRaceString(this.timer.elapsedTime))
            }
        }
    }

    setCheckpoints()
    {
        this.checkpoints = {}
        this.checkpoints.items = []
        this.checkpoints.count = 0
        this.checkpoints.checkRadius = 2
        this.checkpoints.target = null
        this.checkpoints.last = null
        this.checkpoints.reachedCount = 0
        this.checkpoints.timings = []

        // Create checkpoints
        const half = TRACK.half + 0.3

        for(let i = 0; i < TRACK.gates; i++)
        {
            const place = along('circuit', TRACK.line + i / TRACK.gates)
            const checkpoint = {}

            checkpoint.index = i
            checkpoint.position = this.onGround(place, GATE_MIDDLE)
            checkpoint.rotation = place.angle + Math.PI
            checkpoint.scale = half

            // Respawn position, a bit before the gate
            const before = 3
            checkpoint.respawnPosition = this.onGround({
                x: place.x - Math.sin(place.angle) * before,
                z: place.z - Math.cos(place.angle) * before,
            }, 2)

            // Segment
            const [ acrossX, acrossZ ] = [ Math.cos(place.angle) * half, - Math.sin(place.angle) * half ]
            checkpoint.a = new THREE.Vector2(place.x + acrossX, place.z + acrossZ)
            checkpoint.b = new THREE.Vector2(place.x - acrossX, place.z - acrossZ)

            // Set target
            checkpoint.setTarget = () =>
            {
                this.checkpoints.target = checkpoint

                // Mesh
                this.checkpoints.doorTarget.scaleUniform.value = checkpoint.scale
                this.checkpoints.doorTarget.mesh.visible = true
                this.checkpoints.doorTarget.mesh.position.copy(checkpoint.position)
                this.checkpoints.doorTarget.mesh.rotation.y = checkpoint.rotation
                this.checkpoints.doorTarget.mesh.scale.x = checkpoint.scale
            }

            // Reach
            checkpoint.reach = () =>
            {
                // Not target
                if(checkpoint !== this.checkpoints.target)
                    return

                // Confetti
                if(this.game.world.confetti)
                {
                    for(const side of [ checkpoint.a, checkpoint.b ])
                        this.game.world.confetti.pop(new THREE.Vector3(side.x, checkpoint.position.y - GATE_MIDDLE, side.y))
                }

                // Mesh
                this.checkpoints.doorReached.scaleUniform.value = checkpoint.scale
                this.checkpoints.doorReached.mesh.visible = true
                this.checkpoints.doorReached.mesh.position.copy(checkpoint.position)
                this.checkpoints.doorReached.mesh.rotation.y = checkpoint.rotation
                this.checkpoints.doorReached.mesh.scale.x = checkpoint.scale
                
                // Update reach count and last
                this.checkpoints.last = checkpoint
                this.checkpoints.reachedCount++

                // Sound
                this.sounds.checkpoint.play(this.checkpoints.reachedCount)

                // Timings
                this.checkpoints.timings.push(Math.round(this.timer.elapsedTime * 1000))

                // Final checkpoint (start line)
                if(this.checkpoints.reachedCount === this.checkpoints.count + 2)
                {
                    this.finish()
                }

                // Next checkpoint
                else
                {
                    const newTarget = this.checkpoints.items[this.checkpoints.reachedCount % (this.checkpoints.count + 1)]
                    newTarget.setTarget()
                }
            }

            this.checkpoints.count = this.checkpoints.items.length

            // Save
            this.checkpoints.items.push(checkpoint)
        }

        // Checkpoint doors
        const doorIntensity = uniform(2)
        const doorOutputColor = Fn(([doorColor, doorScale]) =>
        {
            const baseUv = uv()

            const squaredUV = baseUv.toVar()
            squaredUV.y.subAssign(this.game.ticker.elapsedScaledUniform.mul(0.2))
            squaredUV.mulAssign(vec2(
                doorScale,
                1
            ).mul(2))

            const stripes = squaredUV.x.add(squaredUV.y).fract().step(0.5)

            const alpha = baseUv.y.oneMinus().mul(stripes)

            return vec4(doorColor.mul(doorIntensity), alpha)
        })

        const doorGeometry = new THREE.PlaneGeometry(2, 2)

        {
            this.checkpoints.doorTarget = {}
            this.checkpoints.doorTarget.scaleUniform = uniform(2)
            this.checkpoints.doorTarget.color = uniform(color('#32ffc1'))

            const material = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide })
            material.outputNode = doorOutputColor(this.checkpoints.doorTarget.color, this.checkpoints.doorTarget.scaleUniform)
            
            const mesh = new THREE.Mesh(doorGeometry, material)
            mesh.scale.x = 1
            mesh.castShadow = false
            mesh.receiveShadow = false
            mesh.material = material
            mesh.visible = false
            this.game.scene.add(mesh)

            this.checkpoints.doorTarget.mesh = mesh
        }

        {
            this.checkpoints.doorReached = {}
            this.checkpoints.doorReached.scaleUniform = uniform(2)
            this.checkpoints.doorReached.color = uniform(color('#cbff62'))
            
            const material = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide })
            material.outputNode = doorOutputColor(this.checkpoints.doorReached.color, this.checkpoints.doorReached.scaleUniform)
            
            const mesh = new THREE.Mesh(doorGeometry, material)
            mesh.scale.x = 1
            mesh.castShadow = false
            mesh.receiveShadow = false
            mesh.material = material
            mesh.visible = false
            this.game.scene.add(mesh)

            this.checkpoints.doorReached.mesh = mesh
        }

        // Debug
        if(this.game.debug.active)
        {
            const debugPanel = this.debugPanel.addFolder({ title: 'checkpoints' })
            this.game.debug.addThreeColorBinding(debugPanel, this.checkpoints.doorTarget.color.value, 'targetColor')
            this.game.debug.addThreeColorBinding(debugPanel, this.checkpoints.doorReached.color.value, 'reachedColor')
            
            debugPanel.addBinding(doorIntensity, 'value', { label: 'intensity', min: 0, max: 5, step: 0.01 })
        }
    }

    setResetObjects()
    {
        const cone = this.model.getObjectByName('refObjectsPhysicalDynamic001')

        this.resetObjects = {}
        this.resetObjects.items = TRACK.cones.map(({ x, z }, i) =>
        {
            const model = cone.clone()
            model.rotation.y = i

            return this.game.objects.addFromModel(model, {}, {
                position: this.onGround({ x, z }, 1),
                rotation: model.quaternion,
                sleeping: true,
                mass: cone.userData.mass,
            })
        })

        this.resetObjects.reset = () =>
        {
            for(const object of this.resetObjects.items)
                this.game.objects.resetObject(object)
        }
    }

 
    
    setInteractivePoint()
    {
        this.interactivePoint = addButton(this.onGround(TRACK.button, 1.5), 'Start race!', () =>
        {
            // Sound
            const sound = this.game.audio.groups.get('click')
            if(sound)
                sound.play(true)

            this.restart()
        })
    }

    setStartAnimation()
    {
        this.startAnimation = {}
        this.startAnimation.timeline = gsap.timeline({ paused: true })
        this.startAnimation.interDuration = 2
        this.startAnimation.endCallback = null

        this.startAnimation.timeline.add(() =>
        {
            this.sounds.countdown1.play()
            this.startingLights.show(1)
        })
        this.startAnimation.timeline.add(gsap.delayedCall(this.startAnimation.interDuration, () =>
        {
            this.sounds.countdown1.play()
            this.startingLights.show(2)
        }))
        this.startAnimation.timeline.add(gsap.delayedCall(this.startAnimation.interDuration, () =>
        {
            this.sounds.countdown1.play()
            this.startingLights.show(3)
        }))
        this.startAnimation.timeline.add(gsap.delayedCall(this.startAnimation.interDuration, () =>
        {
            this.sounds.countdown2.play()
            this.startingLights.show(3, true)

            if(typeof this.startAnimation.endCallback === 'function')
                this.startAnimation.endCallback()
        }))
        this.startAnimation.timeline.add(gsap.delayedCall(this.startAnimation.interDuration, () =>
        {
        }))

        this.startAnimation.start = (endCallback) =>
        {
            this.startAnimation.endCallback = endCallback
            this.startAnimation.timeline.seek(0)
            this.startAnimation.timeline.play()
        }
    }

    setRespawn()
    {
        this.game.inputs.addActions([
            { name: 'circuitRestart', categories: [ 'racing' ], keys: [ 'Keyboard.KeyR', 'Gamepad.select' ] },
        ])

        // Reset
        this.game.inputs.events.on('circuitRestart', (action) =>
        {
            if(action.active)
                this.restart()
        })
    }

    respawn()
    {
        if(this.state !== CircuitArea.STATE_RUNNING)
            return

        // Player > Lock
        this.game.player.state = Player.STATE_LOCKED

        // Respawn position and rotation
        const position = new THREE.Vector3()
        let rotation = 0

        if(this.checkpoints.last)
        {
            position.copy(this.checkpoints.last.respawnPosition)
            rotation = this.checkpoints.last.rotation + Math.PI * 0.5
        }
        else
        {
            position.copy(this.startPosition.position)
            rotation = this.startPosition.rotation
        }
    
        this.game.overlay.show(() =>
        {
            // Player > Unlock
            gsap.delayedCall(2, () =>
            {
                this.game.player.state = Player.STATE_DEFAULT
            })

            // Update physical vehicle
            this.game.physicalVehicle.moveTo(
                position,
                rotation
            )
            
            this.game.overlay.hide()
        })
    }

    setBounds()
    {
        this.bounds = {}
        this.bounds.threshold = - 0.2
        this.bounds.isOut = false
    }

    setAirDancers()
    {
        const model = this.model.getObjectByName('refAirDancers')
        const height = 5
        const material = model.material.clone()

        const rotation = float(0).toVarying()
        const intensity = float(0).toVarying()
        
        material.positionNode = Fn(() =>
        {
            const newPosition = positionGeometry.toVar()

            const localTime = this.game.ticker.elapsedScaledUniform

            intensity.assign(
                localTime
                    .mul(0.34)
                    .sub(positionGeometry.y.div(height * 2))
                    .fract()
                    .sub(0.5)
                    .mul(2)
                    .abs()
            )

            const heightFade = positionGeometry.y.div(height)

            const rotation1 = sin(localTime.mul(0.678)).mul(0.7)
            const rotation2 = sin(localTime.mul(1.4)).mul(0.35)
            const rotation3 = sin(localTime.mul(2.4)).mul(0.2)
            rotation.assign(add(rotation1, rotation2, rotation3).mul(heightFade).mul(intensity).mul(this.game.wind.strength.remap(0, 1, 0.25, 1)))

            const rotationCenter = vec2(0, 0)
            newPosition.xy.assign(rotateUV(newPosition.xy, rotation, rotationCenter))
            
            return newPosition
        })()

        material.normalNode = Fn(() =>
        {
            const newNormalGeometry = normalGeometry.toVar()
            newNormalGeometry.xy.assign(rotateUV(newNormalGeometry.xy, rotation, vec2(0)))
            return newNormalGeometry
        })()

        for(const place of TRACK.dancers)
        {
            const dancer = new THREE.Mesh(model.geometry, material)
            dancer.position.copy(this.onGround(place))
            dancer.rotation.y = FACING
            dancer.castShadow = true
            dancer.receiveShadow = true
            this.game.scene.add(dancer)
        }
    }

    setLeaderboard()
    {
        const flags = new Map()

        this.leaderboard = {}
        this.leaderboard.maxTime = 0
        this.leaderboard.scores = null

        const { x, z } = TRACK.leaderboard
        const place = { ...TRACK.leaderboard, y: this.land.getHeight(x, z) + TRACK.leaderboard.clearance }
        this.leaderboard.board = new Board(place, 130, (context, width, height) =>
        {
            const { scores } = this.leaderboard

            context.fillStyle = '#0f1418'
            context.fillRect(0, 0, width, height)
            context.fillStyle = '#b3221c'
            context.fillRect(0, 0, width, height * 0.13)

            write(context, 'Best laps today', width * 0.05, height * 0.068, height * 0.065)
            if(this.resetTime.finalFormatedTime)
                write(context, `Reset ${this.resetTime.finalFormatedTime}`, width * 0.95, height * 0.07, height * 0.036, { align: 'right', light: true })

            if(!scores?.length)
            {
                write(context, scores ? 'Nobody yet. Be the first!' : 'Offline', width * 0.5, height * 0.56, height * 0.06, { align: 'center', color: scores ? '#ffffff' : '#ff87a2', light: true })
                return
            }

            scores.forEach(([ tag, countryCode, duration ], i) =>
            {
                const y = height * (0.19 + i * 0.083)
                const style = { color: [ '#ffd166', '#e3e8ec', '#e59f6a' ][i] ?? '#aeb8bf' }
                if(i % 2 === 0)
                {
                    context.fillStyle = '#1a2126'
                    context.fillRect(0, y - height * 0.0415, width, height * 0.083)
                }
                write(context, `${i + 1}`, width * 0.12, y, height * 0.05, { ...style, align: 'right' })
                if(flags.get(countryCode)?.complete)
                    context.drawImage(flags.get(countryCode), width * 0.18, y - height * 0.027, height * 0.08, height * 0.054)
                write(context, tag, width * 0.35, y, height * 0.05, style)
                write(context, timeToRaceString(duration / 1000), width * 0.94, y, height * 0.05, { ...style, align: 'right' })
            })
        })

        this.leaderboard.update = (scores = null) =>
        {
            this.leaderboard.scores = scores
            this.leaderboard.maxTime = Math.max(0, ...(scores ?? []).map(score => score[2]))

            for(const [ , countryCode ] of scores ?? [])
            {
                const country = this.menu.inputFlag.countries.get(countryCode)
                if(!country || flags.has(countryCode))
                    continue

                const image = new Image()
                image.onload = () => this.leaderboard.board.paint()
                image.src = country.imageUrl
                flags.set(countryCode, image)
            }

            this.leaderboard.board.paint()
        }
    }

    setResetTime()
    {
        this.resetTime = {}
        this.resetTime.interval = null
        this.resetTime.resetTime = null
        this.resetTime.finalFormatedTime = null

        this.resetTime.activate = (resetTime = 0) =>
        {
            this.resetTime.resetTime = resetTime

            clearInterval(this.resetTime.interval)
            this.resetTime.interval = setInterval(this.resetTime.update, 1000)
            this.resetTime.update()
        }

        this.resetTime.deactivate = () =>
        {
            clearInterval(this.resetTime.interval)
            this.resetTime.finalFormatedTime = null
        }

        const dayDuration = 24 * 60 * 60 * 1000

        this.resetTime.update = () =>
        {
            const timeToReset = dayDuration - (Date.now() - this.resetTime.resetTime) % dayDuration
            const formatedTime = timeToReadableString(timeToReset / 1000, true, true, false)
            const finalFormatedTime = formatedTime === '' ? 'now' : `in ${formatedTime}`

            if(finalFormatedTime === this.resetTime.finalFormatedTime)
                return

            this.resetTime.finalFormatedTime = finalFormatedTime
            this.leaderboard.board.paint()

            if(this.menu.instance.isOpen)
                this.menu.resetTimeElement.textContent = finalFormatedTime
        }
    }

    setPodium()
    {
        const { x, z, steps, width } = TRACK.podium
        const ground = this.land.getHeight(x, z)
        const toCamera = Math.SQRT1_2

        this.podium = {}
        this.podium.position = new THREE.Vector3(x, ground + steps[1] + 1, z)
        this.podium.rotation = - Math.PI * 0.25 // Nose to the camera
        this.podium.viewFocusPosition = new THREE.Vector3(x, 0, z)
        this.podium.confettiIndex = 0
        this.podium.confettiPositions = [ - 1, 1 ].map(side => this.onGround({
            x: x + (side * width * 1.5 + 1.5) * toCamera,
            z: z + (- side * width * 1.5 + 1.5) * toCamera,
        }))

        // Places on the front of the steps
        steps.forEach((height, i) =>
        {
            const side = (i - 1) * width
            const board = {
                x: x + side * toCamera + (TRACK.podium.depth / 2 + 0.02) * toCamera,
                y: ground + 0.06,
                z: z - side * toCamera + (TRACK.podium.depth / 2 + 0.02) * toCamera,
                angle: FACING, lean: 0, width: 1.2, height: height - 0.1,
            }
            new Board(board, 160, (context, wide, tall) =>
            {
                context.fillStyle = TRACK.podium.colors[i]
                context.fillRect(0, 0, wide, tall)
                write(context, `${[ 2, 1, 3 ][i]}`, wide / 2, tall * 0.54, tall * 0.86, { align: 'center' })
            })
        })

        this.podium.popConfetti = () =>
        {
            if(!this.game.world.confetti)
                return

            this.game.world.confetti.pop(this.podium.confettiPositions[this.podium.confettiIndex % 2])
            this.podium.confettiIndex++

            if(!this.game.view.focusPoint.isTracking)
                gsap.delayedCall(2 + Math.random() * 3, () => this.podium.popConfetti())
        }

        this.podium.show = () =>
        {
            this.game.view.focusPoint.isTracking = false
            this.game.view.focusPoint.position.copy(this.podium.viewFocusPosition)
            this.podium.popConfetti()
        }
    }

    setMenu()
    {
        this.menu = {}
        this.menu.instance = this.game.menu.items.get('circuit')
        this.menu.resetTimeElement = this.menu.instance.contentElement.querySelector('.js-reset-time')
        this.menu.leaderboardContainerElement = this.menu.instance.contentElement.querySelector('.js-leaderboard-container')
        this.menu.leaderboardElement = this.menu.leaderboardContainerElement.querySelector('.js-leaderboard tbody')
        this.menu.racingButtons = this.menu.instance.contentElement.querySelector('.js-racing-buttons')
        this.menu.leaderboardNeedsUpdate = false

        this.menu.instance.events.on('open', () =>
        {
            if(this.menu.leaderboardNeedsUpdate)
                this.menu.updateLeaderboard(this.menu.leaderboardNeedsUpdate)
        })

        this.menu.updateLeaderboard = (scores = null) =>
        {
            // Menu not open => Set flag
            if(!this.menu.instance.isOpen)
            {
                this.menu.leaderboardNeedsUpdate = scores
            }

            // Menu open => Update content
            else
            {
                let html = ''
                let rank = 1
                
                for(const score of scores)
                {
                    let flag = ''
                    const country = this.menu.inputFlag.countries.get(score[1])

                    if(country)
                        flag = /* html */`<img width="27" height="18" src="${country.imageUrl}" loading="lazy">`

                    html += /* html */`
                        <tr>
                            <td>${rank}</td>
                            <td>${flag}</td>
                            <td>${score[0]}</td>
                            <td>${timeToRaceString(score[2] / 1000)}</td>
                        </tr>
                    `

                    rank++
                }

                this.menu.leaderboardElement.innerHTML = html

                if(scores.length)
                    this.menu.leaderboardContainerElement.classList.remove('has-no-score')
                else
                    this.menu.leaderboardContainerElement.classList.add('has-no-score')

                this.menu.leaderboardNeedsUpdate = false
            }
        }
        
        // Restart button
        const restartElement = this.menu.instance.contentElement.querySelector('.js-button-restart')
        restartElement.addEventListener('click', (event) =>
        {
            event.preventDefault()

            this.restart()
            this.game.menu.close()
        })

        // End button
        const endElement = this.menu.instance.contentElement.querySelector('.js-button-end')
        endElement.addEventListener('click', (event) =>
        {
            event.preventDefault()

            if(this.state === CircuitArea.STATE_RUNNING || this.state === CircuitArea.STATE_STARTING)
                this.finish(true)
            
            this.game.menu.close()
        })

        // Controls button
        const controlsElement = this.menu.instance.contentElement.querySelector('.js-button-controls')
        controlsElement.addEventListener('click', (event) =>
        {
            event.preventDefault()
            
            this.game.menu.open('controls')
        })

        // Reset time
        this.menu.instance.events.on('open', () =>
        {
            if(this.resetTime.finalFormatedTime)
                this.menu.resetTimeElement.textContent = this.resetTime.finalFormatedTime
        })
    }

    setEndModal()
    {
        this.endModal = {}
        this.endModal.instance = this.game.modals.items.get('circuit-end')
        this.endModal.timeElement = this.endModal.instance.element.querySelector('.js-time')
        
        // Restart button
        const restartElement = this.endModal.instance.element.querySelector('.js-button-restart')
        restartElement.addEventListener('click', (event) =>
        {
            event.preventDefault()

            this.restart()
            this.game.modals.close()
        })

        this.menu.inputGroup = this.endModal.instance.element.querySelector('.js-input-group')
        this.menu.input = this.menu.inputGroup.querySelector('.js-input')

        const sanatize = (text = '', trim = false, limit = false, stripNonLetter = false, toUpper = false) =>
        {
            let sanatized = text
            if(trim)
                sanatized = sanatized.trim()

            if(stripNonLetter)
                sanatized = sanatized.replace(/[^a-z]/gi, '')
            
            if(limit)
                sanatized = sanatized.substring(0, 3)

            if(toUpper)
                sanatized = sanatized.toUpperCase()

            return sanatized
        }

        const submit = () =>
        {
            const sanatized = sanatize(this.menu.input.value, true, true, true, true)
            
            if(sanatized.length === 3 && this.game.server.connected)
            {
                // Insert
                this.game.server.send({
                    type: 'circuitInsert',
                    countryCode: this.menu.inputFlag.country ? this.menu.inputFlag.country.code : '',
                    tag: sanatized,
                    duration: Math.round(this.timer.elapsedTime * 1000),
                    checkpointTimings: this.checkpoints.timings
                })

                // Achievement
                this.game.achievements.setProgress('circuitLeaderboard', 1)

                // Close modal
                this.game.modals.close()
            }
        }

        const updateGroup = () =>
        {
            if(this.menu.input.value.length === 3 && this.game.server.connected)
                this.menu.inputGroup.classList.add('is-valide')
            else
                this.menu.inputGroup.classList.remove('is-valide')
        }

        this.menu.input.addEventListener('input', () =>
        {
            const sanatized = sanatize(this.menu.input.value, false, true, true, true)
            this.menu.input.value = sanatized
            updateGroup()
        })

        this.menu.inputGroup.addEventListener('submit', (event) =>
        {
            event.preventDefault()

            submit()
        })

        this.menu.instance.events.on('closed', () =>
        {
            this.menu.input.value = ''
            updateGroup()
            this.menu.inputFlag.close()
        })
            
        this.game.server.events.on('connected', () =>
        {
            updateGroup()
        })

        this.game.server.events.on('disconnected', () =>
        {
            updateGroup()
        })

        /**
         * Flag
         */
        this.menu.inputFlag = new InputFlag(this.menu.inputGroup.querySelector('.js-input-flag'))
    }

    restart()
    {
        if(this.state === CircuitArea.STATE_STARTING)
            return

        // Timer
        this.timer.end()
            
        // State
        this.state = CircuitArea.STATE_STARTING

        // Interactive point
        this.interactivePoint.hide()

        // Player > Lock
        this.game.player.state = Player.STATE_LOCKED

        // Inputs filters
        this.game.inputs.filters.clear()
        this.game.inputs.filters.add('racing')

        // Starting timeline
        this.startAnimation.timeline.pause()

        // Overlay > Show
        this.game.overlay.show(() =>
        {
            // Menu buttons
            this.menu.racingButtons.classList.add('is-active')

            // Update physical vehicle
            this.game.physicalVehicle.moveTo(
                this.startPosition.position,
                this.startPosition.rotation
            )

            // Starting lights
            this.startingLights.show(0)

            // Checkpoints
            this.checkpoints.doorReached.mesh.visible = false
            this.checkpoints.doorTarget.mesh.visible = false

            this.checkpoints.items[0].setTarget()

            this.checkpoints.reachedCount = 0
            this.checkpoints.last = null

            this.checkpoints.timings = []

            // Objects
            this.resetObjects.reset()

            // Crates (all crates in the world?)
            this.game.world.explosiveCrates?.reset()

            // Weather
            this.game.weather.override.start(
                {
                    humidity: 0,
                    electricField: 0,
                    clouds: 0,
                    wind: 0
                },
                0
            )
    
            // Day cycles
            this.game.dayCycles.override.start(
                {
                    progress: 0.85,
                    fogNearRatio: 0.65,
                    fogFarRatio: 1.25
                },
                0
            )

            // Timer
            this.timer.show()

            // Overlay > Hide
            this.game.overlay.hide(() =>
            {
                // State
                this.state = CircuitArea.STATE_RUNNING

                // Start animation
                this.startAnimation.start(() =>
                {
                    // Player > Unlock
                    this.game.player.state = Player.STATE_DEFAULT

                    this.timer.start()
                })

            })
        })
    }

    setData()
    {
        // Server message event
        this.game.server.events.on('message', (data) =>
        {
            // Init and insert
            if(data.type === 'init')
            {
                this.resetTime.activate(data.circuitResetTime)
                this.leaderboard.update(data.circuitLeaderboard)
                this.menu.updateLeaderboard(data.circuitLeaderboard)
            }
            else if(data.type === 'circuitUpdate')
            {
                this.leaderboard.update(data.circuitLeaderboard)
                this.menu.updateLeaderboard(data.circuitLeaderboard)
            }
        })

        // Server disconnected
        this.game.server.events.on('disconnected', () =>
        {
            this.resetTime.deactivate()
            this.leaderboard.update(null)
            this.menu.updateLeaderboard(null)
        })

        // Message already received
        if(this.game.server.initData)
        {
            this.resetTime.activate(this.game.server.initData.circuitResetTime)
            this.leaderboard.update(this.game.server.initData.circuitLeaderboard)
            this.menu.updateLeaderboard(this.game.server.initData.circuitLeaderboard)
        }
    }

    finish(forced = false)
    {
        // Not running
        if(this.state !== CircuitArea.STATE_RUNNING)
            return
            
        // State
        this.state = CircuitArea.STATE_ENDING
        
        // Timer
        this.timer.end()
        if(forced)
            this.timer.hide()

        // Checkpoints
        this.checkpoints.target = null
        this.checkpoints.doorTarget.mesh.visible = false

        // Sound
        if(!forced)
        {
            this.sounds.finish.play()
        }

        gsap.delayedCall(forced ? 1 : 4, () =>
        {
            // Overlay > Show
            this.game.overlay.show(() =>
            {
                // State
                this.state = CircuitArea.STATE_PENDING

                // Menu buttons
                this.menu.racingButtons.classList.remove('is-active')

                // Interactive point
                this.interactivePoint.show()

                // Inputs filters
                this.game.inputs.filters.clear()
                this.game.inputs.filters.add('wandering')
                
                // Update physical vehicle
                const place = forced ? this.game.respawns.getByName('circuit') : this.podium
                this.game.physicalVehicle.moveTo(place.position, place.rotation)

                // Weather and day cycles
                this.game.weather.override.end(0)
                this.game.dayCycles.override.end(0)

                // Checkpoints
                this.checkpoints.doorReached.mesh.visible = false
                this.checkpoints.doorTarget.mesh.visible = false

                // Starting lights
                this.startingLights.show(0)

                // Crates (all crates in the world?)
                this.game.world.explosiveCrates?.reset()

                // Podium => Show
                if(!forced)
                    this.podium.show()

                // Achievement
                if(!forced)
                {
                    this.game.achievements.setProgress('circuitFinish', 1)

                    if(this.timer.elapsedTime < TRACK.fast)
                        this.game.achievements.setProgress('circuitFinishFast', 1)
                }

                // Sound
                if(!forced)
                {
                    gsap.delayedCall(2, () =>
                    {
                        this.sounds.applause.play()
                    })
                }

                // Circuit en modal (if server connected)
                if(this.game.server.connected && !forced)
                {
                    gsap.delayedCall(1, () =>
                    {
                        // In top 10
                        if(this.leaderboard.scores === null || this.leaderboard.scores.length < 10 || this.timer.elapsedTime * 1000 < this.leaderboard.maxTime)
                            this.endModal.instance.element.classList.add('is-top-10')
                        else
                            this.endModal.instance.element.classList.remove('is-top-10')
                        
                        this.game.modals.open('circuit-end')
                    })
                }

                // Overlay > Hide
                this.game.overlay.hide(() =>
                {
                    // State
                    this.state = CircuitArea.STATE_PENDING
                })
            })
        })
    }

    update()
    {
        if(this.state === CircuitArea.STATE_RUNNING)
        {
            // Checkpoints
            for(const checkpoint of this.checkpoints.items)
            {
                const intersections = segmentCircleIntersection(
                    checkpoint.a.x,
                    checkpoint.a.y,
                    checkpoint.b.x,
                    checkpoint.b.y,
                    this.game.player.position2.x,
                    this.game.player.position2.y,
                    this.checkpoints.checkRadius
                )

                if(intersections.length)
                    checkpoint.reach()
            }

            // If out of bounds
            if(this.game.player.position.y < this.bounds.threshold)
            {
                if(!this.bounds.isOut)
                {
                    this.bounds.isOut = true
                    this.respawn()
                }
            }
            else
            {
                this.bounds.isOut = false
            }
        }

        // Timer
        this.timer.update()
    }
}
