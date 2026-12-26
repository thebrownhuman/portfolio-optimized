import { Game } from '../Game.js'
import { Floor } from './Floor.js'
import { Grass } from './Grass.js'
import { WaterSurface } from './WaterSurface.js'
import { Areas } from './Areas/Areas.js'
import { WindLines } from './WindLines.js'
import { Leaves } from './Leaves.js'
import { Lightnings } from './Lightnings.js'
import { Snow } from './Snow.js'
import { Whispers } from './Whispers.js'
import { VisualVehicle } from './VisualVehicle.js'
import { VisualTornado } from './VisualTornado.js'
import { Plants } from './Plants.js'
import { Town } from './Town.js'
import { Herds } from './Herds.js'
import { Mirror } from './Mirror.js'
import { SunRays } from './SunRays.js'
import { Waterfall } from './Waterfall.js'
import { Fireballs } from './Fireballs.js'
import { Places } from './Places/Places.js'
import { RainLines } from './RainLines.js'
import { Confetti } from './Confetti.js'
import { Bricks } from './Bricks.js'
import { ExplosiveCrates } from './ExplosiveCrates.js'
import { Intro } from './Intro.js'

export class World
{
    constructor()
    {
        this.game = Game.getInstance()

        this.intro = new Intro()
    }

    /** Everything but the start screen, which keeps moving meanwhile. `onProgress` gets the share that stands */
    async build(onProgress)
    {
        const { cars, ticker } = this.game

        const parts = {
            visualVehicle: () => new VisualVehicle(cars.getModel(cars.current), cars.current),
            floor: () => new Floor(),
            mirror: () => new Mirror(),
            herds: () => new Herds(),
            waterSurface: () => new WaterSurface(),
            town: () => new Town(),
            grass: () => new Grass(),
            plants: () => new Plants(),
            waterfall: () => new Waterfall(),
            sunRays: () => new SunRays(),
            windLines: () => new WindLines(),
            confetti: () => new Confetti(),
            bricks: () => new Bricks(),
            explosiveCrates: () => new ExplosiveCrates(),
            leaves: () => new Leaves(),
            rain: () => new RainLines(),
            lightnings: () => new Lightnings(),
            fireballs: () => new Fireballs(),
            snow: () => new Snow(),
            visualTornado: () => new VisualTornado(),
            places: () => new Places(),
            areas: () => new Areas(),
        }
        const names = Object.keys(parts)

        for(const [ index, name ] of names.entries())
        {
            this[name] = parts[name]()
            onProgress((index + 1) / names.length)
            await ticker.breathe()
        }
    }

    /** What only makes sense once somebody drives */
    start()
    {
        this.whispers = new Whispers()
    }
}
