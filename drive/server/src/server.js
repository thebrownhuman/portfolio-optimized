/**
 * The network side: who may connect, how much they may send, and passing messages on.
 */
import { createServer } from 'node:http'
import { decode, encode } from '@msgpack/msgpack'
import { WebSocket, WebSocketServer } from 'ws'
import { Limits } from './limits.js'
import { getNetwork } from './network.js'

const PATH = '/live'
const CONNECTIONS_MAX = 500
const CONNECTIONS_PER_ADDRESS = 12
const decodeOptions = { maxStrLength: 256, maxBinLength: 0, maxArrayLength: 16, maxMapLength: 16, maxExtLength: 0 }

// Behind the tunnel every visitor comes from the same address, Cloudflare tells the real one.
// Only the tunnel can reach this port, so the header can be believed
const getAddress = (request) => getNetwork(String(request.headers['cf-connecting-ip'] ?? request.socket.remoteAddress ?? ''))

export const createGameServer = ({ world, store, origins, port = 4030, adminPort = 4031, host = '0.0.0.0' }) =>
{
    const addresses = new Map()
    const messages = new Limits(30, 300)
    const sockets = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false })

    const broadcast = (events) =>
    {
        for(const event of events)
        {
            const data = encode(event)

            for(const socket of sockets.clients)
            {
                if(socket.readyState === WebSocket.OPEN && socket.bufferedAmount < 1_000_000)
                    socket.send(data)
            }
        }
    }

    const save = () =>
    {
        try
        {
            store.save(world.save())
        }
        catch(error)
        {
            console.error('Could not save:', error.message)
        }
    }

    /**
     * Visitors
     */
    const http = createServer((request, response) =>
    {
        const isHealth = request.url === '/health'
        response.writeHead(isHealth ? 200 : 404, { 'Content-Type': 'text/plain' }).end(isHealth ? 'ok' : 'Not found')
    })

    http.on('upgrade', (request, socket, head) =>
    {
        const address = getAddress(request)
        const refuse = (status) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`)

        socket.on('error', () => socket.destroy())

        if(request.url !== PATH)
            return refuse('404 Not Found')

        if(!origins.includes(request.headers.origin))
            return refuse('403 Forbidden')

        if(sockets.clients.size >= CONNECTIONS_MAX || (addresses.get(address) ?? 0) >= CONNECTIONS_PER_ADDRESS)
            return refuse('503 Service Unavailable')

        sockets.handleUpgrade(request, socket, head, (client) => connect(client, address))
    })

    const connect = (client, address) =>
    {
        addresses.set(address, (addresses.get(address) ?? 0) + 1)
        client.isAlive = true

        client.on('pong', () => { client.isAlive = true })
        client.on('error', () => client.terminate())
        client.on('close', () =>
        {
            const left = addresses.get(address) - 1
            left ? addresses.set(address, left) : addresses.delete(address)
        })

        client.on('message', (data, isBinary) =>
        {
            if(!isBinary || !messages.take(address, Date.now()))
                return client.close(1008)

            let message

            try
            {
                message = decode(data, decodeOptions)
            }
            catch
            {
                return client.close(1007)
            }

            broadcast(world.receive(message, address, Date.now()))
        })

        client.send(encode(world.getInit()))
    }

    /**
     * Owner, reachable from inside the container only. See admin.js
     */
    const admin = createServer((request, response) =>
    {
        const [ , list, key ] = request.url.split('/').map(decodeURIComponent)
        const remove = { whispers: (id) => world.removeWhisper(id), scores: (tag) => world.removeScores(tag) }[list]
        const reply = (status, body) => response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))

        if(request.method === 'GET')
            return reply(200, { online: sockets.clients.size, ...world.save() })

        if(request.method !== 'DELETE' || !remove || !key)
            return reply(404, { removed: 0 })

        const events = remove(key)
        broadcast(events)
        save()
        reply(events.length ? 200 : 404, { removed: events.length })
    })

    /**
     * Clocks
     */
    const second = setInterval(() =>
    {
        const now = Date.now()
        broadcast(world.update(now))
        messages.clean(now)
    }, 1000)

    const saving = setInterval(save, 5000)

    // Cloudflare drops a connection that is quiet for 100 seconds
    const heartbeat = setInterval(() =>
    {
        for(const client of sockets.clients)
        {
            if(!client.isAlive)
            {
                client.terminate()
                continue
            }

            client.isAlive = false
            client.ping()
        }
    }, 30_000)

    const listen = (server, ...options) => new Promise((resolve, reject) =>
    {
        server.once('error', reject)
        server.listen(...options, () => resolve(server.address().port))
    })

    return {
        start: async () => ({ port: await listen(http, port, host), adminPort: await listen(admin, adminPort, '127.0.0.1') }),
        stop: () =>
        {
            clearInterval(second)
            clearInterval(saving)
            clearInterval(heartbeat)

            for(const client of sockets.clients)
                client.terminate()

            http.close()
            admin.close()
            save()
        }
    }
}
