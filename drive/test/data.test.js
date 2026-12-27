import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { LAP_TIMINGS } from '../server/src/rules.js'
import achievements from '../sources/data/achievements.js'
import career from '../sources/data/career.js'
import icons from '../sources/data/icons.js'
import lab from '../sources/data/lab.js'
import projects from '../sources/data/projects.js'
import social from '../sources/data/social.js'
import { BOARDS, CRATES, TRACK } from '../sources/Game/Land/content.js'
import { EXPLOSIVES } from '../sources/Game/Land/stunts.js'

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

    it('have a board or a crate each', () =>
    {
        expect(BOARDS.projects.spots).toHaveLength(projects.length)
        expect(CRATES.heap).toHaveLength(lab.length)
    })
})

describe('links', () =>
{
    it('have a board each', () =>
    {
        expect(BOARDS.links.spots).toHaveLength(social.length)
    })

    it('are safe to open', () =>
    {
        for(const { url } of social)
            expect(url).toMatch(/^(https:\/\/|mailto:)/)
    })

    it('have an icon', () =>
    {
        for(const { icon } of social)
            expect(icon === 'site' || icon in icons, icon).toBe(true)
    })
})

describe('career', () =>
{
    it('has a board for each stop', () =>
    {
        expect(BOARDS.career.spots).toHaveLength(career.length)
    })

    it('says when, where, as what and what for', () =>
    {
        for(const stop of career)
            for(const key of [ 'when', 'company', 'role', 'text' ])
                expect(stop[key], `${stop.company} ${key}`).toMatch(/\S/)
    })
})

describe('race', () =>
{
    it('has as many gates as the server wants timings for', () =>
    {
        expect(TRACK.gates + 1).toBe(LAP_TIMINGS)
    })
})

describe('achievements', () =>
{
    const total = (name) => achievements.find(([ key ]) => key === name)[3]

    it('ask for as much as there is', () =>
    {
        expect(total('projects')).toBe(projects.length)
        expect(total('lab')).toBe(lab.length)
        expect(EXPLOSIVES.length).toBeGreaterThan(0)
        for(const [ key, , , count ] of achievements)
            expect(count, key).toBeGreaterThan(0)
    })
})
