import { Game } from '../../Game.js'
import { InteractivePoints } from '../../InteractivePoints.js'

/** Button that shows up when the car is near */
export function addButton(position, text, onInteract, align = 'right')
{
    const { interactivePoints, inputs } = Game.getInstance()
    const remove = () => inputs.interactiveButtons.removeItems([ 'interact' ])

    return interactivePoints.create(
        position,
        text,
        align === 'right' ? InteractivePoints.ALIGN_RIGHT : InteractivePoints.ALIGN_LEFT,
        InteractivePoints.STATE_CONCEALED,
        onInteract,
        () => inputs.interactiveButtons.addItems([ 'interact' ]),
        remove,
        remove
    )
}

/** Counts a place as visited, once the car gets near any of the positions */
export function addVisit(name, positions, radius)
{
    const { zones, achievements } = Game.getInstance()

    for(const position of positions)
        zones.create('cylinder', position, radius).events.on('enter', () => achievements.setProgress('areas', name))
}
