// Loads the built simulation for Node scripts and gives its buffers plain names.
import { readFile } from 'node:fs/promises'

export const PHASE = { DRAFT: 0, CHOOSE: 1, READY: 2, WAVE: 3, WON: 4, LOST: 5 }
export const COMMAND = { PLACE: 1, KEEP: 2, MERGE: 3, CLEAR: 4, START: 5, LEVEL_UP: 6 }
/** In cells, which are half a tile. */
export const WIDTH = 80
export const CELLS = 5120
export const LEGS = 8

export async function load() {
  const wasm = await readFile(new URL('../build/sim.wasm', import.meta.url))
  const { instance } = await WebAssembly.instantiate(wasm, {})
  const sim = instance.exports
  sim.__wasm_call_ctors()

  // Makes the views after the call: growing memory detaches older ones.
  const buffer = (type, length) => {
    const pointer = sim.blood_alloc(length * type.BYTES_PER_ELEMENT, 16) >>> 0
    if (pointer === 0) throw new Error('blood_alloc failed')
    return { args: [pointer, length], read: () => new type(sim.memory.buffer, pointer, length) }
  }
  const state = buffer(Uint32Array, 32)
  const cells = buffer(Uint32Array, CELLS)
  const route = buffer(Uint32Array, 1 + LEGS + (CELLS + 2) * LEGS)
  const events = buffer(Float32Array, 4096 * 8)
  const creatures = buffer(Float32Array, 1024 * 10)

  return {
    bytes: wasm.length,
    raw: sim,
    start(seed) {
      const handle = sim.sim_new(seed)
      return {
        command: (kind, cell = 0) => sim.sim_command(handle, kind, cell) >>> 0,
        tick: (count = 1) => sim.sim_tick(handle, count),
        free: () => sim.sim_free(handle),
        state() {
          sim.sim_state(handle, ...state.args)
          const s = state.read()
          return {
            phase: s[0], wave: s[1], waves: s[2], lives: s[3], gold: s[5], level: s[6], levelCost: s[7],
            kills: s[8], alive: s[9], length: s[10], tick: s[11], placed: s[12],
            hand: [...s.slice(13, 18)].map((gem) => ({ family: gem & 255, cut: gem >> 8 })),
          }
        },
        cells() {
          sim.sim_cells(handle, ...cells.args)
          return cells.read()
        },
        route(kind = 0, cell = 0) {
          const code = sim.sim_route(handle, kind, cell, ...route.args) >>> 0
          const out = route.read()
          const count = out.slice(1, 1 + LEGS).reduce((sum, n) => sum + n, 0)
          return { code, length: out[0], points: code === 0 ? [...out.slice(1 + LEGS, 1 + LEGS + count)] : [] }
        },
        creatures() {
          const count = sim.sim_creatures(handle, ...creatures.args) >>> 0
          return creatures.read().slice(0, count * 10)
        },
        events() {
          const count = sim.sim_events(handle, ...events.args) >>> 0
          return events.read().slice(0, count * 8)
        },
      }
    },
  }
}
