import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { stones, yearAt } from '../sources/data/career.js'
import lab from '../sources/data/lab.js'
import projects from '../sources/data/projects.js'
import social from '../sources/data/social.js'

const isStatic = (path) => existsSync(fileURLToPath(new URL(`../static/${path}`, import.meta.url)))

describe('projects and skills', () =>
{
    it('link to pages of my site', () =>
    {
        for(const { url } of [ ...projects, ...lab ])
            expect(url).toMatch(/^https:\/\/shivanshmishra\.com\/(about|projects\/[a-z-]+)$/)
    })

    it('have the pictures they show', () =>
    {
        for(const { images } of projects)
        {
            expect(images.length).toBeGreaterThan(0)
            for(const image of images)
                expect(isStatic(`projects/images/${image}`), image).toBe(true)
        }

        for(const { image, imageMini } of lab)
        {
            expect(isStatic(`lab/images/${image}`), image).toBe(true)
            expect(isStatic(`lab/images/${imageMini}`), imageMini).toBe(true)
        }
    })
})

describe('social links', () =>
{
    it('stand on pedestals of their own', () =>
    {
        const slots = social.map((link) => link.slot)
        expect(new Set(slots).size).toBe(slots.length)
        expect(Math.min(...slots)).toBeGreaterThanOrEqual(0)
        expect(Math.max(...slots)).toBeLessThan(8)
    })

    it('are safe to open', () =>
    {
        for(const { url } of social)
            expect(url).toMatch(/^(https:\/\/|mailto:)/)
    })
})

describe('career', () =>
{
    it('has a line for each of the six stones', () =>
    {
        expect(Object.keys(stones)).toHaveLength(6)
    })

    it('shows no year before the first dated job', () =>
    {
        expect(yearAt(0, 2026)).toBeNull()
        expect(yearAt(4.9, 2026)).toBeNull()
    })

    it('starts in 2022 and ends in the current year', () =>
    {
        expect(yearAt(5, 2026)).toBe(2022)
        expect(yearAt(11, 2026)).toBe(2022)
        expect(yearAt(99, 2026)).toBe(2026)
    })

    it('never goes back', () =>
    {
        let last = 0
        for(let offset = 5; offset < 20; offset += 0.25)
        {
            const year = yearAt(offset, 2030)
            expect(year).toBeGreaterThanOrEqual(last)
            last = year
        }
    })
})
