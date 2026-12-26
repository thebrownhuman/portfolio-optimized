import { abs, float, instanceIndex, max, min, mix, normalGeometry, normalWorld, positionGeometry, select, vec2, vec3 } from 'three/tsl'
import { Game } from '../Game.js'
import { InstancedGroup } from '../InstancedGroup.js'
import { bumped, ramp, random } from '../Land/Nature.js'
import { BRICK, BRICKS } from '../Land/stunts.js'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'

export class Bricks
{
    constructor()
    {
        this.game = Game.getInstance()

        // Base and references
        const [ base ] = InstancedGroup.getBaseAndReferencesFromInstances(this.game.resources.bricksModel.scene.children)
        const references = this.game.land.place(BRICKS)

        base.castShadow = true
        base.receiveShadow = true
        base.frustumCulled = false

        base.material = new MeshDefaultMaterial({ surface: () => this.surface() })

        // Objects
        this.objects = []
        for(const reference of references)
        {
            this.objects.push(
                this.game.objects.add(
                    {
                        model: reference,
                        updateMaterials: false,
                        castShadow: false,
                        receiveShadow: false,
                        parent: null,
                    },
                    {
                        type: 'dynamic',
                        position: reference.position,
                        rotation: reference.quaternion,
                        friction: 0.7,
                        mass: 0.1,
                        sleeping: true,
                        colliders: [ { shape: 'cuboid', parameters: BRICK, category: 'object' } ],
                        waterGravityMultiplier: - 1,
                        contactThreshold: 15,
                        onCollision: (force, position) =>
                        {
                            this.game.audio.groups.get('hitBrick').playRandomNext(force, position)
                        }
                    },
                )
            )
        }

        // Instanced group
        this.instancedGroup = new InstancedGroup(references, base)

        // Tick update
        this.game.ticker.events.on('tick', () =>
        {
            for(const object of this.objects)
            {
                if(!object.physical.body.isSleeping() && object.physical.body.isEnabled())
                    object.visual.object3D.needsUpdate = true
            }
        }, 10)
    }

    /** Hewn sandstone, no two blocks the same, pale where the edges are worn */
    surface()
    {
        const { nature } = this.game

        const chance = random(vec2(float(instanceIndex), 3.7)).toVar()
        const facing = abs(normalGeometry)
        const spot = select(facing.y.greaterThan(0.6), positionGeometry.xz, select(facing.x.greaterThan(facing.z), positionGeometry.zy, positionGeometry.xy)).add(chance.mul(23)).toVar()
        const wide = nature.clouds(spot.mul(0.21))
        const fine = nature.clouds(spot.mul(0.83)).toVar()
        const cracked = nature.rock(spot.mul(0.37)).toVar()

        // Meters to the nearest edge: the middle one of the three distances to a side
        const sides = vec3(...BRICK).sub(abs(positionGeometry)).toVar()
        const toEdge = max(min(sides.x, sides.y), min(max(sides.x, sides.y), sides.z))
        const worn = ramp(0.12, 0.01, toEdge.add(fine.r.sub(0.5).mul(0.14))).toVar()
        const pits = ramp(0.36, 0.24, cracked.a.add(fine.g.mul(0.2))).toVar()

        const color = mix(vec3(0.50, 0.29, 0.15), vec3(0.62, 0.42, 0.25), chance)
            .mul(wide.r.mul(0.45).add(0.72))
            .mul(pits.mul(0.3).oneMinus())
            .add(vec3(0.16, 0.13, 0.09).mul(worn))

        return { color, normal: bumped(normalWorld, fine.r.mul(0.03).add(worn.mul(0.02)).sub(pits.mul(0.02))), roughness: 0.86 }
    }
}
