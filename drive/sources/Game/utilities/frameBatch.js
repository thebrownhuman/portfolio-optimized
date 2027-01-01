/** Calls `listen` with the same things, two at most, right before a function of an object runs */
const before = (object, name, listen) =>
{
    const original = object[name]
    object[name] = function(a, b)
    {
        listen(a, b)
        return original.apply(this, arguments) // No list of its own, this runs hundreds of times per frame
    }
}

/**
 * three.js sends every pass of a frame to the browser on its own, and each one costs its graphics process
 * time that it doesn't have: on a laptop that takes longer than the drawing itself. This one collects small
 * passes and sends them together. Big ones go out right away, so the other side has something to do while
 * the next one is being written.
 *
 * New values for a buffer or a texture don't wait in line, they would arrive before all the passes that
 * are still here. So those go out first whenever one of them needs the old values.
 */
export class FrameBatch
{
    /** The classes are the ones of the browser, tests bring their own */
    constructor(device, {
        Buffer = globalThis.GPUBuffer,
        Texture = globalThis.GPUTexture,
        Pass = globalThis.GPURenderPassEncoder,
        ComputePass = globalThis.GPUComputePassEncoder,
        Encoder = globalThis.GPUCommandEncoder,
    } = {})
    {
        this.isOpen = false
        this.waiting = []
        this.weight = 0             // How much there is to draw in what waits
        this.enough = 100
        this.used = new Set()       // Buffers and textures that passes of this frame need
        this.usedGroups = new Set() // Same for groups of them, most come back many times
        this.isUnsure = false       // Something needs more than what is known here

        this.setQueue(device.queue)
        this.setUse(device, { Texture, Pass, ComputePass, Encoder })

        // Those need the work to be on its way
        const flush = () => this.flush()
        before(Buffer.prototype, 'destroy', flush)
        before(Buffer.prototype, 'mapAsync', flush)
        before(Texture.prototype, 'destroy', flush)
    }

    setQueue(queue)
    {
        const submit = queue.submit
        this.send = (commands) => submit.call(queue, commands)

        queue.submit = (commands) =>
        {
            if(!this.isOpen)
                return this.send(commands)

            this.waiting.push(...commands)
            if(this.weight >= this.enough)
                this.flush()
        }

        const change = (resource) =>
        {
            if(this.waiting.length > 0 && (this.isUnsure || this.used.has(resource)))
                this.flush()
        }
        before(queue, 'writeBuffer', change)
        before(queue, 'writeTexture', (destination) => change(destination.texture))
        before(queue, 'copyExternalImageToTexture', (source, destination) => change(destination.texture))
        before(queue, 'onSubmittedWorkDone', () => this.flush())
    }

    /** Takes note of all that the passes need */
    setUse(device, { Texture, Pass, ComputePass, Encoder })
    {
        const textures = new WeakMap() // By view
        const createView = Texture.prototype.createView
        Texture.prototype.createView = function(...args)
        {
            const view = createView.apply(this, args)
            textures.set(view, this)
            return view
        }

        const groups = new WeakMap()
        const createBindGroup = device.createBindGroup
        device.createBindGroup = (descriptor) =>
        {
            const group = createBindGroup.call(device, descriptor)
            groups.set(group, Array.from(descriptor.entries, ({ resource }) => resource.buffer ?? textures.get(resource) ?? resource))
            return group
        }

        const useGroup = (index, group) =>
        {
            if(!this.isOpen || !group)
                return

            this.weight++
            if(this.usedGroups.has(group))
                return

            this.usedGroups.add(group)
            for(const resource of groups.get(group) ?? [])
                this.used.add(resource)
        }
        const use = (resource) =>
        {
            if(this.isOpen)
                this.used.add(resource)
        }
        const loseTrack = () =>
        {
            if(this.isOpen)
                this.isUnsure = true
        }

        for(const { prototype } of [ Pass, ComputePass ])
            before(prototype, 'setBindGroup', useGroup)

        before(Pass.prototype, 'setVertexBuffer', (slot, buffer) => use(buffer))
        for(const name of [ 'setIndexBuffer', 'drawIndirect', 'drawIndexedIndirect' ])
            before(Pass.prototype, name, use)
        before(ComputePass.prototype, 'dispatchWorkgroupsIndirect', use)

        before(Encoder.prototype, 'beginRenderPass', ({ colorAttachments, depthStencilAttachment }) =>
        {
            for(const attachment of [ ...colorAttachments, depthStencilAttachment ])
            {
                use(textures.get(attachment?.view))
                use(textures.get(attachment?.resolveTarget))
            }
        })

        before(Pass.prototype, 'executeBundles', loseTrack)
        for(const name of [ 'copyBufferToBuffer', 'copyBufferToTexture', 'copyTextureToBuffer', 'copyTextureToTexture', 'resolveQuerySet', 'clearBuffer' ])
            before(Encoder.prototype, name, loseTrack)
    }

    open()
    {
        this.isOpen = true
    }

    /** What was used stays known until the end of the frame, a pass may still be in the making */
    flush()
    {
        if(this.waiting.length > 0)
            this.send(this.waiting.splice(0))

        this.weight = 0
    }

    close()
    {
        this.flush()
        this.isOpen = false
        this.isUnsure = false
        this.used.clear()
        this.usedGroups.clear()
    }
}

/**
 * Most objects bring a dozen values along, and three.js sends each one that has changed as a piece of its
 * own. One bigger piece is a lot less work than many small ones, even with a few old values in between.
 */
export function joinRanges(ranges)
{
    if(ranges.length < 2)
        return

    const [ { start } ] = ranges
    const last = ranges.at(- 1)
    ranges.splice(0, ranges.length, { start, count: last.start + last.count - start })
}
