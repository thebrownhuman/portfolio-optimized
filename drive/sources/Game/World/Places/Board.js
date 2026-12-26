import * as THREE from 'three/webgpu'
import { float, normalWorld, texture } from 'three/tsl'
import { Game } from '../../Game.js'
import { LEAN } from '../../Land/content.js'
import { MeshDefaultMaterial } from '../../Materials/MeshDefaultMaterial.js'

const FONT = '"Pally-Bold", sans-serif'
const LIGHT_FONT = '"Pally-Medium", sans-serif'

/** The fonts have to be there before anything is written on a canvas */
export const fontsReady = Promise.all([ FONT, LIGHT_FONT ].map(font => document.fonts.load(`20px ${font}`).catch(() => null)))

/**
 * Printed board in one of the frames of the land. `draw(context, width, height)` paints it,
 * a second time when `picture` has arrived. It is lit like everything else, and from inside at night.
 */
export class Board
{
    constructor(place, density, draw, picture = null)
    {
        this.game = Game.getInstance()
        this.place = place
        this.draw = draw

        this.canvas = document.createElement('canvas')
        this.canvas.width = Math.round(place.width * density)
        this.canvas.height = Math.round(place.height * density)
        this.context = this.canvas.getContext('2d')

        this.texture = new THREE.CanvasTexture(this.canvas)
        this.texture.colorSpace = THREE.SRGBColorSpace
        this.texture.anisotropy = 8

        this.setMesh()
        this.setPicture(picture)
        fontsReady.then(() => this.paint())
    }

    setMesh()
    {
        const { lighting, nature } = this.game
        const print = texture(this.texture)

        this.material = new MeshDefaultMaterial({
            hasWater: false,
            hasLightBounce: false,
            surface: () => ({
                color: print.rgb,
                roughness: float(0.42),
                normal: normalWorld,
                alpha: nature.openNode(),
                finish: (outputColor) =>
                {
                    // Neither bleached by the sun nor by the lamps, still easy to read in the dark
                    outputColor.assign(outputColor.min(print.rgb.mul(1.15).add(0.06)))
                    outputColor.addAssign(print.rgb.mul(lighting.lampsIntensity.mul(0.55).add(0.08)))
                },
            }),
        })

        const { x, y, z, angle, width, height, lean = LEAN } = this.place
        this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height).translate(0, height / 2, 0.012), this.material)
        this.mesh.rotation.set(- lean, angle, 0, 'YXZ')
        this.mesh.position.set(x, y, z)
        this.mesh.receiveShadow = true
        this.game.scene.add(this.mesh)
    }

    setPicture(url)
    {
        if(!url)
            return

        const image = new Image()
        image.decoding = 'async'
        image.src = url
        image.decode().then(() =>
        {
            this.picture = image
            return fontsReady
        }).then(() => this.paint()).catch(() => null) // The writing alone still says it
    }

    paint()
    {
        this.context.save()
        this.draw(this.context, this.canvas.width, this.canvas.height, this.picture)
        this.context.restore()
        this.texture.needsUpdate = true
    }

    /** A place `away` metres in front of the board, `up` metres above its lower edge */
    before(away, up = 0, right = 0)
    {
        const { x, y, z, angle } = this.place
        return new THREE.Vector3(x + Math.sin(angle) * away + Math.cos(angle) * right, y + up, z + Math.cos(angle) * away - Math.sin(angle) * right)
    }
}

/** Text that shrinks until it fits. y is its middle. Gives back how wide it became */
export function write(context, text, x, y, size, { color = '#ffffff', align = 'left', fit = Infinity, light = false } = {})
{
    const font = light ? LIGHT_FONT : FONT
    context.font = `${size}px ${font}`
    const wide = context.measureText(text).width
    if(wide > fit)
        context.font = `${size * fit / wide}px ${font}`
    context.fillStyle = color
    context.textAlign = align
    context.textBaseline = 'middle'
    context.fillText(text, x, y)
    return Math.min(wide, fit)
}

/** Text over as many lines as it needs, y is the middle of the first */
export function writeLines(context, text, x, y, size, options)
{
    const { fit, light = false, gap = 1.3 } = options
    context.font = `${size}px ${light ? LIGHT_FONT : FONT}`
    const lines = [ '' ]
    for(const word of text.split(' '))
    {
        const longer = lines.at(-1) ? `${lines.at(-1)} ${word}` : word
        if(context.measureText(longer).width > fit && lines.at(-1))
            lines.push(word)
        else
            lines[lines.length - 1] = longer
    }
    lines.forEach((line, i) => write(context, line, x, y + i * size * gap, size, options))
}
