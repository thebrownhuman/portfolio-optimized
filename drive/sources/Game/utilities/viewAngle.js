/**
 * The part of the camera the player can turn: around the car (theta) and up or down (phi).
 */

const isBetween = (value, min, max) => typeof value === 'number' && value >= min && value <= max

/**
 * Reads back a saved angle. Anything that isn't a usable angle gives null.
 */
export function parseViewAngle(text, phiEdges)
{
    try
    {
        const { theta, phi } = JSON.parse(text)

        if(isBetween(theta, - Math.PI, Math.PI) && isBetween(phi, phiEdges.min, phiEdges.max))
            return { theta, phi }
    }
    catch
    {
        // Damaged or missing => same as nothing saved
    }

    return null
}

/**
 * Brings an angle that went round several times back between - PI and PI
 */
export function wrapAngle(angle)
{
    return Math.atan2(Math.sin(angle), Math.cos(angle))
}

/**
 * How far the camera can go before it sees past the area that was sized for the default phi.
 * Grass, floor, water and shadows only cover that area, so a lower camera has to stay closer.
 */
export function getRadiusLimit(phi, defaultPhi, defaultRadius, halfFov)
{
    return defaultRadius * Math.cos(phi + halfFov) / Math.cos(defaultPhi + halfFov)
}
