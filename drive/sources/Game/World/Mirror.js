import * as THREE from 'three/webgpu'
import { attribute, cameraProjectionMatrix, cameraViewMatrix, Discard, float, floor, Fn, fract, mix, positionWorld, screenUV, select, step, texture, varying, vec2, vec3, vec4 } from 'three/tsl'
import { Game } from '../Game.js'
import { random } from '../Land/Nature.js'
import { STUFF } from '../Land/kit.js'

/**
 * Buildings, palms and the car upside down in the water. They are drawn a second time from under the surface,
 * small and with a plain shader, and only while there is water on the screen: the sea, or puddles after rain.
 */
export class Mirror
{
    constructor()
    {
        this.game = Game.getInstance()

        this.level = this.game.water.surfaceElevation
        this.scale = 0.35
        this.scene = new THREE.Scene()
        this.camera = new THREE.PerspectiveCamera()
        this.target = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType })
        this.empty = true
        this.car = { model: null, meshes: [], materials: new WeakMap() }

        this.position = new THREE.Vector3()
        this.goal = new THREE.Vector3()
        this.up = new THREE.Vector3()

        const resize = () =>
        {
            const { width, height, pixelRatio } = this.game.viewport
            this.target.setSize(Math.round(width * pixelRatio * this.scale), Math.round(height * pixelRatio * this.scale))
        }
        resize()
        this.game.viewport.events.on('throttleChange', resize, 3)

        // After camera, light and weather, before the picture is drawn
        this.game.ticker.events.on('tick', () =>
        {
            this.update()
        }, 997)
    }

    /** What the water shows instead of the sky. `slope` of the waves pulls the picture about */
    node(sky, slope)
    {
        const place = vec2(screenUV.x.oneMinus(), screenUV.y).add(slope.mul(vec2(0.035, 0.07)))
        const seen = texture(this.target.texture, place).level(0)

        return sky.mul(seen.a.oneMinus()).add(seen.rgb)
    }

    /** The same for water that lies higher than the sea. From afar it is the same picture, moved by twice the height */
    nodeAbove(sky, slope)
    {
        const lift = positionWorld.y.sub(this.level).mul(2)
        const clip = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(positionWorld.sub(vec3(0, lift, 0)), 1))
        const seen = clip.xy.div(clip.w).mul(vec2(- 0.5, - 0.5)).add(0.5)
        const place = seen.add(slope.mul(vec2(0.035, 0.07)))
        const image = texture(this.target.texture, place).level(0)

        // Not in the picture
        const inside = step(0, place.y).mul(step(place.y, 1)).mul(step(0, place.x)).mul(step(place.x, 1))

        return sky.mul(image.a.mul(inside).oneMinus()).add(image.rgb.mul(inside))
    }

    /** Copies of what belongs to the body of a car. They share the shapes, so dents show too */
    setCar(model)
    {
        const { lighting, cars } = this.game
        const { car } = this

        for(const { copy } of car.meshes)
            copy.removeFromParent()

        car.model = model
        car.meshes = []

        cars.group.traverse((mesh) =>
        {
            if(!mesh.isMesh || !mesh.castShadow)
                return

            let material = mesh.material
            const tint = material._colorNode
            if(tint)
            {
                if(!car.materials.has(material))
                {
                    const plain = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
                    const light = lighting.colorUniform.mul(lighting.intensityUniform).mul(0.2).add(lighting.ambientColor.mul(lighting.ambientIntensity))
                    plain.outputNode = vec4(vec3(tint).mul(light), 1)
                    car.materials.set(material, plain)
                }
                material = car.materials.get(material)
            }

            const copy = new THREE.Mesh(mesh.geometry, material)
            copy.matrixAutoUpdate = false
            copy.frustumCulled = false
            this.scene.add(copy)
            car.meshes.push({ mesh, copy })
        })
    }

    updateCar()
    {
        const { cars, world } = this.game
        const { model } = world.visualVehicle

        if(model !== this.car.model)
            this.setCar(model)

        cars.group.updateMatrixWorld()
        for(const { mesh, copy } of this.car.meshes)
        {
            copy.visible = mesh.visible && mesh.parent.visible
            copy.geometry = mesh.geometry
            copy.matrix.copy(mesh.matrixWorld)
            copy.matrixWorldNeedsUpdate = true
        }
    }

    addTown(geometries)
    {
        const { lighting, nature } = this.game

        const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
        material.outputNode = Fn(() =>
        {
            Discard(positionWorld.y.lessThan(this.level))

            const tint = attribute('tint', 'vec4')
            const stuff = attribute('stuff', 'vec4').mul(255).round()
            const chance = stuff.y.div(255)
            const skin = attribute('skin', 'vec4')
            const above = skin.y.add(skin.w)
            const normal = varying(attribute('normal', 'vec4').xyz).normalize()
            const is = (name) => select(stuff.x.sub(STUFF[name]).abs().lessThan(0.5), float(1), float(0))

            const color = tint.rgb.mul(tint.rgb).toVar()
            const [ glass, windows ] = [ is('glass').toVar(), is('windows').toVar() ]

            // The same panes are lit as on the real thing
            const grid = mix(vec2(skin.x, above).div(vec2(0.72, 1.15)), vec2(skin.x, above).div(vec2(1.05, 1.25)), windows)
            const id = floor(grid)
            const luck = random(id.add(chance.mul(mix(71, 53, windows))))
            const lit = mix(step(0.56, random(id.mul(vec2(1, 3.7)).add(chance.mul(13)).floor())), step(0.55, luck), windows)
            const inside = fract(grid).sub(0.5).abs()
            const pane = step(inside.x, mix(0.45, 0.3, windows)).mul(step(inside.y, mix(0.44, 0.32, windows)))

            const light = lighting.colorUniform.mul(lighting.intensityUniform).mul(normal.dot(lighting.directionUniform).max(0)).mul(0.32)
                .add(lighting.ambientColor.mul(lighting.ambientIntensity))
            const sky = nature.skyNode(vec3(normal.x, 0.35, normal.z).normalize())
            const shaded = color.mul(light).mul(pane.mul(windows).mul(0.7).oneMinus()).toVar()
            shaded.assign(mix(shaded, sky.mul(color.mul(0.9).add(0.35)), glass.mul(0.65)))

            const lamp = vec3(1, 0.66, 0.3).mul(lit).mul(pane).mul(luck.add(0.3)).mul(glass.add(windows))
                .add(color.mul(is('glow')).mul(4))
            shaded.addAssign(lamp.mul(lighting.lampsIntensity))

            return vec4(shaded, 1)
        })()

        for(const geometry of geometries)
        {
            const mesh = new THREE.Mesh(geometry, material)
            mesh.matrixAutoUpdate = false
            this.scene.add(mesh)
        }
    }

    /** Palms and pines once more: all of them, as the camera under the surface sees others */
    addPlants(instanced, color)
    {
        const { lighting } = this.game

        const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
        material.outputNode = Fn(() =>
        {
            Discard(positionWorld.y.lessThan(this.level))

            const light = lighting.colorUniform.mul(lighting.intensityUniform).mul(0.2).add(lighting.ambientColor.mul(lighting.ambientIntensity))

            return vec4(color.mul(light), 1)
        })()

        const mesh = new THREE.InstancedMesh(instanced.geometry, material, instanced.count)
        mesh.instanceMatrix.copy(instanced.instanceMatrix)
        mesh.frustumCulled = false
        this.scene.add(mesh)
    }

    /** Is there water in the part of the land the camera sees? */
    seesWater()
    {
        const { position, radius } = this.game.view.optimalArea
        for(let i = - 3; i <= 3; i++)
        {
            for(let j = - 3; j <= 3; j++)
            {
                if(this.game.land.getHeight(position.x + i / 3 * radius, position.z + j / 3 * radius) < this.level - 0.1)
                    return true
            }
        }

        return false
    }

    update()
    {
        const { renderer } = this.game.rendering
        const { camera } = this.game.view

        const wanted = this.game.quality.level === 0 && (this.game.atmosphere.wetness.value > 0.05 || this.seesWater())
        if(!wanted && this.empty)
            return

        this.empty = !wanted
        if(wanted)
            this.updateCar()

        // The camera under the surface, looking up the way the real one looks down
        const flip = (vector) => vector.setY(this.level * 2 - vector.y)
        flip(this.position.setFromMatrixPosition(camera.matrixWorld))
        flip(this.goal.set(0, 0, - 1).applyMatrix4(camera.matrixWorld))
        this.up.set(0, 1, 0).transformDirection(camera.matrixWorld)
        this.up.y *= - 1

        this.camera.coordinateSystem = camera.coordinateSystem
        this.camera.position.copy(this.position)
        this.camera.up.copy(this.up)
        this.camera.lookAt(this.goal)
        this.camera.updateMatrixWorld()
        this.camera.projectionMatrix.copy(camera.projectionMatrix)
        this.camera.projectionMatrixInverse.copy(camera.projectionMatrixInverse)

        const before = renderer.getRenderTarget()
        renderer.setRenderTarget(this.target)
        if(wanted)
            renderer.render(this.scene, this.camera)
        else
            renderer.clear()
        renderer.setRenderTarget(before)
    }
}
