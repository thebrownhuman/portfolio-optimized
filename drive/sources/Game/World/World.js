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

        this.step(0)
    }

    step(step)
    {
        if(step === 0)
        {
            this.intro = new Intro()
        }
        else if(step === 1)
        {
            this.visualVehicle = new VisualVehicle(this.game.cars.getModel(this.game.cars.current), this.game.cars.current)
            this.floor = new Floor()
            this.mirror = new Mirror()
            this.waterSurface = new WaterSurface()
            this.town = new Town()
            this.grass = new Grass()
            this.plants = new Plants()
            this.waterfall = new Waterfall()
            this.sunRays = new SunRays()
            this.windLines = new WindLines()
            this.confetti = new Confetti()
            this.bricks = new Bricks()
            this.explosiveCrates = new ExplosiveCrates()
            this.leaves = new Leaves()
            this.rain = new RainLines()
            this.lightnings = new Lightnings()
            this.fireballs = new Fireballs()
            this.snow = new Snow()
            this.visualTornado = new VisualTornado()
            this.places = new Places()
            this.areas = new Areas()
        }
        else if(step === 2)
        {
            this.whispers = new Whispers()
        }
    }
}
