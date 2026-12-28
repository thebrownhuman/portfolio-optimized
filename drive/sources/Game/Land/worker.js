import { buildBase, buildGround, buildMaps, MAP_RESOLUTION } from './build.js'
import { cloudPicture, rockPicture } from './pictures.js'
import { buildTown } from './town.js'
import { getKept, keep } from './keep.js'

/** Working out the land takes seconds, so several workers share it. Each works out the base for itself */
const PARTS = {
    ground: () => ({ ...buildGround(buildBase()), clouds: cloudPicture(), rock: rockPicture() }),
    town: () => ({ town: buildTown(buildGround(buildBase())) }),
    maps: ({ from, to }) => ({ from, ...buildMaps(buildBase(), from * MAP_RESOLUTION, to * MAP_RESOLUTION) }),
}

self.addEventListener('message', async ({ data: order }) =>
{
    const kept = await getKept(order)
    const data = kept ?? PARTS[order.part](order)
    const isKept = kept ? null : keep(order, data)
    self.postMessage(data, buffersOf(data))

    await isKept
    self.postMessage({ isDone: true })
})

function buffersOf(value)
{
    if(value?.buffer)
        return [ value.buffer ]

    return typeof value === 'object' && value !== null ? Object.values(value).flatMap(buffersOf) : []
}
