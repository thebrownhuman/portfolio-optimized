import { Game } from './Game.js'

/**
 * The words in the corners that open something, the map and the menu look after their own
 */
export class Chips
{
    constructor()
    {
        this.game = Game.getInstance()

        this.set('goals', () => this.game.menu.open('achievements'))
        this.set('sound', () => this.game.audio.mute.toggle())
        this.set('repair', () => this.game.world.visualVehicle.damage.repairHere())
        this.set('garage', () =>
        {
            // Not in the middle of a race
            if(this.game.inputs.filters.has('wandering'))
                this.game.world.places.garage.go()
        })

        // The key that jumps or opens would press the last one again
        for(const element of this.game.domElement.querySelectorAll('.js-chips button'))
            element.addEventListener('keydown', (event) => event.preventDefault())
    }

    set(name, action)
    {
        this.game.domElement.querySelector(`.js-${name}-trigger`).addEventListener('click', action)
    }
}
