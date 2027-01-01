import { nodeObject } from 'three/tsl'
import { QuadMesh, RendererUtils, Vector2 } from 'three/webgpu'
import BloomNode from 'three/addons/tsl/display/BloomNode.js'

const ACROSS = new Vector2(1, 0)
const DOWN = new Vector2(0, 1)

const quad = new QuadMesh()
const size = new Vector2()
let state

/**
 * The bloom of three.js, with the same picture. That one blurs across and down with one material and
 * changes its values in between, so a pass has to be sent before the next one can begin. Here both
 * directions have a material of their own, and all passes can go out together (see `FrameBatch`).
 */
class GlowNode extends BloomNode
{
    static get type()
    {
        return 'GlowNode'
    }

    _getSeparableBlurMaterial(...args)
    {
        const across = super._getSeparableBlurMaterial(...args)
        across.direction.value = ACROSS
        across.down = super._getSeparableBlurMaterial(...args)
        across.down.direction.value = DOWN
        return across
    }

    setSize(width, height)
    {
        super.setSize(width, height)

        for(const { invSize, down } of this._separableBlurMaterials)
            down.invSize.value.copy(invSize.value)
    }

    updateBefore({ renderer })
    {
        state = RendererUtils.resetRendererState(renderer, state)

        const { width, height } = renderer.getDrawingBufferSize(size)
        this.setSize(width, height)

        const draw = (name, material, target) =>
        {
            quad.name = `Bloom [ ${name} ]`
            quad.material = material
            renderer.setRenderTarget(target)
            quad.render(renderer)
        }
        const blur = (name, material, from, to) =>
        {
            material.colorTexture.value = from.texture
            draw(name, material, to)
        }

        draw('High Pass', this._highPassFilterMaterial, this._renderTargetBright)

        let from = this._renderTargetBright
        for(let i = 0; i < this._nMips; i++)
        {
            const across = this._separableBlurMaterials[i]
            const middle = this._renderTargetsHorizontal[i]
            const to = this._renderTargetsVertical[i]
            blur(`Blur Horizontal - ${i}`, across, from, middle)
            blur(`Blur Vertical - ${i}`, across.down, middle, to)
            from = to
        }

        draw('Composite', this._compositeMaterial, this._renderTargetsHorizontal[0])

        RendererUtils.restoreRendererState(renderer, state)
    }

    dispose()
    {
        super.dispose()

        for(const { down } of this._separableBlurMaterials)
            down.dispose()
    }
}

export const glow = (node) => new GlowNode(nodeObject(node))
