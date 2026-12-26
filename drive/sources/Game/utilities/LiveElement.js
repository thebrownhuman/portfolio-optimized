/**
 * Part of the page that is updated every frame, but only touched when there is something new to show
 */
export class LiveElement
{
    constructor(element)
    {
        this.element = element
        this.shown = new Map()
    }

    find(selector)
    {
        return this.element.querySelector(selector)
    }

    set(element, text)
    {
        if(this.shown.get(element) === text)
            return

        this.shown.set(element, text)
        element.textContent = text
    }

    toggle(name, value)
    {
        if(this.shown.get(name) === value)
            return

        this.shown.set(name, value)
        this.element.classList.toggle(name, value)
    }

    /** Bars, from 0 to 1 */
    fill(element, share)
    {
        const rounded = Math.round(share * 100) / 100
        if(this.shown.get(element) === rounded)
            return

        this.shown.set(element, rounded)
        element.style.transform = `scaleX(${rounded})`
    }
}
