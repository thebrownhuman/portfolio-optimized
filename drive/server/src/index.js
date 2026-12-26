import { createGameServer } from './server.js'
import { Store } from './store.js'
import { World } from './world.js'

const origins = (process.env.ORIGINS ?? 'https://drive.shivanshmishra.in,https://shivansh-drive.pages.dev').split(',')
const store = new Store(process.env.STATE_FILE ?? 'data/state.json')
const server = createGameServer({ world: new World(store.load()), store, origins, port: Number(process.env.PORT ?? 4030) })

const { port } = await server.start()
console.log(`Listening on ${port} for ${origins.join(', ')}`)

for(const signal of [ 'SIGINT', 'SIGTERM' ])
    process.once(signal, () => server.stop())
