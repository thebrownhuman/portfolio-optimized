import * as THREE from 'three/webgpu'
import { Game } from '../../Game.js'
import { SheetMetal, splitFaces, weld } from './sheetMetal.js'
import { LOOSE_PARTS, sortPieces } from './looseParts.js'
import { CRASH, getBoxDistance, getDent, getPull, getStrength, isLanding } from './crash.js'
import { CHIP, SPARK } from '../effects/Bits.js'
import { DUST, SOOT, STEAM } from '../effects/Puffs.js'

const LONGEST_EDGE = 0.24 // In metres. Shorter ones make finer dents and more to work out
const STAYS_IN_SHAPE = /^(energy|cell|antenna|blinker)/i // Moves or glows on its own
const BARE = new THREE.Color('#6f6a70') // Metal without paint
const MAX_SCRAPS = 10
const SAME_CRASH = 0.25 // Seconds in which only a harder hit counts again

const spread = (amount) => (Math.random() - 0.5) * 2 * amount

/** Every corner of every face on its own, in the space of the car */
function readFaces(geometry, matrix)
{
    const source = geometry.clone().applyMatrix4(matrix)
    const { index } = source
    const count = index ? index.count : source.attributes.position.count
    const attributes = {}

    for(const [ name, attribute ] of Object.entries(source.attributes))
    {
        const { itemSize } = attribute
        const array = new Float32Array(count * itemSize)
        for(let i = 0; i < count; i++)
        {
            const corner = index ? index.getX(i) : i
            for(let k = 0; k < itemSize; k++)
                array[i * itemSize + k] = attribute.getComponent(corner, k)
        }
        attributes[name] = { array, itemSize }
    }

    source.dispose()
    return attributes
}

/**
 * What crashes leave on the car: dents, scratches, parts that fall off and smoke. It drives like before.
 * Everything is new again with repair(), and whenever the car is put back on the road.
 */
export class Damage
{
    constructor()
    {
        this.game = Game.getInstance()

        this.level = 0 // From 0 to 1, how broken the car is
        this.sheets = []
        this.parts = []
        this.scraps = []
        this.last = { time: - 1, strength: 0 }
        this.scratchTime = 0
        this.isToldAbout = false
        this.button = this.game.domElement.querySelector('.js-repair-trigger')

        const { events } = this.game.physicalVehicle
        events.on('crash', (hit) => this.crash(hit))
        events.on('scratch', (hit) => this.scratch(hit))
        events.on('move', () => this.repair())
    }

    /**
     * Takes copies of the bodywork, as other cars of this kind share it
     */
    setCar(car, chassis)
    {
        this.repair()
        for(const { mesh } of this.sheets)
            mesh.geometry.dispose()

        this.car = car
        this.sheets = []
        this.parts = LOOSE_PARTS[car.id].map(({ name, boxes }) => ({ name, boxes, pieces: [], pull: 0, isOff: false }))

        for(const mesh of chassis.children)
        {
            if(mesh.isMesh && !STAYS_IN_SHAPE.test(mesh.name))
                this.addSheet(mesh)
        }
        this.parts = this.parts.filter(({ pieces }) => pieces.length > 0)
    }

    addSheet(mesh)
    {
        mesh.updateMatrix()
        const attributes = splitFaces(readFaces(mesh.geometry, mesh.matrix), LONGEST_EDGE)
        mesh.position.set(0, 0, 0)
        mesh.quaternion.identity()
        mesh.scale.set(1, 1, 1)

        const geometry = new THREE.BufferGeometry()
        for(const [ name, { array, itemSize } ] of Object.entries(attributes))
            geometry.setAttribute(name, new THREE.BufferAttribute(array, itemSize))

        const { position, normal, color } = attributes
        const spots = weld(position.array)
        const metal = new SheetMetal(position.array, normal.array, spots)

        // Faces of parts that are gone are taken out of the list
        geometry.setIndex(new THREE.BufferAttribute(Uint32Array.from(spots, (_, i) => i), 1))
        geometry.computeBoundingSphere()
        mesh.geometry = geometry

        const sheet = { mesh, metal, color: color?.array.slice() }
        this.sheets.push(sheet)

        for(const { part, faces, box } of sortPieces(position.array, spots, this.parts))
            part?.pieces.push({ sheet, faces, box })
    }

    /** From the world to a place on the car, or a direction */
    toCar(vector, isDirection = false)
    {
        const { body } = this.game.physicalVehicle.chassis.physical
        const local = new THREE.Vector3().copy(vector)
        if(!isDirection)
            local.sub(body.translation())
        return local.applyQuaternion(new THREE.Quaternion().copy(body.rotation()).invert())
    }

    /** What pushes at the car always pushes inwards */
    readHit({ point, direction })
    {
        const place = this.toCar(point)
        const push = this.toCar(direction, true)
        const isTurned = push.dot(place) > 0
        return { place: place.toArray(), push: (isTurned ? push.negate() : push).toArray(), out: direction.clone().multiplyScalar(isTurned ? - 1 : 1) }
    }

    /** The bodywork ends before or behind the box that stands for it */
    getNearest(place)
    {
        return this.sheets
            .map(({ metal }) => metal.getNearest(place))
            .reduce((nearest, other) => other.distance < nearest.distance ? other : nearest, { distance: Infinity, point: place })
            .point
    }

    crash(hit)
    {
        const { ticker, view, time, inputs, audio, physicalVehicle } = this.game
        const strength = getStrength(hit.jolt)
        const { place, push, out } = this.readHit(hit)

        if(isLanding(push))
            return

        // One crash takes a few steps
        const isSame = ticker.elapsed - this.last.time < SAME_CRASH
        if(strength === 0 || isSame && strength <= this.last.strength)
            return
        this.last = { time: ticker.elapsed, strength }

        const point = this.getNearest(place)
        this.level = Math.min(1, this.level + strength * 0.45)
        this.dent(point, push, getDent(strength))
        this.setDirty()

        for(const part of this.parts)
        {
            if(part.isOff)
                continue
            part.pull += getPull(strength, Math.min(...part.pieces.map(({ box }) => getBoxDistance(point, box))))
            if(part.pull >= 1)
                this.tearOff(part, strength, out)
        }

        this.throwSparks(hit.point, out, strength)

        if(isSame)
            return

        audio.groups.get('hitMetal').playRandomNext(9 + strength * 9, hit.point)
        view.roll.kick(strength * 1.6)
        if(strength > 0.55 && inputs.filters.has('wandering'))
            time.bulletTime.activate(0.1 + strength * 0.12, 2.5) // And right back, a longer one feels like a slow computer

        if(this.level > CRASH.toast && !this.isToldAbout && !physicalVehicle.flood.failed)
        {
            this.isToldAbout = true
            this.game.notifications.show(/* html */`
                <div class="words">
                    <div class="title">That left a mark</div>
                    <div class="description">Press R for a new one, or Repair at the top.</div>
                </div>
            `, 'engine', 3, null, 'damage')
        }
    }

    /** Sliding along something hard */
    scratch(hit)
    {
        const { ticker, physicalVehicle } = this.game
        const { place, push, out } = this.readHit(hit)

        if(isLanding(push))
            return

        const { effects } = this.game.world.visualVehicle
        if(Math.random() < physicalVehicle.xzSpeed / 18)
            this.addSpark(effects.bits, hit.point, out, 0.5)

        if(ticker.elapsed - this.scratchTime < 0.1)
            return
        this.scratchTime = ticker.elapsed

        // What it touches runs along the whole side of the car, against the way it drives
        const [ x, y, z ] = place
        const behind = x - Math.random() * 2 * Math.sign(physicalVehicle.forwardSpeed)
        this.dent(this.getNearest([ behind, y, z ]), push, { depth: 0.012, radius: 0.5, rub: 0.75 })
        this.level = Math.min(1, this.level + 0.002)
        this.setDirty()
    }

    dent(point, push, { depth, radius, rub })
    {
        // Rather in than up or down
        const direction = [ push[0], push[1] * 0.4, push[2] ]
        for(const sheet of this.sheets)
        {
            if(sheet.metal.dent(point, direction, depth, radius, rub))
                this.show(sheet)
        }
    }

    /** From the numbers to the screen */
    show({ mesh, metal, color })
    {
        const { attributes } = mesh.geometry
        attributes.position.needsUpdate = true
        attributes.normal.needsUpdate = true

        if(attributes.wear)
        {
            attributes.wear.array.set(metal.wear)
            attributes.wear.needsUpdate = true
        }

        if(color)
        {
            const { array, itemSize } = attributes.color
            const bare = BARE.toArray()
            for(let i = 0; i < metal.wear.length; i++)
            {
                const share = Math.max(0, metal.wear[i] - 0.25) * 0.8
                for(let k = 0; k < 3; k++)
                    array[i * itemSize + k] = color[i * itemSize + k] * (1 - share) + bare[k] * share
            }
            attributes.color.needsUpdate = true
        }
    }

    /** Off the car and onto the road */
    tearOff(part, strength, out)
    {
        const { physicalVehicle, objects, cars } = this.game
        const { body } = physicalVehicle.chassis.physical
        part.isOff = true

        const model = new THREE.Group()
        const box = new THREE.Box3()
        for(const { sheet, faces } of part.pieces)
        {
            const { index } = sheet.mesh.geometry
            const geometry = new THREE.BufferGeometry()
            for(const [ name, { array, itemSize } ] of Object.entries(sheet.mesh.geometry.attributes))
            {
                const own = new Float32Array(faces.length * 3 * itemSize)
                faces.forEach((face, i) => own.set(array.subarray(face * 3 * itemSize, (face + 1) * 3 * itemSize), i * 3 * itemSize))
                geometry.setAttribute(name, new THREE.BufferAttribute(own, itemSize))
            }
            geometry.setIndex(Array.from({ length: faces.length * 3 }, (_, i) => i))
            geometry.computeBoundingBox()
            box.union(geometry.boundingBox)
            model.add(new THREE.Mesh(geometry, sheet.mesh.material))

            for(const face of faces)
                index.array.fill(0, face * 3, face * 3 + 3)
            index.needsUpdate = true
        }

        const middle = box.getCenter(new THREE.Vector3())
        const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5).max(new THREE.Vector3(0.04, 0.04, 0.04))
        for(const { geometry } of model.children)
            geometry.translate(- middle.x, - middle.y, - middle.z)

        const rotation = new THREE.Quaternion().copy(body.rotation())
        const object = objects.add({ model, parent: cars.group, updateMaterials: false }, {
            type: 'dynamic',
            position: middle.applyQuaternion(rotation).add(body.translation()),
            rotation,
            mass: 0.06,
            friction: 0.6,
            restitution: 0.3,
            category: 'scrap',
            colliders: [ { shape: 'cuboid', parameters: half.toArray() } ],
        })

        // Up and to the side, as the crash is in front of it and the car behind it
        const { velocity } = physicalVehicle
        const throwing = 1 + strength * 2.5
        const side = (Math.random() < 0.5 ? - 1 : 1) * throwing * (0.7 + Math.random() * 0.5)
        object.physical.body.setLinvel({
            x: velocity.x * 0.25 + out.x * throwing * 0.4 - out.z * side,
            y: 3 + strength * (1.5 + Math.random() * 2),
            z: velocity.z * 0.25 + out.z * throwing * 0.4 + out.x * side,
        }, true)
        object.physical.body.setAngvel({ x: spread(throwing * 2), y: spread(throwing * 2), z: spread(throwing * 2) }, true)

        this.scraps.push({ object, model, reach: half.length() + 2.6 })
        if(this.scraps.length > MAX_SCRAPS)
            this.removeScrap(this.scraps[0])
    }

    removeScrap(scrap)
    {
        this.scraps.splice(this.scraps.indexOf(scrap), 1)
        this.game.objects.remove(scrap.object)
        for(const { geometry } of scrap.model.children)
            geometry.dispose()
    }

    addSpark(bits, point, out, strength)
    {
        const { velocity } = this.game.physicalVehicle
        const speed = 1.5 + Math.random() * 4 * (0.5 + strength)
        bits.add(point, [
            velocity.x * 0.3 + out.x * speed + spread(2.6),
            0.8 + Math.random() * 3.6 * (0.4 + strength),
            velocity.z * 0.3 + out.z * speed + spread(2.6),
        ], { kind: SPARK, size: 0.035 + Math.random() * 0.035, life: 0.25 + Math.random() * 0.45 })
    }

    throwSparks(point, out, strength)
    {
        const { bits, puffs } = this.game.world.visualVehicle.effects
        const { velocity } = this.game.physicalVehicle

        if(strength > 0.08)
        {
            for(let i = Math.round(6 + strength * 34); i > 0; i--)
                this.addSpark(bits, point, out, strength)
        }

        for(let i = Math.round(strength * 22); i > 0; i--)
        {
            const speed = 1 + Math.random() * 3
            bits.add({ x: point.x + spread(0.3), y: point.y + spread(0.25), z: point.z + spread(0.3) }, [
                velocity.x * 0.25 + out.x * speed + spread(1.8),
                1.2 + Math.random() * 3.2,
                velocity.z * 0.25 + out.z * speed + spread(1.8),
            ], { kind: CHIP, size: 0.06 + Math.random() * 0.12, life: 0.6 + Math.random() * 0.5 })
        }

        if(strength > 0.25)
        {
            for(let i = 0; i < 6; i++)
                puffs.add({ x: point.x + spread(0.4), y: point.y + spread(0.2), z: point.z + spread(0.4) }, [ out.x + spread(1), 0.7, out.z + spread(1) ], { tone: DUST, size: 0.6 + strength * 0.7, life: 1.2, rise: 0.6, density: 0.4 })
        }
    }

    /** A button for it, as long as there is something to repair */
    setDirty(isDirty = true)
    {
        this.isDirty = isDirty
        this.button?.classList.toggle('is-shown', isDirty)
    }

    repair()
    {
        if(!this.isDirty)
            return

        for(const sheet of this.sheets)
        {
            sheet.metal.repair()
            this.show(sheet)

            const { index } = sheet.mesh.geometry
            index.array.forEach((_, i) => index.array[i] = i)
            index.needsUpdate = true
        }

        for(const part of this.parts)
        {
            part.pull = 0
            part.isOff = false
        }

        while(this.scraps.length)
            this.removeScrap(this.scraps[0])

        this.level = 0
        this.last.strength = 0
        this.isToldAbout = false
        this.setDirty(false)
    }

    /** Where the car stands, for the button */
    repairHere()
    {
        if(!this.isDirty)
            return

        this.repair()
        this.game.audio.groups.get('assemble').play()

        const { effects } = this.game.world.visualVehicle
        for(let i = 0; i < 16; i++)
        {
            const angle = i / 16 * Math.PI * 2
            const place = effects.locate(Math.cos(angle) * 1.9, - 0.3, Math.sin(angle) * 1.1)
            effects.puffs.add(place, [ Math.cos(angle) * 0.6, 0.6, Math.sin(angle) * 0.6 ], { tone: STEAM, size: 0.8, life: 0.9, rise: 0.8, density: 0.45 })
        }
    }

    /** Smoke out of the bonnet, blacker the worse it is, and embers in the end */
    addSmoke(effects, delta)
    {
        if(this.level < CRASH.smoke)
            return

        const share = (this.level - CRASH.smoke) / (1 - CRASH.smoke)
        const { velocity } = this.game.physicalVehicle
        this.smokeDue = Math.min((this.smokeDue ?? 0) + (9 + share * 13) * delta, 3)

        for(; this.smokeDue >= 1; this.smokeDue--)
        {
            const [ x, y ] = this.car.bonnet ?? this.car.intake
            const place = effects.locate(x + spread(0.25), y + 0.2, spread(0.35))
            effects.puffs.add(place, [ velocity.x * 0.4 + spread(0.25), 0.8, velocity.z * 0.4 + spread(0.25) ], {
                tone: STEAM + (SOOT - STEAM) * (0.35 + share * 0.65),
                size: 0.55 + share * 0.5 + Math.random() * 0.3,
                life: 1.6 + share * 0.9,
                rise: 1.7,
                density: 0.6 + share * 0.28,
            })

            if(Math.random() < share * 1.4 - 0.7)
                effects.bits.add(place, [ velocity.x * 0.6 + spread(1.2), 2 + Math.random() * 2.5, velocity.z * 0.6 + spread(1.2) ], { kind: SPARK, size: 0.05, life: 0.5 + Math.random() * 0.4 })
        }
    }

    update(effects, delta)
    {
        this.addSmoke(effects, delta)

        const { position } = this.game.physicalVehicle
        for(const scrap of [ ...this.scraps ])
        {
            const { body, colliders } = scrap.object.physical
            const place = body.translation()

            // Before objects are put back to where they started
            if(place.y < this.game.water.depthElevation + 0.4)
                this.removeScrap(scrap)

            // Out of the way of the car, now it can push it around
            else if(!scrap.isFree && position.distanceTo(place) > scrap.reach)
            {
                scrap.isFree = true
                colliders.forEach((collider) => collider.setCollisionGroups(this.game.physics.categories.loose))
            }
        }
    }
}
