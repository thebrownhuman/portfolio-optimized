import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import msgpack from 'msgpack-lite' // What the game uses
import { WebSocket } from 'ws'
import { createGameServer } from '../src/server.js'
import { Store } from '../src/store.js'
import { World } from '../src/world.js'

const origin = 'https://game.test'

const setup = async (t) =>
{
    const folder = mkdtempSync(join(tmpdir(), 'drive-server-'))
    const path = join(folder, 'state.json')
    const store = new Store(path)
    const server = createGameServer({ world: new World(store.load()), store, origins: [ origin ], port: 0, adminPort: 0, host: '127.0.0.1' })
    const { port, adminPort } = await server.start()
    let isRunning = true
    const stop = () => { isRunning && server.stop(); isRunning = false }

    t.after(() => { stop(); rmSync(folder, { recursive: true, force: true }) })

    const connect = async (options = {}) =>
    {
        const socket = new WebSocket(`ws://127.0.0.1:${port}${options.path ?? '/live'}`, { origin: options.origin ?? origin, headers: options.headers })
        const received = []
        const waiting = []

        socket.on('message', (data) =>
        {
            const message = msgpack.decode(data)
            waiting.length ? waiting.shift()(message) : received.push(message)
        })

        socket.next = () => received.length ? Promise.resolve(received.shift()) : new Promise((resolve) => waiting.push(resolve))
        socket.say = (message) => socket.send(msgpack.encode({ uuid: randomUUID(), ...message }))

        await once(socket, 'open')
        return socket
    }

    return { connect, stop, path, folder, url: `http://127.0.0.1:${port}`, admin: `http://127.0.0.1:${adminPort}` }
}

const whisper = { type: 'whispersInsert', message: 'Hello', countryCode: 'in', x: 1.5, y: 2, z: -3 }

test('a whisper reaches everyone, survives a restart and can be removed', { timeout: 10_000 }, async (t) =>
{
    const { connect, stop, path, admin } = await setup(t)
    const [ one, two ] = [ await connect(), await connect() ]

    assert.equal((await one.next()).type, 'init')
    assert.equal((await two.next()).type, 'init')

    one.say(whisper)

    const { whispers: [ shown ] } = await two.next()
    assert.deepEqual({ ...shown, id: null }, { id: null, message: 'Hello', countrycode: 'in', x: 1.5, y: 2, z: -3 })
    assert.equal((await one.next()).type, 'whispersInsert')

    const { status } = await fetch(`${admin}/whispers/${shown.id}`, { method: 'DELETE' })
    assert.equal(status, 200)
    assert.deepEqual(await two.next(), { type: 'whispersDelete', whispers: [ { id: shown.id } ] })

    two.say({ ...whisper, message: 'Still here' })
    await one.next() // The delete
    await one.next()
    stop()

    assert.equal(new World(new Store(path).load()).whispers[0].message, 'Still here')
})

test('refuses other sites, other paths and too many connections', { timeout: 10_000 }, async (t) =>
{
    const { connect, url } = await setup(t)

    await assert.rejects(connect({ origin: 'https://other.test' }), /403/)
    await assert.rejects(connect({ path: '/' }), /404/)

    const headers = { 'CF-Connecting-IP': '203.0.113.7' }
    const sockets = await Promise.all(Array.from({ length: 12 }, () => connect({ headers })))
    await assert.rejects(connect({ headers }), /503/)
    await connect({ headers: { 'CF-Connecting-IP': '203.0.113.8' } })

    // A place comes free again
    sockets[0].close()
    await once(sockets[0], 'close')
    await connect({ headers })

    assert.equal(await (await fetch(`${url}/health`)).text(), 'ok')
    assert.equal((await fetch(url)).status, 404)
})

test('hangs up on garbage, giants and floods, and lives on', { timeout: 10_000 }, async (t) =>
{
    const { connect } = await setup(t)

    const cases = [
        (socket) => socket.send('text'),
        (socket) => socket.send(Buffer.from([ 0xc1, 0xff ])),
        (socket) => socket.send(Buffer.from([ 0xdd, 0xff, 0xff, 0xff, 0xff ])), // Says it holds four billion items
        (socket) => socket.send(Buffer.alloc(5000)),
        (socket) => { for(let i = 0; i < 50; i++) socket.say(whisper) }
    ]

    for(const [ index, attack ] of cases.entries())
    {
        const socket = await connect({ headers: { 'CF-Connecting-IP': `203.0.113.${index}` } })
        attack(socket)
        await once(socket, 'close')
    }

    assert.equal((await (await connect()).next()).type, 'init')
})

test('a broken file is put aside', (t) =>
{
    const folder = mkdtempSync(join(tmpdir(), 'drive-server-'))
    t.after(() => rmSync(folder, { recursive: true, force: true }))
    writeFileSync(join(folder, 'state.json'), '{ "whispers": [')
    t.mock.method(console, 'error', () => {})

    assert.deepEqual(new Store(join(folder, 'state.json')).load(), {})
    assert.match(readdirSync(folder)[0], /^state\.json\.broken-/)
})
