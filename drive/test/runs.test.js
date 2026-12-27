import { describe, expect, it } from 'vitest'
import { PADS, road, roads, RESPAWNS } from '../sources/Game/Land/layout.js'
import { STRIP } from '../sources/Game/Land/content.js'
import { DriftChallenge } from '../sources/Game/Runs/DriftChallenge.js'
import { EndlessDrive, ENDLESS } from '../sources/Game/Runs/EndlessDrive.js'
import { getRecord, setRecord } from '../sources/Game/Runs/records.js'
import { RoadGraph } from '../sources/Game/Runs/RoadGraph.js'
import { joinWay, Route } from '../sources/Game/Runs/Route.js'
import { StopDeck, STOPS } from '../sources/Game/Runs/stops.js'
import { StripTimer } from '../sources/Game/Runs/StripTimer.js'

const FRAME = 1 / 60

describe('strip timer', () =>
{
    /** Drives with an even acceleration (m/s²) from the middle of the box, 1 m/s is `scale` km/h */
    function launch(timer, { acceleration = 20, delta = FRAME, side = () => STRIP.z, scale = 3.6 } = {})
    {
        const events = []
        const note = (event) => event && events.push(event)
        let [ x, speed ] = [ - 2, 0 ]

        note(timer.update({ x, z: STRIP.z, speed: 0 }, delta))
        for(let i = 0; i < 60 / delta && !events.includes('finish') && !events.includes('cancel'); i++)
        {
            x += speed * delta + acceleration * delta * delta / 2
            speed += acceleration * delta
            note(timer.update({ x, z: side(x), speed: speed * scale }, delta))
        }
        return events
    }

    it('gets ready, goes and finishes', () =>
    {
        const timer = new StripTimer(STRIP)
        expect(launch(timer)).toEqual([ 'ready', 'go', 'finish' ])
        // 38 metres with 20 m/s²
        expect(timer.time).toBeCloseTo(Math.sqrt(2 * 38 / 20), 1)
        expect(timer.hundred).toBeCloseTo(100 / 3.6 / 20, 1)
        expect(timer.speed).toBeGreaterThan(130)
    })

    it('measures the same with few frames as with many', () =>
    {
        const [ slow, fast ] = [ 1 / 20, 1 / 240 ].map(delta =>
        {
            const timer = new StripTimer(STRIP)
            launch(timer, { delta })
            return timer
        })
        expect(Math.abs(slow.time - fast.time)).toBeLessThan(0.06)
        expect(Math.abs(slow.hundred - fast.hundred)).toBeLessThan(0.06)
    })

    it('starts again when the car only rocked on its springs', () =>
    {
        const timer = new StripTimer(STRIP)
        const speeds = [ 0, 4, 2, 0.3, 0.1 ]
        expect(speeds.map(speed => timer.update({ x: - 2, z: STRIP.z, speed }, FRAME))).toEqual([ 'ready', 'go', null, 'ready', null ])
        expect(timer.time).toBe(0)
        expect(launch(timer)).toEqual([ 'go', 'finish' ])
    })

    it('has no time to 100 km/h for a car that never gets there', () =>
    {
        const timer = new StripTimer(STRIP)
        expect(launch(timer, { acceleration: 6 })).toContain('finish')
        expect(timer.hundred).toBeNull()
    })

    it('stops when the car leaves the lane or never arrives', () =>
    {
        expect(launch(new StripTimer(STRIP), { side: x => STRIP.z + Math.max(0, x) })).toEqual([ 'ready', 'go', 'cancel' ])
        expect(launch(new StripTimer(STRIP), { acceleration: 0.15, scale: 30 })).toEqual([ 'ready', 'go', 'cancel' ])
    })

    it('does nothing for cars that only pass by', () =>
    {
        const timer = new StripTimer(STRIP)
        for(let x = - 20; x < 45; x += 0.5)
            expect(timer.update({ x, z: STRIP.z, speed: 60 }, FRAME)).toBeNull()
    })

    it('can go again right away', () =>
    {
        const timer = new StripTimer(STRIP)
        launch(timer)
        expect(launch(timer)).toEqual([ 'ready', 'go', 'finish' ])
    })
})

describe('drift challenge', () =>
{
    it('adds up slides, also the one that still goes on at the end', () =>
    {
        const challenge = new DriftChallenge({ seconds: 2, away: 1, medals: [ [ 'Gold', 300 ], [ 'Bronze', 100 ] ] })
        challenge.start()
        expect(challenge.medal).toBeNull()
        challenge.update({ sliding: 90, isInside: true }, 0.5)
        challenge.count(120)
        expect(challenge.score).toBe(120)
        expect(challenge.medal).toBe('Bronze')
        expect(challenge.update({ sliding: 200, isInside: true }, 1)).toBe(false)
        expect(challenge.update({ sliding: 200, isInside: true }, 1)).toBe(true)
        expect(challenge.score).toBe(320)
        expect(challenge.medal).toBe('Gold')

        challenge.count(1000)
        expect(challenge.score).toBe(320)
    })

    it('is over when the car stays away', () =>
    {
        const challenge = new DriftChallenge({ seconds: 30, away: 1, medals: [] })
        challenge.start()
        expect(challenge.update({ sliding: 50, isInside: false }, 0.6)).toBe(false)
        expect(challenge.score).toBe(0)
        expect(challenge.update({ sliding: 0, isInside: true }, 0.6)).toBe(false)
        expect(challenge.update({ sliding: 0, isInside: false }, 0.6)).toBe(false)
        expect(challenge.update({ sliding: 0, isInside: false }, 0.6)).toBe(true)
    })
})

describe('endless drive', () =>
{
    /** Seconds until it is over with an even speed (m/s) */
    function drive(speed)
    {
        const run = new EndlessDrive()
        run.start()
        let [ time, gone ] = [ 0, 0 ]
        while(!run.update(FRAME) && time < 1200)
        {
            time += FRAME
            gone += speed * FRAME
            if(gone >= ENDLESS.gate)
            {
                gone -= ENDLESS.gate
                run.passGate(ENDLESS.gate)
            }
        }
        return { time, metres: run.metres }
    }

    it('gets harder: fast cars get further, and everybody runs out of time', () =>
    {
        const [ slow, middle, fast ] = [ 8, 14, 22 ].map(drive)
        expect(slow.time).toBeGreaterThan(15)
        expect(middle.metres).toBeGreaterThan(slow.metres * 2)
        expect(fast.metres).toBeGreaterThan(middle.metres * 1.5)
        expect(fast.time).toBeLessThan(900)
    })

    it('never has more time than the most', () =>
    {
        const run = new EndlessDrive()
        run.start()
        for(let i = 0; i < 20; i++)
            run.reachStop()
        expect(run.left).toBe(ENDLESS.most)
        expect(run.stops).toBe(20)
    })
})

describe('way over the roads', () =>
{
    const graph = new RoadGraph(roads, { without: [ 'driftPark', 'testStrip', 'parkGate' ], pads: Object.values(PADS) })

    it('leads from everywhere to every place of the résumé', () =>
    {
        for(const { x, z } of [ RESPAWNS.landing, RESPAWNS.testStrip, { x: - 115, z: 22 }, { x: 0, z: 0 } ])
        {
            const known = graph.explore(x, z)
            for(const stop of STOPS)
            {
                const spot = graph.closest(stop.x, stop.z)
                expect(graph.costTo(known, spot), stop.title).toBeLessThan(900)
                // The road ends close to it
                expect(Math.hypot(graph.spots[spot].x - stop.x, graph.spots[spot].z - stop.z), stop.title).toBeLessThan(13)
            }
        }
    })

    it('stays on the roads', () =>
    {
        const known = graph.explore(RESPAWNS.landing.x, RESPAWNS.landing.z)
        for(const stop of STOPS)
        {
            const route = new Route(graph.getWay(known, graph.closest(stop.x, stop.z)))
            for(let metres = 0; metres < route.total; metres += 2)
            {
                const { x, z } = route.at(metres)
                const onRoad = roads.some(({ samples, half }) => samples.some(sample => Math.hypot(sample[0] - x, sample[1] - z) < half + 1))
                const onPad = Object.values(PADS).some(pad => Math.hypot(pad.x - x, pad.z - z) < pad.radius + 2)
                expect(onRoad || onPad, `${stop.title} ${Math.round(x)} ${Math.round(z)}`).toBe(true)
            }
        }
    })

    it('rather goes on than turns around', () =>
    {
        const { samples } = road('boulevard')
        const [ a, b ] = [ samples[40], samples[41] ]
        const heading = [ b[0] - a[0], b[1] - a[1] ]
        const size = Math.hypot(...heading)
        const target = graph.closest(...samples[30])

        const [ on, back ] = [ 1, - 1 ].map(sign => graph.explore(a[0], a[1], heading.map(value => value / size * sign)))
        expect(graph.costTo(back, target)).toBeLessThan(15)
        expect(graph.costTo(on, target)).toBeGreaterThan(40)
    })

    it('is quick enough for one frame', () =>
    {
        const start = performance.now()
        for(let i = 0; i < 5; i++)
            graph.explore(i * 10, 0)
        expect((performance.now() - start) / 5).toBeLessThan(40)
    })
})

describe('route', () =>
{
    const way = Array.from({ length: 40 }, (_, i) => ({ x: i, z: 0, road: { half: 3 } }))

    it('knows places by metres', () =>
    {
        const route = new Route(way)
        expect(route.total).toBeCloseTo(39)
        expect(route.at(10.5).x).toBeCloseTo(10.5)
        expect(route.at(10.5).angle).toBeCloseTo(Math.PI / 2)
        expect(route.at(- 5).x).toBeCloseTo(0)
        expect(route.at(500).x).toBeCloseTo(39)
    })

    it('follows the car', () =>
    {
        const route = new Route(way)
        expect(route.locate(12.2, 2)).toEqual({ metres: expect.closeTo(12), off: expect.closeTo(Math.hypot(0.2, 2)) })
        expect(route.locate(9.9, 0).metres).toBeCloseTo(10)
    })

    it('starts at a car that stands next to the road', () =>
    {
        const joined = joinWay({ x: 0, z: 8 }, way)
        expect(joined[0]).toMatchObject({ x: 0, z: 8 })
        expect(joined[1]).toBe(way[8])
        expect(joinWay({ x: 0, z: 2 }, way)).toBe(way)
        expect(joinWay({ x: 0, z: 80 }, way)).toHaveLength(2)
    })
})

describe('stops', () =>
{
    it('has a line for every place', () =>
    {
        expect(STOPS.length).toBe(11)
        for(const { title, text, x, z } of STOPS)
        {
            expect(title.length).toBeGreaterThan(3)
            expect(text.length).toBeGreaterThan(10)
            expect(text).not.toContain('undefined')
            expect(Number.isFinite(x + z)).toBe(true)
        }
    })

    it('visits every place before one comes again, and none twice in a row', () =>
    {
        const deck = new StopDeck()
        const seen = Array.from({ length: STOPS.length * 4 }, () => deck.draw(({ x, z }) => Math.hypot(x, z)))
        expect(new Set(seen.slice(0, STOPS.length)).size).toBe(STOPS.length)
        expect(seen.some((stop, i) => i && stop === seen[i - 1])).toBe(false)
        expect(new Set(seen.slice(STOPS.length)).size).toBe(STOPS.length)
    })

    it('does not lead to a place right in front of the car as long as there is another one', () =>
    {
        const costs = [ 5, 20, 90, 100, 400 ]
        const deck = new StopDeck(costs, () => 0)
        expect(costs.map(() => deck.draw(cost => cost, cost => cost < 60))).toEqual([ 90, 100, 400, 5, 20 ])
    })
})

it('keeps records without storage', () =>
{
    expect(getRecord('nothing')).toBeNull()
    setRecord('strip', { safar: 2.1 })
    setRecord('drift', 900)
    expect(getRecord('strip')).toEqual({ safar: 2.1 })
    expect(getRecord('drift')).toBe(900)
})
