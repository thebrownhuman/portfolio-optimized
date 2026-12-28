/**
 * What a visitor may send. Nothing that comes in is trusted: every function returns a clean value,
 * or null when the value is refused.
 */
import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from 'obscenity'

export const LAP_TIMINGS = 9 // Start line, 7 checkpoints, finish line
export const LAP_MIN = 9_000 // The track is 528 long: that would be its whole length at the top speed of the fastest car. A good lap with boost takes 13 seconds
export const LAP_MAX = 10 * 60_000
const MESSAGE_LENGTH = 30
const WORLD_LIMIT = 200

const matcher = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers })

// Not covered by the English list. Whole words only, so that ordinary words and names pass
const hindi = new Set([ 'bc', 'mc', 'bhenchod', 'behenchod', 'bhosdike', 'bhosadike', 'chutiya', 'chutiye', 'gaandu', 'gandu', 'harami', 'lauda', 'loda', 'lund', 'madarchod', 'randi' ])

export const isRude = (text) =>
{
    const joined = text.replace(/(?<![\p{L}\p{N}])[\p{L}\p{N}]([^\p{L}\p{N}]+[\p{L}\p{N}](?![\p{L}\p{N}]))+/gu, (letters) => letters.replace(/[^\p{L}\p{N}]/gu, '')) // l i k e  t h i s

    if(matcher.hasMatch(text) || matcher.hasMatch(joined))
        return true

    return joined.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).some((word) => hindi.has(word))
}

const hasAddress = (text) => /https?:|www\.|\S@\S|[\p{L}\p{N}-]\.[a-z]{2,}(\/|\s|$)|(\d[\s-]?){8,}/iu.test(text)

export const cleanOwner = (value) =>
    typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value) ? value.toLowerCase() : null

export const cleanMessage = (value) =>
{
    if(typeof value !== 'string')
        return null

    const text = value
        .normalize('NFC')
        .replace(/\s+/g, ' ')
        .replace(/[\p{C}\p{Zl}\p{Zp}\p{Extended_Pictographic}]/gu, '') // Hidden characters, text direction tricks, emojis
        .replace(/(\p{M}{3})\p{M}+/gu, '$1') // Letters buried under accents
        .trim()
        .slice(0, MESSAGE_LENGTH)
        .trim()

    if(!/[\p{L}\p{N}]/u.test(text) || hasAddress(text) || isRude(text))
        return null

    return text
}

export const cleanCountry = (value) =>
    typeof value === 'string' && /^[a-z]{2}(-[a-z]{2,3})?$/.test(value) ? value : ''

export const cleanPosition = ({ x, y, z }) =>
    [ x, y, z ].every((value) => Number.isFinite(value) && Math.abs(value) <= WORLD_LIMIT) ? { x, y, z } : null

export const cleanAmount = (value) =>
    Number.isInteger(value) && value > 0 ? Math.min(value, 20) : null

export const cleanTag = (value) =>
    typeof value === 'string' && /^[A-Z]{3}$/.test(value) && !isRude(value) ? value : null

// A lap is only taken when its own checkpoint times agree with it
export const cleanLap = (duration, timings) =>
{
    if(!Number.isInteger(duration) || duration < LAP_MIN || duration > LAP_MAX)
        return null

    if(!Array.isArray(timings) || timings.length !== LAP_TIMINGS || !timings.every(Number.isInteger))
        return null

    const isRising = timings.every((value, index) => value >= 0 && (index === 0 || value > timings[index - 1]))

    return isRising && Math.abs(timings.at(-1) - duration) <= 100 ? duration : null
}
