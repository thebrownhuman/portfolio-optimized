import { closest, isInside, randomizer } from './curves.js'
import { coast } from './layout.js'

/** Metres to the nearest river or lake shore, below 0 in the water */
export function freshGap(x, z)
{
    const onRiver = closest(x, z, coast.river)
    const half = coast.river[onRiver.index][2]
    const lake = closest(x, z, coast.lake, true).distance * (isInside(x, z, coast.lake) ? - 1 : 1)

    return Math.min(onRiver.distance - half, lake)
}

/** Metres to the coast of the main land, below 0 in the sea */
export const coastGap = (x, z) => closest(x, z, coast.mainland, true).distance * (isInside(x, z, coast.mainland) ? 1 : - 1)

/**
 * Poisson disk sampling: random places that never come closer to each other than `gap`,
 * like plants that need their share of light. `accept(x, z)` says where one may stand
 */
export function scatter({ minX, maxX, minZ, maxZ, gap, seed = 1, tries = 14 }, accept)
{
    const random = randomizer(seed)
    const size = gap / Math.SQRT2
    const columns = Math.ceil((maxX - minX) / size)
    const rows = Math.ceil((maxZ - minZ) / size)
    const grid = new Int32Array(columns * rows).fill(- 1)
    const places = []
    const open = []

    const fits = (x, z) =>
    {
        if(x < minX || x >= maxX || z < minZ || z >= maxZ)
            return false

        const column = Math.floor((x - minX) / size)
        const row = Math.floor((z - minZ) / size)
        for(let j = Math.max(row - 2, 0); j <= Math.min(row + 2, rows - 1); j++)
        {
            for(let i = Math.max(column - 2, 0); i <= Math.min(column + 2, columns - 1); i++)
            {
                const other = grid[j * columns + i]
                if(other < 0)
                    continue

                const [ dx, dz ] = [ places[other][0] - x, places[other][1] - z ]
                if(dx * dx + dz * dz < gap * gap)
                    return false
            }
        }
        return true
    }
    const put = (x, z) =>
    {
        grid[Math.floor((z - minZ) / size) * columns + Math.floor((x - minX) / size)] = places.length
        open.push(places.length)
        places.push([ x, z ])
    }

    // From a few starts, or a place that is cut off would stay empty
    for(let i = 0; i < 24; i++)
    {
        const [ x, z ] = [ minX + random() * (maxX - minX), minZ + random() * (maxZ - minZ) ]
        if(fits(x, z))
            put(x, z)
    }

    while(open.length)
    {
        const slot = Math.floor(random() * open.length)
        const from = places[open[slot]]
        let found = false
        for(let i = 0; i < tries && !found; i++)
        {
            const angle = random() * Math.PI * 2
            const far = gap * (1 + random())
            const [ x, z ] = [ from[0] + Math.cos(angle) * far, from[1] + Math.sin(angle) * far ]
            if(fits(x, z))
            {
                put(x, z)
                found = true
            }
        }
        if(!found)
            open.splice(slot, 1)
    }

    return accept ? places.filter(([ x, z ]) => accept(x, z)) : places
}
