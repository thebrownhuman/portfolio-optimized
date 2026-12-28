import * as THREE from 'three/webgpu'
import { attribute } from 'three/tsl'
import { Game } from '../Game.js'
import { MeshDefaultMaterial } from '../Materials/MeshDefaultMaterial.js'

const LIGHTS = {
    headLights: 'emissiveOrangeRadialGradient', // The ones of the first car
    tailLights: 'carTailLights',
    stopLights: 'emissiveOrangeRadialGradient',
    backLights: 'emissiveWhiteRadialGradient',
    blinkerLeft: 'emissiveOrangeRadialGradient',
    blinkerRight: 'emissiveOrangeRadialGradient',
}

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
    }

    return materials.list.get('carDetail')
}

/** What a loaded model gets on top */
export function assembleExtras(layers)
{
    const mesh = new THREE.Mesh(layers.get('detail'), getDetailMaterial(Game.getInstance().materials))
    mesh.name = 'extras'
    return mesh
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
        cell.position.y = 0.2
        chassis.add(cell)

        create('cage', `cellCage${i}`, detail, cell)
        create('light', `cellLight${i}`, materials.list.get('emissivePurpleRadialGradient'), cell)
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

    return model
}
