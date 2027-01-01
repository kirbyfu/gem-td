// The only caller of the wasm simulation. See docs/INTERFACE.md for every buffer's layout.
import wasmUrl from '../../build/sim.wasm?url'

/** The board in tiles. A gem covers one. Positions and lengths are in tiles too. */
export const COLUMNS = 40
export const ROWS = 32
/** The board in cells, which are half a tile. */
export const WIDTH = COLUMNS * 2
export const HEIGHT = ROWS * 2
export const CELLS = WIDTH * HEIGHT
export const LEGS = 8
export const TICK = 1 / 30
/** Seconds of the game in a real one at normal speed. All its times are those of the original, which was played this fast. */
export const PACE = 1.4

export const NONE = 0xffffffff
/** Of the basic kinds, which come first: `type * QUALITIES + quality`. */
export const QUALITIES = 6
export const BASIC = 48
/** Kinds from here on are slates, which lie in the floor. Only runs with that option have them. */
export const FIRST_SLATE = 80
export const KINDS = 92
export const HAND = 5

export const Phase = { Draft: 0, Choose: 1, Ready: 2, Wave: 3, Over: 4, Lost: 5 } as const
export const Command = {
  Now: 0, Place: 1, Keep: 2, Combine: 3, Clear: 4, Start: 5, RaiseChances: 6, Downgrade: 7, Special: 8, Upgrade: 9, Priority: 10, Focus: 11, Slate: 12, Move: 13,
  RaiseLuck: 14, Wish: 15,
  /** Switches with `arg` 1 or 0 whether the end of a wave buys better chances and luck by itself. */
  AutoRaise: 16,
} as const
/** What a run can be begun with, as bits. */
export const Option = { Slates: 1 } as const
export const What = { Empty: 0, Rock: 1, Drafted: 2, Tower: 3 } as const
export const Event = {
  Placed: 1, Kept: 2, Rocked: 3, Combined: 4, Cleared: 5, WaveStarted: 6, Spawned: 7, Fired: 8, Hit: 9, Died: 10, Leaked: 11,
  WaveEnded: 12, Scored: 13, Lost: 14, ChancesRaised: 15, Beam: 16, SpecialMade: 17, Upgraded: 18, Downgraded: 19, Crit: 20,
  Stunned: 21, GoldFound: 22, LevelUp: 23, FinaleStarted: 24, Nova: 25,
  Cast: 26, Blast: 27, Moved: 28, SlateMade: 29, SlateTaken: 30, Lifted: 31, Toll: 32, LuckRaised: 33, Wished: 34, Lucky: 35, Improved: 36,
} as const
/** Bits of a creature's effects. */
export const Effect = { Slow: 1, Poison: 2, Burn: 4, Stun: 8, Weakened: 16, Marked: 32, Lifted: 64 } as const
/** Numbers per record in the buffers. */
export const TOWER = 12
export const CREATURE = 10
export const SHOT = 5
export const EVENT = 8

export interface State {
  phase: number; wave: number; waves: number; lives: number; fullLives: number; gold: number
  level: number; levelPrice: number; kills: number; alive: number; length: number; tick: number; placed: number; hand: number[]
  mode: number; difficulty: number; score: number
  /** The number of the wave that is on or was last, and the highest there is. `wave` counts rounds, and a boss has one too. */
  number: number; numbers: number
  /** Bits of `Option`. */
  options: number
  /** Whether a dev command has ever changed this run, and whether leaks cost no lives. */
  dev: boolean; endless: boolean
  /** Anchors of this round's gems in the order they were placed, `NONE` for those that aren't. */
  drafted: number[]
  /** Level of Lucky Chance, 0 without it, and the price of the next, 0 at the top. */
  luck: number; luckPrice: number
  /** The type wished for in this draft, or `NONE`; whether a gem has become it; and the answer code to a wish now. */
  wish: number; lucky: boolean; wishAnswer: number
  /** Whether the end of a wave buys better chances and luck by itself. */
  autoRaise: boolean
}
/** What was counted in a run, in the places that sim/stats.blood lists. */
export interface Stats {
  /** The wave that counting began with, and the gold there was then. */
  since: number; start: number
  killGold: number; waveGold: number; foundGold: number; onChances: number; onUpgrades: number
  placed: number; combined: number; specials: number; slates: number; upgrades: number
  /** Ticks of waves. */
  ticks: number
  /** In tenths, and the wave it was in. */
  route: number; routeWave: number
  hit: Top; crit: Top
  /** For each wave from the first: gold earned, lives lost, creatures that got through. */
  waves: { gold: number; lives: number; through: number }[]
}
/** `damage` is 0 when there was none. */
export interface Top { damage: number; kind: number; wave: number }
/** What a tower dealt, with the ones it used up: in the whole run, and to the finale. */
export interface Dealt { anchor: number; kind: number; level: number; damage: number; finale: number }
export interface Route { code: number; length: number; legs: number[]; points: Uint32Array }
/** What can be done with a gem now. Kinds are `NONE` when it can't. */
export interface Options { keep: boolean; combine: number; downgrade: number; upgrade: number; price: number; recipes: number[] }
/** Something that can be made now. `used` are the gems that go into it, the one that becomes the result first; `rest` only turns to rock.
    The result stands at `place`, which only for a slate can be another than that of the first. */
export interface Offer { command: number; arg: number; result: number; used: number[]; rest: number[]; place: number }
/** A recipe that all of some gems belong to; those of slates count on from the others. `gems` has a gem for each ingredient, or `NONE`; `chosen` a bit for each that is one of them. */
export interface Fit { number: number; chosen: number; gems: number[] }
/** What a gem does with its buffs, as listed at `sim_buffs` in sim/exports.blood. Shares are what is added; `...From` is an anchor or -1. */
export interface Buffs {
  attacks: number; plainAttacks: number; low: number; high: number; burn: number; poison: number; nova: number; power: number
  haste: number; hasteFrom: number; might: number; mightFrom: number; level: number; levelShare: number
  /** What slates add to that. */
  slateHaste: number; slateHasteFrom: number; slateMight: number; slateMightFrom: number
  /** Damage added for kills. */
  grown: number
  /** Of one dose. */
  venom: number
  /** Speed that counts besides `haste`. */
  rush: number; rushFrom: number
  /** The Stone of God's damage, which counts besides `might`. */
  blessing: number; blessingFrom: number
}
/** A tower that an aura reaches. `covered` when others already give it as much. */
export interface Reached { anchor: number; covered: boolean }
/** Either the kinds of `from`, or `types` gems of a quality, each of another type. */
export interface Recipe { result: number; from: number[]; types: number; quality: number }
/** A slate is made of `gem` and one of `beside` from the same draft, or of the two slates in `parts`. */
export interface SlateRecipe { result: number; gem: number; beside: number[]; parts: number[] }
export const Shape = { Around: 0, Line: 1, Cone: 2, One: 3 } as const
export interface Spell { shape: number; damage: number; reach: number; width: number; most: number; air: boolean; slow: number; slowTime: number; weaken: number; weakenTime: number }
/** One round. `number` is the wave's own; `boss` is set for the boss and the finale, which have none. `toll` is lives lost at each waystone, `taken` what the difficulty multiplies damage by. */
export interface Wave { look: number; count: number; health: number; speed: number; number: number; colour: number; flies: boolean; boss: boolean; gap: number; toll: number; taken: number }
export interface Chances { levels: number; quality: number[]; price: number }
/** Lucky Chance at a level: `rolls` of `of` succeed. `price` is of the next level; a wish brings a gem of `quality`. */
export interface Luck { levels: number; rolls: number; of: number; price: number; wishPrice: number; quality: number }
/** The columns of a kind, as listed at `sim_kind` in sim/exports.blood. */
export interface Kind {
  low: number; high: number; cooldown: number; range: number; hits: number; damageType: number; shotSpeed: number; targets: number
  splash: number; slow: number; slowTime: number; slowRadius: number; poison: number; poisonTime: number; burn: number
  critChance: number; crit: number; stunChance: number; stunTime: number; novaChance: number; nova: number; novaRadius: number
  /** Shares added to the damage that creatures take: by a hit, and by being near. */
  weakenHit: number; weakenAura: number; weakenRadius: number; haste: number; hasteRadius: number; might: number; mightRadius: number
  goldChance: number; next: number; price: number
  /** What it does to creatures of the colour that it is weak against. */
  weak: number
  /** Share of its damage that a level adds, and how many levels there are; 0 is no end. */
  perLevel: number; levels: number; perKill: number
  /** Slates: whether it stops what it hits and can't stop again at once, and for how long at most. */
  grabs: number; stunMost: number; weakenHitAir: number; perOther: number; perOtherAir: number; taunt: number
  drag: number; burnReach: number; mightPerLevel: number; blast: number; blastRadius: number; blastOuter: number
  castChance: number; spell: number; spells: number
  /** Half the burst is left out to here. */
  splashOuter: number
  /** Whether its attacks are a glow without hits of their own. */
  burns: number
  venom: number; venomTime: number; venomMost: number; weakenTime: number
  /** Lightning that leaps on: whether it starts on the target, over how many, the radius of the last, and the damage of each. */
  chainChance: number; chainStarts: number; links: number; linkSplash: number
  link1Low: number; link1High: number; link2Low: number; link2High: number; link3Low: number; link3High: number; link4Low: number; link4High: number
  weakenAir: number; lifts: number; liftChance: number; liftRadius: number; liftTime: number
  /** How far round its target it looks for a creature without its effect; 0 doesn't. */
  passesOn: number
}
const COLUMN_NAMES = [
  'low', 'high', 'cooldown', 'range', 'hits', 'damageType', 'shotSpeed', 'targets', 'splash', 'slow', 'slowTime', 'slowRadius', 'poison',
  'poisonTime', 'burn', 'critChance', 'crit', 'stunChance', 'stunTime', 'novaChance', 'nova', 'novaRadius', 'weakenHit', 'weakenAura',
  'weakenRadius', 'haste', 'hasteRadius', 'might', 'mightRadius', 'goldChance', 'next', 'price', 'weak',
  'perLevel', 'levels', 'perKill', 'grabs', 'stunMost', 'weakenHitAir', 'perOther', 'perOtherAir', 'taunt', 'drag', 'burnReach', 'mightPerLevel',
  'blast', 'blastRadius', 'blastOuter', 'castChance', 'spell', 'spells', 'splashOuter', 'burns', 'venom', 'venomTime', 'venomMost', 'weakenTime',
  'chainChance', 'chainStarts', 'links', 'linkSplash', 'link1Low', 'link1High', 'link2Low', 'link2High', 'link3Low', 'link3High', 'link4Low', 'link4High',
  'weakenAir', 'lifts', 'liftChance', 'liftRadius', 'liftTime', 'passesOn',
] as const

/** Parts of a number from `Sim.cells`. */
export const whatOf = (cell: number): number => cell & 15
export const kindOf = (cell: number): number => (cell >> 8) & 255
export const isReady = (cell: number): boolean => (cell >> 16 & 1) === 1
/** The top left cell of the gem or rock on a cell, which names it in commands. */
export const anchorOf = (cells: Uint32Array, cell: number): number => cell - (cells[cell]! >> 4 & 1) - (cells[cell]! >> 5 & 1) * WIDTH

/** The middle of the tile anchored at a cell, in tiles. */
export const middle = (anchor: number): [x: number, y: number] => [(anchor % WIDTH) / 2, Math.floor(anchor / WIDTH) / 2]
/** The anchor of the tile with this middle. */
export const anchorAt = (x: number, y: number): number => y * 2 * WIDTH + x * 2

interface Exports {
  memory: WebAssembly.Memory
  __wasm_call_ctors(): void
  blood_alloc(bytes: number, align: number): number
  sim_new(seed: number, mode: number, difficulty: number, options: number): bigint
  sim_free(run: bigint): void
  sim_command(run: bigint, command: number, cell: number, arg: number): number
  sim_dev(run: bigint, command: number, cell: number, arg: number): number
  sim_carry(run: bigint, out: number, length: number): number
  sim_resume(run: bigint, from: number, count: number, dev: number): number
  sim_tick(run: bigint, count: number): void
  sim_state(run: bigint, out: number, length: number): void
  sim_stats(run: bigint, out: number, length: number): void
  sim_score(run: bigint, out: number, length: number): void
  sim_dealt(run: bigint, out: number, length: number): number
  sim_terrain(run: bigint, out: number, length: number): void
  sim_stops(out: number, length: number): number
  sim_cells(run: bigint, out: number, length: number): void
  sim_towers(run: bigint, out: number, length: number): number
  sim_creatures(run: bigint, out: number, length: number): number
  sim_shots(run: bigint, out: number, length: number): number
  sim_events(run: bigint, out: number, length: number): number
  sim_route(run: bigint, command: number, cell: number, out: number, length: number): number
  sim_options(run: bigint, cell: number, out: number, length: number): void
  sim_make(run: bigint, command: number, cells: number, count: number, arg: number): number
  sim_offers(run: bigint, cells: number, count: number, out: number, length: number): number
  sim_fits(run: bigint, cells: number, count: number, out: number, length: number): number
  sim_buffs(run: bigint, cell: number, out: number, length: number): number
  sim_reach(run: bigint, cell: number, kind: number, out: number, length: number): number
  sim_recipes(out: number, length: number): number
  sim_slates(out: number, length: number): number
  sim_spell(number: number, out: number, length: number): void
  sim_lay(run: bigint, kind: number, cell: number, without: number): number
  sim_recipe_state(run: bigint, out: number, length: number): number
  sim_coverage(run: bigint, out: number, length: number): number
  sim_kind(kind: number, out: number, length: number): void
  sim_chances(level: number, out: number, length: number): number
  sim_luck(level: number, out: number, length: number): number
  sim_wave(run: bigint, wave: number, out: number, length: number): void
  sim_stress(run: bigint, towers: number, creatures: number, shots: number): void
}

type Numbers = Float32ArrayConstructor | Float64ArrayConstructor | Uint32ArrayConstructor | Uint8ArrayConstructor

/** A buffer the host owns inside wasm memory. */
class Shared<T extends Float32Array | Float64Array | Uint32Array | Uint8Array> {
  readonly at: number
  readonly length: number
  private readonly wasm: Exports
  private readonly kind: Numbers
  private cached: T

  constructor(wasm: Exports, kind: Numbers, length: number) {
    this.wasm = wasm
    this.kind = kind
    this.length = length
    this.at = wasm.blood_alloc(length * kind.BYTES_PER_ELEMENT, 16) >>> 0
    if (this.at === 0) throw new Error('The simulation is out of memory')
    this.cached = this.make()
  }

  /** Call after the export that filled it: growing memory detaches older views. */
  get view(): T {
    if (this.cached.buffer !== this.wasm.memory.buffer) this.cached = this.make()
    return this.cached
  }

  private make(): T { return new this.kind(this.wasm.memory.buffer, this.at, this.length) as T }
}

/** The answer to what no run could have. */
const UNKNOWN = 255
/** Points in the longest route there could be. */
const MAX_POINTS = (CELLS + 2) * LEGS
/** The numbers of `sim_stats`, where those of the waves begin, and how many each wave has. */
const STATS = 177
const STATS_WAVES = 21
const PER_WAVE = 3

/** Turns the flat array of `sim_stats` (or a trimmed copy from a save) into structured run statistics. */
export function statsFromCounts(s: readonly number[]): Stats {
  const at = (i: number): number => s[i] ?? 0
  const top = (i: number): Top => ({ damage: at(i), kind: at(i + 1), wave: at(i + 2) })
  return {
    since: at(0), start: at(1), killGold: at(2), waveGold: at(3), foundGold: at(4), onChances: at(5), onUpgrades: at(6),
    placed: at(7), combined: at(8), specials: at(9), slates: at(10), upgrades: at(11), ticks: at(12), route: at(13), routeWave: at(14),
    hit: top(15), crit: top(18),
    waves: Array.from({ length: (STATS - STATS_WAVES) / PER_WAVE }, (_, i) => {
      const base = STATS_WAVES + i * PER_WAVE
      return { gold: at(base), lives: at(base + 1), through: at(base + 2) }
    }),
  }
}

export class Sim {
  /** Filled by `readTowers`, `readMoving` and `takeEvents`. */
  towers!: Float32Array
  creatures!: Float32Array
  shots!: Float32Array
  events!: Float32Array
  towerCount = 0
  creatureCount = 0
  shotCount = 0
  /** Counts the times `readMoving` was called, to tell new positions from old ones. */
  ticks = 0
  /** Tables that never change. */
  readonly kinds: Kind[]
  readonly recipes: Recipe[]
  readonly slates: SlateRecipe[]
  readonly spells: Spell[]
  readonly stops: number[]

  private readonly wasm: Exports
  private run: bigint
  /** The active run while a history board is rebuilt on a separate handle. */
  private parked: bigint | undefined
  private readonly u32: Shared<Uint32Array>
  /** Anchors that go in. */
  private readonly chosen: Shared<Uint32Array>
  private readonly u8: Shared<Uint8Array>
  private readonly f32: Shared<Float32Array>
  private readonly f64: Shared<Float64Array>
  private readonly routeBuffer: Shared<Uint32Array>
  private readonly coverageBuffer: Shared<Float32Array>
  private readonly towerBuffer: Shared<Float32Array>
  private readonly creatureBuffer: Shared<Float32Array>
  private readonly shotBuffer: Shared<Float32Array>
  private readonly eventBuffer: Shared<Float32Array>

  static async load(): Promise<Sim> {
    const { instance } = await WebAssembly.instantiateStreaming(fetch(wasmUrl), {})
    const wasm = instance.exports as unknown as Exports
    wasm.__wasm_call_ctors()
    return new Sim(wasm)
  }

  private constructor(wasm: Exports) {
    this.wasm = wasm
    this.run = wasm.sim_new(1, 0, 0, 0)
    this.u32 = new Shared(wasm, Uint32Array, CELLS)
    this.chosen = new Shared(wasm, Uint32Array, COLUMNS * ROWS)
    this.u8 = new Shared(wasm, Uint8Array, CELLS)
    this.f32 = new Shared(wasm, Float32Array, 80)
    this.f64 = new Shared(wasm, Float64Array, COLUMNS * ROWS * 2 * 6 + 2)
    this.routeBuffer = new Shared(wasm, Uint32Array, 1 + LEGS + MAX_POINTS)
    this.coverageBuffer = new Shared(wasm, Float32Array, MAX_POINTS)
    this.towerBuffer = new Shared(wasm, Float32Array, COLUMNS * ROWS * 2 * TOWER)
    this.creatureBuffer = new Shared(wasm, Float32Array, 1024 * CREATURE)
    this.shotBuffer = new Shared(wasm, Float32Array, 2048 * SHOT)
    this.eventBuffer = new Shared(wasm, Float32Array, 4096 * EVENT)
    this.stops = Array.from(this.u32.view.subarray(0, wasm.sim_stops(this.u32.at, this.u32.length)))
    this.kinds = Array.from({ length: KINDS }, (_, kind) => this.readKind(kind))
    this.recipes = this.readRecipes()
    this.slates = this.readSlates()
    this.spells = Array.from({ length: Math.max(...this.kinds.map((kind) => kind.spell + kind.spells)) }, (_, number) => this.readSpell(number))
  }

  /** Begins another run. */
  start(seed: number, mode: number, difficulty: number, options = 0): void {
    if (this.parked !== undefined) {
      this.wasm.sim_free(this.parked)
      this.parked = undefined
    }
    this.wasm.sim_free(this.run)
    this.run = this.wasm.sim_new(seed, mode, difficulty, options)
    this.takeEvents()
    this.readTowers()
    this.readMoving()
  }

  /** Opens a separate run handle (for viewing history) while keeping the active run untouched. */
  enterPreview(seed: number, mode: number, difficulty: number, options = 0): void {
    if (this.parked === undefined) this.parked = this.run
    else this.wasm.sim_free(this.run)
    this.run = this.wasm.sim_new(seed, mode, difficulty, options)
    this.takeEvents()
    this.readTowers()
    this.readMoving()
  }

  /** Closes the preview handle and puts back the parked active run untouched. */
  leavePreview(): void {
    if (this.parked === undefined) return
    this.wasm.sim_free(this.run)
    this.run = this.parked
    this.parked = undefined
    this.readTowers()
    this.readMoving()
  }

  /** Answers 0, or why it was refused. */
  command(command: number, cell = 0, arg = 0): number { return this.wasm.sim_command(this.run, command, cell, arg) >>> 0 }
  /** A command of the dev mode, from `Dev` in save.ts. Answers like `command`. */
  dev(command: number, cell = 0, arg = 0): number { return this.wasm.sim_dev(this.run, command, cell, arg) >>> 0 }
  /** What `resume` needs besides a save, for the run to go on exactly as it would have. Plain numbers, listed in sim/resume.blood. */
  carry(): number[] {
    const count = this.wasm.sim_carry(this.run, this.f64.at, this.f64.length)
    return Array.from(this.f64.view.subarray(0, count))
  }
  /** Makes this run, built again with dev commands, the one that `numbers` are from: a dev run or not. Answers like `command`. */
  resume(numbers: readonly number[], dev: boolean): number {
    if (numbers.length > this.f64.length) return UNKNOWN
    this.f64.view.set(numbers)
    return this.wasm.sim_resume(this.run, this.f64.at, numbers.length, Number(dev)) >>> 0
  }
  tick(count: number): void { this.wasm.sim_tick(this.run, count) }

  state(): State {
    this.wasm.sim_state(this.run, this.u32.at, this.u32.length)
    const s = this.u32.view
    return {
      phase: s[0]!, wave: s[1]!, waves: s[2]!, lives: s[3]!, fullLives: s[4]!, gold: s[5]!, level: s[6]!,
      levelPrice: s[7]!, kills: s[8]!, alive: s[9]!, length: s[10]!, tick: s[11]!, placed: s[12]!, hand: Array.from(s.subarray(13, 18)),
      mode: s[18]!, difficulty: s[19]!, score: s[20]!, dev: s[21] === 1, endless: s[22] === 1, drafted: Array.from(s.subarray(23, 28)), options: s[28]!, number: s[29]!, numbers: s[30]!,
      luck: s[31]!, luckPrice: s[32]!, wish: s[33]!, lucky: s[34] === 1, wishAnswer: s[35]!, autoRaise: s[36] === 1,
    }
  }

  /** The numbers behind `stats`, as a save keeps them. */
  counts(): number[] {
    this.wasm.sim_stats(this.run, this.u32.at, this.u32.length)
    return Array.from(this.u32.view.subarray(0, STATS))
  }

  stats(): Stats { return statsFromCounts(this.counts()) }

  /** The damage behind the score. */
  scored(): number {
    this.wasm.sim_score(this.run, this.f64.at, this.f64.length)
    return this.f64.view[0]!
  }

  dealt(): Dealt[] {
    const count = this.wasm.sim_dealt(this.run, this.f64.at, this.f64.length)
    const out = this.f64.view
    return Array.from({ length: count }, (_, i) => ({ anchor: out[i * 5]!, kind: out[i * 5 + 1]!, level: out[i * 5 + 2]!, damage: out[i * 5 + 3]!, finale: out[i * 5 + 4]! }))
  }

  terrain(): Uint8Array {
    this.wasm.sim_terrain(this.run, this.u8.at, this.u8.length)
    return this.u8.view.slice()
  }

  /** Take these apart with `whatOf`, `kindOf`, `isReady` and `anchorOf`. */
  cells(): Uint32Array {
    this.wasm.sim_cells(this.run, this.u32.at, this.u32.length)
    return this.u32.view.slice()
  }

  /** Where a point of the route is, in tiles: the middle of a cell, or past those the middle of a stop. */
  point(point: number): [x: number, y: number] {
    if (point >= CELLS) return middle(this.stops[point - CELLS]!)
    const [x, y] = middle(point)
    return [x - 0.25, y - 0.25]
  }

  /** The route now, or as it would be after a place or clear command on `cell`, or `Dev.Put` or `Dev.Erase`. */
  route(command: number = Command.Now, cell = 0): Route {
    const code = this.wasm.sim_route(this.run, command, cell, this.routeBuffer.at, this.routeBuffer.length) >>> 0
    if (code !== 0) return { code, length: 0, legs: [], points: new Uint32Array() }
    const out = this.routeBuffer.view
    const legs = Array.from(out.subarray(1, 1 + LEGS))
    const count = legs.reduce((sum, n) => sum + n, 0)
    return { code, length: out[0]!, legs, points: out.slice(1 + LEGS, 1 + LEGS + count) }
  }

  /** Expected damage per second at each point of the route now. */
  coverage(): Float32Array {
    const count = this.wasm.sim_coverage(this.run, this.coverageBuffer.at, this.coverageBuffer.length)
    return this.coverageBuffer.view.slice(0, count)
  }

  options(cell: number): Options {
    this.wasm.sim_options(this.run, cell, this.u32.at, this.u32.length)
    const o = this.u32.view
    return { keep: o[0] === 1, combine: o[1]!, downgrade: o[2]!, upgrade: o[3]!, price: o[4]!, recipes: Array.from(o.subarray(6, 6 + o[5]!)) }
  }

  /** Combines, or makes special `arg`, out of exactly these gems. The first becomes the result. Answers like `command`. */
  make(command: number, cells: readonly number[], arg = 0): number {
    this.chosen.view.set(cells)
    return this.wasm.sim_make(this.run, command, this.chosen.at, cells.length, arg) >>> 0
  }

  /** What these gems can become. One takes the others it needs from the board, several make do with each other. */
  offers(cells: readonly number[]): Offer[] {
    this.chosen.view.set(cells)
    const count = this.wasm.sim_offers(this.run, this.chosen.at, cells.length, this.u32.at, this.u32.length)
    return Array.from({ length: count }, (_, i) => {
      const o = this.u32.view.subarray(i * 14, i * 14 + 14)
      const real = (from: number, to: number): number[] => Array.from(o.subarray(from, to)).filter((cell) => cell !== NONE)
      return { command: o[0]!, arg: o[1]!, result: o[2]!, used: real(3, 8), rest: real(8, 13), place: o[13]! }
    })
  }

  /** The recipes that all of these gems belong to. */
  fits(cells: readonly number[]): Fit[] {
    this.chosen.view.set(cells)
    const count = this.wasm.sim_fits(this.run, this.chosen.at, cells.length, this.u32.at, this.u32.length)
    const out = this.u32.view
    return Array.from({ length: count }, (_, i) => {
      const number = out[i * 7]!
      const special = this.recipes[number]
      return { number, chosen: out[i * 7 + 1]!, gems: Array.from(out.subarray(i * 7 + 2, i * 7 + 2 + (special ? special.from.length + special.types : 2))) }
    })
  }

  /** What the gem at an anchor does with its buffs, for a drafted one if it were kept. */
  buffs(cell: number): Buffs {
    this.wasm.sim_buffs(this.run, cell, this.f32.at, this.f32.length)
    const [attacks, plainAttacks, low, high, burn, poison, nova, power, haste, hasteFrom, might, mightFrom, level, levelShare, slateHaste, slateHasteFrom, slateMight, slateMightFrom, grown, venom, rush, rushFrom, blessing, blessingFrom] = Array.from(this.f32.view) as [
      number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number]
    return { attacks, plainAttacks, low, high, burn, poison, nova, power, haste, hasteFrom, might, mightFrom, level, levelShare, slateHaste, slateHasteFrom, slateMight, slateMightFrom, grown, venom, rush, rushFrom, blessing, blessingFrom }
  }

  /** The other towers that the auras of a kind reach from an anchor, whether it stands there or not. */
  reach(cell: number, kind: number): Reached[] {
    const count = this.wasm.sim_reach(this.run, cell, kind, this.u32.at, this.u32.length)
    const out = this.u32.view
    return Array.from({ length: count }, (_, i) => ({ anchor: out[i * 2]!, covered: (out[i * 2 + 1]! & 4) !== 0 }))
  }

  /** Whether a slate of a kind may lie on a place, one that is there now left out: 0, or why not. */
  lay(kind: number, cell: number, without = NONE): number { return this.wasm.sim_lay(this.run, kind, cell, without) >>> 0 }

  /** Per recipe, a bit for each ingredient there is, gems of this draft too, and bit 7 when it can be made now: while drafting of towers alone,
      so all ingredients without bit 7 means after placing. For one that takes any types, from bit 8 on one for each type there is. */
  recipeState(): number[] {
    const count = this.wasm.sim_recipe_state(this.run, this.u32.at, this.u32.length)
    return Array.from(this.u32.view.subarray(0, count))
  }

  chances(level: number): Chances {
    const levels = this.wasm.sim_chances(level, this.u32.at, this.u32.length)
    const out = this.u32.view
    return { levels, quality: Array.from(out.subarray(0, 5)), price: out[5]! }
  }

  luck(level: number): Luck {
    const levels = this.wasm.sim_luck(level, this.u32.at, this.u32.length)
    const out = this.u32.view
    return { levels, rolls: out[0]!, of: out[1]!, price: out[2]!, wishPrice: out[3]!, quality: out[4]! }
  }

  wave(wave: number): Wave {
    this.wasm.sim_wave(this.run, wave, this.f32.at, this.f32.length)
    const [look, count, health, speed, number, colour, flies, boss, gap, toll, taken] = Array.from(this.f32.view) as [number, number, number, number, number, number, number, number, number, number, number]
    return { look, count, health, speed, number, colour, flies: flies === 1, boss: boss === 1, gap, toll, taken }
  }

  readTowers(): void {
    this.towerCount = this.wasm.sim_towers(this.run, this.towerBuffer.at, this.towerBuffer.length)
    this.towers = this.towerBuffer.view
  }

  readMoving(): void {
    this.ticks++
    this.creatureCount = this.wasm.sim_creatures(this.run, this.creatureBuffer.at, this.creatureBuffer.length)
    this.shotCount = this.wasm.sim_shots(this.run, this.shotBuffer.at, this.shotBuffer.length)
    this.creatures = this.creatureBuffer.view
    this.shots = this.shotBuffer.view
  }

  takeEvents(): number {
    const count = this.wasm.sim_events(this.run, this.eventBuffer.at, this.eventBuffer.length)
    this.events = this.eventBuffer.view
    return count
  }

  /** Only for measuring: fills the board up to a load that no real game reaches. */
  stress(towers: number, creatures: number, shots: number): void { this.wasm.sim_stress(this.run, towers, creatures, shots) }

  private readKind(kind: number): Kind {
    this.wasm.sim_kind(kind, this.f32.at, this.f32.length)
    return Object.fromEntries(COLUMN_NAMES.map((name, i) => [name, this.f32.view[i]!])) as unknown as Kind
  }

  private readSlates(): SlateRecipe[] {
    const count = this.wasm.sim_slates(this.u32.at, this.u32.length)
    const out = this.u32.view
    const real = (from: number, to: number): number[] => Array.from(out.subarray(from, to)).filter((kind) => kind !== NONE)
    return Array.from({ length: count }, (_, i) => ({ result: out[i * 7]!, gem: out[i * 7 + 1]!, beside: real(i * 7 + 2, i * 7 + 5), parts: real(i * 7 + 5, i * 7 + 7) }))
  }

  private readSpell(number: number): Spell {
    this.wasm.sim_spell(number, this.f32.at, this.f32.length)
    const [shape, damage, reach, width, most, air, slow, slowTime, weaken, weakenTime] = this.f32.view as unknown as [number, number, number, number, number, number, number, number, number, number]
    return { shape, damage, reach, width, most, air: air === 1, slow, slowTime, weaken, weakenTime }
  }

  private readRecipes(): Recipe[] {
    const count = this.wasm.sim_recipes(this.u32.at, this.u32.length)
    const out = this.u32.view
    return Array.from({ length: count }, (_, i) => ({
      result: out[i * 8]!, from: Array.from(out.subarray(i * 8 + 1, i * 8 + 6)).filter((kind) => kind !== NONE), types: out[i * 8 + 6]!, quality: out[i * 8 + 7]!,
    }))
  }
}
