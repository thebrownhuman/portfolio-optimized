import projects from '../../../data/projects.js'
import { Game } from '../../Game.js'
import { placeBoards } from '../../Land/content.js'
import { Board, write } from './Board.js'
import { addButton, addVisit } from './tools.js'

/** Billboards along the promenade */
export class Projects
{
    constructor()
    {
        const game = Game.getInstance()

        this.boards = placeBoards('projects', (x, z) => game.land.getHeight(x, z)).map((place, i) =>
        {
            const project = projects[i]
            const board = new Board(place, 185, (...canvas) => this.draw(...canvas, project), `projects/images/${project.images[0]}`)

            addButton(board.before(1.5, 0.75), `Open ${project.title}`, () =>
            {
                window.open(project.url, '_blank', 'noopener')
                game.achievements.setProgress('projects', project.title)
            })

            return board
        })

        addVisit('projects', this.boards.map(board => board.before(3)), 6)
    }

    draw(context, width, height, picture, { title, attributes })
    {
        const tall = width * 9 / 16
        const [ left, foot ] = [ width * 0.035, height - tall ]

        context.fillStyle = '#161a22'
        context.fillRect(0, 0, width, height)
        if(picture)
            context.drawImage(picture, 0, 0, width, tall)

        write(context, title, left, tall + foot * 0.36, foot * 0.44, { fit: width * 0.52 })
        write(context, attributes.with.join(', '), left, tall + foot * 0.76, foot * 0.2, { color: '#a9b4c6', fit: width * 0.93, light: true })
        write(context, [ attributes.role ].flat().join(' '), width - left, tall + foot * 0.36, foot * 0.25, { color: '#ffc46b', align: 'right', fit: width * 0.38 })
    }
}
