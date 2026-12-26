/** Share of the way to go this frame, whatever the frame rate */
export const getEasing = (delta, speed) => 1 - Math.exp(- delta * speed)

/** From one time of day to another the short way round, in days (-0.5 to 0.5) */
export const getShortestTurn = (from, to) =>
{
    const turn = (((to - from) % 1) + 1) % 1
    return turn > 0.5 ? turn - 1 : turn
}

/** Always between 0 and 1, negative times too */
export const wrapProgress = (progress) => ((progress % 1) + 1) % 1

/** How far the lamps of the car are up: all the way in the dark, half of it in the rain */
export const getHeadLights = ({ lamps = 0, rain = 0 }) => Math.min(1, Math.max(0, lamps * 1.4, rain * 0.6))

/** The ground gets wet within seconds and takes its time to dry */
export const getWetness = (wetness, water, delta) =>
{
    if(water > wetness)
        return Math.min(water, wetness + delta / 7)

    return Math.max(water, wetness - delta / 45)
}

/**
 * Mud on the car after driving that far: dry ground only leaves some dust, wet ground covers it,
 * and water takes it off
 */
export const getMud = (mud, { distance = 0, wetness = 0, rain = 0, inWater = false }, delta) =>
{
    const limit = 0.45 + 0.55 * wetness
    const added = inWater || mud > limit ? 0 : distance * (0.0004 + 0.003 * wetness)
    const washed = delta * (inWater ? 0.9 : 0.05 * rain)

    return Math.min(1, Math.max(0, mud + added - washed))
}
