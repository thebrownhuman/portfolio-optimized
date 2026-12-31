import { describe, expect, it } from 'vitest'
import { BoxGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { bar, block, CarKit, CELL_REST, CELL_RISE, prism } from '../sources/Game/Cars/carKit.js'
import { addCells } from '../sources/Game/Cars/bodies/parts.js'
import { LOOSE_PARTS, sortPieces } from '../sources/Game/Cars/damage/looseParts.js'
import { weld } from '../sources/Game/Cars/damage/sheetMetal.js'
import { fitSuspension } from '../sources/Game/Cars/suspension.js'
import { cars, getCar, getWheelY } from '../sources/data/cars.js'
import { GARAGE } from '../sources/Game/Land/content.js'
import { PADS, RESPAWNS } from '../sources/Game/Land/layout.js'

const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

describe('cars', () =>
{
    it('have a name of their own and something to say', () =>
    {
        expect(new Set(cars.map(({ id }) => id)).size).toBe(cars.length)
        expect(new Set(cars.map(({ name }) => name)).size).toBe(cars.length)
        for(const { kind, text } of cars)
        {
            expect(kind.length).toBeGreaterThan(3)
            expect(text.length).toBeGreaterThan(20)
        }
    })

    it('have stats that fit in their bars', () =>
    {
        for(const { id, stats } of cars)
            for(const value of Object.values(stats))
            {
                expect(value, id).toBeGreaterThan(0)
                expect(value, id).toBeLessThanOrEqual(1)
            }
    })

    it('stand on their wheels and not on their belly', () =>
    {
        for(const { id, wheels, colliders } of cars)
        {
            const ground = getWheelY(wheels) - wheels.radius
            for(const { size, y } of colliders.filter(({ bumper }) => !bumper))
                expect(y - size[1] - ground, id).toBeGreaterThan(0.05)
        }
    })

    it('get faster from the engine to the boost to the nitro', () =>
    {
        for(const { id, engine, nitro } of cars)
        {
            expect(engine.topSpeedBoost, id).toBeGreaterThan(engine.topSpeed)
            expect(nitro.topSpeed, id).toBeGreaterThan(engine.topSpeedBoost)
        }
    })

    it('slide slower the tighter the turn is', () =>
    {
        for(const { id, drift } of cars)
        {
            const [ wide, medium, tight ] = drift.keeps
            expect(1, id).toBeGreaterThan(wide)
            expect(wide, id).toBeGreaterThan(medium)
            expect(medium, id).toBeGreaterThan(tight)
            expect(tight, id).toBeGreaterThan(0.7)
        }
    })

    it('have lamps in front of them that shine far enough to stop', () =>
    {
        for(const { id, lamps } of cars)
        {
            for(const place of [ lamps.at, lamps.roof ].filter(Boolean))
                expect(place, id).toHaveLength(3)
            expect(lamps.at[0], id).toBeGreaterThan(1)
            expect(lamps.reach, id).toBeGreaterThan(30)
            expect(lamps.color, id).toMatch(/^#[0-9a-f]{6}$/)
        }
    })

    it('fall back to the first one', () =>
    {
        expect(getCar('bijli').id).toBe('bijli')
        expect(getCar('spaceship')).toBe(cars[0])
        expect(getCar(null)).toBe(cars[0])
    })
})

/** Volume inside of closed geometry. Negative if its faces look inwards */
const getVolume = (geometry) =>
{
    const { position } = geometry.attributes
    const index = geometry.index?.array ?? Array.from({ length: position.count }, (_, i) => i)
    const [ a, b, c ] = [ new Vector3(), new Vector3(), new Vector3() ]
    let volume = 0

    for(let i = 0; i < index.length; i += 3)
    {
        [ a, b, c ].forEach((corner, j) => corner.fromBufferAttribute(position, index[i + j]))
        volume += a.dot(b.cross(c)) / 6
    }

    return volume
}

/** What the cars borrow from the model of the first one */
const createVehicle = () =>
{
    const create = (name, parent, geometry) =>
    {
        const mesh = new Mesh(geometry)
        mesh.name = name
        parent.add(mesh)
        return mesh
    }

    const vehicle = new Group()
    const container = create('wheelContainer', vehicle, new BoxGeometry())
    const cylinder = new Group()
    cylinder.name = 'wheelCylinder'
    container.add(cylinder)
    create('wheel006', cylinder, new CylinderGeometry(0.4, 0.4, 0.3, 12).rotateX(Math.PI / 2))
    create('wheelPainted', cylinder, new CylinderGeometry(0.2, 0.2, 0.3, 12).rotateX(Math.PI / 2))

    return vehicle
}

describe('blocks of the bodies', () =>
{
    it('are closed and look outwards', () =>
    {
        const outline = [ [ 0, 0 ], [ 1, 0 ], [ 1, 1 ], [ 0, 1 ] ]
        expect(getVolume(block(1, 2, 3, { bevel: 0.01 }))).toBeGreaterThan(5.8)
        expect(getVolume(block(1, 2, 3, { bevel: 0.01 }))).toBeLessThan(6)
        expect(getVolume(prism(outline, 0, 2, 0.01))).toBeGreaterThan(1.9)
        expect(getVolume(prism(outline.toReversed(), 0, 2, 0.01))).toBeGreaterThan(1.9)
        expect(getVolume(bar([ [ 0, 0, 0 ], [ 2, 0, 0 ] ], 0.5, 0.5, { bevel: 0.01 }))).toBeGreaterThan(0.49)
    })
})

const getLayers = async (car) =>
{
    const kit = new CarKit()
    const build = await (car.build ?? car.extras)()
    build(kit, { wheels: { ...car.wheels, y: getWheelY(car.wheels) }, vehicle: createVehicle() })
    return kit.build()
}

describe('bodies', () =>
{
    const built = cars.filter(({ build }) => build)

    it.each(cars.map((car) => [ car.id, car ]))('%s shows its cells from above, up and down', async (id, car) =>
    {
        const layers = await getLayers(car)
        const down = new Vector3(0, - 1, 0)

        for(const rise of [ CELL_REST, CELL_RISE ])
        {
            const meshes = [ ...layers ].filter(([ layer ]) => !/^(wheel|hub|axle|suspension|arms)/.test(layer)).map(([ layer, geometry ]) =>
            {
                const mesh = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }))
                mesh.name = layer
                mesh.position.y = layer.startsWith('cell') ? rise : 0
                mesh.updateMatrixWorld()
                return mesh
            })

            for(const i of [ 1, 2, 3 ])
            {
                const geometry = layers.get(`cellLight${i}`)
                geometry.computeBoundingBox()
                const { min, max } = geometry.boundingBox
                const middle = min.clone().add(max).multiplyScalar(0.5)
                const reach = (max.x - min.x) * 0.3

                // The spot in the middle and the ring around it
                for(const [ x, z ] of [ [ 0, 0 ], [ 1, 0 ], [ - 1, 0 ], [ 0, 1 ], [ 0, - 1 ] ])
                {
                    const [ hit ] = new Raycaster(new Vector3(middle.x + x * reach, 5, middle.z + z * reach), down).intersectObjects(meshes)
                    expect(hit.object.name, `${id} ${rise} ${x} ${z}`).toBe(`cellLight${i}`)
                }
            }
        }
    })

    it('show the light of a cell from the side too, up and down', () =>
    {
        const kit = new CarKit()
        addCells(kit, [ [ 0, 0, 0 ] ], { size: 0.27 })

        for(const rise of [ CELL_REST, CELL_RISE ])
        {
            const meshes = [ ...kit.build() ].map(([ layer, geometry ]) =>
            {
                const mesh = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }))
                mesh.name = layer
                mesh.position.y = layer.startsWith('cell') ? rise : 0
                mesh.updateMatrixWorld()
                return mesh
            })

            for(const angle of [ 0, 1, 2, 3 ].map((side) => side * Math.PI / 2))
            {
                const away = new Vector3(Math.cos(angle), 0.18, Math.sin(angle))
                const line = new Vector3(Math.cos(angle) * 0.137, rise + 0.024, Math.sin(angle) * 0.137)
                const [ hit ] = new Raycaster(line.add(away), away.clone().negate().normalize()).intersectObjects(meshes)
                expect(hit?.object.name, `${rise} ${angle}`).toBe('cellLight1')
            }
        }
    })

    it.each(built.map((car) => [ car.id, car ]))('%s has all that the first car has', async (id, car) =>
    {
        const layers = await getLayers(car)

        for(const layer of [ 'paint', 'detail', 'wheel', 'wheelPaint', 'headLights', 'tailLights', 'stopLights', 'backLights', 'blinkerLeft', 'blinkerRight', 'energy' ])
            expect(layers.has(layer), layer).toBe(true)
        for(const i of [ 1, 2, 3 ])
        {
            expect(layers.has(`cellCage${i}`)).toBe(true)
            expect(layers.has(`cellLight${i}`)).toBe(true)
        }

        for(const [ layer, geometry ] of layers)
            expect(geometry.attributes.position.array.every(Number.isFinite), layer).toBe(true)

        // The lamps throw their light from where they are
        const { position } = layers.get('headLights').attributes
        const place = new Vector3(...car.lamps.at)
        const gaps = Array.from({ length: position.count }, (_, i) => new Vector3().fromBufferAttribute(position, i).distanceTo(place))
        expect(Math.min(...gaps)).toBeLessThan(0.2)
    })

    it.each(built.map((car) => [ car.id, car ]))('%s has something between its body and each wheel, high or low', async (id, car) =>
    {
        const layers = await getLayers(car)
        const [ suspension, arms ] = [ 'suspension', 'arms' ].map((layer) => layers.has(layer) ? new Mesh(layers.get(layer)) : null)
        expect(suspension ?? arms).toBeTruthy()

        const getEnds = (mesh, lift) =>
        {
            const { position } = mesh.geometry.attributes
            const points = Array.from({ length: position.count }, (_, i) => new Vector3().fromBufferAttribute(position, i))
            const furthest = Math.max(...points.map(({ z }) => z))
            const nearest = Math.min(...points.map(({ z }) => z))
            fitSuspension({ suspension, arms }, car, getWheelY(car.wheels) - lift)
            if(mesh.matrixAutoUpdate)
                mesh.updateMatrix()

            const getTop = (kept) => Math.max(...kept.map((point) => point.clone().applyMatrix4(mesh.matrix).y))
            return { wheel: getTop(points.filter(({ z }) => z < nearest + 0.03)), body: getTop(points.filter(({ z }) => z > furthest - 0.03)) }
        }

        for(const lift of [ - 0.2, 0.4, 1 ])
        {
            const [ before, after ] = [ 0, lift ].map((value) => getEnds(suspension ?? arms, value))
            if(arms)
            {
                expect(Math.abs(after.body - before.body - lift)).toBeLessThan(0.1)
                expect(Math.abs(after.wheel - before.wheel)).toBeLessThan(0.1)
            }
            else if(lift > 0)
                expect(after.body - before.body).toBeGreaterThan(lift * 0.7)
        }
    })

    it.each(built.map((car) => [ car.id, car ]))('%s has parts in the places where parts fall off', async (id, car) =>
    {
        const layers = await getLayers(car)
        const parts = LOOSE_PARTS[id]
        const found = new Set()
        for(const [ layer, geometry ] of layers)
        {
            const position = geometry.attributes.position.array
            if(!/^(wheel|hub|axle|suspension|arms|cell)/.test(layer))
                for(const { part } of sortPieces(position, weld(position), parts))
                    found.add(part)
        }

        for(const part of parts)
            expect(found.has(part), part.name).toBe(true)
        expect(parts.filter(({ name }) => name === 'mirror')).toHaveLength(2)
    })

    it('leave the tyres room to go up', () =>
    {
        for(const { id, wheels } of cars)
            expect(wheels.top, id).toBeGreaterThan(getWheelY(wheels))
    })
})

describe('garage', () =>
{
    it('has a bay for each car, with room between them', () =>
    {
        expect(GARAGE.bays).toHaveLength(cars.length)
        for(let i = 1; i < GARAGE.bays.length; i++)
            expect(between(GARAGE.bays[i - 1], GARAGE.bays[i])).toBeGreaterThan(3.4)
    })

    it('has the noses of the cars in the middle', () =>
    {
        for(const { x, z, angle } of GARAGE.bays)
        {
            const far = between({ x, z }, GARAGE.middle)
            const nose = { x: x + Math.sin(angle) * far, z: z + Math.cos(angle) * far }
            expect(between(nose, GARAGE.middle)).toBeLessThan(1e-6)
        }
    })

    it('stays on its pad, and so does the car of the player', () =>
    {
        for(const bay of GARAGE.bays)
            expect(between(bay, PADS.garage) + 2.2).toBeLessThan(PADS.garage.radius)

        expect(between(RESPAWNS.garage, GARAGE.stand)).toBeLessThan(0.1)
        expect(between(RESPAWNS.garage, PADS.garage)).toBeLessThan(PADS.garage.radius - 2)
    })
})
