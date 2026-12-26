import { readFileSync } from 'node:fs'
import * as bindings from '../../node_modules/@dimforge/rapier3d/rapier_wasm3d_bg.js'

const file = new URL('../../node_modules/@dimforge/rapier3d/rapier_wasm3d_bg.wasm', import.meta.url)
const { instance } = await WebAssembly.instantiate(readFileSync(file), { './rapier_wasm3d_bg.js': bindings })
bindings.__wbg_set_wasm(instance.exports)

export * from '../../node_modules/@dimforge/rapier3d/rapier_wasm3d_bg.js'
