import { beforeEach, describe, expect, it } from 'vitest'
import { FrameBatch, joinRanges } from '../sources/Game/utilities/frameBatch.js'

/** A graphics card that only writes down what it is told, in order */
const createCard = () =>
{
    const log = []

    class Buffer
    {
        constructor(name) { this.name = name }
        destroy() { log.push(`destroy ${this.name}`) }
        mapAsync() { log.push(`map ${this.name}`) }
    }
    class Texture
    {
        createView() { return { isView: true } }
        destroy() { log.push('destroy texture') }
    }
    class Pass
    {
        setBindGroup() {}
        setVertexBuffer() {}
        setIndexBuffer() {}
        drawIndirect() {}
        drawIndexedIndirect() {}
        executeBundles() {}
    }
    class ComputePass
    {
        setBindGroup() {}
        dispatchWorkgroupsIndirect() {}
    }
    class Encoder
    {
        copyBufferToBuffer() {}
        copyBufferToTexture() {}
        copyTextureToBuffer() {}
        copyTextureToTexture() {}
        resolveQuerySet() {}
        clearBuffer() {}
        beginRenderPass() { return new Pass() }
    }
    class Queue
    {
        submit(list) { log.push(`draw ${list.join('+')}`) }
        writeBuffer(buffer) { log.push(`write ${buffer.name}`) }
        writeTexture() { log.push('write texture') }
        copyExternalImageToTexture() { log.push('copy image') }
        onSubmittedWorkDone() { log.push('ask'); return Promise.resolve() }
    }

    const device = { queue: new Queue(), createBindGroup: ({ entries }) => ({ entries }) }
    const batch = new FrameBatch(device, { Buffer, Texture, Pass, ComputePass, Encoder })

    return { log, device, batch, Buffer, Texture, Pass, ComputePass, Encoder, queue: device.queue }
}

describe('FrameBatch', () =>
{
    let card = null
    beforeEach(() => { card = createCard() })

    /** A pass that reads from these buffers, by a group like most do */
    const draw = (name, ...buffers) =>
    {
        const pass = new card.Pass()
        pass.setBindGroup(0, card.device.createBindGroup({ entries: buffers.map((buffer, i) => ({ binding: i, resource: { buffer } })) }))
        card.queue.submit([ name ])
    }

    it('sends all passes of a frame at once', () =>
    {
        const [ a, b ] = [ new card.Buffer('a'), new card.Buffer('b') ]
        card.batch.open()
        card.queue.writeBuffer(a); draw('shadow', a)
        card.queue.writeBuffer(b); draw('scene', b)
        expect(card.log).toEqual([ 'write a', 'write b' ])
        card.batch.close()
        expect(card.log).toEqual([ 'write a', 'write b', 'draw shadow+scene' ])
    })

    it('sends big passes right away, with the small ones from before', () =>
    {
        card.batch.open()
        draw('small')
        const pass = new card.Pass()
        for(let i = 0; i < card.batch.enough; i++)
            pass.setBindGroup(0, card.device.createBindGroup({ entries: [] }))
        card.queue.submit([ 'big' ])
        expect(card.log).toEqual([ 'draw small+big' ])
        draw('glow'); draw('screen')
        card.batch.close()
        expect(card.log).toEqual([ 'draw small+big', 'draw glow+screen' ])
    })

    it('sends what waits before a value changes that it still needs', () =>
    {
        const direction = new card.Buffer('direction')
        card.batch.open()
        card.queue.writeBuffer(direction); draw('across', direction)
        card.queue.writeBuffer(direction); draw('down', direction)
        card.batch.close()
        expect(card.log).toEqual([ 'write direction', 'draw across', 'write direction', 'draw down' ])
    })

    it('knows about a pass that was still being written down while others were sent', () =>
    {
        const [ a, b ] = [ new card.Buffer('a'), new card.Buffer('b') ]
        card.batch.open()
        const scene = new card.Pass()
        scene.setBindGroup(0, card.device.createBindGroup({ entries: [ { resource: { buffer: a } } ] }))
        draw('shadow', b)
        card.queue.writeBuffer(b)
        card.queue.submit([ 'scene' ])
        card.queue.writeBuffer(a)
        card.batch.close()
        expect(card.log).toEqual([ 'draw shadow', 'write b', 'draw scene', 'write a' ])
    })

    it('counts corners, indices, lists of drawings and compute work as well', () =>
    {
        const ways = [
            (buffer) => new card.Pass().setVertexBuffer(0, buffer),
            (buffer) => new card.Pass().setIndexBuffer(buffer, 'uint16'),
            (buffer) => new card.Pass().drawIndirect(buffer, 0),
            (buffer) => new card.Pass().drawIndexedIndirect(buffer, 0),
            (buffer) => new card.ComputePass().setBindGroup(0, card.device.createBindGroup({ entries: [ { resource: buffer } ] })),
            (buffer) => new card.ComputePass().dispatchWorkgroupsIndirect(buffer, 0),
            () => new card.Pass().executeBundles([]), // No way to tell what is inside
            () => new card.Encoder().copyBufferToBuffer(),
        ]

        for(const use of ways)
        {
            card.log.length = 0
            const buffer = new card.Buffer('a')
            card.batch.open(); use(buffer); card.queue.submit([ 'pass' ]); card.queue.writeBuffer(buffer); card.batch.close()
            expect(card.log, String(use)).toEqual([ 'draw pass', 'write a' ])
        }
    })

    it('sends before a picture changes that is still needed, other pictures can change right away', () =>
    {
        const [ used, other ] = [ new card.Texture(), new card.Texture() ]
        const show = (texture) => new card.Pass().setBindGroup(0, card.device.createBindGroup({ entries: [ { resource: texture.createView() } ] }))
        const ways = {
            'write texture': (texture) => card.queue.writeTexture({ texture }),
            'copy image': (texture) => card.queue.copyExternalImageToTexture({}, { texture }),
        }

        for(const [ name, change ] of Object.entries(ways))
        {
            card.log.length = 0
            card.batch.open(); show(used); card.queue.submit([ 'pass' ]); change(used); card.batch.close()
            expect(card.log).toEqual([ 'draw pass', name ])

            card.log.length = 0
            card.batch.open(); show(used); card.queue.submit([ 'pass' ]); change(other); card.batch.close()
            expect(card.log).toEqual([ name, 'draw pass' ])
        }
    })

    it('counts pictures that are drawn into', () =>
    {
        const ways = [
            (view) => ({ colorAttachments: [ { view } ] }),
            (view) => ({ colorAttachments: [ null, { view: {}, resolveTarget: view } ] }),
            (view) => ({ colorAttachments: [], depthStencilAttachment: { view } }),
        ]

        for(const way of ways)
        {
            card.log.length = 0
            const texture = new card.Texture()
            card.batch.open()
            new card.Encoder().beginRenderPass(way(texture.createView()))
            card.queue.submit([ 'pass' ]); card.queue.writeTexture({ texture }); card.batch.close()
            expect(card.log, String(way)).toEqual([ 'draw pass', 'write texture' ])
        }
    })

    it('sends before anything goes away or someone waits for the result', () =>
    {
        const other = new card.Buffer('other')
        const ways = {
            'ask': () => card.queue.onSubmittedWorkDone(),
            'destroy other': () => other.destroy(),
            'destroy texture': () => new card.Texture().destroy(),
            'map other': () => other.mapAsync(),
        }

        for(const [ name, act ] of Object.entries(ways))
        {
            card.log.length = 0
            card.batch.open(); card.queue.submit([ 'pass' ]); act(); card.batch.close()
            expect(card.log).toEqual([ 'draw pass', name ])
        }
    })

    it('leaves everything alone outside of a frame', () =>
    {
        card.queue.submit([ 'one' ])
        card.queue.submit([ 'two' ])
        expect(card.log).toEqual([ 'draw one', 'draw two' ])

        card.batch.open(); card.batch.close()
        expect(card.log.length).toBe(2) // Nothing to send, nothing sent
    })

    it('starts every frame afresh', () =>
    {
        const a = new card.Buffer('a')
        card.batch.open(); draw('one', a); card.batch.close()
        card.log.length = 0
        card.batch.open(); card.queue.submit([ 'two' ]); card.queue.writeBuffer(a); card.batch.close()
        expect(card.log).toEqual([ 'write a', 'draw two' ])
    })

    it('gives back what the card answers', async () =>
    {
        await expect(card.queue.onSubmittedWorkDone()).resolves.toBeUndefined()
        expect(card.device.createBindGroup({ entries: [] })).toEqual({ entries: [] })
    })
})

describe('joinRanges', () =>
{
    it('makes one piece of many', () =>
    {
        const ranges = [ { start: 4, count: 3 }, { start: 12, count: 16 }, { start: 40, count: 2 } ]
        const kept = structuredClone(ranges)
        const [ first, , last ] = ranges
        joinRanges(ranges)
        expect(ranges).toEqual([ { start: 4, count: 38 } ])
        expect([ first, last ]).toEqual([ kept[0], kept[2] ]) // three.js keeps them for the next time
    })

    it('has nothing to do for one or none', () =>
    {
        const one = [ { start: 4, count: 3 } ]
        joinRanges(one)
        expect(one).toEqual([ { start: 4, count: 3 } ])
        const none = []
        joinRanges(none)
        expect(none).toEqual([])
    })
})
