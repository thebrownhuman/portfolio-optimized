import { Events } from '../Events.js'
import { Game } from '../Game.js'
import * as THREE from 'three/webgpu'
import { getStepsCount } from './driving.js'
import { FLOATING, getFloats, getSoaked } from './floating.js'

export class Physics
{
    constructor()
    {
        this.game = Game.getInstance()

        this.events = new Events() // beforeStep and afterStep, with the duration of the step in game time

        this.world = new this.game.RAPIER.World(
            { x: 0.0, y: -9.81, z: 0.0 },
            
            // {
            //     contact_erp: 0.2,
            //     dt: 1.0 / 60.0,
            //     lengthUnit: 1,
            //     maxCcdSubsteps: 1,
            //     minIslandSize: 128,
            //     normalizedAllowedLinearError: 0.001,
            //     normalizedPredictionDistance: 0.002,
            //     numAdditionalFrictionIterations: 1,
            //     numInternalPgsIterations: 1,
            //     numSolverIterations: 2
            // }
        )
        this.eventQueue = new this.game.RAPIER.EventQueue(true)

        // Fast cars stop where they would go through something thin. This many times a step they may go on from there
        this.world.integrationParameters.maxCcdSubsteps = 4

        this.physicals = []
        this.tempPosition = { x: 0, y: 0, z: 0 }
        this.tempRotation = new THREE.Quaternion()
        this.tempPoint = new THREE.Vector3()
        this.tempImpulse = { x: 0, y: 0, z: 0 }

        this.groups = {
            all: 0b0000000000000001,
            object:  0b0000000000000010,
            bumper:  0b0000000000000100,
            deck:    0b0000000000001000,
            scrap:   0b0000000000010000
        }
        this.categories = {
            floor: (this.groups.all) << 16 | (this.groups.all | this.groups.scrap),
            object: (this.groups.all | this.groups.object) << 16 | (this.groups.all | this.groups.bumper),
            bumper: (this.groups.bumper) << 16 | this.groups.object,
            deck: (this.groups.deck) << 16 | this.groups.deck, // Only wheels feel it
            scrap: (this.groups.scrap) << 16 | this.groups.all, // Falls on the ground and through everything else
            loose: (this.groups.scrap | this.groups.bumper) << 16 | (this.groups.all | this.groups.object), // The same, but bodywork pushes it around
            wheel: (this.groups.all | this.groups.object | this.groups.deck) << 16 | (this.groups.all | this.groups.object | this.groups.deck), // What a wheel can stand on
        }
        this.frictionRules = {
            average: this.game.RAPIER.CoefficientCombineRule.Average,
            min: this.game.RAPIER.CoefficientCombineRule.Min,
            max: this.game.RAPIER.CoefficientCombineRule.Max,
            multiply: this.game.RAPIER.CoefficientCombineRule.Multiply,
        }

        // this.world.integrationParameters.numSolverIterations = 4 // 4
        // this.world.numAdditionalFrictionIterations = 0 // 0
        // this.world.integrationParameters.numAdditionalFrictionIterations = 0 // 0
        // this.world.numInternalPgsIterations = 1 // 1
        // this.world.integrationParameters.numInternalPgsIterations = 1 // 1
        // this.world.integrationParameters.normalizedAllowedLinearError = 0.001 // 0.001
        // this.world.integrationParameters.minIslandSize = 128 // 128
        // this.world.integrationParameters.maxCcdSubsteps = 1 // 1
        // this.world.integrationParameters.normalizedPredictionDistance = 0.002 // 0.002
        // this.world.lengthUnit = 1 // 1
        // this.world.integrationParameters.lengthUnit = 1 // 1
        
        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 3)

        if(this.game.debug.active)
        {
            this.debugPanel = this.game.debug.panel.addFolder({
                title: '⬇️ Physics',
                expanded: false,
            })
            this.debugPanel.addBinding(this.world.gravity, 'y', { min: - 20, max: 20, step: 0.01 })
        }
    }

    getBinaryGroups(groupNames)
    {
        let binary = 0b0000000000000000
        
        for(const groupName of groupNames)
            binary |= this.groups[groupName]

        return binary
    }

    getPhysical(_physicalDescription)
    {
        const physical = {}

        // Attributes
        physical.lift = _physicalDescription.lift ?? FLOATING.lift
        physical.linearDamping = typeof _physicalDescription.linearDamping !== 'undefined' ? _physicalDescription.linearDamping : 0.1
        physical.angularDamping = typeof _physicalDescription.angularDamping !== 'undefined' ? _physicalDescription.angularDamping : 0.1

        // Body
        let rigidBodyDesc = this.game.RAPIER.RigidBodyDesc
        
        if(_physicalDescription.type === 'dynamic' || typeof _physicalDescription.type === 'undefined')
        {
            physical.type = 'dynamic'
            rigidBodyDesc = rigidBodyDesc.dynamic()
        }
        else if(_physicalDescription.type === 'fixed')
        {
            physical.type = 'fixed'
            rigidBodyDesc = rigidBodyDesc.fixed()
        }
        else if(_physicalDescription.type === 'kinematicPositionBased')
        {
            physical.type = 'kinematicPositionBased'
            rigidBodyDesc = rigidBodyDesc.kinematicPositionBased()
        }
        else if(_physicalDescription.type === 'kinematicVelocityBased')
        {
            physical.type = 'kinematicVelocityBased'
            rigidBodyDesc = rigidBodyDesc.kinematicVelocityBased()
        }

        if(typeof _physicalDescription.position !== 'undefined')
            rigidBodyDesc.setTranslation(_physicalDescription.position.x, _physicalDescription.position.y, _physicalDescription.position.z)

        if(typeof _physicalDescription.rotation !== 'undefined')
            rigidBodyDesc.setRotation(_physicalDescription.rotation)

        if(typeof _physicalDescription.canSleep !== 'undefined')
            rigidBodyDesc.setCanSleep(_physicalDescription.canSleep)

        rigidBodyDesc.setLinearDamping(physical.linearDamping)

        rigidBodyDesc.setAngularDamping(physical.angularDamping)

        if(typeof _physicalDescription.sleeping !== 'undefined')
            rigidBodyDesc.setSleeping(_physicalDescription.sleeping)

        if(typeof _physicalDescription.enabled !== 'undefined')
            rigidBodyDesc.setEnabled(_physicalDescription.enabled)
        
        physical.body = this.world.createRigidBody(rigidBodyDesc)

        // Colliders
        this.setColliders(physical, _physicalDescription)

        if(physical.type === 'dynamic')
            physical.floats = getFloats(_physicalDescription.colliders)

        // Original transform
        physical.initialState = {
            position: physical.body.translation(),
            rotation: physical.body.rotation(),
            sleeping: physical.body.isSleeping() 
        }

        this.physicals.push(physical)

        return physical
    }

    remove(physical)
    {
        this.world.removeRigidBody(physical.body)
        this.physicals.splice(this.physicals.indexOf(physical), 1)
    }

    /**
     * Can be called again to give another shape to the same body
     */
    setColliders(physical, _physicalDescription)
    {
        let collidersOverwrite = {}
        if(typeof _physicalDescription.collidersOverwrite !== 'undefined')
            collidersOverwrite = _physicalDescription.collidersOverwrite

        for(const collider of physical.colliders ?? [])
            this.world.removeCollider(collider, true)

        physical.colliders = []
        for(let _colliderDescription of _physicalDescription.colliders)
        {
            let colliderDescription = this.game.RAPIER.ColliderDesc

            _colliderDescription = {
                ..._colliderDescription,
                ...collidersOverwrite
            }

            if(_colliderDescription.shape === 'cuboid')
                colliderDescription = colliderDescription.cuboid(..._colliderDescription.parameters)
            if(_colliderDescription.shape === 'ball')
                colliderDescription = colliderDescription.ball(..._colliderDescription.parameters)
            if(_colliderDescription.shape === 'cylinder')
                colliderDescription = colliderDescription.cylinder(..._colliderDescription.parameters)
            else if(_colliderDescription.shape === 'trimesh')
                colliderDescription = colliderDescription.trimesh(..._colliderDescription.parameters)
            else if(_colliderDescription.shape === 'hull')
                colliderDescription = colliderDescription.convexHull(..._colliderDescription.parameters)
            else if(_colliderDescription.shape === 'heightfield')
                colliderDescription = colliderDescription.heightfield(..._colliderDescription.parameters, this.game.RAPIER.HeightFieldFlags.FIX_INTERNAL_EDGES) // Nothing gets caught between two triangles

            if(_colliderDescription.position)
                colliderDescription = colliderDescription.setTranslation(_colliderDescription.position.x, _colliderDescription.position.y, _colliderDescription.position.z)

            if(_colliderDescription.quaternion)
                colliderDescription = colliderDescription.setRotation(_colliderDescription.quaternion)
                
            colliderDescription = colliderDescription.setDensity(0.1)
                
            if(typeof _colliderDescription.mass !== 'undefined') // From collider description
            {
                if(typeof _colliderDescription.centerOfMass !== 'undefined')
                    colliderDescription = colliderDescription.setMassProperties(_colliderDescription.mass, _colliderDescription.centerOfMass, _colliderDescription.inertia ?? { x: 1, y: 1, z: 1 }, new THREE.Quaternion().setFromAxisAngle(new THREE.Euler(0, 1, 0), - Math.PI * 0))
                else
                    colliderDescription = colliderDescription.setMass(_colliderDescription.mass)
            }
                
            if(typeof _physicalDescription.mass !== 'undefined') // From body description
            {
                colliderDescription = colliderDescription.setMass(_physicalDescription.mass / _physicalDescription.colliders.length)
            }

            if(typeof _physicalDescription.friction !== 'undefined')
                colliderDescription = colliderDescription.setFriction(_physicalDescription.friction)
            else if(typeof _colliderDescription.friction !== 'undefined')
                colliderDescription = colliderDescription.setFriction(_colliderDescription.friction)
            else
                colliderDescription = colliderDescription.setFriction(0.2)

            if(typeof _physicalDescription.frictionRule !== 'undefined')
            {
                colliderDescription = colliderDescription.setFrictionCombineRule(this.frictionRules[_physicalDescription.frictionRule])
            }
                
            if(typeof _physicalDescription.restitution !== 'undefined')
                colliderDescription = colliderDescription.setRestitution(_physicalDescription.restitution)
            else if(typeof _colliderDescription.restitution !== 'undefined')
                colliderDescription = colliderDescription.setRestitution(_colliderDescription.restitution)
            else
                colliderDescription = colliderDescription.setRestitution(0.15)
                
            let category = 'object'
            if(typeof _physicalDescription.category !== 'undefined')
                category = _physicalDescription.category
            else if(typeof _colliderDescription.category !== 'undefined')
                category = _colliderDescription.category

            colliderDescription = colliderDescription.setCollisionGroups(this.categories[category])
            
            if(typeof _physicalDescription.onCollision === 'function' || typeof _physicalDescription.contactThreshold !== 'undefined')
            {
                colliderDescription = colliderDescription.setActiveEvents(this.game.RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
                
                colliderDescription = colliderDescription.setContactForceEventThreshold(typeof _physicalDescription.contactThreshold !== 'undefined' ? _physicalDescription.contactThreshold : 15)

                if(typeof _physicalDescription.onCollision === 'function')
                    physical.onCollision = _physicalDescription.onCollision
            }

            const collider = this.world.createCollider(colliderDescription, physical.body)
            physical.colliders.push(collider)
        }
    }

    update()
    {
        const { delta, scale } = this.game.ticker

        // Nothing moves without time, and a division by zero would throw the car out of the world
        if(delta <= 0)
            return

        this.updateWater(delta * scale)

        const count = getStepsCount(delta)
        const step = delta * scale / count
        this.world.timestep = step

        for(let i = 0; i < count; i++)
        {
            this.events.trigger('beforeStep', [ step ])
            this.world.step(this.eventQueue)
            this.reportCollisions()
            this.events.trigger('afterStep', [ step ])
        }
    }

    /** Lifts what is loose and takes it along */
    updateWater(delta)
    {
        const { water } = this.game
        const highest = water.getHighest()

        for(const physical of this.physicals)
        {
            const { body, floats } = physical

            // The car does that on its own
            if(!floats || physical.hasOwnWater || body.isSleeping() || !body.isEnabled())
                continue

            const { x, y, z } = body.translation(this.tempPosition)

            if(y - floats.radius > highest)
            {
                this.setSoaked(physical, 0)
                continue
            }

            const flow = water.getFlow(x, z)
            const isMoving = flow.reach > 0 || flow.x !== 0 || flow.z !== 0
            const rotation = body.rotation(this.tempRotation)
            const mass = body.mass() / floats.points.length
            const { point, impulse } = { point: this.tempPoint, impulse: this.tempImpulse }
            let soaked = 0

            for(const float of floats.points)
            {
                point.fromArray(float).applyQuaternion(rotation)
                point.x += x
                point.y += y
                point.z += z

                const part = getSoaked(water.getLevel(point.x, point.z, flow) - point.y, floats.size)
                if(part === 0)
                    continue

                const speed = body.velocityAtPoint(point)
                const drag = - Math.expm1(- FLOATING.drag * part * delta) * mass
                const bobbing = - Math.expm1(- FLOATING.bobbing * part * delta) * mass
                impulse.x = (flow.x - speed.x) * drag
                impulse.y = (water.getRise(point.x, point.z, flow) - speed.y) * bobbing - this.world.gravity.y * physical.lift * part * mass * delta
                impulse.z = (flow.z - speed.z) * drag
                body.applyImpulseAtPoint(impulse, point, isMoving) // Still water lets it fall asleep
                soaked += part / floats.points.length
            }

            this.setSoaked(physical, soaked)
        }
    }

    setSoaked(physical, soaked)
    {
        if(physical.soaked === soaked)
            return

        physical.soaked = soaked
        physical.body.setAngularDamping(physical.angularDamping + soaked * FLOATING.turning)
    }

    reportCollisions()
    {
        // // Works but not handy
        // this.eventQueue.drainCollisionEvents((handle1, handle2, started) =>
        // {
        //     if(started)
        //     {
        //         const collider1 = this.world.getCollider(handle1)
        //         const collider2 = this.world.getCollider(handle2)

        //         console.log('---')
        //         console.log(handle1)
        //         console.log(handle2)
        //         console.log(collider1)
        //         console.log(collider2)
        //     }
        // })

        // Doesn't work
        this.eventQueue.drainContactForceEvents(event =>
        {
            // Retrieve colliders
            const collider1 = this.world.getCollider(event.collider1())
            const collider2 = this.world.getCollider(event.collider2())

            // Retrieve bodies
            const body1 = collider1.parent()
            const body2 = collider2.parent()

            // Retrieve callbacks
            const callback1 = body1.userData?.object?.physical?.onCollision
            const callback2 = body2.userData?.object?.physical?.onCollision

            // Trigger callbacks with force
            if(typeof callback1 === 'function' || typeof callback2 === 'function')
            {
                const mass1 = body1.mass()
                const mass2 = body2.mass()
                const force = event.maxForceMagnitude() / (mass1 + mass2)
                
                const position1 = body1.translation()
                const position2 = body2.translation()
                
                const bodyPosition = (position1.x === 0 && position1.y === 0 && position1.z === 0) ? position2 : position1

                const hit = {
                    impulse: event.totalForceMagnitude() * this.world.timestep,
                    getPlace: () => this.getPlace(event, collider1, collider2),
                }

                if(typeof callback1 === 'function')
                    callback1(force, bodyPosition, hit)
                if(typeof callback2 === 'function')
                    callback2(force, bodyPosition, hit)
            }
        })
    }

    /**
     * Where two colliders push each other, and along which line
     */
    getPlace(event, collider1, collider2)
    {
        const point = new THREE.Vector3()
        let count = 0

        this.world.contactPair(collider1, collider2, (manifold) =>
        {
            for(let i = 0; i < manifold.numSolverContacts(); i++)
            {
                point.add(manifold.solverContactPoint(i))
                count++
            }
        })

        return count === 0 ? null : { point: point.divideScalar(count), direction: new THREE.Vector3().copy(event.maxForceDirection()) }
    }
}