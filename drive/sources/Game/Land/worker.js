import { buildBase, buildGround, buildMaps, MAP_RESOLUTION } from './build.js'
import { cloudPicture, rockPicture } from './pictures.js'
import { buildTown } from './town.js'

/** Working out the land takes seconds, so several workers share it. Each works out the base for itself */
const PARTS = {
    ground: () => ({ ...buildGround(buildBase()), clouds: cloudPicture(), rock: rockPicture() }),
    town: () => ({ town: buildTown(buildGround(buildBase())) }),
    maps: ({ from, to }) => ({ from, ...buildMaps(buildBase(), from * MAP_RESOLUTION, to * MAP_RESOLUTION) }),
}

self.addEventListener('message', ({ data: order }) =>
{
    const data = PARTS[order.part](order)
    self.postMessage(data, buffersOf(data))
})

function buffersOf(value)
{
    if(value?.buffer)
        return [ value.buffer ]

    return typeof value === 'object' && value !== null ? Object.values(value).flatMap(buffersOf) : []
}
