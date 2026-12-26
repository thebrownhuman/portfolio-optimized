import { RunPanel } from '../../Runs/RunPanel.js'
import { Career } from './Career.js'
import { EndlessRoads } from './EndlessRoads.js'
import { Garage } from './Garage.js'
import { Landing } from './Landing.js'
import { Links } from './Links.js'
import { Projects } from './Projects.js'
import { ProvingGround } from './ProvingGround.js'
import { Skills } from './Skills.js'

/** The résumé: writing, pictures, crates and buttons at the places the land keeps for them */
export class Places
{
    constructor()
    {
        this.landing = new Landing()
        this.career = new Career()
        this.projects = new Projects()
        this.links = new Links()
        this.skills = new Skills()
        this.garage = new Garage()

        const panel = new RunPanel()
        this.provingGround = new ProvingGround(panel)
        this.endlessRoads = new EndlessRoads(panel)
    }
}
