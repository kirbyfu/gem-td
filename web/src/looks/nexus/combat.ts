// What each crystal does with its light: how it gathers, what crosses the board, what happens where it lands and what stays there.
// Each has a shape of its own, so that they can be told apart in grey. When it happens is in feel.ts.
import * as THREE from 'three'
import { KIND_LOOKS } from '../../content'
import { worldX, worldZ } from '../../places'
import { middle, SHOT, TOWER, type Kind, type Sim } from '../../sim'
import type { Beasts } from './beasts'
import type { Crystals } from './crystals'
import { Beam, Decal, Mote, type Energy } from './energy'
import { lin, shared, still, type RGB, type Stage } from './engine'
import type { Batch } from './stock'
import { looks, type State, type Towers } from './towers'

export const VIOLET = 0, AQUA = 1, DIAMOND = 2, EMERALD = 3, OPAL = 4, RUBY = 5, SAPPHIRE = 6, TOPAZ = 7
export type Point = [number, number, number]
export const times = (c: RGB, k: number): RGB => ({ r: c.r * k, g: c.g * k, b: c.b * k })
/** Brighter, and whiter by `w`. */
export const add = (c: RGB, k: number, w: number): RGB => ({ r: c.r * k + w, g: c.g * k + w, b: c.b * k + w })
export const FIRE: RGB = { r: 1.7, g: 0.42, b: 0.06 }
export const WHITE: RGB = { r: 1.7, g: 1.8, b: 2.0 }
export const SMOKE: RGB = { r: 0.034, g: 0.032, b: 0.033 }
const hue = (h: number, k: number): RGB => ({ r: k * (0.55 + 0.45 * Math.cos(h)), g: k * (0.55 + 0.45 * Math.cos(h - 2.09)), b: k * (0.55 + 0.45 * Math.cos(h + 2.09)) })
const some = (k: number): number => (Math.random() - 0.5) * 2 * k

const MOST = 2048
/** Shots that are drawn with all their trail; of more there is only the head and a short tail. */
const FULL = 110
const key = (x: number, y: number): number => Math.round(x * 512) * 131072 + Math.round(y * 512)
/** Where a shot leaves a slate. */
const FLOOR = 0.12

interface Ice { x: number; y: number; z: number; q: THREE.Quaternion; size: number; t: number; wait: number; life: number; which: number }
const [p, q, up] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3(0, 1, 0)]
const ICE = lin(0.42, 0.72, 1.0)
/** A bank of basalt dust and what else is only for a moment is limited by this, by what it belongs to. */
type Id = number

export class Combat {
  readonly group = new THREE.Group()
  private starts = new Float32Array(MOST * 4)
  private spare = new Float32Array(MOST * 4)
  private readonly known = new Map<number, number>()
  private readonly last = new Map<Id, number>()
  private readonly ices: Batch[]
  private ice: Ice[] = []
  private readonly e: Energy
  private readonly towers: Towers
  private readonly beasts: Beasts

  constructor(e: Energy, towers: Towers, beasts: Beasts, crystals: Crystals) {
    this.e = e
    this.towers = towers
    this.beasts = beasts
    this.ices = [0, 1, 2].map((i) => crystals.batch(`ice${i}`, 120))
    this.group.add(...this.ices.map(({ mesh }) => mesh))
  }
  reset(): void {
    this.ice = []
    this.known.clear()
    this.last.clear()
  }
  /** Whether it is time again for what belongs to a tower or creature. */
  private due(id: Id, rest: number): boolean {
    const t = shared.uTime.value
    if (t - (this.last.get(id) ?? -9) < rest) return false
    if (this.last.size > 900) this.last.clear()
    this.last.set(id, t)
    return true
  }

  /** Where the light leaves a gem or slate. */
  stoneAt(anchor: number, kind: number): Point {
    const s = this.towers.states.get(anchor)
    if (s) return this.towers.muzzle(s)
    const [x, y] = middle(anchor)
    return [worldX(x), KIND_LOOKS[kind]!.slate ? FLOOR : 0.6, worldZ(y)]
  }

  // ---------- At the gem ----------

  /** Light is drawn in while it charges. Only for those near enough to be seen. */
  private gather(s: State, dt: number): void {
    const { charge: k } = s
    if (k < 0.12) return
    const { light: c, tier, voice } = looks[s.kind]!
    const [x, y, z] = this.towers.muzzle(s)
    const big = 0.5 + tier * 0.12
    const e = this.e
    e.moteNow(x, y, z, Mote.Glow, big * (0.35 + 0.6 * k), times(c, 0.45 * k))
    if (Math.random() > dt * 14 * k * e.thin) return
    const a = Math.random() * 6.28
    const r = 0.42 + big * 0.35
    const from: Point = [x + Math.cos(a) * r, y + some(0.2), z + Math.sin(a) * r]
    if (voice === TOPAZ) e.bolt(from, [x, y, z], 0.03, 0.10, times(c, 1.5), 0.6)
    else if (voice === RUBY) e.mote({ x: x + some(0.12), y: y - 0.05, z: z + some(0.1), vy: 0.8, look: Mote.Flame, life: 0.36, size: 0.15, c: times(FIRE, 0.7) })
    else e.mote({ x: from[0], y: from[1], z: from[2], vx: (x - from[0]) * 3.4, vy: (y - from[1]) * 3.4, vz: (z - from[2]) * 3.4, look: voice === SAPPHIRE ? Mote.Flake : voice === AQUA || voice === EMERALD ? Mote.Drop : Mote.Ember, life: 0.30, size: voice === DIAMOND ? 0.018 : 0.026, c: voice === OPAL ? hue(a, 1.4) : times(c, 1.5), drag: 0.2 })
  }

  /** The flash as it leaves. */
  fired(anchor: number, kind: number): void {
    const { light: c, tier, voice } = looks[kind]!
    const [x, y, z] = this.stoneAt(anchor, kind)
    const e = this.e
    e.mote({ x, y, z, look: Mote.Flash, life: 0.13, size: (0.40 + tier * 0.08) * (voice === AQUA ? 0.6 : 1), c: voice === DIAMOND ? WHITE : times(c, 1.6) })
    const way = this.towers.states.get(anchor)?.way ?? 0
    const [dx, dz] = [Math.sin(way), Math.cos(way)]
    if (voice === RUBY) e.spray(5, x, y, z, 1.4, 0.45, FIRE, 0.02, { fall: 5, lift: 0.8, way: [dx * 1.6, dz * 1.6] })
    if (voice === SAPPHIRE) e.spray(3, x, y, z, 0.8, 0.5, { r: 0.6, g: 0.85, b: 1.4 }, 0.022, { look: Mote.Flake, fall: 1.5, lift: 0.5, way: [dx, dz] })
    if ((voice === VIOLET || voice === DIAMOND) && tier > 3 && e.thin > 0.6) e.ring(x, y, z, 0.55 + tier * 0.08, 0.28, 0.010, true)
  }

  // ---------- Where it lands ----------

  /** A hit of a kind on a creature. */
  hit(kind: number, x: number, z: number, id: number, sim: Sim, { splash }: Kind): void {
    const { light, tier, voice } = looks[kind]!
    const beast = this.beasts.get(id)
    const y = beast ? this.beasts.middle(beast.look) + beast.raised : 0.35
    // From the nearest of the kind; the event doesn't say which.
    let [from, best]: [Point, number] = [[x, y + 1, z + 0.4], 12]
    for (let i = 0; i < sim.towerCount; i++) {
      if (sim.towers[i * TOWER + 1] !== kind) continue
      const [column, row] = middle(sim.towers[i * TOWER]!)
      const d = Math.hypot(worldX(column) - x, worldZ(row) - z)
      if (d < best) { best = d; from = this.stoneAt(sim.towers[i * TOWER]!, kind) }
    }
    const long = Math.hypot(x - from[0], z - from[2]) || 1
    this.beasts.flinch(id, (x - from[0]) / long, (z - from[2]) / long, Math.min(1, (voice === RUBY || voice === DIAMOND ? 0.45 : 0.16) + tier * 0.05))
    this.land(voice, light, tier, from, [x, y, z], id, splash)
  }
  land(voice: number, c: RGB, tier: number, from: Point, [x, y, z]: Point, id: number, splash = 0): void {
    const { e } = this
    const to: Point = [x, y, z]
    const air = y > 0.95
    const big = 0.75 + Math.min(6, tier) * 0.07
    const [dx, dz] = [x - from[0], z - from[2]]
    const turn = Math.atan2(-dz, dx)
    const few = e.thin
    switch (voice) {
      case VIOLET:
        // The place falls in on itself, then lets go.
        e.beam(from, to, Beam.Lance, 0.13 * big, 0.26, times(c, 1.6))
        e.mote({ x, y, z, look: Mote.Well, life: 0.62, size: 0.75 * big, c: times(c, 1.6) })
        if (few > 0.6) e.lens(x, y, z, 1.35 * big, 0.55, 0.035)
        e.lamp(x, y + 0.2, z, 3.2, times(c, 4), 0.45)
        for (let i = 0; i < 8 * few; i++) {
          const a = Math.random() * 6.28
          const r = (0.7 + Math.random() * 0.5) * big
          e.mote({ x: x + Math.cos(a) * r, y: y + some(0.3), z: z + Math.sin(a) * r, vx: -Math.cos(a) * r * 2.6 - Math.sin(a) * 1.4, vz: -Math.sin(a) * r * 2.6 + Math.cos(a) * 1.4, look: Mote.Ember, life: 0.42, size: 0.022, c: times(c, 2.2), drag: 0.6 })
        }
        if (!air) e.decal(x, z, Decal.Well, 1.05 * big, 0.6, times(c, 0.8))
        break
      case AQUA:
        e.spray(3, x, y, z, 1.5, 0.42, add(c, 0.9, 0.15), 0.030, { look: Mote.Drop, fall: 8, lift: 1.1 })
        if (!this.due(id, 0.22)) break
        e.mote({ x, y, z, look: Mote.Flash, life: 0.10, size: 0.30 * big, c: times(c, 1.2) })
        if (!air) e.decal(x + some(0.2), z + some(0.2), Decal.Wet, 0.50 * big, 1.5, times(c, 0.7))
        e.lamp(x, y + 0.2, z, 1.7, times(c, 1.6), 0.22)
        break
      case DIAMOND:
        e.beam(from, to, Beam.Prism, 0.13 * big, 0.18, times(WHITE, 0.9))
        e.mote({ x, y, z, look: Mote.Flash, life: 0.15, size: 0.70 * big, c: WHITE })
        if (few > 0.6) e.ring(x, y, z, 1.0 * big, 0.30, 0.016, true)
        if (!air && this.due(id + 6e6, 0.4)) e.decal(x + Math.cos(turn) * 0.25, z - Math.sin(turn) * 0.25, Decal.Cut, 0.80 * big, 1.3, { r: 0.4, g: 0.55, b: 0.85 }, 0.8, { turn, flat: 0.17, from: 0.3, grow: 0.08 })
        e.spray(5, x, y, z, 2.7, 0.32, WHITE, 0.018, { fall: 3, lift: 0.7, way: [Math.cos(turn) * 2.2, -Math.sin(turn) * 2.2] })
        e.lamp(x, y + 0.4, z, 2.8, { r: 3.0, g: 3.3, b: 3.9 }, 0.20)
        break
      case EMERALD:
        e.spray(6, x, y, z, 1.2, 0.7, times(c, 0.9), 0.034, { look: Mote.Drop, fall: 6, lift: 1.2 })
        if (few > 0.6) e.mote({ x, y, z, vy: 0.25, look: Mote.Smoke, life: 1.0, size: 0.22 * big, c: { r: 0.012, g: 0.055, b: 0.02 } })
        if (!air && this.due(id + 2e6, 0.8)) e.decal(x, z, Decal.Acid, 0.58 * big, 2.8, times(c, 0.55), 1, { from: 0.55, grow: 0.3 })
        e.lamp(x, 0.4, z, 2.0, times(c, 2.2), 0.45)
        break
      case OPAL: {
        const h = Math.random() * 6
        for (let i = 0; i < 5 * few; i++) {
          const a = Math.random() * 6.28
          e.mote({ x, y, z, vx: Math.cos(a) * 1.2, vy: 0.8, vz: Math.sin(a) * 1.2, look: Mote.Flake, life: 0.6, size: 0.04, c: hue(h + i, 1.4), fall: 2, flow: 0.5 })
        }
        if (!air && this.due(id + 7e6, 0.3)) e.decal(x, z, Decal.Ring, 0.6 * big, 0.45, hue(h, 0.6))
        e.lamp(x, y + 0.2, z, 1.8, times(hue(h, 1), 2), 0.35)
        break
      }
      case RUBY: {
        const r = Math.max(0.8, Math.min(1.7, splash || 1))
        e.mote({ x, y, z, look: Mote.Flash, life: 0.17, size: 0.50 + r * 0.40, c: { r: 2.3, g: 1.0, b: 0.3 } })
        if (few > 0.6) e.ring(x, Math.min(y, 0.2), z, r * 1.35, 0.42, 0.020)
        for (let i = 0; i < 4 * few; i++) {
          const a = Math.random() * 6.28
          const v = r * (0.8 + Math.random() * 1.1)
          e.mote({ x: x + Math.cos(a) * 0.15, y: y * 0.6 + 0.05, z: z + Math.sin(a) * 0.15, vx: Math.cos(a) * v, vy: 0.7 + Math.random(), vz: Math.sin(a) * v, look: Mote.Flame, life: 0.32 + Math.random() * 0.22, size: 0.22 + Math.random() * 0.16, c: FIRE, drag: 3 })
        }
        // Dark smoke that rises off what was hit, not over it.
        if (few > 0.6) e.mote({ x: x + some(0.25), y: y * 0.6 + 0.2, z: z - 0.2, vx: some(0.4), vy: 0.9, vz: -0.3, look: Mote.Smoke, life: 1.2, size: 0.26, c: SMOKE, drag: 1.4, flow: 0.4 })
        e.spray(9, x, y * 0.7, z, 2.2 + r, 0.7, { r: 2.4, g: 0.8, b: 0.16 }, 0.024, { fall: 6, lift: 1.15 })
        if (!air && this.due(Math.round(x * 2) * 97 + Math.round(z * 2) + 3e6, 0.7)) e.decal(x, z, Decal.Scorch, r * 0.62, 2.6, { r: 1.1, g: 0.25, b: 0.03 }, 0.9, { from: 0.55, grow: 0.12 })
        e.lamp(x, y + 0.5, z, 3.4, { r: 5, g: 1.6, b: 0.35 }, 0.36)
        break
      }
      case SAPPHIRE:
        e.beam([x - dx * 0.3, y, z - dz * 0.3], to, Beam.Cold, 0.13 * big, 0.22, add(c, 1.3, 0.15))
        e.mote({ x, y, z, look: Mote.Flash, life: 0.15, size: 0.5 * big, c: { r: 0.7, g: 1.2, b: 2.2 } })
        e.spray(6, x, y, z, 1.4, 0.6, { r: 0.7, g: 1.0, b: 1.8 }, 0.026, { look: Mote.Flake, fall: 4, lift: 1.0 })
        e.lamp(x, y + 0.3, z, 2.4, { r: 0.7, g: 1.6, b: 4.4 }, 0.4)
        if (!air) this.freeze(x, z, 0.70 + tier * 0.06)
        break
      default:
        // Lightning finds its way, and lights the ground it passes.
        if (this.due(id + 4e6, 0.06)) {
          e.bolt(from, to, 0.070 * big, 0.18, times(c, 1.5), 1, few > 0.6 ? 1 : 0)
          e.lamp((from[0] + x) / 2, 0.8, (from[2] + z) / 2, 2.2, times(c, 1.4), 0.16)
        }
        e.mote({ x, y, z, look: Mote.Flash, life: 0.13, size: 0.40 * big, c: times(c, 1.6) })
        e.spray(3, x, y, z, 1.9, 0.35, times(c, 2), 0.018)
        if (!air && this.due(id + 5e6, 0.6)) e.decal(x, z, Decal.Fern, 0.60 * big, 0.42, times(c, 0.9))
    }
  }

  /** Needles of ice break out of the floor round a place. */
  freeze(x: number, z: number, big: number, life = 1.5): void {
    if (this.ice.length > 170 || this.ice.some((o) => o.t < 1.2 && Math.hypot(o.x - x, o.z - z) < 0.45)) return
    this.e.decal(x, z, Decal.Frost, 0.78 * big, life + 1, { r: 0.10, g: 0.32, b: 1.0 }, 0.8, { from: 1 })
    const n = Math.ceil((3 + big) * this.e.thin)
    const off = Math.random() * 6
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * 6.28 + some(0.25)
      const r = (0.34 + Math.random() * 0.14) * big
      const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.sin(a), 0, -Math.cos(a)), -0.35 - Math.random() * 0.4).multiply(q.setFromAxisAngle(up, Math.random() * 6))
      this.ice.push({ x: x + Math.cos(a) * r, y: -0.02, z: z + Math.sin(a) * r, q: turn, size: big * (0.42 + Math.random() * 0.36), t: 0, wait: i * 0.018, life: life * (0.8 + Math.random() * 0.3), which: i % 3 })
    }
  }

  /** The flash of a critical hit, from the gem that dealt it. `big` from 0 to 1 and a little more. */
  crit(x: number, y: number, z: number, c: RGB, big: number, from: Point): void {
    const { e } = this
    e.mote({ x, y, z, look: Mote.Flash, life: 0.20, size: 0.45 + big * 0.9, c: add(c, 0.7, 0.9) })
    if (big < 0.35) return
    e.beam(from, [x, y, z], Beam.Prism, 0.10 + big * 0.12, 0.26, WHITE)
    e.ring(x, y, z, 0.9 + big * 0.9, 0.36, 0.012 + big * 0.022, true)
    e.spray(5 + big * 14, x, y, z, 2.4 + big * 2.4, 0.5, add(c, 1.2, 0.8), 0.020, { fall: 5, lift: 0.9 })
    e.lamp(x, y + 0.6, z, 2.4 + big * 2, add(c, 3 * big, 2 * big), 0.25)
    if (y < 0.95 && big > 0.7) e.decal(x, z, Decal.Cut, 0.8 + big * 0.7, 1.6, c, 0.9, { turn: Math.atan2(-(z - from[2]), x - from[0]) + 0.5, flat: 0.13 })
  }

  // ---------- In flight ----------

  /** Call after each step of the simulation: finds out where each shot set out. */
  follow(sim: Sim): void {
    const s = sim.shots
    const count = Math.min(sim.shotCount, MOST)
    ;[this.starts, this.spare] = [this.spare, this.starts]
    let ways: Map<number, number[]> | undefined
    for (let i = 0; i < count; i++) {
      const at = i * SHOT
      const old = this.known.get(key(s[at + 1]!, s[at + 2]!)) ?? this.known.get(key(s[at + 3]!, s[at + 4]!))
      if (old !== undefined) {
        for (let j = 0; j < 4; j++) this.starts[i * 4 + j] = this.spare[old * 4 + j]!
        continue
      }
      const [x, y] = [s[at + 1]!, s[at + 2]!]
      if (!ways) {
        ways = new Map()
        for (let k = 0; k < sim.towerCount; k++) {
          const tx = sim.towers[k * TOWER + 3]!
          if (tx < 0) continue
          const [cx, cy] = middle(sim.towers[k * TOWER]!)
          const cell = Math.floor(cy) * 64 + Math.floor(cx)
          ways.set(cell, [...(ways.get(cell) ?? []), cx, cy, tx, sim.towers[k * TOWER + 4]!])
        }
      }
      let way = 0
      for (let row = -1; row < 2; row++) for (let column = -1; column < 2; column++) {
        const list = ways.get((Math.floor(y) + row) * 64 + Math.floor(x) + column)
        if (list) for (let k = 0; k < list.length; k += 4) if (Math.abs(list[k]! - x) < 0.7 && Math.abs(list[k + 1]! - y) < 0.7) way = Math.hypot(list[k + 2]! - x, list[k + 3]! - y)
      }
      this.starts.set([x, y, way, Math.random()], i * 4)
    }
    this.known.clear()
    for (let i = 0; i < count; i++) this.known.set(key(s[i * SHOT + 3]!, s[i * SHOT + 4]!), i)
  }

  /** `near`: close enough to see light gather. */
  draw(sim: Sim, alpha: number, dt: number, near: boolean, stage: Stage): void {
    if (near) for (const s of this.towers.states.values()) this.gather(s, dt)
    const s = sim.shots
    const count = Math.min(sim.shotCount, 420)
    for (let i = 0; i < count; i++) {
      const at = i * SHOT
      const [dx, dy] = [s[at + 3]! - s[at + 1]!, s[at + 4]! - s[at + 2]!]
      this.shot(s[at]!, i, worldX(s[at + 1]! + dx * alpha), worldZ(s[at + 2]! + dy * alpha), dx, dy, dt, count > FULL, stage)
    }
    this.drawIce(dt)
  }

  private shot(kind: number, i: number, x: number, z: number, dx: number, dy: number, dt: number, plain: boolean, stage: Stage): void {
    const { e } = this
    const { voice, tier, light: c } = looks[kind]!
    const [sx, sz] = [worldX(this.starts[i * 4]!), worldZ(this.starts[i * 4 + 1]!)]
    const [whole, seed] = [this.starts[i * 4 + 2]!, this.starts[i * 4 + 3]!]
    const gone = Math.hypot(x - sx, z - sz)
    const share = Math.min(1, gone / (whole > 0.3 ? whole : 2))
    const low = KIND_LOOKS[kind]!.slate ? FLOOR : 0.58 + tier * 0.03
    const aim = this.beasts.heightAt(x, z)
    let y = low + (aim - low) * share
    const from: Point = [sx, low, sz - 0.18]
    const big = 0.78 + Math.min(tier, 6) * 0.07
    const back = (d: number): Point => { const k = Math.min(1, d / Math.max(0.05, gone)); return [x + (from[0] - x) * k, y + (from[1] - y) * k, z + (from[2] - z) * k] }
    const now = shared.uTime.value
    const chance = (rate: number): boolean => !plain && Math.random() < dt * rate * e.thin
    if (i < 200) { const k = voice === RUBY ? 2.2 : 1.6; stage.lamp(x, y, z, 1.9, c.r * k, c.g * k, c.b * k) }
    if (voice === VIOLET) {
      e.beamNow(plain ? back(1.6) : from, [x, y, z], Beam.Lance, 0.12 * big, times(c, 1.4), 1, seed)
      e.moteNow(x, y, z, Mote.Plasma, 0.15 * big, times(c, 1.5), seed)
    } else if (voice === AQUA) {
      e.beamNow(back(0.75), [x, y, z], Beam.Jet, 0.060 * big, times(c, 1.5), 1, seed)
    } else if (voice === DIAMOND) {
      e.beamNow(plain ? back(1.8) : from, [x, y, z], Beam.Prism, 0.11 * big, times(WHITE, 0.9), 0.8, seed)
      e.moteNow(x, y, z, Mote.Glow, 0.34, { r: 0.8, g: 0.9, b: 1.1 })
    } else if (voice === EMERALD) {
      y += Math.min(0.7, whole * 0.14) * 4 * share * (1 - share)
      e.beamNow(back(1.3), [x, y, z], Beam.Whip, 0.12 * big, times(c, 0.95), 1, seed)
      e.moteNow(x, y, z, Mote.Plasma, 0.14 * big, times(c, 1.2), seed)
      if (chance(20)) e.mote({ x, y, z, vx: some(0.2), vz: some(0.2), look: Mote.Drop, life: 0.6, size: 0.032, c: times(c, 0.9), fall: 7 })
    } else if (voice === OPAL) {
      const h = now * 6 + seed * 6
      e.beamNow(back(0.9), [x, y, z], Beam.Whip, 0.09 * big, hue(h + 1.5, 0.9), 1, seed, 1.6)
      e.moteNow(x, y, z, Mote.Plasma, 0.11 * big, hue(h, 1.4), seed)
      if (chance(18)) e.mote({ x, y, z, vy: 0.1, look: Mote.Flake, life: 0.5, size: 0.034, c: hue(h, 1.3), flow: 0.4 })
    } else if (voice === RUBY) {
      const arc = Math.min(1.7, whole * 0.30)
      y += arc * 4 * share * (1 - share)
      const v = Math.hypot(dx, dy) || 1
      const long = Math.min(0.9, gone) * 1.5
      const under = y - arc * 4 * (1 - 2 * share) * Math.min(1, 0.9 / Math.max(0.5, whole))
      e.beamNow([x - (dx / v) * long, under, z - (dy / v) * long], [x, y, z], Beam.Comet, 0.20 * big, FIRE, 1, seed)
      e.moteNow(x, y, z, Mote.Plasma, 0.12 * big, { r: 2.1, g: 0.65, b: 0.10 }, seed)
      if (chance(22)) e.mote({ x, y, z, vx: some(0.4), vy: 0.2, vz: some(0.4), look: Mote.Ember, life: 0.6, size: 0.02, c: { r: 2.2, g: 0.7, b: 0.12 }, fall: 3, flow: 0.6 })
      if (chance(8)) e.mote({ x, y, z, vy: 0.2, look: Mote.Smoke, life: 0.8, size: 0.13, c: SMOKE })
    } else if (voice === SAPPHIRE) {
      e.beamNow(back(plain ? 1.2 : 2.2), [x, y, z], Beam.Cold, 0.12 * big, add(c, 1.2, 0.15), 1, seed)
      e.moteNow(x, y, z, Mote.Glow, 0.28, { r: 0.4, g: 0.8, b: 1.8 })
      if (chance(18)) e.mote({ x, y, z, vx: some(0.3), vz: some(0.3), look: Mote.Flake, life: 0.7, size: 0.022, c: { r: 0.6, g: 0.9, b: 1.6 }, fall: 1 })
    } else {
      e.beamNow(back(1.2), [x, y, z], Beam.Bolt, 0.065 * big, times(c, 1.4), 1, seed + (still ? 0 : Math.floor(now * 26) * 0.13), 0.7)
      e.moteNow(x, y, z, Mote.Glow, 0.32, times(c, 1.5))
    }
  }

  private drawIce(dt: number): void {
    for (const b of this.ices) b.begin()
    this.ice = this.ice.filter((o) => {
      o.t += dt
      const t = o.t - o.wait
      if (t > o.life) return false
      if (t < 0) return true
      const grown = t > 0.20 ? 1 : 1 - (1 - t / 0.20) ** 3
      const going = Math.max(0, (t - o.life + 0.55) / 0.55)
      this.ices[o.which]!.add(p.set(o.x, o.y, o.z), o.size, o.q, ICE, Math.max(0, 0.7 - t * 2.2), 0.05 + 0.95 * grown, going, 0)
      return true
    })
    for (const b of this.ices) b.end()
  }
  warm(): void { for (const b of this.ices) { b.begin(); b.add(p.set(0, 0, 0), 0.5, q.identity(), ICE, 0, 1, 0.1, 0); b.end() } }
}
