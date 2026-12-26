import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { CATACLYSM_DURATION, SACRIFICES_GOAL, SCORES_MAX, WHISPERS_MAX, World } from '../src/world.js'

const NOON = Date.UTC(2026, 11, 26, 12)
const DAY = 86_400_000
const timings = (duration) => Array.from({ length: 9 }, (_, index) => Math.round(duration * index / 8))

// Each visitor has an address of their own unless told otherwise
const whisper = (world, message, uuid = randomUUID(), address = uuid) =>
    world.receive({ type: 'whispersInsert', uuid, message, countryCode: 'in', x: 1, y: 2, z: 3 }, address, NOON)
const lap = (world, tag, duration, uuid = randomUUID(), now = NOON) =>
    world.receive({ type: 'circuitInsert', uuid, tag, countryCode: 'in', duration, checkpointTimings: timings(duration) }, `${uuid}${duration}`, now)

test('an empty world is a valid start', () =>
{
    assert.deepEqual(new World().getInit(), {
        type: 'init',
        whispers: [],
        cookiesCount: 0,
        cataclysmCount: 0,
        cataclysmProgress: 0,
        cataclysmRunning: false,
        circuitResetTime: 0,
        circuitLeaderboard: []
    })
})

test('whispers: shown to everyone, without their owner', () =>
{
    const world = new World()
    const uuid = randomUUID()
    const [ event, ...rest ] = whisper(world, 'Hello', uuid)

    assert.equal(rest.length, 0)
    assert.equal(event.type, 'whispersInsert')
    assert.deepEqual(Object.keys(event.whispers[0]), [ 'id', 'message', 'countrycode', 'x', 'y', 'z' ])
    assert.ok(!JSON.stringify([ event, world.getInit() ]).includes(uuid))
})

test('whispers: one for each visitor', () =>
{
    const world = new World()
    const uuid = randomUUID()
    const [ first ] = whisper(world, 'One', uuid)
    const [ second ] = whisper(world, 'Two', uuid)

    assert.equal(second.whispers[0].id, first.whispers[0].id)
    assert.deepEqual(world.getInit().whispers.map(({ message }) => message), [ 'Two' ])
})

test('whispers: the oldest makes place for the newest', () =>
{
    const world = new World()
    const [ oldest ] = whisper(world, 'Oldest')

    for(let i = 1; i < WHISPERS_MAX; i++)
        whisper(world, `Number ${i}`)

    const events = whisper(world, 'Newest')

    assert.deepEqual(events.map(({ type }) => type), [ 'whispersDelete', 'whispersInsert' ])
    assert.deepEqual(events[0].whispers, [ { id: oldest.whispers[0].id } ])
    assert.equal(world.whispers.length, WHISPERS_MAX)
})

test('refuses what it does not know', () =>
{
    const world = new World()

    for(const message of [ null, 5, 'text', [], {}, { type: 'whispersInsert' }, { type: 'constructor', uuid: randomUUID() }, { type: 'save', uuid: randomUUID() } ])
        assert.deepEqual(world.receive(message, 'a', NOON), [])

    assert.deepEqual(whisper(world, 'fuck'), [])
    assert.equal(world.whispers.length, 0)
})

test('one address cannot flood', () =>
{
    const world = new World()

    for(let i = 0; i < 20; i++)
        whisper(world, `Number ${i}`, randomUUID(), 'same')

    assert.equal(world.whispers.length, 3)
})

test('cookies: counted at once, sent once a second', () =>
{
    const world = new World()

    for(const address of [ 'a', 'b' ])
        assert.deepEqual(world.receive({ type: 'cookiesInsert', uuid: randomUUID(), amount: 4 }, address, NOON), [])

    assert.deepEqual(world.update(NOON), [ { type: 'cookiesUpdate', cookiesCount: 8 } ])
    assert.deepEqual(world.update(NOON), [])
})

test('altar: enough sacrifices start a cataclysm, which ends', () =>
{
    const world = new World()
    let event

    for(let i = 0; i < SACRIFICES_GOAL; i++)
    {
        assert.ok(!event?.cataclysmRunning)
        event = world.receive({ type: 'cataclysmInsert', uuid: randomUUID() }, `${i}`, NOON)[0]
    }

    assert.deepEqual(event, { type: 'cataclysmUpdate', cataclysmCount: SACRIFICES_GOAL, cataclysmProgress: 1, cataclysmRunning: true })

    assert.deepEqual(world.update(NOON + CATACLYSM_DURATION - 1), [])
    assert.deepEqual(world.update(NOON + CATACLYSM_DURATION), [ { type: 'cataclysmUpdate', cataclysmCount: SACRIFICES_GOAL, cataclysmProgress: 0, cataclysmRunning: false } ])
})

test('leaderboard: fastest first, best lap of each visitor', () =>
{
    const world = new World()
    const uuid = randomUUID()

    lap(world, 'SLO', 50000)
    lap(world, 'SHV', 45000, uuid)
    assert.deepEqual(lap(world, 'SHV', 47000, uuid), [])
    const [ event ] = lap(world, 'SHV', 30000, uuid)

    assert.deepEqual(event, { type: 'circuitUpdate', circuitLeaderboard: [ [ 'SHV', 'in', 30000 ], [ 'SLO', 'in', 50000 ] ] })
})

test('leaderboard: ten places', () =>
{
    const world = new World()

    for(let i = 0; i < SCORES_MAX; i++)
        lap(world, 'AAA', 20000 + i)

    assert.deepEqual(lap(world, 'LAT', 60000), [])
    assert.equal(lap(world, 'TOP', 19000)[0].circuitLeaderboard[0][0], 'TOP')
    assert.equal(world.scores.length, SCORES_MAX)
})

test('leaderboard: starts over at midnight UTC', () =>
{
    const world = new World()
    lap(world, 'SHV', 30000)

    assert.deepEqual(world.update(NOON + DAY / 2 - 1), [])
    assert.deepEqual(world.update(NOON + DAY / 2), [ { type: 'circuitUpdate', circuitLeaderboard: [] } ])
})

test('a saved world comes back the same', () =>
{
    const world = new World()
    whisper(world, 'Hello')
    lap(world, 'SHV', 30000)
    world.receive({ type: 'cookiesInsert', uuid: randomUUID(), amount: 4 }, 'a', NOON)
    world.receive({ type: 'cataclysmInsert', uuid: randomUUID() }, 'a', NOON)

    const copy = new World(JSON.parse(JSON.stringify(world.save())))
    assert.deepEqual(copy.save(), world.save())
    assert.deepEqual(copy.getInit(), world.getInit())
})

test('the owner can remove whispers and scores', () =>
{
    const world = new World()
    const { id } = whisper(world, 'Hello')[0].whispers[0]
    lap(world, 'SHV', 30000)

    assert.deepEqual(world.removeWhisper('other'), [])
    assert.deepEqual(world.removeWhisper(id), [ { type: 'whispersDelete', whispers: [ { id } ] } ])
    assert.deepEqual(world.removeScores('SHV'), [ { type: 'circuitUpdate', circuitLeaderboard: [] } ])
})
