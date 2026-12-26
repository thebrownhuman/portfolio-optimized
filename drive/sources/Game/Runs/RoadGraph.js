/** What turns cost, in metres of detour */
const TURN = 18
const TURN_AROUND = 60
const REACH = 1.6 // Roads meet when their middles are that much further apart than half the width of the wider one

/**
 * All roads as one net, to find the way from one place to another. Every sample of a road is two knots,
 * one for each direction, so that a way that makes the car turn around is a long one.
 */
export class RoadGraph
{
    constructor(roads, { without = [], pads = [] } = {})
    {
        this.roads = roads.filter(({ name }) => !without.includes(name))
        this.setSpots()
        this.setLinks(pads)
    }

    setSpots()
    {
        this.spots = []

        for(const road of this.roads)
        {
            const { samples, closed } = road
            const first = this.spots.length
            const at = (i) => closed ? first + (i + samples.length) % samples.length : i < 0 || i >= samples.length ? - 1 : first + i

            samples.forEach(([ x, z ], i) =>
            {
                const [ before, after ] = [ samples[Math.max(i - 1, 0)], samples[Math.min(i + 1, samples.length - 1)] ]
                const size = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1

                this.spots.push({
                    x, z, road, index: i,
                    dx: (after[0] - before[0]) / size, dz: (after[1] - before[1]) / size,
                    next: at(i + 1), previous: at(i - 1),
                    links: [],
                })
            })
        }
    }

    /** Crossings and ends of roads: to the closest place of the other one. Paved places connect everything on them */
    setLinks(pads)
    {
        const starts = new Map()
        this.spots.forEach(({ road, index }, i) => index === 0 && starts.set(road, i))

        this.spots.forEach((spot, i) =>
        {
            for(const road of this.roads)
            {
                if(road === spot.road)
                    continue

                const { index, distance } = closest(road.samples, spot.x, spot.z)
                if(distance < Math.max(road.half, spot.road.half) + REACH)
                    this.link(i, starts.get(road) + index)
            }
        })

        for(const { x, z, radius } of pads)
        {
            const near = this.roads
                .map(road => ({ road, ...closest(road.samples, x, z) }))
                .filter(({ road, distance }) => distance < radius + road.half)
                .map(({ road, index }) => starts.get(road) + index)

            for(const a of near)
                for(const b of near)
                    if(a !== b)
                        this.link(a, b)
        }
    }

    link(a, b)
    {
        for(const [ from, to ] of [ [ a, b ], [ b, a ] ])
            if(!this.spots[from].links.includes(to))
                this.spots[from].links.push(to)
    }

    closest(x, z)
    {
        let best = 0
        let least = Infinity
        this.spots.forEach((spot, i) =>
        {
            const distance = (spot.x - x) ** 2 + (spot.z - z) ** 2
            if(distance < least)
            {
                least = distance
                best = i
            }
        })
        return best
    }

    /**
     * Costs from a place to everywhere. `heading`: x and z of what the car looks along, or null
     */
    explore(x, z, heading = null)
    {
        const { spots } = this
        const costs = new Float64Array(spots.length * 2).fill(Infinity)
        const from = new Int32Array(spots.length * 2).fill(- 1)
        const heap = new Heap()

        const reach = (knot, cost, previous) =>
        {
            if(cost >= costs[knot])
                return

            costs[knot] = cost
            from[knot] = previous
            heap.push(knot, cost)
        }

        const first = this.closest(x, z)
        const along = heading ? heading[0] * spots[first].dx + heading[1] * spots[first].dz : 0
        reach(first * 2, heading ? (1 - along) / 2 * TURN_AROUND : 0, - 1)
        reach(first * 2 + 1, heading ? (1 + along) / 2 * TURN_AROUND : 0, - 1)

        while(heap.size)
        {
            const [ knot, cost ] = heap.pop()
            if(cost > costs[knot])
                continue

            const spot = spots[knot >> 1]
            const back = knot & 1
            const sign = back ? - 1 : 1
            const next = back ? spot.previous : spot.next

            if(next >= 0)
                reach(next * 2 + back, cost + Math.hypot(spots[next].x - spot.x, spots[next].z - spot.z), knot)

            reach(knot ^ 1, cost + TURN_AROUND, knot)

            for(const other of spot.links)
            {
                const to = spots[other]
                const distance = Math.hypot(to.x - spot.x, to.z - spot.z)
                const same = (spot.dx * to.dx + spot.dz * to.dz) * sign
                reach(other * 2, cost + distance + (1 - same) * TURN, knot)
                reach(other * 2 + 1, cost + distance + (1 + same) * TURN, knot)
            }
        }

        return { costs, from }
    }

    costTo({ costs }, spot)
    {
        return Math.min(costs[spot * 2], costs[spot * 2 + 1])
    }

    /** Places on the way to a spot, from the first to the last */
    getWay({ costs, from }, spot)
    {
        const way = []
        let knot = costs[spot * 2] < costs[spot * 2 + 1] ? spot * 2 : spot * 2 + 1
        if(!Number.isFinite(costs[knot]))
            return way

        for(; knot >= 0; knot = from[knot])
            if(way.at(- 1) !== this.spots[knot >> 1])
                way.push(this.spots[knot >> 1])

        return way.reverse()
    }
}

function closest(samples, x, z)
{
    let index = 0
    let least = Infinity
    for(let i = 0; i < samples.length; i++)
    {
        const distance = (samples[i][0] - x) ** 2 + (samples[i][1] - z) ** 2
        if(distance < least)
        {
            least = distance
            index = i
        }
    }
    return { index, distance: Math.sqrt(least) }
}

/** Smallest first */
class Heap
{
    constructor()
    {
        this.items = []
    }

    get size()
    {
        return this.items.length
    }

    push(value, cost)
    {
        const { items } = this
        let i = items.length
        items.push([ value, cost ])

        while(i > 0)
        {
            const parent = (i - 1) >> 1
            if(items[parent][1] <= items[i][1])
                break
            ;[ items[parent], items[i] ] = [ items[i], items[parent] ]
            i = parent
        }
    }

    pop()
    {
        const { items } = this
        const top = items[0]
        const last = items.pop()

        if(items.length)
        {
            items[0] = last
            let i = 0
            while(true)
            {
                const [ left, right ] = [ i * 2 + 1, i * 2 + 2 ]
                let least = i
                if(left < items.length && items[left][1] < items[least][1])
                    least = left
                if(right < items.length && items[right][1] < items[least][1])
                    least = right
                if(least === i)
                    break
                ;[ items[least], items[i] ] = [ items[i], items[least] ]
                i = least
            }
        }

        return top
    }
}
