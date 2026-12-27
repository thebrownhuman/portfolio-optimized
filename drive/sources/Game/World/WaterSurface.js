import * as THREE from 'three/webgpu'
import { uniform } from 'three/tsl'
import { Game } from '../Game.js'
import { waterSurface } from '../Land/water.js'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'
import { lerp, remapClamp } from '../utilities/maths.js'

export class WaterSurface
{
    constructor()
    {
        this.game = Game.getInstance()

        // Debug
        if(this.game.debug.active)
        {
            this.debugPanel = this.game.debug.panel.addFolder({
                title: '🌊 Water surface',
                expanded: false,
            })
        }

        this.iceRatio = uniform(0)
        this.iceRatioBinding = this.game.debug.addManualBinding(
            this.debugPanel,
            this.iceRatio,
            'value',
            { label: 'iceRatio', min: 0, max: 1, step: 0.001 },
            () =>
            {
                return remapClamp(this.game.weather.temperature.value, 0, -5, 0, 1)
            }
        )

        this.setMesh()
        this.setIce()

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 10)
    }

    setMesh()
    {
        const { shallow, deep, foam } = this.game.dayCycles.properties

        const geometry = new THREE.PlaneGeometry(1, 1, 1, 1)
        geometry.rotateX(- Math.PI * 0.5)

        this.material = new MeshDefaultMaterial({
            surface: () => waterSurface({
                ice: this.iceRatio,
                shallowNode: uniform(shallow.value),
                deepNode: uniform(deep.value),
                foamNode: uniform(foam.value),
                mirror: (sky, slope) => this.game.world.mirror.node(sky, slope),
            }),
            depthWrite: false,
            transparent: true,
            alphaTest: 0.001,
            hasLightBounce: false,
            hasWater: false,
            hasHighlights: false,
        })

        this.mesh = new THREE.Mesh(geometry, this.material)
        this.mesh.position.y = this.game.water.surfaceElevation
        this.mesh.receiveShadow = true
        this.mesh.renderOrder = 1
        this.game.scene.children.unshift(this.mesh, this.game.cars.group) // Drawn in this order

        const resize = () => this.mesh.scale.setScalar(this.isWhole || this.isWide ? 2000 : this.game.view.optimalArea.radius * 2 + 80)

        /** Up to the horizon, for the road ahead */
        this.isWide = false
        this.setWide = (isWide) =>
        {
            this.isWide = isWide
            resize()
        }

        /** The whole sea, for the flight at the start */
        this.isWhole = false
        this.showAll = (isWhole) =>
        {
            this.isWhole = isWhole
            resize()
        }

        resize()
        this.game.viewport.events.on('throttleChange', resize, 2)
    }

    setIce()
    {
        this.ice = {}

        this.ice.halfThickness = 0.5
        this.ice.physical = this.game.physics.getPhysical({
            type: 'kinematicPositionBased',
            position: new THREE.Vector3(0, this.game.water.surfaceElevation - this.ice.halfThickness, 0),
            frictionRule: 'min',
            friction: 0.02,
            enabled: false,
            colliders:
            [
                { shape: 'cuboid', parameters: [ 256, this.ice.halfThickness, 256 ] },
            ]
        })
    }

    update()
    {
        // Apply weather
        this.iceRatioBinding.update()

        // Mesh
        const isWide = this.game.view.drive.weight > 0
        if(isWide !== this.isWide)
            this.setWide(isWide)

        this.mesh.position.x = this.game.view.optimalArea.position.x
        this.mesh.position.z = this.game.view.optimalArea.position.z

        // Ice
        const friction = lerp(0.5, 0.02, this.iceRatio.value)
        this.ice.physical.body.collider(0).setFriction(friction)
        this.ice.physical.body.setNextKinematicTranslation({ x: 0, y: lerp(- 1.5 - this.ice.halfThickness, this.game.water.surfaceElevation - this.ice.halfThickness, this.iceRatio.value), z: 0})

        if(this.iceRatio.value > 0)
        {
            if(!this.ice.physical.body.isEnabled())
            {
                this.game.objects.enable(this.ice)
            }
        }
        else
        {
            if(this.ice.physical.body.isEnabled())
            {
                this.game.objects.disable(this.ice)
            }
        }
    }
}