import icons from '../../../data/icons.js'
import links from '../../../data/social.js'
import { Game } from '../../Game.js'
import { placeBoards } from '../../Land/content.js'
import { Board, write } from './Board.js'
import { addButton, addVisit } from './tools.js'

/** One board for each profile, at the ends of the palm */
export class Links
{
    constructor()
    {
        const game = Game.getInstance()

        this.boards = placeBoards('links', (x, z) => game.land.getHeight(x, z)).map((place, i) =>
        {
            const link = links[i]
            const board = new Board(place, 190, (context, width, height) => this.draw(context, width, height, link))

            addButton(board.before(1.4, 0.7), link.name, () => window.open(link.url, '_blank', 'noopener'), link.align)

            return board
        })

        addVisit('social', this.boards.map(board => board.before(3)), 7)
    }

    draw(context, width, height, { name, icon, handle, color })
    {
        context.fillStyle = color
        context.fillRect(0, 0, width, height)

        if(icon === 'instagram')
        {
            const shades = context.createLinearGradient(0, height, width, 0)
            for(const [ stop, shade ] of [ [ 0, '#f9a03f' ], [ 0.45, '#d6336c' ], [ 1, '#6f42c1' ] ])
                shades.addColorStop(stop, shade)
            context.fillStyle = shades
            context.fillRect(0, 0, width, height)
        }

        if(icon === 'site')
            this.drawGlobe(context, width / 2, height * 0.37, height * 0.22)
        else
            this.drawIcon(context, icons[icon], width / 2, height * 0.37, height * 0.46)

        write(context, name, width / 2, height * 0.74, height * 0.135, { align: 'center', fit: width * 0.9 })
        write(context, handle, width / 2, height * 0.88, height * 0.082, { color: '#ffffffd9', align: 'center', fit: width * 0.88, light: true })
    }

    drawIcon(context, { width, height, path }, x, y, size)
    {
        const scale = size / Math.max(width, height)
        context.save()
        context.translate(x - width * scale / 2, y - height * scale / 2)
        context.scale(scale, scale)
        context.fillStyle = '#ffffff'
        context.fill(new Path2D(path))
        context.restore()
    }

    drawGlobe(context, x, y, radius)
    {
        context.strokeStyle = '#ffffff'
        context.lineWidth = radius * 0.13
        context.beginPath()
        for(const wide of [ 1, 0.45 ])
        {
            context.moveTo(x + radius * wide, y)
            context.ellipse(x, y, radius * wide, radius, 0, 0, Math.PI * 2)
        }
        for(const [ up, half ] of [ [ 0, 1 ], [ - 0.5, 0.86 ], [ 0.5, 0.86 ] ])
        {
            context.moveTo(x - radius * half, y + radius * up)
            context.lineTo(x + radius * half, y + radius * up)
        }
        context.stroke()
    }
}
