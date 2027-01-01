import * as THREE from 'three/webgpu'
import { describe, expect, it, vi } from 'vitest'

const game = { ticker: { events: { on: () => {} } } }
vi.mock('../sources/Game/Game.js', () => ({ Game: { getInstance: () => game } }))

const { Tracks } = await import('../sources/Game/Tracks.js')

/** A canvas that counts how often its size is set: the browser throws its pixels away every time, even for the same size */
function getCanvas()
{
    const size = { width: 300, height: 150 }
    const canvas = { resizes: 0, style: {} }

    for(const side of [ 'width', 'height' ])
        Object.defineProperty(canvas, side, { get: () => size[side], set: (value) => { size[side] = value; canvas.resizes++ } })

    return canvas
}

/** Everything around a picture is real, only the drawing is left out */
function getRenderer(canvas, pixelRatio)
{
    const target = new THREE.CanvasTarget(canvas)
    target.setSize(1000, 500)
    target.setPixelRatio(pixelRatio)

    const values = { renderTarget: null, drawn: [] }
    const known = {
        getPixelRatio: () => target.getPixelRatio(),
        setPixelRatio: (value) => target.setPixelRatio(value),
        getRenderTarget: () => values.renderTarget,
        setRenderTarget: (renderTarget) => { values.renderTarget = renderTarget },
        render: () => { values.drawn.push(values.renderTarget) },
        values
    }

    return new Proxy(known, { get: (object, name) => name in object ? object[name] : /^[gs]et[A-Z]/.test(name) ? () => null : undefined })
}

describe('tracks of the tyres', () =>
{
    it('leave the canvas of the screen alone while they are drawn', () =>
    {
        const canvas = getCanvas()
        const renderer = getRenderer(canvas, 1.2)
        game.rendering = { renderer }

        const tracks = new Tracks()
        canvas.resizes = 0
        tracks.update()

        expect(renderer.values.drawn).toEqual([ tracks.renderTarget ])
        expect(renderer.values.renderTarget).toBe(null)
        expect(canvas.resizes).toBe(0)
        expect([ canvas.width, canvas.height ]).toEqual([ 1200, 600 ])
    })
})
