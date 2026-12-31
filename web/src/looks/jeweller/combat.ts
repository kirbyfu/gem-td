// What each stone does with light: on the way, where it lands, and what stays there. When it happens is in feel.ts.
import { KIND_LOOKS } from '../../content'
import { worldX, worldZ } from '../../places'
import { middle, SHOT, TOWER, type Kind, type Sim } from '../../sim'
import type { Creatures } from './creatures'
import { Mark, Ray, Spark, type Effects, type RGB } from './fx'
import { shared } from './light'
import { looks, type Towers } from './towers'

export const VIOLET = 0, AQUA = 1, DIAMOND = 2, EMERALD = 3, OPAL = 4, RUBY = 5, SAPPHIRE = 6, TOPAZ = 7
export const times = (c: RGB, k: number): RGB => ({ r: c.r * k, g: c.g * k, b: c.b * k })
export const HOT: RGB = { r: 3.2, g: 1.25, b: 0.25 }
export const WHITE: RGB = { r: 1, g: 0.97, b: 0.92 }
export type Point = [number, number, number]

const MOST = 2048
/** Shots that are drawn with all their trail; of more there is only the head. */
const FULL = 160
const key = (x: number, y: number): number => Math.round(x * 512) * 131072 + Math.round(y * 512)
/** Where a shot leaves a slate. */
const FLOOR = 0.12
const muzzleOf = (kind: number): number => (KIND_LOOKS[kind]!.slate ? FLOOR : looks[kind]!.seat + 0.15)

export class Combat {
  private starts = new Float32Array(MOST * 4)
  private spare = new Float32Array(MOST * 4)
  private readonly known = new Map<number, number>()
  private readonly effects: Effects
  private readonly towers: Towers
  private readonly creatures: Creatures

  constructor(effects: Effects, towers: Towers, creatures: Creatures) {
    this.effects = effects
    this.towers = towers
    this.creatures = creatures
  }

  /** Where the light leaves a gem or slate. */
  stoneAt(anchor: number, kind: number): Point {
    const s = this.towers.states.get(anchor)
    if (s) return [s.x + Math.sin(s.yaw) * 0.12, looks[s.kind]!.seat + 0.1, s.z + Math.cos(s.yaw) * 0.12]
    const [x, y] = middle(anchor)
    return [worldX(x), muzzleOf(kind), worldZ(y)]
  }

  /** The flash of a critical hit, from the gem that dealt it. */
  crit(x: number, y: number, z: number, light: RGB, big: number, from: Point): void {
    const e = this.effects
    const turn = Math.atan2(-(z - from[2]), x - from[0])
    e.ray(from, [x, y, z], Ray.Prism, 0.16 + big * 0.12, 0.32, WHITE)
    e.spark(x, y, z, 0, 0, 0, 0.26, { r: 3.4, g: 3.3, b: 3.1 }, 0.9 + big * 1.2, Spark.Star)
    if (big >= 0.4) e.mark(x, z, Mark.Fan, 1.0 + big * 1.6, 0.6, WHITE, 0.3 + big * 0.7, { turn, from: 0.4, grow: 0.25 })
    e.mark(x, z, Mark.Ring, 1.0 + big, 0.4, times(light, 0.9))
    e.burst(Math.round(8 + big * 18), x, y, z, 3 + big * 3, 0.55, { r: 2.6, g: 2.4, b: 2.2 }, 0.026)
    e.glow(x, y + 0.7, z, 3 + big * 2, { r: 1, g: 0.97, b: 0.93 }, 2.5 + big * 3, 7)
  }

  /** A hit of a kind on a creature, `few` being the share of sparks. */
  hit(kind: number, x: number, z: number, id: number, few: number, sim: Sim, info: Kind): void {
    const e = this.effects
    const { voice } = KIND_LOOKS[kind]!
    const { light, tier } = looks[kind]!
    const creature = this.creatures.get(id)
    const y = creature ? this.creatures.middle(creature.look) + creature.raised : 0.35
    const air = y > 0.9
    // From the nearest tower of its kind; the event doesn't say which.
    let [from, best]: [Point, number] = [[x, 0.7, z + 1], 99]
    for (let i = 0; i < sim.towerCount; i++) {
      if (sim.towers[i * TOWER + 1] !== kind) continue
      const [c, r] = middle(sim.towers[i * TOWER]!)
      const d = Math.hypot(worldX(c) - x, worldZ(r) - z)
      if (d < best) { best = d; from = [worldX(c), 0.66, worldZ(r)] }
    }
    const [dx, dz] = [(x - from[0]) / (best || 1), (z - from[2]) / (best || 1)]
    this.creatures.flinch(id, dx, dz, voice === RUBY || voice === DIAMOND ? 0.8 : 0.35)
    const n = (count: number): number => Math.ceil(count * few)
    switch (voice) {
      case VIOLET:
        e.ray(from, [x, y, z], Ray.Lance, 0.1, 0.3, times(light, 1.6))
        e.spark(x, y, z, 0, 0, 0, 0.22, times(light, 2.4), 0.8, Spark.Star)
        e.burst(n(8), x, y, z, 2.2, 0.5, times(light, 2.4), 0.024, Spark.Streak, 4)
        e.glow(x, y, z, 2.4, light, 2)
        break
      case AQUA:
        e.burst(n(5), x, y, z, 1.5, 0.45, times(light, 0.9), 0.034, Spark.Drop, 8, 1.1)
        if (!air) e.mark(x + (Math.random() - 0.5) * 0.4, z + (Math.random() - 0.5) * 0.4, Mark.Ripple, 0.45, 0.9, light, 0.8, { from: 0.2 })
        break
      case DIAMOND:
        e.ray(from, [x, y, z], Ray.Prism, 0.1, 0.2, WHITE)
        e.spark(x, y, z, 0, 0, 0, 0.18, { r: 3, g: 3, b: 3 }, 0.75, Spark.Star)
        if (!air) e.mark(x + dx * 0.1, z + dz * 0.1, Mark.Fan, 1.2, 0.5, WHITE, 0.4, { turn: Math.atan2(-dz, dx), from: 0.5 })
        e.burst(n(6), x, y, z, 2.6, 0.35, { r: 2.2, g: 2.3, b: 2.6 }, 0.018)
        e.glow(x, y + 0.5, z, 2.4, WHITE, 2, 14)
        break
      case EMERALD:
        e.burst(n(6), x, y, z, 0.9, 0.7, times(light, 0.6), 0.04, Spark.Drop, 5, 1.2)
        e.burst(n(2), x, y, z, 0.35, 1.2, { r: 0.02, g: 0.10, b: 0.06 }, 0.3, Spark.Smoke, -0.3, 1)
        if (!air) e.mark(x, z, Mark.Verdigris, 0.5 + tier * 0.05, 2.6, light, 0.6)
        e.glow(x, y + 0.3, z, 1.8, light, 1.1)
        break
      case OPAL:
        for (let i = 0; i < n(6); i++) { const h = Math.random() * 6.28; e.burst(1, x, y, z, 1.1, 0.7, { r: 0.8 + Math.cos(h) * 0.7, g: 0.8 + Math.cos(h - 2.1) * 0.7, b: 0.9 + Math.cos(h + 2.1) * 0.7 }, 0.035, Spark.Flake, 0.5, 1) }
        if (!air) e.mark(x, z, Mark.Field, 0.6, 0.6, light, 1.4, { from: 0.3 })
        break
      case RUBY: {
        const reach = Math.max(0.9, Math.min(1.7, info.splash))
        e.spark(x, y, z, 0, 0, 0, 0.2, { r: 3.4, g: 1.9, b: 0.7 }, 0.75 + reach * 0.3, Spark.Star)
        e.burst(n(13), x, y * 0.7, z, 2.3 + reach, 0.75, HOT, 0.03, Spark.Streak, 9, 1.1)
        e.burst(n(3), x, y, z, 0.6, 0.9, { r: 0.10, g: 0.075, b: 0.065 }, 0.42, Spark.Smoke, -0.5, 1)
        if (!air) {
          e.mark(x, z, Mark.Scorch, reach * 0.5, 2.6, HOT, 0.8, { from: 0.5 })
          e.mark(x, z, Mark.Glow, reach * 1.4, 0.45, { r: 1.5, g: 0.45, b: 0.08 }, 1)
        }
        e.glow(x, y + 0.4, z, 3, { r: 1, g: 0.42, b: 0.12 }, 3.2, 6)
        break
      }
      case SAPPHIRE:
        e.burst(n(8), x, y, z, 1.3, 0.7, { r: 0.9, g: 1.3, b: 2.0 }, 0.026, Spark.Flake, 3, 1)
        e.burst(n(1), x, y, z, 0.3, 0.8, { r: 0.07, g: 0.09, b: 0.12 }, 0.36, Spark.Smoke, 0.1, 0.5)
        if (!air) e.mark(x, z, Mark.Frost, 0.55 + tier * 0.06, 1.9, light, 0.8, { from: 1 })
        e.glow(x, y + 0.4, z, 2.2, light, 1.8)
        break
      default:
        e.spark(x, y, z, 0, 0, 0, 0.2, times(light, 2), 0.55, Spark.Star)
        e.burst(n(5), x, y, z, 1.9, 0.35, times(light, 2), 0.022)
        if (best < 8) e.ray(from, [x, y, z], Ray.Thread, 0.06, 0.2, times(light, 1.5))
        e.glow(x, y + 0.4, z, 1.6, light, 1.0)
    }
  }

  /** Call after each step of the simulation: finds out where each shot set out. */
  follow(sim: Sim): void {
    const s = sim.shots
    const count = Math.min(sim.shotCount, MOST)
    ;[this.starts, this.spare] = [this.spare, this.starts]
    for (let i = 0; i < count; i++) {
      const at = i * SHOT
      const old = this.known.get(key(s[at + 1]!, s[at + 2]!)) ?? this.known.get(key(s[at + 3]!, s[at + 4]!))
      if (old !== undefined) for (let j = 0; j < 4; j++) this.starts[i * 4 + j] = this.spare[old * 4 + j]!
      else {
        const [x, y] = [s[at + 1]!, s[at + 2]!]
        let way = 0
        for (let k = 0; k < sim.towerCount; k++) {
          const [c, r] = middle(sim.towers[k * TOWER]!)
          if (Math.abs(c - x) < 0.7 && Math.abs(r - y) < 0.7 && sim.towers[k * TOWER + 3]! >= 0) way = Math.hypot(sim.towers[k * TOWER + 3]! - x, sim.towers[k * TOWER + 4]! - y)
        }
        this.starts.set([x, y, way, Math.random()], i * 4)
      }
    }
    this.known.clear()
    for (let i = 0; i < count; i++) this.known.set(key(s[i * SHOT + 3]!, s[i * SHOT + 4]!), i)
  }

  /** Shots in flight, the shade under things, and the light that falls through the stones. `near` is whether that can be seen. */
  draw(sim: Sim, alpha: number, dt: number, near: boolean): void {
    const e = this.effects
    const t = shared.uTime.value
    for (const s of this.towers.states.values()) {
      const look = looks[s.kind]!
      const seen = 1 - s.back * shared.uAside.value * 0.8
      // The lamp stands up to the left, so what goes through the stone lands to its right.
      if (look.tier >= 1 && near) {
        const far = 0.42 + look.tier * 0.05
        const tint = look.body < 2 ? { r: look.color.r * 0.8 + 0.06, g: look.color.g * 0.8 + 0.06, b: look.color.b * 0.8 + 0.06 } : times(look.light, 0.35)
        e.markNow(s.x + far, s.z + far * 0.62, Mark.Caustic, 0.34 + look.tier * 0.07, tint, ((look.body < 2 ? 0.75 : 0.25) + s.charge * 0.5 + s.flash * 1.4) * seen, s.own, 0.052)
      }
      if (s.charge > 0.3 && look.tier > 1) e.sparkNow(s.x, look.seat + 0.16, s.z, times(look.light, 0.4 * s.charge), 0.42 + look.tier * 0.06, Spark.Glow)
    }

    const s = sim.shots
    const count = Math.min(sim.shotCount, MOST)
    // Many lights at once add up to a glare.
    const dim = Math.min(1, 0.35 + 60 / Math.max(1, count))
    const dust = dt * Math.min(1, 60 / Math.max(1, count)) * e.detail
    for (let i = 0; i < count; i++) {
      const at = i * SHOT
      const kind = s[at]!
      const { voice } = KIND_LOOKS[kind]!
      const { light: own, tier } = looks[kind]!
      const light = times(own, dim)
      const [dx, dy] = [s[at + 3]! - s[at + 1]!, s[at + 4]! - s[at + 2]!]
      const x = worldX(s[at + 1]! + dx * alpha)
      const z = worldZ(s[at + 2]! + dy * alpha)
      const [sx, sz] = [worldX(this.starts[i * 4]!), worldZ(this.starts[i * 4 + 1]!)]
      const [whole, seed] = [this.starts[i * 4 + 2]!, this.starts[i * 4 + 3]!]
      const gone = Math.hypot(x - sx, z - sz)
      const share = whole > 0.3 ? Math.min(1, gone / whole) : Math.min(1, gone / 2)
      const aim = this.creatures.heightAt(x, z)
      const muzzle = muzzleOf(kind)
      let y = muzzle + (aim - muzzle) * share
      const grown = 0.8 + tier * 0.08
      const from: Point = [sx, muzzle, sz]
      if (i >= FULL) { e.sparkNow(x, y, z, times(light, 1.8), 0.2 * grown, Spark.Star); continue }
      if (voice === VIOLET) {
        e.rayNow(from, [x, y, z], Ray.Lance, 0.085 * grown, times(light, 1.5), 1)
        e.sparkNow(x, y, z, times(light, 2.4), 0.3 * grown, Spark.Star)
      } else if (voice === AQUA) {
        const speed = Math.hypot(dx, dy) || 1
        for (let k = 0; k < 2; k++) e.sparkNow(x - (dx / speed) * k * 0.17, y - k * 0.02, z - (dy / speed) * k * 0.17, times(light, 1.2), (0.085 - k * 0.03) * grown, Spark.Drop)
        e.sparkNow(x, y, z, times(light, 0.7), 0.24, Spark.Glow)
        if (Math.random() < dust * 10) e.spark(x, y, z, 0, 0, 0, 0.4, light, 0.022, Spark.Drop, 6)
      } else if (voice === DIAMOND) {
        e.rayNow(from, [x, y, z], Ray.Prism, 0.075 * grown, WHITE, 1)
        e.sparkNow(x, y, z, { r: 2.6, g: 2.7, b: 3 }, 0.34 * grown, Spark.Star)
      } else if (voice === EMERALD) {
        e.rayNow(from, [x, y, z], Ray.Green, 0.12 * grown, times(light, 1.25), 1)
        if (Math.random() < dust * 24) e.spark(x, y, z, 0, 0.2, 0, 0.6, times(light, 0.8), 0.032, Spark.Drop, 6)
      } else if (voice === OPAL) {
        const h = t * 7 + seed * 6
        e.sparkNow(x, y, z, { r: 1 + Math.cos(h), g: 1 + Math.cos(h - 2.1), b: 1.2 + Math.cos(h + 2.1) }, 0.13 * grown, Spark.Drop)
        e.sparkNow(x, y, z, times(light, 1.1), 0.34, Spark.Glow)
        if (Math.random() < dust * 40) e.spark(x, y, z, 0, 0.1, 0, 0.5, { r: 1 + Math.cos(h), g: 1 + Math.cos(h - 2.1), b: 1.2 + Math.cos(h + 2.1) }, 0.03, Spark.Flake)
      } else if (voice === RUBY) {
        // A bead of molten metal, thrown.
        if (whole > 0.5) y += Math.min(1.6, whole * 0.32) * 4 * share * (1 - share)
        e.sparkNow(x, y, z, { r: 1.6, g: 0.5, b: 0.08 }, 0.42 * grown, Spark.Glow)
        e.sparkNow(x, y, z, WHITE, 0.115 * grown, Spark.Bead)
        e.markNow(x, z, Mark.Glow, 0.7, { r: 0.9, g: 0.25, b: 0.05 }, 0.6, 0, 0.014)
        if (Math.random() < dust * 60) e.spark(x, y, z, (Math.random() - 0.5) * 0.7, 0.2, (Math.random() - 0.5) * 0.7, 0.45, HOT, 0.02, Spark.Streak, 6)
      } else if (voice === SAPPHIRE) {
        e.rayNow(from, [x, y, z], Ray.Cold, 0.12 * grown, times(light, 1.5), 0.6)
        e.sparkNow(x, y, z, { r: 1.2, g: 1.7, b: 2.6 }, 0.26 * grown, Spark.Star)
        if (Math.random() < dust * 40) e.spark(x, y, z, (Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4, 0.6, { r: 0.8, g: 1.1, b: 1.7 }, 0.02, Spark.Flake, 1.5)
      } else {
        e.rayNow(from, [x, y, z], Ray.Thread, 0.07 * grown, times(light, 1.6), 1)
        e.sparkNow(x, y, z, times(light, 2), 0.28 * grown, Spark.Star)
      }
    }
  }
}
