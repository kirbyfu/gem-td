// The gems as instruments: a socket with a mechanism, and a stone in its mount that turns to the target, fills with light,
// kicks back when it fires and swings to rest.
import * as THREE from 'three'
import { KIND_LOOKS } from '../../content'
import { worldX, worldZ } from '../../places'
import { BASIC, middle, TOWER, What, type Sim } from '../../sim'
import type { Piece } from '../../view'
import { still, type Effects } from './fx'
import { shared } from './light'
import { Batch, models, type Model } from './kit'
import type { Marked } from './outline'
import { Body, cuts, Stones } from './stones'

export interface Look { base: string; holder: string; cut: string; size: number; seat: number; color: THREE.Color; body: number; ior: number; spread: number; side: THREE.Color; light: THREE.Color; enamel: THREE.Color; tier: number }
const lin = (r: number, g: number, b: number): THREE.Color => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace)
const WHITE = lin(0.97, 0.98, 1)

/** What a length of one gem's width lets through; the colour of its light; refraction and dispersion, both a little more than nature's. */
const TYPES: [THREE.Color, THREE.Color, number, number][] = [
  [lin(0.36, 0.07, 0.74), lin(0.55, 0.16, 1.0), 1.6, 0.012],
  [lin(0.16, 0.8, 0.86), lin(0.2, 0.9, 1.0), 1.62, 0.014],
  [WHITE, lin(0.85, 0.93, 1.0), 2.2, 0.045],
  [lin(0.015, 0.55, 0.17), lin(0.1, 1.0, 0.35), 1.6, 0.012],
  [lin(1.0, 0.62, 0.82), lin(1.0, 0.5, 0.8), 1.45, 0],
  [lin(0.88, 0.008, 0.03), lin(1.0, 0.1, 0.08), 1.76, 0.014],
  [lin(0.015, 0.08, 0.84), lin(0.15, 0.4, 1.0), 1.76, 0.014],
  [lin(1.0, 0.48, 0.02), lin(1.0, 0.62, 0.12), 1.65, 0.016],
]
/** Of the plate under each type, to tell it by from far away: deeper than its light, and as far apart as they get. */
const ENAMELS = [lin(0.30, 0.045, 0.72), lin(0.02, 0.62, 0.72), lin(0.72, 0.78, 0.86), lin(0.01, 0.42, 0.10), lin(0.95, 0.33, 0.55), lin(0.78, 0.012, 0.02), lin(0.012, 0.08, 0.85), lin(0.95, 0.44, 0.015)]
/** The stones round the Stone of God, one of each type. */
const TINTS = TYPES.map(([color], i) => (i === 4 ? lin(1, 0.55, 0.8) : color))
const FULL = ['marquise', 'pear', 'round', 'emerald', 'cabochon', 'cushion', 'asscher', 'princess']

function basic(type: number, tier: number): Look {
  const [color, light, ior, spread] = TYPES[type]!
  const opal = type === 4
  const cut = tier === 0 ? (opal ? 'pebble' : type % 2 ? 'shard' : 'shard2') : tier === 1 ? 'pebble' : opal ? 'cabochon' : tier === 2 ? `${FULL[type]}1` : FULL[type]!
  return {
    base: `base${tier}`, holder: tier < 2 ? `holder${tier}` : `holder${tier}-${type}`, cut, size: tier === 5 ? cuts.size[5]! * 0.86 : tier === 0 && opal ? 0.42 : cuts.size[tier]!, seat: cuts.seat[tier]!,
    color, body: opal ? Body.Opal : tier < 2 ? Body.Rough : Body.Clear, ior, spread: tier < 2 ? 0 : spread, side: opal || type === 2 ? TYPES[type === 2 ? 2 : 0]![0].clone().lerp(WHITE, 0.6) : WHITE, light, enamel: ENAMELS[type]!, tier,
  }
}

/** Mount, cut, size, colour, body, refraction, dispersion, colour of the small stones. In the order of `SPECIALS`. */
const SPECIAL: [string, string, number, THREE.Color, number, number, number, THREE.Color][] = [
  ['S-dome', 'dome', 0.8, lin(0.05, 0.6, 0.35), Body.Malachite, 1.6, 0, WHITE],
  ['S-silver', 'round', 0.62, lin(0.86, 0.92, 1), Body.Clear, 2.2, 0.05, WHITE],
  ['S-star', 'dome', 0.72, lin(0.62, 0.02, 0.03), Body.Star, 1.76, 0, WHITE],
  ['S-jade', 'dome', 0.8, lin(0.16, 0.55, 0.26), Body.Jade, 1.6, 0, WHITE],
  ['S-spires', 'spire', 0.62, lin(0.98, 0.16, 0.36), Body.Clear, 1.55, 0.012, WHITE],
  ['S-blood', 'cabochon', 0.8, lin(0.3, 0.02, 0.02), Body.Blood, 1.6, 0, WHITE],
  ['S-noir', 'cabochon', 0.8, lin(0.12, 0.1, 0.3), Body.Noir, 1.5, 0, WHITE],
  ['S-step', 'emerald', 0.84, lin(0.02, 0.42, 0.13), Body.Clear, 1.6, 0.012, lin(0.2, 0.9, 0.5)],
  ['S-gold', 'round1', 0.26, lin(1, 0.7, 0.2), Body.Clear, 1.8, 0.02, WHITE],
  ['S-heart', 'cushion', 0.8, lin(1.0, 0.5, 0.72), Body.Clear, 2.2, 0.04, WHITE],
  ['S-core', 'hexagon', 0.8, lin(0.55, 0.95, 0.08), Body.Glow, 1.6, 0.01, WHITE],
  ['S-sun', 'oval', 0.82, lin(1.0, 0.78, 0.12), Body.Clear, 1.76, 0.02, WHITE],
  ['S-para', 'trillion', 0.86, lin(0.08, 0.86, 0.9), Body.Clear, 1.64, 0.016, lin(1, 0.55, 0.75)],
  ['S-god', 'round', 0.86, lin(1.0, 0.95, 0.84), Body.Clear, 2.3, 0.06, lin(1, 0.75, 0.3)],
]
export const looks: Look[] = []
export function makeLooks(): void {
  for (const [kind, one] of KIND_LOOKS.entries()) {
    if (kind < BASIC) looks.push(basic(one.shape, one.step))
    else if (one.special) {
      const [holder, cut, size, color, body, ior, spread, side] = SPECIAL[one.shape - 8]!
      const grown = one.grand ? 1 : 0.9 + one.step * 0.1
      const light = new THREE.Color(one.color)
      looks.push({ base: one.grand ? 'baseG' : 'baseS', holder, cut, size: size * grown, seat: one.grand ? 0.74 : 0.55, color, body, ior, spread, side, light, enamel: new THREE.Color(one.color).multiplyScalar(0.75), tier: 5 + (one.grand ? 1 : 0) })
    }
    // Slates are plates in the floor (slates.ts); of this only the colours count.
    else looks.push({ ...basic(2, 3), color: new THREE.Color(one.color), light: new THREE.Color(one.color) })
  }
}
/** By how much an upgraded special's mount is larger. */
const grown = (kind: number): number => { const one = KIND_LOOKS[kind]!; return one.special && !one.grand ? 0.9 + one.step * 0.1 : 1 }

const UPRIGHT = new THREE.Matrix4().makeRotationX(-Math.PI / 2)
const [base, tilted, stone, one, spin] = Array.from({ length: 5 }, () => new THREE.Matrix4()) as [THREE.Matrix4, THREE.Matrix4, THREE.Matrix4, THREE.Matrix4, THREE.Matrix4]
const [place, size3] = [new THREE.Vector3(), new THREE.Vector3()]
const [turned, tilt] = [new THREE.Quaternion(), new THREE.Quaternion()]
const angles = new THREE.Euler()
const ball = new THREE.Sphere()

export interface State { anchor: number; kind: number; x: number; z: number; yaw: number; lean: number; kick: number; speed: number; charge: number; flash: number; aimed: boolean; own: number; height: number; scale: number }
const stateOf = (anchor: number, kind: number): State => {
  const [x, y] = middle(anchor)
  const own = (anchor * 0.618) % 1
  return { anchor, kind, x: worldX(x), z: worldZ(y), yaw: own * 1.4 - 0.7, lean: 0.12, kick: 0, speed: 0, charge: 0, flash: 0, aimed: false, own, height: 0, scale: 1 }
}

/** What happens to a gem that has just been made or set down. */
interface Coming { since: number; flash: number; old: number; parts: { kind: number; x: number; z: number }[] }
const FALL = 0.26
const easeIn = (t: number): number => t * t * t

export class Towers {
  readonly group = new THREE.Group()
  readonly stones: Stones
  readonly states = new Map<number, State>()
  /** Whether a tile is so small on the screen that the simple models do. */
  far = false
  /** Leaves out what is not in view, if set. */
  frustum: THREE.Frustum | undefined
  private readonly batches = new Map<string, Batch>()
  private readonly drops = new Map<number, number>()
  private readonly fusions = new Map<number, Coming>()
  /** Gems that have turned to rock already, but are still wanted for what is being made. */
  private leaving: { state: State; until: number }[] = []

  constructor(room: THREE.CubeTexture) {
    this.stones = new Stones(room)
    this.group.add(this.stones.group)
  }
  private batch(name: string): Batch {
    let batch = this.batches.get(name)
    if (!batch) {
      this.batches.set(name, batch = new Batch(name, name.startsWith('base') ? 400 : 160))
      this.group.add(batch.mesh)
    }
    return batch
  }

  reset(): void {
    this.states.clear()
    this.drops.clear()
    this.fusions.clear()
    this.leaving = []
  }
  /** Takes over what stands on the board. */
  read(pieces: readonly Piece[]): void {
    const seen = new Set<number>()
    for (const { anchor, kind, what } of pieces) {
      if (what === What.Rock) continue
      seen.add(anchor)
      const known = this.states.get(anchor)
      if (known) known.kind = kind
      else this.states.set(anchor, stateOf(anchor, kind))
    }
    for (const anchor of this.states.keys()) if (!seen.has(anchor)) this.states.delete(anchor)
  }

  // ---------- Moments, told before the board changes ----------

  fired(anchor: number): void {
    const s = this.states.get(anchor)
    if (!s) return
    s.speed -= 2.6
    s.flash = 1
    s.charge = 0
  }
  /** Lets a gem that is about to stand there come down. */
  drop(anchor: number): void { if (!still) this.drops.set(anchor, shared.uTime.value) }
  /** Lets the gems at `parts` fly to `anchor`, where after `flash` seconds the new one appears in place of what was there. */
  fuse(anchor: number, parts: readonly number[], flash: number, old = this.states.get(anchor)?.kind ?? -1): void {
    if (still) return
    const from = parts.flatMap((part) => { const s = this.states.get(part); return s ? [{ kind: s.kind, x: s.x, z: s.z }] : [] })
    this.fusions.set(anchor, { since: shared.uTime.value, flash, old, parts: from })
  }
  /** Keeps a gem in view that is about to be a rock. */
  linger(anchor: number, seconds: number): void {
    const s = this.states.get(anchor)
    if (s && !still) this.leaving.push({ state: { ...s }, until: shared.uTime.value + seconds })
  }
  /** How dark it should get round what is being made, 0 to 1. */
  hush(): number {
    let most = 0
    for (const { since, flash } of this.fusions.values()) { const t = (shared.uTime.value - since) / flash; if (t < 1 && flash > 0.4) most = Math.max(most, t) }
    return most * 0.45
  }
  /** How high above the floor a gem reaches, as it covers the board behind it. */
  crown(anchor: number): number {
    const s = this.states.get(anchor)
    return s ? looks[s.kind]!.seat + looks[s.kind]!.size * 0.4 : 0.1
  }

  // ---------- Drawing ----------

  begin(): void {
    for (const batch of this.batches.values()) batch.begin()
    this.stones.begin()
  }
  /** Draws one tower. The icons use this too. */
  /** How bright the enamel is: from far it tells what a gem is, close to it steps back behind the stone. */
  deep = 0.85
  put(kind: number, s: State): void {
    const look = looks[kind]!
    if (this.frustum && !this.frustum.intersectsSphere(ball.set(place.set(s.x, 0.4, s.z), 1.4))) return
    const t = shared.uTime.value
    const big = grown(kind)
    const { special, step, grand } = KIND_LOOKS[kind]!
    const simple = this.far && !grand ? '~' : ''
    const { enamel, light } = look
    base.compose(place.set(s.x, s.height, s.z), turned.identity(), size3.setScalar(s.scale))
    this.batch(look.base + simple).put(base, enamel.r * this.deep, enamel.g * this.deep, enamel.b * this.deep, s.flash * 0.12, 0, s.own * 40, s.yaw, -1)
    if (special && step > 0) {
      const rank = `rank${step}`
      this.batch(rank + simple).put(base, 1, 1, 1, s.flash * 0.1, 0, 0, 0, -1)
      this.around(models.get(rank)!.stones, base, look, s, s.flash)
    }
    const rock = Math.sin(t * 0.8 + s.own * 6) * 0.05
    const lean = s.lean + s.kick * -1.1 + rock
    turned.setFromEuler(angles.set(0, grand ? 0 : s.yaw, 0)).multiply(tilt.setFromEuler(angles.set(grand ? lean * 0.5 : lean, 0, Math.cos(t * 0.63 + s.own * 9) * 0.045)))
    const back = s.kick * 0.32
    place.set(s.x - Math.sin(s.yaw) * back * 0.5, s.height + (look.seat - Math.abs(back) * 0.4) * s.scale, s.z - Math.cos(s.yaw) * back * 0.5)
    tilted.compose(place, turned, size3.setScalar(big * s.scale))
    this.batch(look.holder + simple).put(tilted, light.r, light.g, light.b, s.flash * 0.22 + s.charge * 0.03, 0, s.own * 40, s.yaw, -1)
    const glow = s.charge * 0.3 + s.flash * 1.3
    if (look.holder === 'S-spires') this.spires(look, glow, s)
    else {
      stone.copy(tilted).multiply(UPRIGHT).scale(size3.setScalar(look.size / big))
      if (look.holder === 'S-gold') stone.premultiply(one.makeTranslation(0, 0.18 * s.scale, 0))
      if (look.cut.startsWith('shard')) stone.multiply(one.makeRotationX(0.45)).multiply(one.makeTranslation(0, 0, 0.12))
      if (look.cut === 'pebble') stone.multiply(one.makeTranslation(0, 0, 0.1))
      this.stones.put(look.cut, stone, look.color, look.body, glow, s.own, look.ior, look.spread)
    }
    this.around(models.get(look.holder)!.stones, tilted, look, s, glow)
  }
  private around(stones: Model['stones'], on: THREE.Matrix4, look: Look, _s: State, glow: number): void {
    const t = shared.uTime.value
    for (const [i, side] of stones.entries()) {
      const color = side.tint === undefined ? look.side : TINTS[side.tint]!
      stone.copy(on).multiply(one.makeTranslation(...side.at)).multiply(spin.makeRotationFromEuler(angles.set(side.tilt[1], 0, -side.tilt[0]))).multiply(UPRIGHT).scale(size3.setScalar(side.size))
      this.stones.put(side.tint === undefined ? 'round1' : 'cushion1', stone, color, Body.Clear, glow * 0.5 * (0.5 + 0.5 * Math.sin(t * 5 + i)), i, side.tint === undefined ? 2.2 : 1.7, 0.03)
    }
  }
  /** Red Crystal: seven whole crystals that stand in a cup. */
  private spires(look: Look, glow: number, s: State): void {
    for (let i = 0; i < 7; i++) {
      const a = i * 1.047 + 0.3
      const long = i === 6 ? 0.95 : 0.62 + 0.14 * ((i * 7) % 3)
      stone.copy(tilted)
        .multiply(one.makeRotationY(a)).multiply(one.makeTranslation(0, i === 6 ? 0.18 : 0.06, i === 6 ? 0 : 0.17)).multiply(one.makeRotationX(i === 6 ? 0 : 0.5)).multiply(UPRIGHT)
        .multiply(one.makeScale(long * 0.75, long * 0.75, long * 0.8))
      this.stones.put(look.cut, stone, look.color, Body.Clear, glow, s.own + i, look.ior, look.spread)
    }
  }
  /** The models that stand on the board, for the outline of the new ones. */
  get models(): Marked[] { return [...this.batches.values(), ...this.stones.cuts] }
  /** Whether a gem is still on its way down. */
  falling(anchor: number): boolean { return this.drops.has(anchor) }
  /** All that was put so far is of new gems. */
  private mark(): void {
    for (const batch of this.batches.values()) batch.marked = batch.count
    this.stones.mark()
  }
  end(): void {
    for (const batch of this.batches.values()) batch.end()
    this.stones.end()
  }

  /** Turns the gems to what they aim at, and moves everything on by `dt`. */
  private follow(sim: Sim, dt: number, speed: number): void {
    const now = shared.uTime.value
    const t = sim.towers
    const busy = new Map<number, number>()
    for (let i = 0; i < sim.towerCount; i++) busy.set(t[i * TOWER]!, i * TOWER)
    // At a new speed of the game the same share of a turn.
    const steps = Math.max(1, Math.ceil(dt / 0.008))
    for (const s of this.states.values()) {
      const at = busy.get(s.anchor)
      const [tx, ty] = at === undefined ? [-1, -1] : [t[at + 3]!, t[at + 4]!]
      s.aimed = tx >= 0
      const want = s.aimed ? Math.atan2(worldX(tx) - s.x, worldZ(ty) - s.z) : Math.sin(now * 0.3 + s.own * 20) * 0.5
      let turn = want - s.yaw
      turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2
      s.yaw += turn * (1 - Math.exp(-dt * (s.aimed ? 11 : 1.2)))
      s.lean += ((s.aimed ? 0.24 : 0.1) - s.lean) * (1 - Math.exp(-dt * 5))
      const ready = s.aimed ? Math.max(0, 1 - t[at! + 2]!) ** 2 : 0
      s.charge += (ready - s.charge) * (1 - Math.exp(-dt * 14 * Math.max(1, speed)))
      // A stiff spring brings the mount back after a shot.
      for (let k = 0; k < steps; k++) {
        s.speed += (-s.kick * 420 - s.speed * 17) * (dt / steps)
        s.kick += s.speed * (dt / steps)
      }
      s.kick = Math.max(-0.35, Math.min(0.35, s.kick))
      s.flash *= Math.exp(-dt * 9)
    }
  }

  /** Begins a frame. `end` is for the caller, once creatures have set their stones too. */
  draw(sim: Sim, dt: number, speed: number, effects: Effects, drafted: ReadonlySet<number>): void {
    this.follow(sim, dt, speed)
    const now = shared.uTime.value
    this.begin()
    // New gems go first, so that they can be drawn without the others.
    const all = [...this.states.values()]
    const fresh = drafted.size > 0 ? all.filter(({ anchor }) => drafted.has(anchor)) : []
    const order = fresh.length > 0 ? [...fresh, ...all.filter(({ anchor }) => !drafted.has(anchor))] : all
    for (const [i, s] of order.entries()) {
      if (i === fresh.length) this.mark()
      const fusion = this.fusions.get(s.anchor)
      s.height = 0
      s.scale = 1
      if (fusion) {
        const age = now - fusion.since
        if (age < fusion.flash) { this.gather(s, fusion, age / fusion.flash, dt, effects); continue }
        const since = age - fusion.flash
        if (since > 0.9) this.fusions.delete(s.anchor)
        if (since < dt * 1.5) { s.flash = 2.4; s.kick = 0.24 }
        s.scale = 1 + Math.exp(-since * 7) * Math.sin(since * 20 + 0.6) * 0.18
      }
      const fell = this.drops.get(s.anchor)
      if (fell !== undefined) {
        const share = Math.min(1, (now - fell) / FALL)
        s.height = (1 - easeIn(share)) * 1.7
        if (share === 1) { this.drops.delete(s.anchor); s.kick = 0.16; s.flash = 0.9 }
      }
      this.put(s.kind, s)
    }
    if (fresh.length === all.length) this.mark()
    this.leaving = this.leaving.filter(({ until }) => until > now)
    for (const { state } of this.leaving) if (![...this.fusions.values()].some(({ parts }) => parts.some(({ x, z }) => x === state.x && z === state.z))) this.put(state.kind, state)
  }

  /** Stones lift out of their mounts and are drawn together, faster and faster. */
  private gather(s: State, { old, parts }: Coming, share: number, dt: number, effects: Effects): void {
    const now = shared.uTime.value
    const rise = Math.sin(Math.min(1, share / 0.4) * Math.PI / 2)
    const pull = share < 0.25 ? 0 : easeIn((share - 0.25) / 0.75)
    const { light } = looks[s.kind]!
    if (old >= 0) this.loose(old, s.x, 0.4 + rise * 0.5, s.z, now * (3 + share * 14), share * 1.4)
    for (const [i, { kind, x, z }] of parts.entries()) {
      const a = pull * 1.6 * (i % 2 ? 1 : -1)
      const [dx, dz] = [(x - s.x) * (1 - pull), (z - s.z) * (1 - pull)]
      const [px, py, pz] = [s.x + dx * Math.cos(a) - dz * Math.sin(a), 0.4 + rise * 0.7 + pull * 0.1, s.z + dx * Math.sin(a) + dz * Math.cos(a)]
      this.loose(kind, px, py, pz, now * 5 + i, 0.2 + pull * 1.4)
      if (Math.random() < dt * 60) effects.spark(px, py, pz, 0, 0, 0, 0.35, { r: light.r * 1.5, g: light.g * 1.5, b: light.b * 1.5 }, 0.12, 3)
    }
  }
  /** A stone without its mount, in the air. */
  loose(kind: number, x: number, y: number, z: number, turn: number, glow: number): void {
    const look = looks[kind]!
    stone.compose(place.set(x, y, z), turned.setFromEuler(angles.set(0.35, turn, 0.2)), size3.setScalar(1)).multiply(UPRIGHT).scale(size3.setScalar(look.size * 0.9))
    this.stones.put(look.cut, stone, look.color, look.body, glow, turn % 7, look.ior, look.spread)
  }
  /** One of everything, so that all of it is on the graphics card before it is needed. */
  warm(): void {
    this.begin()
    for (const far of [true, false]) {
      this.far = far
      for (let kind = 0; kind < looks.length; kind++) if (!KIND_LOOKS[kind]!.slate) this.put(kind, { ...stateOf(0, kind), x: (kind % 10) - 5, z: Math.floor(kind / 10) - 4 })
    }
    this.mark()
    this.end()
  }
}
