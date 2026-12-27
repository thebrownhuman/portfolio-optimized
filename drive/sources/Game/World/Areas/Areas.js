import { Game } from '../../Game.js'
import { PADS } from '../../Land/layout.js'
import { AchievementsArea } from './AchievementsArea.js'
import { AltarArea } from './AltarArea.js'
import { BowlingArea } from './BowlingArea.js'
import { CircuitArea } from './CircuitArea.js'
import { CookieArea } from './CookieArea.js'

/** Playgrounds: they come as models, and stand on pads of our own land. The race is on our own track */
export class Areas
{
    constructor()
    {
        this.game = Game.getInstance()

        const list = [
            [ 'achievements', AchievementsArea, PADS.achievements ],
            [ 'altar', AltarArea, PADS.altar ],
            [ 'bowling', BowlingArea, PADS.bowling ],
            [ 'cookie', CookieArea, PADS.cookie ],
        ]

        const models = this.game.resources.areasModel.scene.children

        for(const [ name, AreaClass, { x, z, shift = [ 0, 0 ], middle = 3.27 } ] of list)
        {
            const model = models.find(child => child.name.startsWith(name))

            // `middle`: how high that is above their ground
            model.position.set(x + shift[0], middle + 0.02 + this.game.land.getHeight(x, z), z + shift[1])
            model.updateMatrixWorld(true)
            this[name] = new AreaClass(model)
        }

        this.circuit = new CircuitArea(models.find(child => child.name.startsWith('circuit')))
    }
}
