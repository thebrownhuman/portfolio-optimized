import * as THREE from 'three/webgpu'

const WIDTH = 140
const HEIGHT = 124

function createScreen(draw)
{
    const canvas = document.createElement('canvas')
    canvas.width = WIDTH
    canvas.height = HEIGHT

    const context = canvas.getContext('2d')
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    draw(context)

    const texture = new THREE.CanvasTexture(canvas)
    texture.flipY = false
    texture.minFilter = THREE.NearestFilter
    texture.magFilter = THREE.NearestFilter
    texture.generateMipmaps = false
    texture.colorSpace = THREE.SRGBColorSpace
    return texture
}

/**
 * What the TV shows: the classic website, then a complaint once the car hits it
 */
export function createTvScreens()
{
    const website = createScreen((context) =>
    {
        context.fillStyle = '#0b0b16'
        context.fillRect(0, 0, WIDTH, HEIGHT)

        // Top bar
        context.fillStyle = '#8f7bff'
        context.fillRect(12, 12, 14, 5)
        context.fillStyle = '#4a4668'
        for(const x of [ 78, 94, 110 ])
            context.fillRect(x, 13, 11, 3)

        // Name
        context.fillStyle = '#ffffff'
        context.font = '900 21px Nunito, sans-serif'
        context.fillText('Shivansh', WIDTH / 2, 47)
        context.fillStyle = '#8f7bff'
        context.fillText('Mishra', WIDTH / 2, 69)

        // Text and button
        context.fillStyle = '#6d688f'
        context.fillRect(35, 86, 70, 3)
        context.fillRect(45, 92, 50, 3)
        context.fillStyle = '#ff8a4c'
        context.fillRect(52, 101, 36, 10)
    })

    const complaint = createScreen((context) =>
    {
        context.fillStyle = '#150508'
        context.fillRect(0, 0, WIDTH, HEIGHT)
        context.fillStyle = '#ff5340'
        context.font = '900 34px Nunito, sans-serif'
        context.fillText('OUCH!', WIDTH / 2, 50)
        context.fillStyle = '#ffd2c4'
        context.font = '700 13px Nunito, sans-serif'
        context.fillText('Who taught you', WIDTH / 2, 82)
        context.fillText('to drive?', WIDTH / 2, 97)
    })

    return [ website, complaint ]
}
