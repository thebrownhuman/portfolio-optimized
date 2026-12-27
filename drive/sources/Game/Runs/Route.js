const STEP = 1.5   // Metres between points at most
const SMOOTH = 12  // Rounds of evening out, so that crossings are bends and not corners

const KEYS = [ 'x', 'y', 'z', 'half' ]

const between = (a, b, ratio) => Object.fromEntries(KEYS.map(key => [ key, a[key] + (b[key] - a[key]) * ratio ]))

/** The way from where the car stands, next to the road it joins it at a slant */
export function joinWay({ x, z }, way, least = 3)
{
    const off = Math.hypot(way[0].x - x, way[0].z - z)
    if(off < least)
        return way

    let first = 0
    for(let metres = 0; first < way.length - 1 && metres < off; first++)
        metres += Math.hypot(way[first + 1].x - way[first].x, way[first + 1].z - way[first].z)

    return [ { x, z, road: way[0].road, index: - 1 }, ...way.slice(first) ]
}

/** Line over the roads, by metres from its start */
export class Route
{
    /** `way`: places on the roads, `getY`: how high the road is there */
    constructor(way, getY = () => 0)
    {
        const line = []
        for(const spot of way)
        {
            const point = { x: spot.x, y: getY(spot), z: spot.z, half: spot.road.half }
            const last = line.at(- 1)

            // Straight over the paved places
            const steps = last ? Math.ceil(Math.hypot(point.x - last.x, point.z - last.z) / STEP) : 1
            for(let i = 1; i < steps; i++)
                line.push(between(last, point, i / steps))
            line.push(point)
        }

        for(let round = 0; round < SMOOTH; round++)
        {
            const before = line.map(point => ({ ...point }))
            for(let i = 1; i < line.length - 1; i++)
                for(const key of KEYS)
                    line[i][key] = (before[i - 1][key] + before[i][key] * 2 + before[i + 1][key]) / 4
        }

        this.points = line
        this.lengths = [ 0 ]
        for(let i = 1; i < line.length; i++)
            this.lengths.push(this.lengths[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].z - line[i - 1].z))

        this.total = this.lengths.at(- 1)
        this.last = 0
    }

    /** Place after some metres. `angle`: rotation around y of what looks to +z along the way */
    at(distance)
    {
        const { points, lengths, total } = this
        const target = Math.min(Math.max(distance, 0), total)

        let [ low, high ] = [ 0, points.length - 1 ]
        while(high - low > 1)
        {
            const middle = (low + high) >> 1
            if(lengths[middle] <= target)
                low = middle
            else
                high = middle
        }

        const [ a, b ] = [ points[low], points[high] ]
        const ratio = high === low ? 0 : (target - lengths[low]) / (lengths[high] - lengths[low] || 1)

        return { ...between(a, b, ratio), angle: Math.atan2(b.x - a.x, b.z - a.z) }
    }

    /** How far along something is, and how far off. Looks around where it was the last time */
    locate(x, z, behind = 15, ahead = 60)
    {
        const { points, lengths } = this
        let least = Infinity
        let found = this.last

        for(let i = this.last; i >= 0 && lengths[this.last] - lengths[i] < behind; i--)
            check(i)
        for(let i = this.last + 1; i < points.length && lengths[i] - lengths[this.last] < ahead; i++)
            check(i)

        function check(i)
        {
            const distance = (points[i].x - x) ** 2 + (points[i].z - z) ** 2
            if(distance < least)
            {
                least = distance
                found = i
            }
        }

        this.last = found
        return { metres: lengths[found], off: Math.sqrt(least) }
    }
}
