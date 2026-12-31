export const BLAST = {
    middle: 1.5, // From the nose of the first car to its middle. Every push is written for that distance
    slowMotion: 0.8, // How hard a crate that blows up has to push the car, in metres per second
}

/**
 * How far a blast is from a car, on the ground. Measured from the bodywork, as the middle of a long car is
 * still far away when the blast is right at its nose. `offset` goes from the car to the blast.
 */
export function getBlastDistance(offset, forward, { size, x = 0 })
{
    const long = Math.hypot(forward.x, forward.z) || 1
    const along = (offset.x * forward.x + offset.z * forward.z) / long - x
    const across = (offset.z * forward.x - offset.x * forward.z) / long

    return Math.hypot(Math.max(Math.abs(along) - size[0], 0), Math.max(Math.abs(across) - size[2], 0)) + BLAST.middle
}
