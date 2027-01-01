// Loads the built simulation for Node scripts and gives its buffers plain names.
import { readFile } from 'node:fs/promises'

export const PHASE = { DRAFT: 0, CHOOSE: 1, READY: 2, WAVE: 3, OVER: 4, LOST: 5 }
export const COMMAND = {
  PLACE: 1, KEEP: 2, COMBINE: 3, CLEAR: 4, START: 5, RAISE_CHANCES: 6, DOWNGRADE: 7, SPECIAL: 8, UPGRADE: 9, PRIORITY: 10, FOCUS: 11, SLATE: 12, MOVE: 13,
  RAISE_LUCK: 14, WISH: 15, AUTO_RAISE: 16,
}
/** Bits of the options that a run starts with. */
export const OPTION = { SLATES: 1 }
/** Kinds from here on are slates. */
export const FIRST_SLATE = 80
export const DIFFICULTY = ['Easy', 'Normal', 'Hard', 'Extreme', 'Insane', 'Absurd']
/** In cells, which are half a tile. */
export const WIDTH = 80
export const CELLS = 5120
export const LEGS = 8
export const NONE = 0xffffffff
/** Numbers of `sim_stats`; those of the waves begin at 21, three for each. */
export const STATS = 177

/** What the player calls a round: the 31st is the boss between waves 30 and 31. */
export const roundName = (round) => (round <= 30 ? `${round}` : round === 31 ? 'boss' : round === 52 ? 'finale' : `${round - 1}`)
export const ROUNDS = 52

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
  const state = buffer(Uint32Array, 40)
  const cells = buffer(Uint32Array, CELLS)
  const terrain = buffer(Uint8Array, CELLS)
  const options = buffer(Uint32Array, 32)
  const recipes = buffer(Uint32Array, 32 * 8)
  const slates = buffer(Uint32Array, 32 * 7)
  const recipeState = buffer(Uint32Array, 32)
  const route = buffer(Uint32Array, 1 + LEGS + (CELLS + 2) * LEGS)
  const coverage = buffer(Float32Array, (CELLS + 2) * LEGS)
  const events = buffer(Float32Array, 4096 * 8)
  const towers = buffer(Float32Array, 2560 * 12)
  const creatures = buffer(Float32Array, 1024 * 10)
  const shots = buffer(Float32Array, 2048 * 5)
  const row = buffer(Float32Array, 80)
  const chosen = buffer(Uint32Array, 1280)
  const stats = buffer(Uint32Array, STATS)
  const score = buffer(Float64Array, 2)
  const dealt = buffer(Float64Array, 2560 * 6 + 2)
  const offers = buffer(Uint32Array, 64 * 14)

  /** Splits the first `count` records of a buffer into objects with these names. */
  const records = (view, count, names) => Array.from({ length: count }, (_, i) =>
    Object.fromEntries(names.map((name, j) => [name, view[i * names.length + j]])))

  return {
    bytes: wasm.length,
    raw: sim,
    recipes() {
      const count = sim.sim_recipes(...recipes.args) >>> 0
      const view = recipes.read()
      return Array.from({ length: count }, (_, i) => ({
        result: view[i * 8], from: [...view.slice(i * 8 + 1, i * 8 + 6)].filter((kind) => kind !== NONE),
        // For one that takes any gems of a quality, each of another type, how many and which quality.
        types: view[i * 8 + 6], quality: view[i * 8 + 7],
      }))
    },
    /** Each slate's gem with the flawed ones that go with it, or the two slates it is combined from. */
    slates() {
      const count = sim.sim_slates(...slates.args) >>> 0
      const real = (list) => [...list].filter((kind) => kind !== NONE)
      return Array.from({ length: count }, (_, i) => slates.read().slice(i * 7, i * 7 + 7)).map((s) => ({ result: s[0], gem: s[1], with: real(s.slice(2, 5)), parts: real(s.slice(5, 7)) }))
    },
    /** The columns, in the order listed at `sim_kind` in sim/exports.blood. */
    kind(kind) {
      sim.sim_kind(kind, ...row.args)
      return [...row.read().slice(0, 75)]
    },
    /** Lucky Chance at a level: `rolls` of `of` succeed. */
    luck(level) {
      const levels = sim.sim_luck(level, ...options.args) >>> 0
      const [rolls, of, price, wishPrice, quality] = options.read()
      return { levels, rolls, of, price, wishPrice, quality }
    },
    start(seed, { mode = 0, difficulty = 1, extras = 0 } = {}) {
      const handle = sim.sim_new(seed, mode, difficulty, extras)
      return {
        command: (kind, cell = 0, arg = 0) => sim.sim_command(handle, kind, cell, arg) >>> 0,
        /** Commands of the dev mode, listed as `Dev` in web/src/save.ts. */
        dev: (kind, cell = 0, arg = 0) => sim.sim_dev(handle, kind, cell, arg) >>> 0,
        /** What `resume` needs besides a save, for the run to go on exactly as it would have. */
        carry() {
          const count = sim.sim_carry(handle, ...dealt.args) >>> 0
          return [...dealt.read().slice(0, count)]
        },
        /** Makes this the run that these numbers are from, a dev run or not. */
        resume(numbers, dev) {
          dealt.read().set(numbers)
          return sim.sim_resume(handle, dealt.args[0], numbers.length, Number(dev)) >>> 0
        },
        tick: (count = 1) => sim.sim_tick(handle, count),
        free: () => sim.sim_free(handle),
        stress: (towers, creatures, shots) => sim.sim_stress(handle, towers, creatures, shots),
        state() {
          sim.sim_state(handle, ...state.args)
          const s = state.read()
          return {
            phase: s[0], wave: s[1], waves: s[2], lives: s[3], gold: s[5], level: s[6], levelPrice: s[7],
            kills: s[8], alive: s[9], length: s[10], tick: s[11], placed: s[12], hand: [...s.slice(13, 18)],
            mode: s[18], difficulty: s[19], score: s[20], dev: s[21] === 1, endless: s[22] === 1, drafted: [...s.slice(23, 28)], extras: s[28],
            /** The number of the wave that is on or was last: there is a boss between two of them. */
            number: s[29],
            /** Level of Lucky Chance and the price of the next, the type wished for in this draft or `NONE`, whether it came true, and the answer to a wish now. */
            luck: s[31], luckPrice: s[32], wish: s[33], lucky: s[34] === 1, wishAnswer: s[35],
            /** Whether the end of a wave buys better chances and luck by itself. */
            autoRaise: s[36] === 1,
          }
        },
        /** What was counted in this run, in the places that sim/stats.blood lists. */
        stats() {
          sim.sim_stats(handle, ...stats.args)
          return [...stats.read()]
        },
        /** The damage behind the score, and the score. */
        scored() {
          sim.sim_score(handle, ...score.args)
          const [damage, points] = score.read()
          return { damage, points }
        },
        /** What each tower dealt in the run and to the finale. */
        dealt() {
          const count = sim.sim_dealt(handle, ...dealt.args) >>> 0
          return records(dealt.read(), count, ['cell', 'kind', 'level', 'damage', 'finale'])
        },
        /** 0 where anything can be built. */
        terrain() {
          sim.sim_terrain(handle, ...terrain.args)
          return terrain.read()
        },
        cells() {
          sim.sim_cells(handle, ...cells.args)
          return cells.read()
        },
        options(cell) {
          sim.sim_options(handle, cell, ...options.args)
          const o = options.read()
          return { keep: o[0] === 1, combine: o[1], downgrade: o[2], upgrade: o[3], price: o[4], recipes: [...o.slice(6, 6 + o[5])] }
        },
        /** Whether a slate of a kind may lie somewhere, as an answer code. */
        lay: (kind, cell, without = NONE) => sim.sim_lay(handle, kind, cell, without) >>> 0,
        /** Combines, or makes special or slate `arg` out of exactly these gems. */
        make: (kind, cells, arg = 0) => {
          chosen.read().set(cells)
          return sim.sim_make(handle, kind, chosen.args[0], cells.length, arg) >>> 0
        },
        /** What these gems can become, and which gems go for it. */
        offers(cells) {
          chosen.read().set(cells)
          const count = sim.sim_offers(handle, chosen.args[0], cells.length, ...offers.args) >>> 0
          const real = (list) => [...list].filter((cell) => cell !== NONE)
          return Array.from({ length: count }, (_, i) => offers.read().slice(i * 14, i * 14 + 14))
            .map((o) => ({ command: o[0], arg: o[1], result: o[2], used: real(o.slice(3, 8)), rest: real(o.slice(8, 13)), place: o[13] }))
        },
        recipeState() {
          const count = sim.sim_recipe_state(handle, ...recipeState.args) >>> 0
          return [...recipeState.read().slice(0, count)]
        },
        route(kind = 0, cell = 0) {
          const code = sim.sim_route(handle, kind, cell, ...route.args) >>> 0
          const out = route.read()
          const count = out.slice(1, 1 + LEGS).reduce((sum, n) => sum + n, 0)
          return { code, length: out[0], points: code === 0 ? [...out.slice(1 + LEGS, 1 + LEGS + count)] : [] }
        },
        coverage() {
          const count = sim.sim_coverage(handle, ...coverage.args) >>> 0
          return coverage.read().slice(0, count)
        },
        wave(wave) {
          sim.sim_wave(handle, wave, ...row.args)
          const [look, count, health, speed, number, colour, flies, boss, gap, toll, taken] = row.read()
          return { look, count, health, speed, number, colour, flies: flies === 1, boss: boss === 1, gap, toll, taken }
        },
        towers() {
          const count = sim.sim_towers(handle, ...towers.args) >>> 0
          return records(towers.read(), count, ['cell', 'kind', 'cooldown', 'targetX', 'targetY', 'damage', 'kills', 'level', 'priority', 'focus', 'moves', 'ready'])
        },
        creatures() {
          const count = sim.sim_creatures(handle, ...creatures.args) >>> 0
          return records(creatures.read(), count, ['id', 'look', 'lastX', 'lastY', 'x', 'y', 'health', 'effects', 'colour', 'left'])
        },
        shots() {
          const count = sim.sim_shots(handle, ...shots.args) >>> 0
          return records(shots.read(), count, ['kind', 'lastX', 'lastY', 'x', 'y'])
        },
        /** Eight numbers per event, listed at the top of sim/game.blood. */
        events() {
          const count = sim.sim_events(handle, ...events.args) >>> 0
          return events.read().slice(0, count * 8)
        },
      }
    },
  }
}
