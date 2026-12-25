import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { extrude, getGlyphGeometry } from './glyphs.js'

const PALETTE_UV = [ 0.421, 0.5 ]
const BASE_Y = - 2.54

function polygon(points)
{
    return new THREE.Shape(points.map(([ x, y ]) => new THREE.Vector2(x, y)))
}

function roundedRectangle(width, height, radius)
{
    const x = width / 2
    const y = height / 2
    const shape = new THREE.Shape()
    shape.moveTo(- x + radius, - y)
    shape.lineTo(x - radius, - y)
    shape.absarc(x - radius, - y + radius, radius, - Math.PI / 2, 0)
    shape.lineTo(x, y - radius)
    shape.absarc(x - radius, y - radius, radius, 0, Math.PI / 2)
    shape.lineTo(- x + radius, y)
    shape.absarc(- x + radius, y - radius, radius, Math.PI / 2, Math.PI)
    shape.lineTo(- x, - y + radius)
    shape.absarc(- x + radius, - y + radius, radius, Math.PI, Math.PI * 1.5)
    return shape
}

function circle(radius, x = 0, y = 0)
{
    return new THREE.Shape().absarc(x, y, radius, 0, Math.PI * 2)
}

function ring(outer, inner)
{
    outer.holes.push(new THREE.Path(inner.getPoints(12)))
    return outer
}

// A thin plate with the drawing raised in front of it
function relief(plate, shapes)
{
    return mergeGeometries([
        extrude(plate, 0.1, PALETTE_UV).translate(0, 0, - 0.05),
        extrude(shapes, 0.14, PALETTE_UV).translate(0, 0, 0.07),
    ])
}

function glyph(character, size, depth, x)
{
    return getGlyphGeometry(character, depth / size, PALETTE_UV).clone().scale(size, size, size).translate(x, 0, 0)
}

function instagram()
{
    return relief(
        roundedRectangle(1.4, 1.4, 0.4),
        [
            ring(roundedRectangle(1.4, 1.4, 0.4), roundedRectangle(1.12, 1.12, 0.28)),
            ring(circle(0.35), circle(0.21)),
            circle(0.075, 0.37, 0.37),
        ]
    )
}

function browser()
{
    const plate = relief(
        roundedRectangle(1.8, 1.3, 0.16),
        [
            ring(roundedRectangle(1.8, 1.3, 0.16), roundedRectangle(1.6, 1.1, 0.08)),
            polygon([[ - 0.82, 0.24 ], [ 0.82, 0.24 ], [ 0.82, 0.32 ], [ - 0.82, 0.32 ]]),
            circle(0.055, - 0.64, 0.43),
            circle(0.055, - 0.47, 0.43),
            circle(0.055, - 0.3, 0.43),
        ]
    )
    const letters = [ glyph('S', 0.85, 0.14, - 0.27), glyph('M', 0.85, 0.14, 0.24) ]
    return mergeGeometries([ plate, ...letters.map(letter => letter.translate(0, - 0.15, 0.07)) ])
}

function hi()
{
    return mergeGeometries([ glyph('H', 2, 0.3, - 0.3), glyph('I', 2, 0.3, 0.56) ])
}

function code()
{
    const width = 1.9
    const height = 1.4
    const chevron = [[ 0.42, 0.55 ], [ - 0.12, 0.09 ], [ - 0.12, - 0.09 ], [ 0.42, - 0.55 ], [ 0.42, - 0.27 ], [ 0.12, 0 ], [ 0.42, 0.27 ]]
    const symbols = extrude([
        polygon(chevron.map(([ x, y ]) => [ x - 0.86, y ])),
        polygon([[ - 0.27, - 0.62 ], [ - 0.05, - 0.62 ], [ 0.27, 0.62 ], [ 0.05, 0.62 ]]),
        polygon(chevron.map(([ x, y ]) => [ 0.86 - x, y ]).reverse()),
    ], 0.14, PALETTE_UV)

    return mergeGeometries([
        relief(roundedRectangle(width, height, 0.2), ring(roundedRectangle(width, height, 0.2), roundedRectangle(width - 0.16, height - 0.16, 0.12))),
        symbols.scale(0.78, 0.78, 1).translate(0, 0, 0.07),
    ])
}

// The initial on a column, in the middle of the square
function monument()
{
    const block = (width, height, y) => extrude(roundedRectangle(width, height, 0.03), width, PALETTE_UV, 2).translate(0, y, 0)

    return mergeGeometries([
        block(1.5, 0.3, - 2.05),
        block(1, 1.5, - 1.15),
        block(1.3, 0.2, - 0.3),
        glyph('S', 3.6, 0.55, 0).translate(0, 0.9, 0),
    ])
}

// Statue of the model => what stands there now
const REPLACEMENTS = {
    blueskyPhysicalDynamic001: instagram,
    youtubePhysicalDynamic: browser,
    twitchPhysicalDynamic: hi,
    discordPhysicalDynamic: code,
}

/**
 * Swap the statues of networks without a link for our own ones
 */
export function withSocialStatues(model)
{
    for(const child of [...model.children])
    {
        const create = REPLACEMENTS[child.name]

        if(!create)
            continue

        const geometry = create()
        geometry.computeBoundingBox()
        const size = geometry.boundingBox.getSize(new THREE.Vector3())

        child.geometry = geometry
        child.quaternion.identity()
        child.position.y = BASE_Y + size.y / 2

        const cuboid = child.children.find(_child => _child.name.startsWith('cuboid'))
        cuboid.position.set(0, 0, 0)
        cuboid.quaternion.identity()
        cuboid.scale.copy(size)
    }

    // Monument
    const statue = model.children.find(child => child.name === 'refStatuePhysicalDynamic')
    statue.geometry = monument()
    statue.quaternion.identity()
    statue.position.y = - 0.27
    const [ column, letter ] = statue.children.filter(child => child.name.startsWith('cuboid'))
    column.position.set(0, - 1.2, 0)
    column.quaternion.identity()
    column.scale.set(1.3, 2, 1.3)
    letter.position.set(0, 0.9, 0)
    letter.quaternion.identity()
    letter.scale.set(1.5, 2.2, 0.55)

    for(const name of [ 'boyPhysicalDynamic', 'baguiraPhysicalDynamic', 'sudoPhysicalDynamic' ])
        model.children.find(child => child.name === name).removeFromParent()

    // A fan stands on the pedestal where the fans fall
    const pedestal = model.children.find(child => child.name === 'onlyfansPhysicalDynamic')
    const fan = model.children.find(child => child.name === 'refFan')
    const scale = 1.25
    pedestal.geometry = fan.geometry.clone().scale(scale, scale, scale)
    pedestal.material = fan.material
    pedestal.position.y = BASE_Y + 0.65 * scale
    const cuboid = pedestal.children.find(child => child.name.startsWith('cuboid'))
    cuboid.position.set(0, 0, 0)
    cuboid.scale.set(1.1 * scale, 1.35 * scale, 1.1 * scale)

    return model
}
