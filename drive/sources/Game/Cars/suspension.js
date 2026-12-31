import { getCar, getSuspensionScale, getWheelY } from '../../data/cars.js'

/**
 * Draws what is between the body and a wheel at `y`, which goes up and down
 * @param {{ suspension?: THREE.Mesh, arms?: THREE.Mesh }} parts of one wheel, they move with it
 */
export function fitSuspension({ suspension, arms }, car, y)
{
    if(suspension)
        suspension.scale.y = getSuspensionScale(car, y)

    // One end stays on the wheel, the other one on the body. They were made for the height from the factory
    if(arms)
    {
        if(!arms.geometry.boundingBox)
            arms.geometry.computeBoundingBox()

        const { min, max } = arms.geometry.boundingBox
        const slope = (getWheelY(getCar(car.id).wheels) - y) / (max.z - min.z)
        arms.matrixAutoUpdate = false
        arms.matrix.makeShear(0, 0, 0, 0, 0, slope).setPosition(0, - slope * min.z, 0)
        arms.matrixWorldNeedsUpdate = true
    }
}
