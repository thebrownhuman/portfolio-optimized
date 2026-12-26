import { along, road } from '../layout.js'

/** Lamps along every road: slim curved poles in the city, iron lanterns in the old town, floodlights at the race track */
export function buildLamps(site)
{
    const { kit } = site
    const line = (name, gap, kind, sides = [ 1, - 1 ], [ from, to ] = [ 0, 1 ]) =>
    {
        const { total, half } = road(name)
        const count = Math.floor(total * (to - from) / gap)
        for(let i = 0; i < count; i++)
        {
            const side = sides[i % sides.length]
            const { x, z, angle } = along(name, from + (i + 0.5) / count * (to - from), (half + 0.75) * side)
            if(!site.fits(x, z, angle, 0.6, 0.6, 0.3))
                continue

            site.take(x, z, angle, 0.7, 0.7)
            kit.at(x, site.height(x, z), z, angle + (side > 0 ? 0 : Math.PI), () => kind(kit))
        }
    }

    line('boulevard', 13, streetLamp)
    line('corniche', 17, streetLamp)
    line('palmGate', 13, streetLamp, [ 1, - 1 ], [ 0.05, 0.97 ])
    line('crescent', 15, streetLamp, [ 1 ])
    line('medinaRoad', 11, postLantern)
    line('medinaStreet', 9, postLantern)
    line('medinaLoop', 10, postLantern)
    line('medinaGate', 9, postLantern)
    line('desertRoad', 14, streetLamp)
    line('raceGate', 12, streetLamp)
    line('circuit', 26, floodLight)
}

/** Its arm reaches over the road, that is to local +x */
export function streetLamp(kit)
{
    const color = '#3d4248'
    kit.cylinder(0, - 0.2, 0, 0.13, 0.2, 0.7, color, 'metal', { sides: 8 })
    const points = Array.from({ length: 11 }, (_, i) =>
    {
        const t = i / 10
        return [ Math.max(0, t - 0.55) ** 2 * 7.2, 0.4 + 4.7 * Math.sin(Math.min(t * 1.12, 1) * Math.PI / 2) ** 0.9, 0 ]
    })
    kit.tube(points, points.map((_, i) => 0.085 - i * 0.0042), color, 'metal', 6)
    kit.box(1.5, 5.02, 0, 1.05, 0.07, 0.24, color, 'metal')
    kit.box(1.5, 4.985, 0, 0.92, 0.035, 0.17, '#ffd9a0', 'glow', { bottom: true })
    kit.post(0, 0, 0, 0.13, 4.6)
    kit.lamp(1.5, 4.9, 0, 9, '#ffbe78', 1.25)
    kit.beam(1.5, 4.95, 0, 2.5, 4.9)
}

/** Lantern of pierced brass with coloured glass, its foot is at y */
export function lantern(kit, x, y, z, size = 0.5)
{
    kit.lathe(x, y, z, [ [ 0.2, 0 ], [ 0.42, 0.12 ], [ 0.44, 0.2 ] ].map(([ r, h ]) => [ r * size, h * size ]), '#7a5a2c', 'metal', { sides: 6 })
    kit.lathe(x, y + 0.2 * size, z, [ [ 0.36, 0 ], [ 0.42, 0.45 ], [ 0.34, 0.9 ] ].map(([ r, h ]) => [ r * size, h * size ]), '#ff9a3c', 'glow', { sides: 6, smooth: false })
    kit.lathe(x, y + 1.08 * size, z, [ [ 0.5, 0 ], [ 0.4, 0.2 ], [ 0.2, 0.4 ], [ 0.05, 0.75 ], [ 0.01, 0.95 ] ].map(([ r, h ]) => [ r * size, h * size ]), '#7a5a2c', 'metal', { sides: 6 })
    for(let i = 0; i < 6; i++)
    {
        const angle = - i / 6 * Math.PI * 2
        const [ c, s ] = [ Math.cos(angle), Math.sin(angle) ]
        kit.tube([ [ x + c * 0.4 * size, y + 0.15 * size, z + s * 0.4 * size ], [ x + c * 0.45 * size, y + 0.65 * size, z + s * 0.45 * size ], [ x + c * 0.38 * size, y + 1.12 * size, z + s * 0.38 * size ] ], 0.035 * size, '#5b4220', 'metal', 4)
    }
}

function postLantern(kit)
{
    kit.lathe(0, - 0.1, 0, [ [ 0.24, 0 ], [ 0.22, 0.35 ], [ 0.1, 0.5 ], [ 0.07, 0.8 ], [ 0.06, 2.6 ], [ 0.11, 2.7 ], [ 0.06, 2.8 ] ], '#2c2a29', 'metal', { sides: 8 })
    kit.tube([ [ 0, 2.45, 0 ], [ 0.3, 2.75, 0 ], [ 0.62, 2.78, 0 ], [ 0.78, 2.6, 0 ] ], 0.03, '#2c2a29', 'metal', 5)
    lantern(kit, 0.78, 1.85, 0, 0.42)
    kit.post(0, 0, 0, 0.14, 2.6)
    kit.lamp(0.7, 2.1, 0, 7, '#ff9d47', 1.25)
}

export function floodLight(kit)
{
    kit.cylinder(0, - 0.3, 0, 0.1, 0.2, 9, '#9aa0a6', 'metal', { sides: 8 })
    for(let row = 0; row < 2; row++)
    {
        for(let i = 0; i < 3; i++)
        {
            kit.box(0.2, 8.1 + row * 0.55, (i - 1) * 0.62, 0.22, 0.44, 0.54, '#33383d', 'metal', { rz: - 0.5 })
            kit.box(0.33, 8.1 + row * 0.55, (i - 1) * 0.62, 0.02, 0.36, 0.46, '#eaf4ff', 'glow', { rz: - 0.5 })
        }
    }
    kit.post(0, 0, 0, 0.18, 8)
    kit.lamp(3.4, 6, 0, 14, '#dcebff', 1.5)
}
