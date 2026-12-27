import { alea } from 'seedrandom'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { cos, float, Fn, instancedBufferAttribute, mix, normalLocal, normalWorld, positionLocal, positionView, rotateUV, screenSize, screenUV, sin, smoothstep, step, texture, uniform, uv, vec2, vec3 } from 'three/tsl'
import * as THREE from 'three/webgpu'
import { Game } from '../Game.js'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'
import { lerp } from '../utilities/maths.js'

const rng = new alea('foliage')

export class Foliage
{
    constructor(references, colorANode, colorBNode, seeThrough = false)
    {
        this.game = Game.getInstance()

        this.references = references
        this.colorANode = colorANode
        this.colorBNode = colorBNode
        this.seeThrough = seeThrough
        this.seeThroughMultiplier = 1

        this.setGeometry()
        this.setMaterial()
        this.setFromReferences()
        this.setInstancedMesh()

        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 10)
    }

    setGeometry()
    {
        const count = 80
        const planes = []

        for(let i = 0; i < count; i++)
        {
            const plane = new THREE.PlaneGeometry(0.8, 0.8)

            // Position
            const spherical = new THREE.Spherical(
                1 - Math.pow(rng(), 3),
                Math.PI * 2 * rng(),
                Math.PI * rng()
            )
            const position = new THREE.Vector3().setFromSpherical(spherical)

            plane.rotateZ(rng() * 9999)
            plane.rotateY(0)
            plane.translate(
                position.x,
                position.y,
                position.z
            )

            // Normal
            const normal = position.clone().normalize()
            const normalArray = new Float32Array(12)
            for(let i = 0; i < 4; i++)
            {
                const i3 = i * 3

                const position = new THREE.Vector3(
                    plane.attributes.position.array[i3    ],
                    plane.attributes.position.array[i3 + 1],
                    plane.attributes.position.array[i3 + 2],
                )

                const mixedNormal = position.lerp(normal, 0.85)
                
                normalArray[i3    ] = mixedNormal.x
                normalArray[i3 + 1] = mixedNormal.y
                normalArray[i3 + 2] = mixedNormal.z
            }
            
            plane.setAttribute('normal', new THREE.BufferAttribute(normalArray, 3))

            // Save
            planes.push(plane)
        }

        // Merge all planes
        this.geometry = mergeGeometries(planes)
    }

    setMaterial()
    {
        this.material = {}
        
        // Alpha
        this.material.threshold = uniform(0.3)

        this.material.seeThroughPosition = uniform(vec2())
        this.material.seeThroughEdgeMin = uniform(0.11)
        this.material.seeThroughEdgeMax = uniform(0.57)

        const foliageAlpha = Fn(() =>
        {
            const rotatedUv = rotateUV(
                uv(),
                this.game.wind.offsetNode(positionLocal.xz).length().mul(2.2),
                vec2(0.5)
            )
            
            return texture(this.game.resources.foliageTexture, rotatedUv).r
        })

        const alphaNode = Fn(() =>
        {
            let alpha = float(1)

            // See through around the vehicle
            if(this.seeThrough)
            {
                // Distance to vehicle fade
                const toVehicle = screenUV.sub(this.material.seeThroughPosition)
                toVehicle.mulAssign(vec2(screenSize.x.div(screenSize.y), 1))
                const distanceToVehicle = toVehicle.length()
                const { drive } = this.game.view
                const isBehind = step(this.game.nature.carOnScreen.z, positionView.z.negate().add(1.6))
                const distanceFade = smoothstep(this.material.seeThroughEdgeMin, this.material.seeThroughEdgeMax, distanceToVehicle).max(isBehind.mul(drive.open))

                // Foliage texture
                const foliageSDF = foliageAlpha()

                // Alpha
                alpha.assign(foliageSDF.mul(distanceFade.mul(this.material.threshold.oneMinus()).add(this.material.threshold)))
            }
            else
            {
                // Bushes are too low to be in the way from above, but not on the road
                const { drive } = this.game.view
                alpha.assign(foliageAlpha().mul(this.game.nature.openNode().max(drive.open.oneMinus())))
            }

            alpha.subAssign(this.material.threshold)
            return alpha
        })()
        
        // Instance
        const colorNode = Fn(() =>
        {
            const mixStrength = normalWorld.dot(this.game.lighting.directionUniform).smoothstep(0, 1)
            return mix(this.colorANode, this.colorBNode, mixStrength)
        })()
        this.material.instance = new MeshDefaultMaterial({
            // shadowSide: THREE.FrontSide,
            colorNode: colorNode,
            alphaNode: alphaNode,
            hasSnow: true,
            hasWater: false
        })
        // this.material.instance.outputNode = vec4(colorNode, 1)
    
        // Position
        this.material.instance.positionNode = Fn( ( { object } ) =>
        {
            // The leaves are flat and face the default camera angle => turn them with the camera
            const center = instancedBufferAttribute(this.instanceCenter)
            const turn = this.game.view.spherical.turnUniform
            const turnCos = cos(turn)
            const turnSin = sin(turn)

            const turned = (vector) => vec3(
                vector.x.mul(turnCos).add(vector.z.mul(turnSin)),
                vector.y,
                vector.z.mul(turnCos).sub(vector.x.mul(turnSin))
            )

            positionLocal.assign(turned(positionLocal.sub(center).toVar()).add(center))
            normalLocal.assign(turned(normalLocal.toVar()))

            return positionLocal//.add(vec3(wind.x, 0, wind.y).mul(multiplier))
        })()

        // Received shadow position
        this.material.shadowOffset = uniform(1)
        this.material.instance.receivedShadowPositionNode = positionLocal.add(this.game.lighting.directionUniform.mul(this.material.shadowOffset))

        this.material.instance.maskShadowNode = texture(this.game.resources.foliageTexture).r.greaterThan(0.5)
    }

    setFromReferences()
    {
        this.transformMatrices = []

        const { defaultPhi, defaultTheta } = this.game.view.spherical
        const towardCamera = new THREE.Vector3().setFromSphericalCoords(1, defaultPhi, defaultTheta)

        for(const _child of this.references)
        {
            const size = _child.scale.x

            const object = new THREE.Object3D()
            
            // Rotate randomly but always facing the camera default angle
            const angle = Math.PI * 2 * rng()
            object.up.set(Math.sin(angle), Math.cos(angle), 0)
            object.lookAt(towardCamera)

            object.position.copy(_child.position)
            object.scale.setScalar(size)
            object.updateMatrix()

            this.transformMatrices.push(object.matrix)
        }
    }
    
    setInstancedMesh()
    {
        this.mesh = new THREE.InstancedMesh(this.geometry, this.material.instance, this.transformMatrices.length)
        this.mesh.receiveShadow = true
        this.mesh.castShadow = true
        this.mesh.count = this.transformMatrices.length
        this.mesh.frustumCulled = false
        this.game.scene.add(this.mesh)

        this.instanceCenter = new THREE.InstancedBufferAttribute(new Float32Array(this.mesh.count * 3), 3)

        let i = 0
        for(const matrix of this.transformMatrices)
        {
            this.mesh.setMatrixAt(i, matrix)
            this.instanceCenter.array.set(matrix.elements.slice(12, 15), i * 3)
            i++
        }

        this.game.world.herds.add(this.mesh, [ this.instanceCenter ])
    }

    update()
    {
        this.material.seeThroughPosition.value.copy(this.game.world.visualVehicle.screenPosition)

        const { drive, spherical } = this.game.view
        this.material.seeThroughEdgeMin.value = lerp(3 / spherical.radius.current * this.seeThroughMultiplier, 0.5, drive.weight)
        this.material.seeThroughEdgeMax.value = lerp(15 / spherical.radius.current * this.seeThroughMultiplier, 0.9, drive.weight)
    }
}