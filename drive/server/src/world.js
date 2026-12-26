/**
 * What all visitors share: whispers, cookies, the altar and the leaderboard of the day.
 * No network and no clock in here: each call gets the time and returns the messages to send to everyone.
 */
import { randomUUID } from 'node:crypto'
import { Limits } from './limits.js'
import * as rules from './rules.js'

const DAY = 86_400_000
export const WHISPERS_MAX = 30
export const SCORES_MAX = 10
export const SACRIFICES_GOAL = 20
export const CATACLYSM_DURATION = 5 * 60_000

const isCount = (value) => Number.isSafeInteger(value) && value >= 0

export class World
{
    constructor(saved = {})
    {
        this.whispers = Array.isArray(saved.whispers) ? saved.whispers.slice(-WHISPERS_MAX) : [] // Oldest first
        this.cookies = isCount(saved.cookies) ? saved.cookies : 0
        this.sacrifices = isCount(saved.sacrifices) ? saved.sacrifices : 0
        this.offerings = isCount(saved.offerings) ? saved.offerings : 0 // Since the last cataclysm
        this.cataclysmEnd = isCount(saved.cataclysmEnd) ? saved.cataclysmEnd : 0 // 0 when there is none
        this.day = isCount(saved.day) ? saved.day : 0
        this.scores = Array.isArray(saved.scores) ? saved.scores : [] // Fastest first
        this.cookiesSent = this.cookies

        this.limits = {
            whispersInsert: new Limits(3, 0.5),
            cookiesInsert: new Limits(10, 60),
            cataclysmInsert: new Limits(3, 15),
            circuitInsert: new Limits(3, 4)
        }
    }

    save()
    {
        const { whispers, cookies, sacrifices, offerings, cataclysmEnd, day, scores } = this
        return { whispers, cookies, sacrifices, offerings, cataclysmEnd, day, scores }
    }

    getInit()
    {
        return {
            type: 'init',
            whispers: this.whispers.map(this.getPublicWhisper),
            cookiesCount: this.cookies,
            ...this.getCataclysm(),
            circuitResetTime: 0, // The game counts days from here: a new one starts at midnight UTC
            circuitLeaderboard: this.getLeaderboard()
        }
    }

    // Owners stay in here: whoever knows one can replace that visitor's whisper
    getPublicWhisper({ id, message, countrycode, x, y, z })
    {
        return { id, message, countrycode, x, y, z }
    }

    getCataclysm()
    {
        return {
            cataclysmCount: this.sacrifices,
            cataclysmProgress: this.cataclysmEnd ? 1 : this.offerings / SACRIFICES_GOAL,
            cataclysmRunning: this.cataclysmEnd > 0
        }
    }

    getLeaderboard()
    {
        return this.scores.map(({ tag, country, duration }) => [ tag, country, duration ])
    }

    receive(message, address, now)
    {
        const owner = rules.cleanOwner(message?.uuid)
        const limit = Object.hasOwn(this.limits, message?.type) ? this.limits[message.type] : null

        if(!owner || !limit || !limit.take(address, now))
            return []

        return this[message.type](message, owner, now)
    }

    whispersInsert(message, owner)
    {
        const text = rules.cleanMessage(message.message)
        const position = rules.cleanPosition(message)

        if(!text || !position)
            return []

        const events = []
        const previous = this.whispers.find((whisper) => whisper.owner === owner)
        const whisper = { id: previous?.id ?? randomUUID(), owner, message: text, countrycode: rules.cleanCountry(message.countryCode), ...position }

        // One whisper per visitor: a new one takes the place of the old one
        this.whispers = this.whispers.filter((other) => other !== previous)

        // Free a place first, the game has no more than that
        if(this.whispers.length >= WHISPERS_MAX)
        {
            const removed = this.whispers.splice(0, this.whispers.length - WHISPERS_MAX + 1)
            events.push({ type: 'whispersDelete', whispers: removed.map(({ id }) => ({ id })) })
        }

        this.whispers.push(whisper)
        events.push({ type: 'whispersInsert', whispers: [ this.getPublicWhisper(whisper) ] })

        return events
    }

    cookiesInsert(message)
    {
        // Sent by update(), once for everybody's clicks
        this.cookies += rules.cleanAmount(message.amount) ?? 0
        return []
    }

    cataclysmInsert(message, owner, now)
    {
        this.sacrifices++

        if(!this.cataclysmEnd && ++this.offerings >= SACRIFICES_GOAL)
        {
            this.offerings = 0
            this.cataclysmEnd = now + CATACLYSM_DURATION
        }

        return [ { type: 'cataclysmUpdate', ...this.getCataclysm() } ]
    }

    circuitInsert(message, owner, now)
    {
        const tag = rules.cleanTag(message.tag)
        const duration = rules.cleanLap(message.duration, message.checkpointTimings)

        if(!tag || !duration)
            return []

        const events = this.startDay(now)
        const previous = this.scores.find((score) => score.owner === owner && score.tag === tag)

        // Each visitor keeps their best lap
        if(previous && previous.duration <= duration)
            return events

        const score = { owner, tag, country: rules.cleanCountry(message.countryCode), duration }
        const scores = [ ...this.scores.filter((other) => other !== previous), score ]
            .sort((a, b) => a.duration - b.duration)
            .slice(0, SCORES_MAX)

        if(!scores.includes(score))
            return events

        this.scores = scores

        return [ this.getCircuitUpdate() ]
    }

    getCircuitUpdate()
    {
        return { type: 'circuitUpdate', circuitLeaderboard: this.getLeaderboard() }
    }

    startDay(now)
    {
        const day = Math.floor(now / DAY)

        if(day === this.day)
            return []

        this.day = day

        if(!this.scores.length)
            return []

        this.scores = []
        return [ this.getCircuitUpdate() ]
    }

    // Once a second
    update(now)
    {
        const events = this.startDay(now)

        if(this.cataclysmEnd && now >= this.cataclysmEnd)
        {
            this.cataclysmEnd = 0
            events.push({ type: 'cataclysmUpdate', ...this.getCataclysm() })
        }

        if(this.cookies !== this.cookiesSent)
        {
            this.cookiesSent = this.cookies
            events.push({ type: 'cookiesUpdate', cookiesCount: this.cookies })
        }

        for(const limit of Object.values(this.limits))
            limit.clean(now)

        return events
    }

    removeWhisper(id)
    {
        const count = this.whispers.length
        this.whispers = this.whispers.filter((whisper) => whisper.id !== id)
        return this.whispers.length < count ? [ { type: 'whispersDelete', whispers: [ { id } ] } ] : []
    }

    removeScores(tag)
    {
        const count = this.scores.length
        this.scores = this.scores.filter((score) => score.tag !== tag)
        return this.scores.length < count ? [ this.getCircuitUpdate() ] : []
    }
}
