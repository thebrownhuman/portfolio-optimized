import { alea } from 'seedrandom'
import * as THREE from 'three/webgpu'
import { attribute, color, fract, mix, positionLocal, uniform, varying, vec3 } from 'three/tsl'
import { Game } from '../Game.js'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'
import { Flowers } from './Flowers.js'
import { Foliage } from './Foliage.js'
import { Trees } from './Trees.js'

const rng = new alea('plants')

/** Palms, pines, trees, bushes and flowers, all where the land says that they grow */
export class Plants
{
    constructor()
    {
        this.game = Game.getInstance()

        const { palm, pine, tree, bush, flower } = this.game.land.town.plants
        const { resources } = this.game

        this.setFronds(palm, palmCrown(), '#143b0d', '#6f8f22')
        this.setFronds(pine, pineBranches(), '#0c2a1b', '#3a6b3c')

        const trees = this.getReferences(tree)
        this.oakTrees = new Trees('Oak Trees', resources.oakTreesVisualModel.scene, trees.filter((_, i) => i % 3), '#3f5f16', '#8fa83a')
        this.cherryTrees = new Trees('Cherry Trees', resources.cherryTreesVisualModel.scene, trees.filter((_, i) => i % 3 === 0), '#c8527e', '#ffb0c4')

        this.bushes = new Foliage(this.getReferences(bush, 0.35), uniform(color('#3d5a17')), uniform(color('#93a53a')))
        this.flowers = new Flowers(this.getReferences(flower))
    }

    /** `places`: x, y, z, scale, turn */
    getReferences(places, lift = 0)
    {
        const references = []
        for(let i = 0; i < places.length; i += 5)
        {
            const reference = new THREE.Object3D()
            reference.position.set(places[i], places[i + 1] + lift * places[i + 3], places[i + 2])
            reference.rotation.y = places[i + 4]
            reference.scale.setScalar(places[i + 3])
            reference.updateMatrix()
            reference.updateMatrixWorld()
            references.push(reference)
        }

        return references
    }

    setFronds(places, geometry, dark, bright)
    {
        const references = this.getReferences(places)
        const leaf = varying(attribute('leaf', 'vec2'))

        const material = new MeshDefaultMaterial({
            side: THREE.DoubleSide,
            colorNode: mix(color(dark), color(bright), leaf.x.smoothstep(0.1, 1.3)).mul(fract(leaf.y.mul(7.3)).mul(0.5).add(0.8)),
            alphaNode: this.game.nature.openNode(),
            hasSnow: true,
            hasWater: false,
            hasLightBounce: false,
            thinNode: vec3(0.8, 0.9, 0.5),
        })

        const reach = attribute('leaf', 'vec2').x
        const gust = this.game.wind.offsetNode(positionLocal.xz).mul(reach.mul(reach)).mul(0.9)
        material.positionNode = positionLocal.add(vec3(gust.x, gust.length().mul(- 0.35), gust.y))

        const mesh = new THREE.InstancedMesh(geometry, material, references.length)
        references.forEach((reference, i) => mesh.setMatrixAt(i, reference.matrix))
        mesh.castShadow = true
        mesh.receiveShadow = true
        mesh.frustumCulled = false
        this.game.scene.add(mesh)
        this.game.world.mirror.addPlants(mesh, mix(color(dark), color(bright), 0.5))
        this.game.world.herds.add(mesh)

        return mesh
    }
}

/** Leaflets on both sides of a rib. `leaf`: way along the rib and beyond, number of the rib */
class Fronds
{
    constructor()
    {
        this.position = []
        this.leaf = []
    }

    add(rib, across, number, { leaflets, width, droop })
    {
        const point = new THREE.Vector3()
        for(let i = 1; i <= leaflets; i++)
        {
            const t = i / leaflets
            const [ a, b ] = [ rib(t - 0.7 / leaflets), rib(t + 0.45 / leaflets) ]
            const reach = width * (Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.12)) + 0.13)
            for(const side of [ - 1, 1 ])
            {
                point.copy(rib(Math.min(1.08, t + 0.16))).addScaledVector(across, side * reach)
                point.y -= reach * droop * (0.7 + rng() * 0.6)
                this.position.push(a.x, a.y, a.z, b.x, b.y, b.z, point.x, point.y, point.z)
                this.leaf.push(t, number, t, number, 1.3, number)
            }
        }
    }

    done()
    {
        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3))
        geometry.setAttribute('leaf', new THREE.Float32BufferAttribute(this.leaf, 2))
        geometry.computeVertexNormals()

        // Lean the light towards the sky, or leaves that face away turn black
        const { normal } = geometry.attributes
        const lean = new THREE.Vector3()
        for(let i = 0; i < normal.count; i++)
        {
            lean.fromBufferAttribute(normal, i)
            lean.y = Math.abs(lean.y) + 0.9
            lean.normalize()
            normal.setXYZ(i, lean.x, lean.y, lean.z)
        }

        return geometry
    }
}

function palmCrown()
{
    const fronds = new Fronds()
    const count = 13
    for(let i = 0; i < count; i++)
    {
        const turn = i / count * Math.PI * 2 + rng() * 0.3
        const length = 2.2 + rng() * 0.7
        const lift = i % 3 ? 0.5 + rng() * 0.45 : 1.15 + rng() * 0.3
        const rib = (t) =>
        {
            const way = t * length
            return new THREE.Vector3(Math.cos(turn) * way * (1 - t * 0.18), lift * way * 0.75 - 0.42 * way * way, Math.sin(turn) * way * (1 - t * 0.18))
        }
        fronds.add(rib, new THREE.Vector3(- Math.sin(turn), 0, Math.cos(turn)), i / count, { leaflets: 15, width: 0.55, droop: 0.5 })
    }

    return fronds.done()
}

function pineBranches()
{
    const fronds = new Fronds()
    const tiers = 9
    let number = 0
    for(let tier = 0; tier < tiers; tier++)
    {
        const t = tier / (tiers - 1)
        const count = Math.round(10 - t * 5)
        const length = 1.75 * (1 - t) ** 0.85 + 0.3
        const height = 0.9 + t * 4.1
        for(let i = 0; i < count; i++)
        {
            const turn = (i + tier * 0.5) / count * Math.PI * 2 + rng() * 0.3
            const rib = (share) =>
            {
                const way = share * length
                return new THREE.Vector3(Math.cos(turn) * way, height + way * (t * 0.7 - 0.1) - way * way * 0.13, Math.sin(turn) * way)
            }
            fronds.add(rib, new THREE.Vector3(- Math.sin(turn), 0, Math.cos(turn)), number++ * 0.618, { leaflets: 8, width: 0.42 * (1 - t * 0.5), droop: 0.45 })
        }
    }

    return fronds.done()
}
