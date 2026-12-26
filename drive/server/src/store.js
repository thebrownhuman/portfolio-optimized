/**
 * Keeps the world in one JSON file. A crash in the middle of a save leaves the old file whole.
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

export class Store
{
    constructor(path)
    {
        this.path = path
        this.last = null
        mkdirSync(dirname(path), { recursive: true })
    }

    load()
    {
        let text

        try
        {
            text = readFileSync(this.path, 'utf8')
        }
        catch(error)
        {
            if(error.code === 'ENOENT')
                return {}

            throw error
        }

        try
        {
            return JSON.parse(text)
        }
        catch
        {
            // Keep it for a look, but do not refuse to start
            const broken = `${this.path}.broken-${Date.now()}`
            renameSync(this.path, broken)
            console.error(`Saved state could not be read. Moved to ${broken}, starting empty`)
            return {}
        }
    }

    save(state)
    {
        const text = JSON.stringify(state)

        if(text === this.last)
            return

        writeFileSync(`${this.path}.tmp`, text)
        renameSync(`${this.path}.tmp`, this.path)
        this.last = text
    }
}
