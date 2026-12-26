/**
 * Look at what visitors left, and take things away:
 *   node src/admin.js                      list everything
 *   node src/admin.js remove <whisper id>
 *   node src/admin.js remove-scores <tag>
 */
const [ command = 'list', key = '' ] = process.argv.slice(2)
const url = 'http://127.0.0.1:4031'
const lists = { remove: 'whispers', 'remove-scores': 'scores' }

if(command === 'list')
{
    const { online, cookies, sacrifices, whispers, scores } = await (await fetch(url)).json()

    console.log(`${online} online, ${cookies} cookies, ${sacrifices} sacrifices`)
    console.table(whispers.map(({ id, message, countrycode }) => ({ id, message, country: countrycode })))
    console.table(scores.map(({ tag, country, duration }) => ({ tag, country, seconds: duration / 1000 })))
}
else if(lists[command] && key)
{
    const { ok } = await fetch(`${url}/${lists[command]}/${encodeURIComponent(key)}`, { method: 'DELETE' })
    console.log(ok ? 'Removed' : 'Nothing found')
}
else
{
    console.error('Usage: admin.js [list | remove <whisper id> | remove-scores <tag>]')
    process.exitCode = 1
}
