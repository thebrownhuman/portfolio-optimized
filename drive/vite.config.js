import { fileURLToPath } from 'node:url'
import wasm from 'vite-plugin-wasm'
import { nodePolyfills } from 'vite-plugin-node-polyfills'
import { defineConfig } from 'vitest/config'

const here = (path) => fileURLToPath(new URL(path, import.meta.url))

// Settings of the game itself. None of them is secret: they end up in the page
const settings = {
    VITE_COMPRESSED: '1', // Compressed models and textures
    VITE_MUSIC: '1',
    VITE_WHISPERS_COUNT: '30',
    VITE_LOG: '1',
    VITE_SERVER_URL: 'wss://drive.shivanshmishra.in/live', // Whispers, cookies, altar and leaderboard. See ./server
}

const config = {
    root: here('./sources'),
    publicDir: here('./static'),
    base: './',
    build:
    {
        outDir: here('./dist'),
        emptyOutDir: true,
        target: 'esnext',
        chunkSizeWarningLimit: 2000,
    },
    plugins: process.env.VITEST ? [] : [ wasm(), nodePolyfills() ], // Tests run in node, which needs neither
    test:
    {
        root: here('.'),
        include: [ 'test/**/*.test.js' ],
        testTimeout: 30_000, // Some of them build the whole island twice
        // The physics engine expects a bundler, node has to load its wasm by hand
        alias: [
            { find: /^@dimforge\/rapier3d$/, replacement: here('./node_modules/@dimforge/rapier3d/rapier.js') },
            { find: /^\.\/rapier_wasm3d$/, replacement: here('./test/helpers/rapierWasm.js') },
        ],
        server: { deps: { inline: [ /rapier3d/ ] } },
    },
}

export default defineConfig(({ command }) =>
{
    if(command === 'serve')
    {
        settings.VITE_GAME_PUBLIC = '1' // window.game, to look around while developing
        settings.VITE_SERVER_URL = 'ws://localhost:4030/live' // `npm run dev` in ./server
    }

    for(const [ name, value ] of Object.entries(settings))
        process.env[name] ??= value

    return config
})
