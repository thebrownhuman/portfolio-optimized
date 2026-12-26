import * as THREE from 'three/webgpu'
import glyphsData from '../../../data/glyphs.json'

const EM = glyphsData.unitsPerEm
export const CAP_HEIGHT = 0.617

const geometries = new Map()

/**
 * Extruded capital, one unit per em, centered on its width, the cap height and its depth.
 * Every vertex reads the same spot of the palette texture.
 */
export function getGlyphGeometry(character, depth, paletteUv)
{
    const key = [ character, depth, ...paletteUv ].join('|')

    if(geometries.has(key))
        return geometries.get(key)

    const path = new THREE.ShapePath()

    for(const [ type, ...values ] of glyphsData.glyphs[character].commands)
    {
        const points = values.map(value => value / EM)

        if(type === 'M')
            path.moveTo(...points)
        else if(type === 'L')
            path.lineTo(...points)
        else if(type === 'Q')
            path.quadraticCurveTo(...points)
        else if(type === 'C')
            path.bezierCurveTo(...points)
    }

    const geometry = extrude(path.toShapes(), depth, paletteUv, 4)
    geometry.computeBoundingBox()
    const { min, max } = geometry.boundingBox
    geometry.translate(- (min.x + max.x) / 2, - CAP_HEIGHT / 2, 0)
    geometry.computeBoundingBox()

    geometries.set(key, geometry)
    return geometry
}

export function getGlyphAdvance(character)
{
    return glyphsData.glyphs[character].advance / EM
}

/**
 * Extrude shapes around z = 0 with a flat palette color
 */
export function extrude(shapes, depth, paletteUv, curveSegments = 12)
{
    const geometry = new THREE.ExtrudeGeometry(shapes, { depth, curveSegments, bevelEnabled: false })
    geometry.clearGroups()
    geometry.translate(0, 0, - depth / 2)

    const uv = geometry.attributes.uv
    for(let i = 0; i < uv.count; i++)
        uv.setXY(i, ...paletteUv)

    return geometry
}
