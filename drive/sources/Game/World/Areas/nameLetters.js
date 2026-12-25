import * as THREE from 'three/webgpu'
import { CAP_HEIGHT, getGlyphAdvance, getGlyphGeometry } from './glyphs.js'

const PALETTE_UV = [ 0.736, 0.5 ]
const ROWS = [ 'SHIVANSH', 'MISHRA' ]
const SIZE = 2.1 // World units per em
const DEPTH = 0.46
const ROW_GAP = 2.1
const START = new THREE.Vector3(- 10.3, - 3.254, 5.45) // Left end of the first row, on the ground

/**
 * Replace the letters of the landing model by the name, in two rows.
 * Each letter stays a dynamic object the car can push around.
 */
export function withNameLetters(model)
{
    const originals = model.children.filter(child => child.name.startsWith('refLetters'))
    const template = originals[0]

    for(const original of originals)
        original.removeFromParent()

    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(template.quaternion)
    const front = new THREE.Vector3(0, 0, 1).applyQuaternion(template.quaternion)

    ROWS.forEach((row, rowIndex) =>
    {
        let x = 0

        for(const character of row)
        {
            const advance = getGlyphAdvance(character)
            const geometry = getGlyphGeometry(character, DEPTH / SIZE, PALETTE_UV)
            const letterWidth = geometry.boundingBox.max.x - geometry.boundingBox.min.x

            const letter = template.clone(true)
            const mesh = letter.isMesh ? letter : letter.children.find(child => child.isMesh && !child.name.startsWith('cuboid'))
            mesh.geometry = geometry.clone().scale(SIZE, SIZE, SIZE)

            const cuboid = letter.children.find(child => child.name.startsWith('cuboid'))
            cuboid.position.set(0, 0, 0)
            cuboid.scale.set(letterWidth * SIZE * 0.95, CAP_HEIGHT * SIZE, DEPTH * 0.95)

            letter.position.copy(START)
                .addScaledVector(right, (x + advance / 2) * SIZE)
                .addScaledVector(front, rowIndex * ROW_GAP)
            letter.position.y += CAP_HEIGHT * SIZE / 2

            model.add(letter)
            x += advance
        }
    })

    return model
}
