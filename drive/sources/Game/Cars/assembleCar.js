import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { attribute } from 'three/tsl'
import { Game } from '../Game.js'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'
import { CELL_RISE } from './carKit.js'

const LIGHTS = {
    headLights: 'emissiveOrangeRadialGradient', // The ones of the first car
    tailLights: 'carTailLights',
    stopLights: 'emissiveOrangeRadialGradient',
    backLights: 'emissiveWhiteRadialGradient',
    blinkerLeft: 'emissiveOrangeRadialGradient',
    blinkerRight: 'emissiveOrangeRadialGradient',
}

/** On the floor of the first car, which stays */
const SOCKETS = new THREE.Box3(new THREE.Vector3(- 1.48, 0.2, - 0.69), new THREE.Vector3(- 0.7, 0.3, 0.69))

/** Everything that isn't paint: colours and finishes are in the geometry, so all cars share it */
function getDetailMaterial(materials)
{
    if(!materials.list.has('carDetail'))
    {
        const finish = attribute('finish', 'vec2')

        materials.save('carDetail', new MeshDefaultMaterial({
            colorNode: attribute('color', 'vec3'),
            roughnessNode: finish.x,
            metalnessNode: finish.y,
        }))
        materials.list.get('carDetail').userData.prevent = true // Has no name to be found by
        materials.createEmissiveGradient('carTailLights', '#ff4a3a', '#ff1f1f', 0.55)
        materials.createEmissiveGradient('carEnergy', '#8ceeff', '#0a9dff', 1.6)
    }

    return materials.list.get('carDetail')
}

/** What moves with the boost: a cell has its foot at y = 0 once it is down */
function fillCell(cell, layers, i, detail)
{
    const { materials } = Game.getInstance()

    for(const [ name, layer, material ] of [ [ 'cage', 'cellCage', detail ], [ 'light', 'cellLight', materials.list.get('carEnergy') ] ])
    {
        if(!layers.has(`${layer}${i}`))
            continue

        const mesh = new THREE.Mesh(layers.get(`${layer}${i}`), material)
        mesh.name = name
        cell.add(mesh)
    }
}

/** Without the faces that lie completely in a box */
function cut(geometry, box)
{
    const { position } = geometry.attributes
    const index = Array.from(geometry.index.array)
    const corner = new THREE.Vector3()
    const kept = []
    for(let i = 0; i < index.length; i += 3)
    {
        const corners = index.slice(i, i + 3)
        if(!corners.every((j) => box.containsPoint(corner.fromBufferAttribute(position, j))))
            kept.push(...corners)
    }

    const copy = geometry.clone()
    copy.setIndex(kept)
    return copy
}

/** Puts the layers of a CarKit on a loaded model, which gives up its own cells and their sockets for them */
export function assembleExtras(model, layers)
{
    const detail = getDetailMaterial(Game.getInstance().materials)
    const find = (name) =>
    {
        let found = null
        model.traverse((child) => found ??= child.name.startsWith(name) ? child : null)
        return found
    }

    const extras = new THREE.Mesh(layers.get('detail'), detail)
    extras.name = 'extras'
    find('chassis').add(extras)

    const common = find('common')
    common.geometry = cut(common.geometry, SOCKETS)

    const energy = find('energy')
    const { position, normal, uv } = layers.get('energy').attributes
    const added = new THREE.BufferGeometry()
    for(const [ name, attribute ] of Object.entries({ position, normal, uv }))
        added.setAttribute(name, attribute)
    const own = energy.geometry.index ? energy.geometry.toNonIndexed() : energy.geometry.clone()
    for(const name of Object.keys(own.attributes))
        if(!added.attributes[name])
            own.deleteAttribute(name)
    energy.updateMatrix()
    energy.geometry = mergeGeometries([ own, added.clone().applyMatrix4(energy.matrix.clone().invert()) ])

    for(const i of [ 1, 2, 3 ])
    {
        const cell = find(`cell${i}`)
        cell.clear()
        fillCell(cell, layers, i, detail)
    }
}

/**
 * Puts the layers of a CarKit together with the names VisualVehicle looks for
 */
export function assembleCar(layers, paint)
{
    const { materials } = Game.getInstance()
    const detail = getDetailMaterial(materials)

    const create = (name, layer, material, parent) =>
    {
        if(!layers.has(layer))
            return null

        const mesh = new THREE.Mesh(layers.get(layer), material)
        mesh.name = name
        parent.add(mesh)
        return mesh
    }

    const model = new THREE.Group()

    const chassis = new THREE.Group()
    chassis.name = 'chassis'
    model.add(chassis)

    create('details', 'detail', detail, chassis)
    create('bodyPainted', 'paint', paint, chassis)
    for(const layer in LIGHTS)
        create(layer, layer, materials.list.get(LIGHTS[layer]), chassis)

    // Lights up with the boost, while the cells sink into their places
    create('energy', 'energy', detail, chassis)
    for(const i of [ 1, 2, 3 ])
    {
        const cell = new THREE.Group()
        cell.name = `cell${i}`
        cell.position.y = CELL_RISE
        chassis.add(cell)

        fillCell(cell, layers, i, detail)
    }

    const wheel = new THREE.Group()
    wheel.name = 'wheelContainer'
    model.add(wheel)

    const cylinder = create('wheelCylinder', 'wheel', detail, wheel)
    create('wheelPainted', 'wheelPaint', paint, cylinder)
    create('wheelHub', 'hub', detail, wheel)

    // Does not steer
    const axle = new THREE.Group()
    axle.name = 'wheelAxle'
    axle.rotation.order = 'YXZ'
    wheel.add(axle)
    create('axleDetails', 'axle', detail, axle)
    create('wheelSuspension', 'suspension', detail, axle)
    create('wheelArms', 'arms', detail, axle)

    return model
}
