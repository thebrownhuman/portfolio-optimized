import career from '../../data/career.js'
import lab from '../../data/lab.js'
import projects from '../../data/projects.js'
import social from '../../data/social.js'
import { BOARDS } from '../Land/content.js'
import { PADS } from '../Land/layout.js'

const join = (value) => [ value ].flat().join(' ')
const contact = (name) => social.find(link => link.name === name)?.handle

/** Places of the résumé that the endless drive leads to, and what it says there */
export const STOPS = [
    ...career.map(({ when, company, role, text }, i) => ({
        ...pick(BOARDS.career.spots[i]),
        title: `${company}, ${role}`,
        text: `${when}. ${text}`,
    })),
    ...projects.map(({ title, attributes }, i) => ({
        ...pick(BOARDS.projects.spots[i]),
        title,
        text: `${join(attributes.role)}, built with ${join(attributes.with)}`,
    })),
    {
        ...pick(PADS.lab),
        title: 'Skills',
        text: lab.map(({ title }) => title).join(', '),
    },
    {
        ...pick(BOARDS.links.spots[2]),
        title: 'Contact',
        text: `${contact('Mail')}, or ${contact('LinkedIn')} on LinkedIn`,
    },
]

function pick({ x, z })
{
    return { x, z }
}

/** Endless order: every place once, then all of them again, never twice in a row */
export class StopDeck
{
    constructor(stops = STOPS, random = Math.random)
    {
        this.stops = stops
        this.random = random
        this.reset()
    }

    reset()
    {
        this.left = [ ...this.stops ]
        this.last = null
    }

    /** One of the few with the shortest way. What `isHere` already comes only when nothing else is left */
    draw(getCost, isHere = () => false, few = 3)
    {
        if(!this.left.length)
            this.left = this.stops.filter(stop => stop !== this.last)

        const near = this.left
            .map(stop => ({ stop, cost: getCost(stop) }))
            .filter(({ cost }) => Number.isFinite(cost))
            .sort((a, b) => a.cost - b.cost)
        const away = near.filter(({ stop }) => !isHere(stop))
        const some = (away.length ? away : near).slice(0, few)

        this.last = some[Math.floor(this.random() * some.length)]?.stop ?? this.left[0]
        this.left = this.left.filter(stop => stop !== this.last)
        return this.last
    }
}
