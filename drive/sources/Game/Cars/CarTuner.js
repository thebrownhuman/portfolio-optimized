import { Events } from '../Events.js'
import { FACTORY, SETTINGS, STEPS, cleanTuning, isFactory } from './tuning.js'

/**
 * The sliders of the garage, for the mouse and for the keys
 */
export class CarTuner
{
    constructor()
    {
        this.events = new Events()
        this.element = document.querySelector('.js-garage')
        this.toggle = this.element.querySelector('.js-garage-tune')
        this.reset = this.element.querySelector('.js-garage-reset')
        this.isOpen = false
        this.index = 0

        this.setRows(this.element.querySelector('.js-garage-tuning'))
        this.setTuning(FACTORY)
        this.select(0)

        this.toggle.addEventListener('click', () => this.events.trigger('toggle'))
        this.reset.addEventListener('click', () => this.restore())
    }

    setRows(list)
    {
        this.rows = Object.entries(SETTINGS).map(([ name, { label, ends } ], i) =>
        {
            const item = document.createElement('li')
            item.innerHTML = /* html */`<span class="label">${label}</span><input type="range" min="${- STEPS}" max="${STEPS}" step="1" aria-label="${label}"><span class="value"></span>`
            list.append(item)

            const input = item.querySelector('input')
            input.addEventListener('pointerdown', () => this.select(i))
            input.addEventListener('focus', () => this.select(i))
            input.addEventListener('input', () => this.change(name, Number(input.value)))

            return { name, ends, item, input, value: item.querySelector('.value') }
        })
    }

    /**
     * Shows the settings of a car
     */
    setTuning(tuning)
    {
        this.tuning = tuning
        this.reset.disabled = isFactory(tuning)

        for(const { name, ends, input, value } of this.rows)
        {
            const steps = tuning[name]
            const text = steps === 0 ? 'Factory' : `${ends[steps < 0 ? 0 : 1]} ${Math.abs(steps)}`
            input.value = steps
            input.style.setProperty('--at', (steps + STEPS) / STEPS / 2)
            input.setAttribute('aria-valuetext', text)
            value.textContent = text
        }
    }

    select(index)
    {
        this.index = (index + this.rows.length) % this.rows.length
        this.rows.forEach(({ item }, i) => item.classList.toggle('is-active', i === this.index))

        // A frame around another one would tell the wrong thing
        if(this.rows.some(({ input }) => input === document.activeElement))
            this.rows[this.index].input.focus()
    }

    /**
     * The chosen slider, one to the left or to the right
     */
    step(direction)
    {
        const { name } = this.rows[this.index]
        this.change(name, this.tuning[name] + direction)
    }

    change(name, value)
    {
        const tuning = cleanTuning({ ...this.tuning, [name]: value })
        if(tuning[name] === this.tuning[name])
            return

        this.setTuning(tuning)
        this.events.trigger('change', [ tuning, name ])
    }

    restore()
    {
        if(isFactory(this.tuning))
            return

        this.setTuning(FACTORY)
        this.events.trigger('change', [ FACTORY, 'height' ])
    }

    open(isOpen)
    {
        this.isOpen = isOpen
        this.element.classList.toggle('is-tuning', isOpen)
        this.toggle.textContent = isOpen ? 'Done' : 'Tune'
    }
}
