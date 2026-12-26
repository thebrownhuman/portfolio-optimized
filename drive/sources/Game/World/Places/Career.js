import career from '../../../data/career.js'
import { Game } from '../../Game.js'
import { placeBoards } from '../../Land/content.js'
import { Board, write, writeLines } from './Board.js'
import { addVisit } from './tools.js'

/** What was done where, on the way up the mountain */
export class Career
{
    constructor()
    {
        const { land } = Game.getInstance()

        this.boards = placeBoards('career', (x, z) => land.getHeight(x, z)).map((place, i) =>
            new Board(place, 170, (context, width, height) => this.draw(context, width, height, career[i], i))
        )

        addVisit('career', this.boards.map(board => board.before(3)), 6)
    }

    draw(context, width, height, { when, company, role, text }, index)
    {
        context.fillStyle = '#12302f'
        context.fillRect(0, 0, width, height)

        // Thin gold frame
        const edge = height * 0.045
        context.strokeStyle = '#d9a441'
        context.lineWidth = height * 0.008
        context.strokeRect(edge, edge, width - edge * 2, height - edge * 2)

        const [ left, fit ] = [ width * 0.065, width * 0.87 ]
        write(context, when.toUpperCase(), left, height * 0.17, height * 0.085, { color: '#f0b94f', fit: fit * 0.7 })
        write(context, company, left, height * 0.35, height * 0.21, { color: '#fff7e6', fit })
        write(context, role, left, height * 0.545, height * 0.115, { color: '#9fe0d2', fit })
        writeLines(context, text, left, height * 0.725, height * 0.08, { color: '#e6ddca', fit, light: true })

        // The way up: one dot for each stop
        for(let i = 0; i < career.length; i++)
        {
            context.beginPath()
            context.arc(width * 0.93 - (career.length - 1 - i) * height * 0.085, height * 0.17, height * (i === index ? 0.03 : 0.017), 0, Math.PI * 2)
            context.fillStyle = i <= index ? '#f0b94f' : '#55706a'
            context.fill()
        }
    }
}
