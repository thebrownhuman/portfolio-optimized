import * as THREE from 'three/webgpu'
import { pass, mrt, output, emissive, renderOutput, vec4 } from 'three/tsl'
import { Game } from './Game.js'
import { cheapDOF } from './Passes/cheapDOF.js'
import { glow } from './Passes/glow.js'
import { grade } from './Passes/grade.js'
import { FrameBatch, joinRanges } from './utilities/frameBatch.js'
import { getPixelRatio } from './utilities/performance.js'
import { Inspector } from 'three/addons/inspector/Inspector.js'

export class Rendering
{
    constructor()
    {
        this.game = Game.getInstance()

        if(this.game.debug.active)
        {
            this.debugPanel = this.game.debug.panel.addFolder({
                title: '📸 Rendering',
                expanded: false,
            })
        }
    }

    start()
    {
        this.setStats()

        this.game.ticker.events.on('tick', () =>
        {
            this.render()
        }, 998)

        this.game.ticker.events.on('build', () =>
        {
            this.render()
        }, 998)

        this.game.viewport.events.on('change', () =>
        {
            this.resize()
        })

        this.game.quality.events.on('scale', () =>
        {
            this.resize()
        })
    }

    /**
     * Frames wait in a queue while the graphics card is busy, and each one that waits makes the car
     * answer later. So a new frame only begins once there is no more than one on its way.
     */
    setPace()
    {
        this.pace = { pending: 0, last: 0, done: 0, work: null, hasClock: false }

        const { queue } = this.renderer.backend.device ?? {}
        const pace = this.pace

        // Not forever: a driver that never answers shouldn't freeze the game
        pace.isBusy = (elapsedTime) => pace.pending > 1 && elapsedTime - pace.last < 500

        pace.measure = (elapsedTime) =>
        {
            this.game.quality.measure(elapsedTime - pace.last, pace.work)
            pace.last = elapsedTime
            pace.work = null
        }

        pace.follow = () =>
        {
            if(!queue)
                return

            const sent = performance.now()
            pace.pending++

            const finish = () =>
            {
                const now = performance.now()
                pace.pending--
                if(!pace.hasClock)
                    pace.work = now - Math.max(sent, pace.done) // It starts once the one before is done
                pace.done = now
            }
            queue.onSubmittedWorkDone().then(finish, finish)
        }
    }

    /** Fewer and bigger messages to the graphics process of the browser, it is what the frames wait for */
    setBatch()
    {
        const { device, bindingUtils } = this.renderer.backend
        if(!device)
            return

        this.batch = new FrameBatch(device)

        const updateBinding = bindingUtils.updateBinding
        bindingUtils.updateBinding = (binding) =>
        {
            if(binding.isUniformsGroup)
                joinRanges(binding.updateRanges)

            updateBinding.call(bindingUtils, binding)
        }
    }

    /**
     * Asks the graphics card a few times per second how long it has worked on a frame. How long its answer
     * takes says little about that: with a busy processor everything takes longer, and a smaller picture
     * wouldn't help at all.
     */
    setClock()
    {
        const { renderer, pace } = this
        const { backend } = renderer
        if(!backend.device?.features.has('timestamp-query'))
            return

        const interval = 90 // Milliseconds
        let last = 0

        this.clock = { isRunning: false }

        this.clock.start = (elapsedTime) =>
        {
            if(this.clock.isRunning || elapsedTime - last < interval)
                return

            last = elapsedTime
            this.clock.isRunning = backend.trackTimestamp = true
        }

        this.clock.stop = () =>
        {
            if(!backend.trackTimestamp)
                return

            const types = [ 'render', 'compute' ]
            Promise.all(types.map(type => renderer.resolveTimestampsAsync(type))).then((times) =>
            {
                const work = times.reduce((sum, time) => sum + (time ?? 0), 0)
                if(work > 0)
                {
                    pace.hasClock = true
                    pace.work = work
                }
            }).catch(() => {}).finally(() => { this.clock.isRunning = false })

            backend.trackTimestamp = false
        }
    }

    async setRenderer()
    {
        this.renderer = new THREE.WebGPURenderer({
            canvas: this.game.canvasElement,
            powerPreference: 'high-performance',
            forceWebGL: false,
            antialias: this.game.viewport.pixelRatio < 2
        })
        this.renderer.setSize(this.game.viewport.width, this.game.viewport.height)
        this.renderer.setPixelRatio(getPixelRatio(this.game.viewport.pixelRatio, this.game.quality.scale))
        this.renderer.sortObjects = false

        // Bright parts roll off like on film instead of clipping
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping

        this.renderer.domElement.classList.add('experience')
        this.renderer.shadowMap.enabled = true
        // this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
        this.renderer.setOpaqueSort((a, b) =>
        {
            return a.renderOrder - b.renderOrder
        })
        this.renderer.setTransparentSort((a, b) =>
        {
            return a.renderOrder - b.renderOrder
        })

        if(location.hash.match(/inspector/i))
        {
            this.renderer.inspector = new Inspector()
        }

        await this.renderer.init()
        this.setBatch()
        this.setPace()
        this.setClock()

        // Make the renderer control the ticker
        this.renderer.setAnimationLoop((elapsedTime) =>
        {
            if(this.pace.isBusy(elapsedTime))
                return

            this.pace.measure(elapsedTime)
            this.clock?.start(elapsedTime)
            this.batch?.open()

            try
            {
                this.game.ticker.update(elapsedTime)
            }
            finally
            {
                this.clock?.stop()
                this.batch?.close()
            }
        })
    }

    setPostprocessing()
    {
        this.postProcessing = new THREE.RenderPipeline(this.renderer)

        const scenePass = pass(this.game.scene, this.game.view.camera)
        this.scenePass = scenePass
        const scenePassColor = scenePass.getTextureNode('output')

        this.bloomPass = glow(scenePassColor)
        this.bloomPass._nMips = this.game.quality.level === 0 ? 5 : 2
        this.bloomPass.threshold.value = 1
        this.bloomPass.strength.value = 0.25
        this.bloomPass.smoothWidth.value = 1

        this.cheapDOFPass = cheapDOF(renderOutput(scenePass))

        // Quality
        const qualityChange = (level) =>
        {
            if(level === 0)
            {
                this.postProcessing.outputNode = grade(this.cheapDOFPass.add(this.bloomPass), this.game.dayCycles)
            }
            else if(level === 1)
            {
                this.postProcessing.outputNode = grade(scenePassColor.add(this.bloomPass), this.game.dayCycles)
            }

            this.postProcessing.needsUpdate = true
        }
        qualityChange(this.game.quality.level)
        this.game.quality.events.on('change', qualityChange)

        // Debug
        if(this.game.debug.active)
        {
            const bloomPanel = this.debugPanel.addFolder({
                title: 'bloom',
                expanded: false,
            })

            bloomPanel.addBinding(this.bloomPass.threshold, 'value', { label: 'threshold', min: 0, max: 2, step: 0.01 })
            bloomPanel.addBinding(this.bloomPass.strength, 'value', { label: 'strength', min: 0, max: 3, step: 0.01 })
            bloomPanel.addBinding(this.bloomPass.radius, 'value', { label: 'radius', min: 0, max: 1, step: 0.01 })
            bloomPanel.addBinding(this.bloomPass.smoothWidth, 'value', { label: 'smoothWidth', min: 0, max: 1, step: 0.01 })

            const blurPanel = this.debugPanel.addFolder({
                title: 'blur',
                expanded: true,
            })

            blurPanel.addBinding(this.cheapDOFPass.start, 'value', { label: 'start', min: 0, max: 0.5, step: 0.001 })
            blurPanel.addBinding(this.cheapDOFPass.end, 'value', { label: 'end', min: 0, max: 0.5, step: 0.001 })
            // blurPanel.addBinding(this.cheapDOFPass.size, 'value', { label: 'size', min: 1, max: 5, step: 1 })
            // blurPanel.addBinding(this.cheapDOFPass.separation, 'value', { label: 'separation', min: 0, max: 5, step: 0.001 })
            blurPanel.addBinding(this.cheapDOFPass.repeats, 'value', { label: 'repeats', min: 1, max: 100, step: 1 })
            blurPanel.addBinding(this.cheapDOFPass.amount, 'value', { label: 'amount', min: 0, max: 0.02, step: 0.0001 })
        }
    }

    setStats()
    {
        if(!location.hash.match(/stats/i))
            return
            
        this.stats = {}
        this.stats.feed = {}
        this.stats.update = () =>
        {
            this.stats.feed.drawCalls = this.renderer.info.render.drawCalls.toLocaleString()
            this.stats.feed.triangles = this.renderer.info.render.triangles.toLocaleString()
            this.stats.feed.geometries = this.renderer.info.memory.geometries.toLocaleString()
            this.stats.feed.textures = this.renderer.info.memory.textures.toLocaleString()
        }

        this.stats.update()

        // Debug
        if(this.game.debug.active)
        {
             const debugPanel = this.debugPanel.addFolder({
                title: 'Stats',
                expanded: true,
            })

            for(const feedName in this.stats.feed)
            {
                debugPanel.addBinding(this.stats.feed, feedName, { readonly: true })
            }
        }
    }

    resize()
    {
        this.renderer.setPixelRatio(getPixelRatio(this.game.viewport.pixelRatio, this.game.quality.scale))
        this.renderer.setSize(this.game.viewport.width, this.game.viewport.height)
    }

    /**
     * From now on new shaders get ready next to the game, several at once, instead of stopping it. Whatever needs
     * one is left out of the picture until then, so pictures that are drawn only once have to be done before.
     */
    compileAside()
    {
        const { _pipelines: pipelines } = this.renderer

        this.compiling = []
        pipelines.updateForRender = renderObject => pipelines.getForRender(renderObject, this.compiling)
    }

    /** Waits for what the last frames have asked for */
    async settle()
    {
        while(this.compiling.length > 0)
            await Promise.allSettled(this.compiling.splice(0))
    }

    /**
     * Gets the shaders of the whole world ready, also of what is hidden or behind the camera, while the
     * start screen keeps moving. Without this the first look at anything new would stop the game.
     */
    async warmUp(onProgress)
    {
        const { scene, view } = this.game
        const changed = []

        scene.traverse((child) =>
        {
            if(child.userData.preventPreRender)
                return

            changed.push([ child, child.visible, child.frustumCulled ])
            child.visible = true
            child.frustumCulled = false
        })

        // Lists everything at once, then works through it with a frame every few milliseconds
        const mask = view.camera.layers.mask
        view.camera.layers.enableAll()
        this.renderer.setRenderTarget(this.scenePass.renderTarget)
        const promise = this.renderer.compileAsync(scene, view.camera, null, ({ loaded, total }) => onProgress(loaded / total))
        view.camera.layers.mask = mask

        for(const [ child, visible, frustumCulled ] of changed)
        {
            child.visible = visible
            child.frustumCulled = frustumCulled
        }

        this.isWarmingUp = true
        await promise
        this.isWarmingUp = false
        this.renderer.setRenderTarget(null)
    }

    async render()
    {
        // The frames in between go on the screen
        if(this.isWarmingUp)
            this.renderer.setRenderTarget(null)

        // this.renderer.render(this.game.scene, this.game.view.camera)
        this.postProcessing.render()
        this.pace.follow()

        if(this.stats)
            this.stats.update()
    }
}