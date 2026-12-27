import * as THREE from 'three/webgpu'
import { Game } from '../Game.js'
import { Fn, positionGeometry, uniform, vec3 } from 'three/tsl'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'
import { HEIGHT_CELLS, heightsForPhysics } from '../Land/build.js'
import { groundSurface } from '../Land/ground.js'

export class Floor
{
    constructor()
    {
        this.game = Game.getInstance()

        this.setVisual()
        this.setPhysical()
        this.setBedRock()

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 10)
    }

    /**
     * A net with one knot each meter that moves in whole meters under the car. Its knots
     * lie exactly on the ground of the physics, so wheels neither float nor sink
     */
    setVisual()
    {
        this.margin = 40 // From a mountain you see further

        const createGeometry = () =>
        {
            const size = Math.ceil(this.game.view.optimalArea.radius + this.margin) * 2
            const geometry = new THREE.PlaneGeometry(size, size, size, size)
            geometry.rotateX(- Math.PI * 0.5)
            geometry.deleteAttribute('normal')
            geometry.deleteAttribute('uv')

            return geometry
        }

        /** The whole island and the sea around it, for the flight at the start */
        this.isWhole = false
        this.showAll = (isWhole) =>
        {
            this.isWhole = isWhole
            this.narrow?.dispose()
            this.narrow = isWhole ? createWhole() : createGeometry()

            if(!this.isWide)
                this.mesh.geometry = this.narrow
        }

        const createWhole = () =>
        {
            const { size } = this.game.terrain
            const geometry = new THREE.PlaneGeometry(size + 4, size + 4, 210, 210)
            geometry.rotateX(- Math.PI * 0.5)
            geometry.deleteAttribute('normal')
            geometry.deleteAttribute('uv')

            // The outermost knots carry the sea bed to the horizon
            const { position } = geometry.attributes
            for(let i = 0; i < position.count; i++)
            {
                if(Math.max(Math.abs(position.getX(i)), Math.abs(position.getZ(i))) > size * 0.5 + 1)
                    position.setXYZ(i, position.getX(i) * 8, 0, position.getZ(i) * 8)
            }

            return geometry
        }

        /** For the road ahead: fine around the car, coarse in the distance. The knots of every part lie on its own grid */
        const createWide = () =>
        {
            const steps = [ [ 1, 40 ], [ 2, 72 ], [ 4, 120 ], [ 8, 280 ] ]
            const line = [ 0 ]
            for(const [ step, end ] of steps)
            {
                while(line.at(- 1) < end)
                    line.push(line.at(- 1) + step)
            }
            line.push(2000)

            const knots = [ ...line.slice(1).reverse().map((value) => - value), ...line ]
            const geometry = new THREE.PlaneGeometry(1, 1, knots.length - 1, knots.length - 1)
            geometry.rotateX(- Math.PI * 0.5)
            geometry.deleteAttribute('normal')
            geometry.deleteAttribute('uv')

            const { position } = geometry.attributes
            for(let i = 0; i < position.count; i++)
                position.setXYZ(i, knots[i % knots.length], 0, knots[Math.floor(i / knots.length)])

            return geometry
        }

        this.setWide = (isWide) =>
        {
            this.isWide = isWide

            if(isWide)
                this.wide ??= createWide()

            this.narrow ??= this.mesh.geometry
            this.mesh.geometry = isWide ? this.wide : this.narrow
        }

        this.center = uniform(new THREE.Vector2())

        const material = new MeshDefaultMaterial({
            normalNode: vec3(0, 1, 0),
            surface: groundSurface,
            hasWater: false,
            hasLightBounce: false,
        })

        material.positionNode = Fn(() =>
        {
            const spot = positionGeometry.xz.add(this.center)
            return vec3(positionGeometry.x, this.game.terrain.heightNode(spot), positionGeometry.z)
        })()

        this.mesh = new THREE.Mesh(createGeometry(), material)
        this.mesh.receiveShadow = true
        this.mesh.castShadow = true
        this.mesh.frustumCulled = false
        this.game.scene.add(this.mesh)

        this.game.viewport.events.on('throttleChange', () =>
        {
            this.showAll(this.isWhole)
        }, 2)
    }

    setPhysical()
    {
        const { size } = this.game.terrain

        const object = this.game.objects.add(
            null,
            {
                type: 'fixed',
                friction: 0.2,
                restitution: 0.15,
                colliders: [
                    { shape: 'heightfield', parameters: [ HEIGHT_CELLS, HEIGHT_CELLS, heightsForPhysics(this.game.land.heights), { x: size, y: 1, z: size } ], category: 'floor' }
                ]
            }
        )
        this.physical = object.physical
    }

    setBedRock()
    {
        this.bedRock = {}
        this.bedRock.halfHeight = 0.5
        this.bedRock.halfWidth = 6
        this.bedRock.enabled = false


        this.bedRock.physical = this.game.physics.getPhysical({
            type: 'kinematicPositionBased',
            position: new THREE.Vector3(0, this.game.water.depthElevation - this.bedRock.halfHeight, 0),
            frictionRule: 'min',
            friction: 0.5,
            enabled: true,
            colliders:
            [
                { shape: 'cuboid', parameters: [ this.bedRock.halfWidth, this.bedRock.halfHeight, this.bedRock.halfWidth ] },
            ]
        })
    }

    update()
    {
        const { drive, optimalArea } = this.game.view
        const isWide = drive.weight > 0 && !this.isWhole

        if(isWide !== !!this.isWide)
            this.setWide(isWide)

        const step = isWide ? 8 : 1
        this.mesh.position.x = this.isWhole ? 0 : Math.round(optimalArea.position.x / step) * step
        this.mesh.position.z = this.isWhole ? 0 : Math.round(optimalArea.position.z / step) * step
        this.center.value.set(this.mesh.position.x, this.mesh.position.z)

        // Bedrock
        if(
            Math.abs(this.game.player.position.x) > this.game.terrain.size / 2 - this.bedRock.halfWidth ||
            Math.abs(this.game.player.position.z) > this.game.terrain.size / 2 - this.bedRock.halfWidth
        )
        {
            if(!this.bedRock.enabled)
            {
                this.bedRock.enabled = true
                this.bedRock.physical.body.setEnabled(true)
            }
            const x = Math.round(this.game.player.position.x)
            const z = Math.round(this.game.player.position.z)
            this.bedRock.physical.body.setNextKinematicTranslation({
                x,
                y: this.game.water.depthElevation - this.bedRock.halfHeight,
                z
            })
            this.bedRock.physical.body.setLinvel({ x: 0, y: 0, z: 0 })
        }
        else
        {
            if(this.bedRock.enabled)
            {
                this.bedRock.enabled = false
                this.bedRock.physical.body.setEnabled(false)
            }
        }
    }
}