import * as THREE from 'three/webgpu'
import gsap from 'gsap'
import { cameraPosition, float, Fn, mix, uniform } from 'three/tsl'
import { Events } from './Events.js'
import { Game } from './Game.js'
import { clamp, lerp, remapClamp } from './utilities/maths.js'
import { follow, followAngle, followEither, getAhead, getClearPitch, getHeading, getLens, getNextSeat, parseSeat } from './utilities/seats.js'
import { wrapAngle } from './utilities/viewAngle.js'

const KEY = 'viewSeat'
const PHI = Math.PI * 0.415
const PHI_EDGES = { min: Math.PI * 0.12, max: Math.PI * 0.49 }
const LENSES = { behind: { slow: 50, fast: 68 }, bonnet: { slow: 60, fast: 80 } }

/** How far the camera sees, where the middle of the detailed part is and how much larger it gets */
export const SIGHT = { camera: 520, ahead: 14, growth: 0.65 }

/** Around the car, ahead and to the side: what can be on the screen */
const CORNERS = [ [ - 25, 20 ], [ - 25, - 20 ], [ 150, - 130 ], [ 150, 130 ] ]

const forward = new THREE.Vector3()
const offset = new THREE.Vector3()
const target = new THREE.Vector3()
const soon = new THREE.Vector3()
const eyeQuaternion = new THREE.Quaternion()
const eyePosition = new THREE.Vector3()
const turned = new THREE.Euler(0, 0, 0, 'YXZ')

/**
 * The view of a racing game: low behind the car or on its bonnet, with the road ahead up to the horizon.
 * It lies over the view from above, which goes on underneath, and blends with it by its weight
 */
export class DriveView
{
    constructor(view)
    {
        this.game = Game.getInstance()
        this.view = view
        this.events = new Events()

        this.seat = 'top'
        this.wanted = parseSeat(localStorage.getItem(KEY)) // Taken once the flight at the start is over
        this.shift = { value: 0 } // From above to the car
        this.lean = { value: 0 } // From behind it to its bonnet
        this.weight = 0
        this.open = uniform(0) // For sky and haze

        /** Rain, wind and trails are as thick as they look right from above. Next to the camera they have to be finer */
        this.slimNode = Fn(([ position ]) => mix(float(1), position.distance(cameraPosition).div(26).clamp(0.12, 1), this.open))

        this.theta = 0
        this.height = 0
        this.pace = 0 // How far the speed has moved the camera away, 0 to 1
        this.lift = 0 // By how much it looks from higher up because of a hill
        this.hidden = 0 // How much something is between it and the car, 0 to 1. What it is opens up, see Nature
        this.look = { theta: 0, phi: PHI, stick: { x: 0, y: 0 } }
        this.zoom = 0.45
        this.pitch = 0
        this.tilt = 0
        this.lens = LENSES.behind.slow
        this.isPlaced = false
        this.car = new THREE.Vector3()

        this.position = new THREE.Vector3()
        this.quaternion = new THREE.Quaternion()
        this.dummy = new THREE.PerspectiveCamera()

        this.setInputs()
    }

    get isActive()
    {
        return this.seat !== 'top'
    }

    setInputs()
    {
        const { inputs } = this.game

        inputs.addActions([
            { name: 'viewSeat', categories: [ 'wandering', 'racing' ], keys: [ 'Keyboard.KeyV' ] },
        ])

        inputs.events.on('viewSeat', (action) =>
        {
            if(action.active)
                this.next()
        })
    }

    next()
    {
        this.setSeat(getNextSeat(this.seat))
    }

    /** The seat of the last visit, once the car has landed */
    start()
    {
        if(this.wanted !== this.seat)
            gsap.delayedCall(1.6, () => this.setSeat(this.wanted))
    }

    setSeat(seat)
    {
        if(seat === this.seat)
            return

        const wasActive = this.isActive
        this.seat = this.wanted = seat
        localStorage.setItem(KEY, seat)

        this.look.theta = 0
        this.look.phi = PHI
        this.view.focusPoint.isTracking = true

        if(this.isActive)
        {
            gsap.to(this.lean, { value: seat === 'bonnet' ? 1 : 0, duration: wasActive ? 0.6 : 0, ease: 'power2.inOut', overwrite: true })

            if(!wasActive && this.weight === 0)
                this.isPlaced = false
        }

        // The blur at the top and bottom makes a toy of the island, and here the player sits in it
        if(!this.view.cinematic.active)
            gsap.to(this.game.rendering.cheapDOFPass.strength, { value: this.isActive ? 0 : 1, duration: 1.1, ease: 'power2.inOut', overwrite: true })

        gsap.to(this.shift, { value: this.isActive ? 1 : 0, duration: 1.1, ease: 'power2.inOut', overwrite: true })
        this.events.trigger('change', [ seat ])
    }

    /** By the mouse. It stays, relative to the car, until another seat is taken */
    turn(x, y)
    {
        const { sensitivity } = this.view.angle
        this.look.theta = wrapAngle(this.look.theta - x * sensitivity.theta)
        this.look.phi = clamp(this.look.phi - y * sensitivity.phi, PHI_EDGES.min, PHI_EDGES.max)
    }

    pull(amount)
    {
        this.zoom = clamp(this.zoom + amount, 0, 1)
    }

    update(delta)
    {
        this.weight = this.shift.value * (1 - this.view.cinematic.progress)
        this.open.value = clamp(this.weight * 1.6 - 0.3, 0, 1)

        if(this.weight === 0)
            return

        const { physicalVehicle: vehicle, inputs, cars } = this.game
        const car = cars.current
        const isJump = this.car.distanceTo(vehicle.position) > 12
        this.car.copy(vehicle.position)

        const heading = getHeading(vehicle, this.theta)

        if(!this.isPlaced || isJump)
        {
            this.isPlaced = true
            this.theta = heading
            this.height = this.car.y
            this.pitch = this.tilt = 0
            this.lift = null
        }

        // The stick looks around for as long as it is held
        const { right } = inputs.gamepad.joysticks
        this.look.stick.x = follow(this.look.stick.x, right.active ? - right.x * Math.PI * 0.8 : 0, 10, delta)
        this.look.stick.y = follow(this.look.stick.y, right.active ? right.y * 0.3 : 0, 10, delta)

        this.theta = followAngle(this.theta, heading, 7, delta)
        this.height = follow(this.height, this.car.y, 9 + vehicle.xzSpeed * 0.35, delta)

        // Speed makes the picture wider along the road. It comes fast and goes slowly: every bend would pump otherwise
        const ahead = getAhead(this.look.theta + this.look.stick.x)
        const speed = vehicle.xzSpeed * lerp(ahead, 1, this.lean.value)
        const behind = getLens(speed, LENSES.behind)
        const bonnet = getLens(speed, LENSES.bonnet)
        const nitro = vehicle.nitro.burning ? 7 * lerp(ahead, 1, this.lean.value) : 0
        this.lens = followEither(this.lens, lerp(behind, bonnet, this.lean.value) + nitro, 4, 1, delta)
        this.pace = followEither(this.pace, remapClamp(speed, 5, 55, 0, 1), 4, 1, delta)

        this.updateBehind(vehicle, car, ahead, delta)

        if(this.lean.value > 0)
        {
            this.updateBonnet(vehicle, car, delta)
            this.position.lerp(eyePosition, this.lean.value)
            this.quaternion.slerp(eyeQuaternion, this.lean.value)
        }
    }

    /**
     * The camera keeps its distance, whatever is at the side of the road: going closer for every palm and house
     * would pump the car up and down. Walls open up instead, and over hills it looks from higher up
     */
    updateBehind(vehicle, car, ahead, delta)
    {
        const size = car.shot.distance / 9
        const theta = this.theta + this.look.theta + this.look.stick.x
        const phi = clamp(this.look.phi + this.look.stick.y, PHI_EDGES.min, PHI_EDGES.max)
        const length = lerp(8.2, 4.6, this.zoom) * size * (1 + this.pace * 0.18 + this.view.zoom.kick * 0.35 * ahead)

        target.set(this.car.x, this.height + 0.75 * size, this.car.z)

        // Here and where the car is about to be
        const clear = Math.min(...[ 0, 0.25, 0.5 ].map((time) => this.getClear(soon.copy(target).addScaledVector(vehicle.velocity, time), theta, phi, length)))
        this.lift = followEither(this.lift ?? phi - clear, phi - clear, 7, 1.5, delta)

        offset.setFromSphericalCoords(1, phi - this.lift, theta)
        this.position.copy(target).addScaledVector(offset, length)
        this.position.y = Math.max(this.position.y, this.getGround(this.position.x, this.position.z) + 0.3)
        this.hidden = followEither(this.hidden, this.isFree(target, offset, length) ? 0 : 1, 7, 3, delta)

        // Past the car, where the road is
        const flat = Math.hypot(offset.x, offset.z)
        target.x -= offset.x / flat * 3
        target.z -= offset.z / flat * 3
        target.y += 0.1

        this.dummy.position.copy(this.position)
        this.dummy.lookAt(target)
        this.quaternion.copy(this.dummy.quaternion)
    }

    getGround(x, z)
    {
        return Math.max(this.game.land.getHeight(x, z), this.game.water.surfaceElevation)
    }

    /** From where the ground is neither above the camera nor in between */
    getClear(from, theta, phi, distance)
    {
        return getClearPitch(phi, PHI_EDGES.min, (pitch) =>
        {
            const flat = Math.sin(pitch) * distance
            return [ 0.5, 0.75, 1 ].every((share) =>
                from.y + Math.cos(pitch) * distance * share > this.getGround(from.x + Math.sin(theta) * flat * share, from.z + Math.cos(theta) * flat * share) + 0.5 * share)
        })
    }

    /** Nothing solid between the car and the camera */
    isFree(from, direction, distance)
    {
        const { RAPIER, physics } = this.game
        this.ray ??= new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 })
        Object.assign(this.ray.origin, { x: from.x, y: from.y, z: from.z })
        Object.assign(this.ray.dir, { x: direction.x, y: direction.y, z: direction.z })

        const { all } = physics.groups
        return !physics.world.castRay(this.ray, distance + 0.4, true, RAPIER.QueryFilterFlags.ONLY_FIXED, all << 16 | all)
    }

    /** On the car, but bumps shake it more than the picture */
    updateBonnet(vehicle, car, delta)
    {
        forward.copy(vehicle.forward)
        this.pitch = follow(this.pitch, Math.asin(clamp(forward.y, - 1, 1)) * 0.75, 14, delta)
        this.tilt = follow(this.tilt, Math.asin(clamp(vehicle.sideward.y, - 1, 1)) * 0.6, 10, delta)

        const heading = Math.hypot(forward.x, forward.z) < 0.3 ? this.theta : Math.atan2(- forward.x, - forward.z)
        const phi = this.look.phi + this.look.stick.y - PHI

        turned.set(this.pitch - 0.05 + phi, heading + this.look.theta + this.look.stick.x, this.tilt)
        eyeQuaternion.setFromEuler(turned)
        eyePosition.set(car.eye[0], car.eye[1], 0).applyQuaternion(vehicle.quaternion).add(this.car)
    }

    applyToCamera(camera)
    {
        if(this.weight === 0)
            return

        camera.position.lerp(this.position, this.weight)
        camera.quaternion.slerp(this.quaternion, this.weight)
        camera.rotateZ(this.view.roll.value * this.weight * 0.6)
    }

    /** Grass, shadows and moving things belong ahead of the camera, not around the car */
    applyToArea(camera, area)
    {
        const { weight } = this
        if(weight === 0)
            return

        camera.getWorldDirection(forward)
        const flat = Math.hypot(forward.x, forward.z) || 1
        const x = this.view.focusPoint.smoothedPosition.x + forward.x / flat * SIGHT.ahead
        const z = this.view.focusPoint.smoothedPosition.z + forward.z / flat * SIGHT.ahead
        area.position.x = lerp(area.position.x, x, weight)
        area.position.z = lerp(area.position.z, z, weight)

        // Places that can be on the screen
        CORNERS.forEach(([ along, across ], index) =>
        {
            const { offseted } = area.quad2[index]
            offseted.x = this.car.x + (forward.x * along - forward.z * across) / flat
            offseted.y = this.car.z + (forward.z * along + forward.x * across) / flat
        })
    }
}
