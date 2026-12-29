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

export const Phase = { Draft: 0, Choose: 1, Ready: 2, Wave: 3, Won: 4, Lost: 5 } as const
export const Command = { Now: 0, Place: 1, Keep: 2, Merge: 3, Clear: 4, Start: 5, LevelUp: 6 } as const
export const What = { Empty: 0, Slag: 1, Drafted: 2, Tower: 3 } as const
export const Event = {
  Placed: 1, Kept: 2, Slagged: 3, Merged: 4, Cleared: 5, WaveStarted: 6, Spawned: 7, Fired: 8, Hit: 9,
  Died: 10, Leaked: 11, WaveEnded: 12, Won: 13, Lost: 14, Levelled: 15, Arc: 16,
} as const

export interface Gem { family: number; cut: number }
/** `anchor` is the top left cell of the gem or slag here, which names it in commands. */
export interface Cell extends Gem { what: number; anchor: number; gain: number }
export interface State {
  phase: number; wave: number; waves: number; lives: number; fullLives: number; gold: number
  level: number; levelCost: number; kills: number; alive: number; length: number; placed: number; hand: Gem[]
}
export interface Route { code: number; length: number; legs: number[]; points: Uint32Array }
export interface GemStats {
  damage: number; range: number; rate: number; splash: number; chill: number; venom: number; arcs: number; flierDamage: number
}

/** The middle of the tile anchored at a cell, in tiles. */
export const middle = (anchor: number): [x: number, y: number] => [(anchor % WIDTH) / 2, Math.floor(anchor / WIDTH) / 2]

interface Exports {
  memory: WebAssembly.Memory
  __wasm_call_ctors(): void
  blood_alloc(bytes: number, align: number): number
  sim_new(seed: number): bigint
  sim_free(run: bigint): void
  sim_command(run: bigint, command: number, cell: number): number
  sim_tick(run: bigint, count: number): void
  sim_state(run: bigint, out: number, length: number): void
  sim_terrain(run: bigint, out: number, length: number): void
  sim_stops(out: number, length: number): number
  sim_cells(run: bigint, out: number, length: number): void
  sim_towers(run: bigint, out: number, length: number): number
  sim_creatures(run: bigint, out: number, length: number): number
  sim_shots(run: bigint, out: number, length: number): number
  sim_events(run: bigint, out: number, length: number): number
  sim_route(run: bigint, command: number, cell: number, out: number, length: number): number
  sim_gem_stats(family: number, cut: number, out: number, length: number): void
  sim_wave(wave: number, out: number, length: number): number
}

type Kind = Float32ArrayConstructor | Uint32ArrayConstructor | Uint8ArrayConstructor

/** A buffer the host owns inside wasm memory. */
class Shared<T extends Float32Array | Uint32Array | Uint8Array> {
  readonly at: number
  readonly length: number
  private readonly wasm: Exports
  private readonly kind: Kind
  private cached: T

  constructor(wasm: Exports, kind: Kind, length: number) {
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

export class Sim {
  /** Filled by `readTowers`, `readCreatures`, `readShots` and `takeEvents`. */
  towers!: Float32Array
  creatures!: Float32Array
  shots!: Float32Array
  events!: Float32Array
  towerCount = 0
  creatureCount = 0
  shotCount = 0

  private readonly wasm: Exports
  private run: bigint
  private readonly stopCells: number[]
  private readonly u32: Shared<Uint32Array>
  private readonly u8: Shared<Uint8Array>
  private readonly f32: Shared<Float32Array>
  private readonly routeBuffer: Shared<Uint32Array>
  private readonly towerBuffer: Shared<Float32Array>
  private readonly creatureBuffer: Shared<Float32Array>
  private readonly shotBuffer: Shared<Float32Array>
  private readonly eventBuffer: Shared<Float32Array>

  static async load(seed: number): Promise<Sim> {
    const { instance } = await WebAssembly.instantiateStreaming(fetch(wasmUrl), {})
    const wasm = instance.exports as unknown as Exports
    wasm.__wasm_call_ctors()
    return new Sim(wasm, seed)
  }

  private constructor(wasm: Exports, seed: number) {
    this.wasm = wasm
    this.run = wasm.sim_new(seed)
    this.u32 = new Shared(wasm, Uint32Array, CELLS)
    this.u8 = new Shared(wasm, Uint8Array, CELLS)
    this.f32 = new Shared(wasm, Float32Array, 64)
    this.routeBuffer = new Shared(wasm, Uint32Array, 1 + LEGS + (CELLS + 2) * LEGS)
    this.towerBuffer = new Shared(wasm, Float32Array, COLUMNS * ROWS * 8)
    this.creatureBuffer = new Shared(wasm, Float32Array, 1024 * 10)
    this.shotBuffer = new Shared(wasm, Float32Array, 2048 * 6)
    this.eventBuffer = new Shared(wasm, Float32Array, 4096 * 8)
    this.stopCells = this.stops()
  }

  restart(seed: number): void {
    this.wasm.sim_free(this.run)
    this.run = this.wasm.sim_new(seed)
  }

  command(command: number, cell = 0): number { return this.wasm.sim_command(this.run, command, cell) >>> 0 }
  tick(count: number): void { this.wasm.sim_tick(this.run, count) }

  state(): State {
    this.wasm.sim_state(this.run, this.u32.at, this.u32.length)
    const s = this.u32.view
    const hand = Array.from(s.subarray(13, 18), (gem) => ({ family: gem & 255, cut: gem >> 8 }))
    return {
      phase: s[0]!, wave: s[1]!, waves: s[2]!, lives: s[3]!, fullLives: s[4]!, gold: s[5]!, level: s[6]!,
      levelCost: s[7]!, kills: s[8]!, alive: s[9]!, length: s[10]!, placed: s[12]!, hand,
    }
  }

  terrain(): Uint8Array {
    this.wasm.sim_terrain(this.run, this.u8.at, this.u8.length)
    return this.u8.view.slice()
  }

  stops(): number[] {
    const count = this.wasm.sim_stops(this.u32.at, this.u32.length)
    return Array.from(this.u32.view.subarray(0, count))
  }

  cells(): Cell[] {
    this.wasm.sim_cells(this.run, this.u32.at, this.u32.length)
    return Array.from(this.u32.view, (c, cell) => ({ what: c & 15, anchor: cell - ((c >> 4) & 1) - ((c >> 5) & 1) * WIDTH, family: (c >> 8) & 255, cut: (c >> 16) & 255, gain: c >>> 24 }))
  }

  /** Where a point of the route is, in tiles: the middle of a cell, or past those the middle of a stop. */
  point(point: number): [x: number, y: number] {
    if (point >= CELLS) return middle(this.stopCells[point - CELLS]!)
    const [x, y] = middle(point)
    return [x - 0.25, y - 0.25]
  }

  /** The route now, or as it would be after a place or clear command on `cell`. */
  route(command: number = Command.Now, cell = 0): Route {
    const code = this.wasm.sim_route(this.run, command, cell, this.routeBuffer.at, this.routeBuffer.length) >>> 0
    if (code !== 0) return { code, length: 0, legs: [], points: new Uint32Array() }
    const out = this.routeBuffer.view
    const legs = Array.from(out.subarray(1, 1 + LEGS))
    const count = legs.reduce((sum, n) => sum + n, 0)
    return { code, length: out[0]!, legs, points: out.slice(1 + LEGS, 1 + LEGS + count) }
  }

  gemStats(gem: Gem): GemStats {
    this.wasm.sim_gem_stats(gem.family, gem.cut, this.f32.at, this.f32.length)
    const [damage, range, rate, splash, chill, venom, arcs, flierDamage] = this.f32.view as unknown as number[]
    return { damage: damage!, range: range!, rate: rate!, splash: splash!, chill: chill!, venom: venom!, arcs: arcs!, flierDamage: flierDamage! }
  }

  wave(wave: number): { kind: number; count: number; flies: boolean }[] {
    const count = this.wasm.sim_wave(wave, this.f32.at, this.f32.length)
    const out = this.f32.view
    return Array.from({ length: count }, (_, i) => ({ kind: out[i * 4]!, count: out[i * 4 + 1]!, flies: out[i * 4 + 3] === 1 }))
  }

  readTowers(): void {
    this.towerCount = this.wasm.sim_towers(this.run, this.towerBuffer.at, this.towerBuffer.length)
    this.towers = this.towerBuffer.view
  }

  readMoving(): void {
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
}
