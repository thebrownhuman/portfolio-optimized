import * as THREE from 'three/webgpu'
import { Game } from './Game.js'
import { RESPAWNS } from './Land/layout.js'

const DROP_HEIGHT = 4

export class Respawns
{
    constructor(defaultName = 'landing')
    {
        this.game = Game.getInstance()
        this.defaultName = defaultName

        this.setItems()
    }

    setItems()
    {
        this.items = new Map()

        for(const [ name, { x, z, angle } ] of Object.entries(RESPAWNS))
            this.items.set(name, { name, position: new THREE.Vector3(x, DROP_HEIGHT, z), rotation: angle })
    }

    /** Heights are only known once the land is built */
    settle()
    {
        this.items.forEach((item) =>
        {
            item.position.y = this.game.land.getHeight(item.position.x, item.position.z) + DROP_HEIGHT
        })

        this.game.view.settle()
    }

    getByName(name)
    {
        return this.items.get(name)
    }

    getDefault()
    {
        return this.items.get(this.defaultName)
    }

    getClosest(position)
    {
        let closestItem = null
        let closestDistance = Infinity

        this.items.forEach((item) =>
        {
            const distance = Math.hypot(item.position.x - position.x, item.position.z - position.z)

            if(distance < closestDistance)
            {
                closestDistance = distance
                closestItem = item
            }
        })

        return closestItem
    }
}
