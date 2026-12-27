import { buildLand } from './build.js'
import { cloudPicture, rockPicture } from './pictures.js'
import { buildTown } from './town.js'

// Working out land and town takes a second or two, so it happens beside the loading screen
const land = buildLand()
const data = { ...land, town: buildTown(land), clouds: cloudPicture(), rock: rockPicture() }

self.postMessage(data, buffersOf(data))

function buffersOf(value)
{
    if(value?.buffer)
        return [ value.buffer ]

    return typeof value === 'object' && value !== null ? Object.values(value).flatMap(buffersOf) : []
}
