// Loads the built simulation, runs one export and reads its result out of linear memory.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const wasm = await readFile(new URL('../build/sim.wasm', import.meta.url))
const { instance } = await WebAssembly.instantiate(wasm, {})
const sim = instance.exports
sim.__wasm_call_ctors()

function alloc(bytes) {
  const pointer = sim.blood_alloc(bytes, 16) >>> 0
  assert.notEqual(pointer, 0, 'blood_alloc failed')
  return pointer
}

const WALL = 0xffff
const width = 3
const blocked = [
  0, 1, 0,
  0, 1, 0,
  0, 0, 0,
]
const cells = blocked.length
const blockedPointer = alloc(cells)
const distancePointer = alloc(cells * 2)
new Uint8Array(sim.memory.buffer, blockedPointer, cells).set(blocked)

const reached = sim.sim_fill_distances(width, blockedPointer, cells, 2, distancePointer, cells) >>> 0

// Make the view after the call: growing memory detaches older ones.
const distances = [...new Uint16Array(sim.memory.buffer, distancePointer, cells)]
assert.equal(reached, 7)
assert.deepEqual(distances, [
  6, WALL, 0,
  5, WALL, 1,
  4, 3, 2,
])

sim.blood_free(blockedPointer, cells)
sim.blood_free(distancePointer, cells * 2)
console.log(`smoke ok: ${wasm.length} byte wasm, ${reached} cells reached, distances ${distances.join(' ')}`)
