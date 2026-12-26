import { Career } from './Career.js'
import { Garage } from './Garage.js'
import { Landing } from './Landing.js'
import { Links } from './Links.js'
import { Projects } from './Projects.js'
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
    }
}
