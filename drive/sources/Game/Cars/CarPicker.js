import { Events } from '../Events.js'

const STATS = { speed: 'Speed', power: 'Power', grip: 'Grip', drift: 'Drift' }

/**
 * What is written about the cars while the player looks at them in the garage
 */
export class CarPicker
{
    constructor(cars)
    {
        this.cars = cars
        this.events = new Events()
        this.element = document.querySelector('.js-garage')

        const find = (name) => this.element.querySelector(`.js-garage-${name}`)
        this.kind = find('kind')
        this.name = find('name')
        this.text = find('text')
        this.choose = find('choose')

        this.setStats(find('stats'))
        this.setDots(find('dots'))

        find('previous').addEventListener('click', () => this.events.trigger('browse', [ this.index - 1 ]))
        find('next').addEventListener('click', () => this.events.trigger('browse', [ this.index + 1 ]))
        find('close').addEventListener('click', () => this.events.trigger('close'))
        this.choose.addEventListener('click', () => this.events.trigger('choose'))

        // The keys are for the game, not for the button that was clicked last
        this.element.addEventListener('keydown', (event) => event.preventDefault())
    }

    setStats(list)
    {
        this.stats = Object.entries(STATS).map(([ name, label ]) =>
        {
            const item = document.createElement('li')
            item.innerHTML = /* html */`<span class="label">${label}</span><span class="bar"><span class="fill"></span></span>`
            list.append(item)
            return { name, fill: item.querySelector('.fill') }
        })
    }

    setDots(list)
    {
        this.dots = this.cars.map((car, i) =>
        {
            const dot = document.createElement('button')
            dot.classList.add('dot')
            dot.setAttribute('aria-label', car.name)
            dot.addEventListener('click', () => this.events.trigger('browse', [ i ]))
            list.append(dot)
            return dot
        })
    }

    setCar(index, isCurrent)
    {
        const { name, kind, text, stats } = this.cars[index]

        this.index = index
        this.kind.textContent = kind
        this.name.textContent = name
        this.text.textContent = text
        this.choose.textContent = isCurrent ? 'Keep driving it' : 'Drive it'

        for(const stat of this.stats)
            stat.fill.style.transform = `scaleX(${stats[stat.name]})`

        this.dots.forEach((dot, i) => dot.classList.toggle('is-active', i === index))
    }

    show()
    {
        this.element.classList.add('is-visible')
        this.element.removeAttribute('inert')
    }

    hide()
    {
        this.element.classList.remove('is-visible')
        this.element.setAttribute('inert', '')
    }
}
