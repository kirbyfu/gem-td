// What moments look like, with weight by how much they mean: a hit is a glint, the Stone of God lights up the whole bench.
// What they sound like is in hear.ts.
import { KIND_LOOKS } from '../../content'
import type { Moments } from '../../look'
import { worldX, worldZ } from '../../places'
import { middle, Shape } from '../../sim'
import { AQUA, DIAMOND, HOT, RUBY, times, TOPAZ, WHITE, type Point } from './combat'
import { flash } from './framing'
import { Mark, Ray, Spark, still, type RGB } from './fx'
import { shared } from './light'
import type { JewellerPicture } from './picture'
import { looks } from './towers'

const GOLD: RGB = { r: 2.2, g: 1.35, b: 0.42 }
const DUST: RGB = { r: 0.09, g: 0.085, b: 0.08 }
const HURT: RGB = { r: 1.6, g: 0.12, b: 0.06 }
const BRASS: RGB = { r: 0.6, g: 0.42, b: 0.2 }
const STAR: RGB = { r: 3, g: 2.9, b: 2.7 }
const BOSS = 6

/** So many a second of a sort may start, and a few at once. A crowd under fire has to stay readable. */
class Allowance {
  private left = 0
  private at = 0
  private readonly rate: number
  constructor(rate: number) { this.rate = rate }
  take(): boolean {
    const now = shared.uTime.value
    this.left = Math.min(this.rate / 5, this.left + Math.max(0, now - this.at) * this.rate)
    this.at = now
    if (this.left < 1) return false
    this.left--
    return true
  }
}

export function feelOf(picture: JewellerPicture): Moments {
  const { board, combat, creatures, effects: e, numbers, plates, stage: { sim, view }, towers } = picture
  const [flashes, hits, rings, bolts, casts, crits] = [new Allowance(45), new Allowance(55), new Allowance(9), new Allowance(60), new Allowance(8), new Allowance(14)] as [Allowance, Allowance, Allowance, Allowance, Allowance, Allowance]
  /** When each tower that strikes all around last sent out its ring. */
  const rung = new Map<number, number>()
  let wait = 0
  let parts: readonly number[] = []

  const lightOf = (kind: number): RGB => looks[kind]!.light
  const at = (x: number, y: number): [number, number] => [worldX(x), worldZ(y)]
  const seat = (kind: number): number => (KIND_LOOKS[kind]!.slate ? 0.1 : looks[kind]!.seat)

  /** Something heavy is set down: dust from under it, a ring of brass, a blink of its own light. */
  const setDown = (kind: number, x: number, y: number, anchor: number, weight: number): void => {
    const [wx, wz] = at(x, y)
    towers.drop(anchor)
    const wait = still ? 0 : 0.26
    e.burst(4 + weight * 3, wx, 0.06, wz, 1.5, 0.6, DUST, 0.24, Spark.Smoke, 0, 0.12, 2.5, [0, 0], wait)
    e.burst(4 + weight * 4, wx, 0.1, wz, 2.2, 0.4, GOLD, 0.02, Spark.Streak, 9, 0.5, 2.2, [0, 0], wait)
    e.mark(wx, wz, Mark.Ring, 0.95 + weight * 0.2, 0.45, times(lightOf(kind), 0.8), 1, { wait })
  }

  /** Stones become one: the light goes, and the new one flashes up. `size` is 1 for a usual gem. */
  const fusion = (kind: number, x: number, y: number, size: number, after: number): void => {
    const [wx, wz] = at(x, y)
    const light = lightOf(kind)
    const high = seat(kind) + 0.2
    const wait = still ? 0 : after
    e.spark(wx, high, wz, 0, 0, 0, 0.35, STAR, 1.5 * size, Spark.Star, 0, 1, 0, wait)
    e.spark(wx, high, wz, 0, 0, 0, 0.5, times(light, 1.3), 2 * size, Spark.Glow, 0, 1, 0, wait)
    e.mark(wx, wz, Mark.Ring, 1.9 * size, 0.7, { r: light.r * 1.6 + 0.3, g: light.g * 1.6 + 0.3, b: light.b * 1.6 + 0.2 }, 1, { y: 0.06, wait })
    if (still) return
    for (let i = 0; i < 6; i++) e.mark(wx, wz, Mark.Fan, 1.7 * size, 1, { r: 1, g: 1, b: 1 }, 0.5, { turn: i * 1.047, from: 0.2, grow: 0.4, y: 0.055, wait })
    e.burst(22 * size, wx, high, wz, 3.4 * size, 0.8, { r: light.r * 2 + 0.6, g: light.g * 2 + 0.5, b: light.b * 2 + 0.4 }, 0.03, Spark.Streak, 4, 1, 2.2, [0, 0], wait)
    e.burst(8 * size, wx, high, wz, 1.8, 1.1, light, 0.05, Spark.Flake, 1.5, 1.2, 2.2, [0, 0], wait)
    picture.later(wait, () => {
      e.glow(wx, 1.4, wz, 4 + size, light, 4 * size, 3)
      picture.jolt(0.09 * size)
      picture.flash(0.035 * size * size)
    })
  }
  /** Sparks of gold that rise from a gem for a while. */
  const shaft = (x: number, y: number, count: number, color: RGB, after: number, long: number): void => {
    if (still) return
    const [wx, wz] = at(x, y)
    for (let i = 0; i < count; i++) e.spark(wx + (Math.random() - 0.5) * 0.8, 0.25, wz + (Math.random() - 0.5) * 0.8, 0, 2 + Math.random() * 4.5, 0, 0.9, i % 3 ? color : GOLD, 0.026, Spark.Streak, 0, 1.2, 0.2, after + Math.random() * long)
  }

  const quiet = (): void => {}
  return {
    begin(batch) {
      e.thin = batch.crowded ? 0.35 : 1
      wait = still ? 0 : batch.wait
      parts = batch.parts
    },
    end: quiet,

    placed(kind, x, y, anchor) { setDown(kind, x, y, anchor, 0.5 + KIND_LOOKS[kind]!.step * 0.25) },
    kept(kind, x, y, anchor) {
      const { step } = KIND_LOOKS[kind]!
      setDown(kind, x, y, anchor, 1 + step * 0.25)
      const [wx, wz] = at(x, y)
      e.mark(wx, wz, Mark.Ring, 1.6 + step * 0.15, 0.7, times(lightOf(kind), 1.3), 1, { wait: still ? 0 : 0.26 })
      picture.later(0.26, () => { e.glow(wx, 1, wz, 3, lightOf(kind), 2.4, 4); picture.jolt(0.04) })
    },
    downgraded(kind, x, y, anchor) {
      const [wx, wz] = at(x, y)
      towers.fuse(anchor, [], 0.18)
      e.burst(9, wx, 0.6, wz, 1.6, 0.7, times(lightOf(kind), 1.6), 0.04, Spark.Flake, 5, 1)
      e.mark(wx, wz, Mark.Ring, 1.1, 0.45, times(lightOf(kind), 0.8), 1, { wait: 0.18 })
    },
    combined(kind, x, y, anchor) {
      towers.fuse(anchor, parts, wait)
      fusion(kind, x, y, 0.8 + KIND_LOOKS[kind]!.step * 0.07, wait)
    },
    specialMade(kind, x, y, anchor) {
      const [wx, wz] = at(x, y)
      towers.fuse(anchor, parts, wait)
      fusion(kind, x, y, 1.4, wait)
      e.mark(wx, wz, Mark.Ring, 4.4, 1.1, times(GOLD, 0.7), 1, { y: 0.065, wait: wait + 0.08 })
      shaft(x, y, 26, GOLD, wait, 0.4)
    },
    stoneMade(kind, x, y, anchor) {
      const [wx, wz] = at(x, y)
      const colors = parts.map((part) => lightOf(view.kindAt(part)))
      towers.fuse(anchor, parts, wait)
      fusion(kind, x, y, 2, wait)
      e.mark(wx, wz, Mark.Ring, 12, 2, times(GOLD, 0.8), 1, { y: 0.065, wait: wait + 0.1 })
      e.mark(wx, wz, Mark.Ring, 7, 1.5, { r: 1.5, g: 1.4, b: 1.2 }, 1, { y: 0.068, wait: wait + 0.3 })
      // A ray in the colour of each gem that went into it.
      if (!still) for (const [i, color] of colors.entries()) {
        const a = (i / colors.length) * Math.PI * 2
        e.ray([wx, 0.9, wz], [wx + Math.cos(a) * 9, 0.3, wz + Math.sin(a) * 9], Ray.Lance, 0.3, 1.5, times(color, 1.6), 0, wait + i * 0.1)
        e.burst(16, wx, 1, wz, 6, 1.3, times(color, 2), 0.05, Spark.Flake, 1.5, 1, 1.6, [0, 0], wait + i * 0.1)
      }
      e.spark(wx, 1, wz, 0, 0, 0, 1.4, { r: 1.5, g: 1.2, b: 0.8 }, 5, Spark.Glow, 0, 1, 0, wait)
      shaft(x, y, 80, GOLD, wait, 1.4)
      picture.later(wait, () => { picture.jolt(0.35); picture.flash(0.3) })
    },
    rocked(x, y, anchor) {
      board.drop(anchor, wait)
      // One that goes into the fusion is drawn on its way there.
      if (wait > 0 && !parts.includes(anchor)) towers.linger(anchor, wait)
      e.burst(4, worldX(x), 0.1, worldZ(y), 1.2, 0.7, DUST, 0.26, Spark.Smoke, 0, 0.3, 2.5, [0, 0], wait + 0.1)
    },
    cleared(x, y) {
      const [wx, wz] = at(x, y)
      e.burst(12, wx, 0.2, wz, 2.4, 0.8, { r: 0.12, g: 0.12, b: 0.13 }, 0.07, Spark.Flake, 9, 1)
      e.burst(9, wx, 0.15, wz, 1.6, 0.9, DUST, 0.34, Spark.Smoke, -0.1, 0.4)
    },
    upgraded(kind, x, y, anchor) {
      const [wx, wz] = at(x, y)
      const { step } = KIND_LOOKS[kind]!
      towers.drop(anchor)
      setDown(kind, x, y, anchor, 1.5)
      fusion(kind, x, y, 1.1 + step * 0.25, still ? 0 : 0.26)
      e.mark(wx, wz, Mark.Ring, 3 + step * 0.7, 0.9, times(GOLD, 0.8), 1, { y: 0.065, wait: still ? 0 : 0.3 })
      shaft(x, y, 18 + step * 12, GOLD, 0.26, 0.5)
    },
    /** The dealt stone lifts off, spins, and flashes up as the one wished for. */
    lucky(kind, dealt, x, y, anchor) {
      const [wx, wz] = at(x, y)
      const after = still ? 0 : flash.special
      towers.fuse(anchor, [], after, dealt)
      fusion(kind, x, y, 1.6, after)
      e.mark(wx, wz, Mark.Ring, 3.6, 1, times(GOLD, 0.9), 1, { y: 0.065, wait: after + 0.06 })
      e.burst(18, wx, 0.8, wz, 3.4, 1.2, GOLD, 0.14, Spark.Star, 1.5, 1, 2, [0, 0], after)
      shaft(x, y, 40, lightOf(kind), after, 0.9)
    },
    wished: quiet, chancesRaised: quiet,

    slateMade(kind, x, y, from, anchor) {
      const [wx, wz] = at(x, y)
      const big = KIND_LOOKS[kind]!.step === 1
      const gems = view.stands(from)
      const old = view.slates.all.get(from)
      const after = gems ? wait : 0
      if (gems) towers.fuse(from, parts, after)
      if (old) plates.sink(from, old.kind)
      plates.lay(anchor, after)
      const light = lightOf(kind)
      e.mark(wx, wz, Mark.Ring, big ? 2.8 : 1.8, 0.8, times(light, 1.2), 1, { y: 0.065, wait: after })
      e.burst(big ? 26 : 12, wx, 0.1, wz, big ? 4 : 2.8, 0.7, big ? GOLD : times(light, 2), 0.028, Spark.Streak, 5, 0.6, 2.2, [0, 0], after)
      e.burst(6, wx, 0.05, wz, 1.6, 0.7, DUST, 0.3, Spark.Smoke, 0, 0.2, 2.5, [0, 0], after)
      picture.later(after, () => { picture.jolt(big ? 0.13 : 0.06); e.glow(wx, 0.6, wz, 3, light, big ? 4 : 2, 4) })
    },
    slateTaken: (kind, anchor) => plates.sink(anchor, kind),
    slateMoved(kind, x, y, from, anchor) {
      const [wx, wz] = at(x, y)
      plates.sink(from, kind)
      plates.lay(anchor)
      numbers.follow(from, anchor, wx, wz)
      e.mark(wx, wz, Mark.Ring, 1.3, 0.5, lightOf(kind), 1, { y: 0.065 })
      e.burst(5, wx, 0.05, wz, 1.4, 0.6, DUST, 0.28, Spark.Smoke, 0, 0.2, 2.5)
    },

    waveStarted(wave) {
      const boss = sim.wave(wave).look >= BOSS
      const [wx, wz] = board.start
      board.open = boss ? 1.5 : 1
      e.mark(wx, wz, Mark.Ring, boss ? 5 : 2.6, 0.9, times(GOLD, 0.7), 1, { y: 0.12 })
      e.burst(boss ? 40 : 14, wx, 0.2, wz, 2.8, 0.7, GOLD, 0.026, Spark.Streak, 5, 1)
      e.glow(wx, 1, wz, 4, { r: 1, g: 0.75, b: 0.4 }, boss ? 6 : 3, 3)
      picture.jolt(boss ? 0.35 : 0.05)
    },
    finaleStarted() {
      const [wx, wz] = board.start
      board.open = 2
      for (let i = 0; i < 3; i++) e.mark(wx, wz, Mark.Ring, 6 + i * 5, 1.6, times(GOLD, 0.9), 1, { y: 0.12, wait: i * 0.25 })
      picture.flash(0.12)
      picture.jolt(0.45)
    },
    spawned(look) {
      const [wx, wz] = board.start
      const boss = look >= BOSS
      board.open = Math.max(board.open, boss ? 2 : 0.7)
      if (!boss) return
      picture.jolt(0.45)
      for (let i = 0; i < 3; i++) e.mark(wx, wz, Mark.Ring, 3 + i * 1.4, 1.1, times(GOLD, 0.8), 1, { y: 0.12, wait: i * 0.2 })
      e.burst(18, wx, 0.2, wz, 3.4, 1.4, DUST, 0.7, Spark.Smoke, 0, 0.3, 2)
      e.burst(50, wx, 0.3, wz, 5, 1, GOLD, 0.035, Spark.Streak, 5, 1)
      e.glow(wx, 1.5, wz, 6, { r: 1, g: 0.7, b: 0.35 }, 8, 2)
    },

    fired(kind, _x, _y, anchor) {
      if (KIND_LOOKS[kind]!.slate) plates.light(anchor)
      else towers.fired(anchor)
      const { voice, slate } = KIND_LOOKS[kind]!
      const { light, tier } = looks[kind]!
      const [sx, sy, sz] = combat.stoneAt(anchor, kind)
      const { targets, range, cooldown } = sim.kinds[kind]!
      // One that strikes all around sends out a ring, but not each time and not all of them at once.
      if (targets >= 1000) {
        const now = shared.uTime.value
        if (now - (rung.get(anchor) ?? -9) < 0.8 || !rings.take()) return
        rung.set(anchor, now)
        const rest = Math.min(1, cooldown / 0.7)
        e.mark(sx, sz, Mark.Ring, Math.max(1.2, range), 0.6, times(light, 0.18 + rest * 0.25), 1, { y: 0.055 })
        if (voice === TOPAZ && rest > 0.6) for (let i = 0; i < 8; i++) { const a = i * 0.785 + anchor; e.ray([sx, sy, sz], [sx + Math.sin(a) * range * 0.9, 0.06, sz + Math.cos(a) * range * 0.9], Ray.Thread, 0.045, 0.24, times(light, 0.65)) }
        return
      }
      if (!flashes.take()) return
      e.spark(sx, sy + 0.08, sz, 0, 0, 0, 0.16, times(light, 1.3), (slate ? 0.4 : 0.38 + tier * 0.08) * 1.1, Spark.Star)
      if (tier >= 3) e.glow(sx, sy + 0.5, sz, 2.4, light, 0.8 + tier * 0.2, 12)
      if (voice === RUBY) e.burst(4, sx, sy, sz, 1.6, 0.4, HOT, 0.02, Spark.Streak, 7, 1)
      if (voice === DIAMOND || voice === AQUA) e.mark(sx + 0.2, sz + 0.2, Mark.Caustic, 0.8, 0.35, times(light, 0.8), 1, { y: 0.055 })
    },
    hit(kind, x, y, id) {
      const one = creatures.get(id)
      if (!hits.take()) return void creatures.flinch(id, 0, 0, 0.3)
      const [wx, wz] = one ? [one.x, one.z] : at(x, y)
      combat.hit(kind, wx, wz, id, e.thin, sim, sim.kinds[kind]!)
    },
    crit({ kind, from, x, y, damage, id, kill, force, size }) {
      const one = creatures.get(id)
      const [wx, wz] = one ? [one.x, one.z] : at(x, y)
      const high = one ? creatures.middle(one.look) + one.raised : 0.4
      const source: Point = combat.stoneAt(from, kind)
      const [column, row] = middle(from)
      numbers.hit(from, worldX(column), worldZ(row), KIND_LOOKS[kind]!.slate ? 0.1 : towers.crown(from), damage, force, kill)
      creatures.flinch(id, (wx - source[0]) * 0.15, (wz - source[2]) * 0.15, 0.6 + force)
      if (size === 0 && !crits.take()) return
      combat.crit(wx, high, wz, lightOf(kind), [0, 0.4, 1][size]! + force * 0.2, source)
      if (size === 2) { picture.jolt(0.12 + force * 0.12); picture.flash(0.02 + force * 0.03); picture.hold(0.035) }
    },
    critHeard: quiet,
    beam(kind, x, y, x2, y2) {
      if (!bolts.take()) return
      const [[wx, wz], [tx, tz]] = [at(x, y), at(x2, y2)]
      const high = creatures.heightAt(tx, tz)
      const light = lightOf(kind)
      e.ray([wx, 0.55, wz], [tx, high, tz], KIND_LOOKS[kind]!.voice === DIAMOND ? Ray.Prism : Ray.Thread, 0.1, 0.24, times(light, 1.8))
      e.burst(3, tx, high, tz, 1.8, 0.35, times(light, 2), 0.02)
    },
    /** A burst of light round a creature. */
    nova(kind, x, y, radius) {
      if (!rings.take()) return
      const [wx, wz] = at(x, y)
      const light = lightOf(kind)
      e.mark(wx, wz, Mark.Ring, Math.max(1, radius), 0.6, times(light, 1.3))
      if (!still) for (let i = 0; i < 6; i++) { const a = i * 1.047 + Math.random(); e.ray([wx, 0.5, wz], [wx + Math.cos(a) * radius, 0.1, wz + Math.sin(a) * radius], Ray.Prism, 0.09, 0.28, WHITE) }
      e.glow(wx, 0.9, wz, radius + 1, light, 3, 6)
      e.burst(14, wx, 0.4, wz, 3.6, 0.6, times(light, 2), 0.028)
    },
    cast(kind, spell, x, y, x2, y2, anchor) {
      plates.light(anchor)
      if (!casts.take()) return
      const { shape, reach, width } = sim.spells[spell]!
      const light = times(lightOf(kind), 1.4)
      const [[wx, wz], [tx, tz]] = [at(x, y), at(x2, y2)]
      const a = Math.atan2(tz - wz, tx - wx)
      e.glow(wx, 0.8, wz, 3.5, lightOf(kind), 3, 5)
      if (shape === Shape.Around) {
        e.mark(wx, wz, Mark.Ring, reach, 0.7, light, 1, { y: 0.065 })
        e.burst(16, wx, 0.2, wz, 5, 0.7, times(light, 1.5), 0.03)
      } else if (shape === Shape.Line) {
        // A wave that rolls along it.
        e.ray([wx, 0.15, wz], [wx + Math.cos(a) * reach, 0.15, wz + Math.sin(a) * reach], Ray.Lance, width / 2, 0.55, times(light, 0.8))
        for (let far = 0.8; far < reach; far += 1.1) e.mark(wx + Math.cos(a) * far, wz + Math.sin(a) * far, Mark.Ring, width / 2, 0.4, light, 0.8, { y: 0.065, wait: still ? 0 : far * 0.04 })
      } else if (shape === Shape.Cone) {
        for (const off of [-0.6, -0.3, 0, 0.3, 0.6]) e.ray([wx, 0.12, wz], [wx + Math.cos(a + off) * reach, 0.3, wz + Math.sin(a + off) * reach], Ray.Prism, 0.12, 0.4, WHITE)
      } else {
        const high = creatures.heightAt(tx, tz)
        e.ray([wx, 0.12, wz], [tx, high, tz], Ray.Thread, 0.12, 0.35, light)
        e.mark(tx, tz, Mark.Ring, 1.1, 0.5, light)
        e.burst(8, tx, high, tz, 1.5, 0.7, light, 0.09, Spark.Star, 0, 1)
      }
    },
    blast(_, x, y, radius) {
      if (!rings.take()) return
      const [wx, wz] = at(x, y)
      e.spark(wx, 0.5, wz, 0, 0, 0, 0.3, { r: 3.4, g: 1.6, b: 0.6 }, 1.6, Spark.Star)
      e.mark(wx, wz, Mark.Ring, radius, 0.5, { r: 1.6, g: 0.5, b: 0.14 })
      e.mark(wx, wz, Mark.Scorch, Math.min(1.4, radius * 0.4), 3, HOT, 1, { from: 0.4 })
      e.burst(16, wx, 0.4, wz, 5, 0.7, HOT, 0.03, Spark.Streak, 6, 0.8)
      e.glow(wx, 0.8, wz, radius + 1, { r: 1, g: 0.45, b: 0.15 }, 4, 5)
    },
    stunned(x, y) {
      const [wx, wz] = at(x, y)
      const high = creatures.heightAt(wx, wz)
      e.burst(5, wx, high + 0.35, wz, 1, 0.5, { r: 2, g: 1.7, b: 0.8 }, 0.09, Spark.Star, 0, 0.3)
    },
    lifted(kind, x, y) {
      const [wx, wz] = at(x, y)
      e.mark(wx, wz, Mark.Ring, 0.9, 0.5, times(lightOf(kind), 1.2))
      shaft(x, y, 7, times(lightOf(kind), 1.6), 0, 0.2)
    },

    died(look, x, y, id, gold) {
      const one = creatures.get(id)
      const [wx, wz] = one ? [one.x, one.z] : at(x, y)
      const high = creatures.middle(look) + (one?.raised ?? 0)
      if (gold > 0) numbers.gold(wx, high + 0.2, wz, gold, false)
      creatures.die(id, look, wx, wz, e.thin * e.detail)
      if (look < BOSS) return
      picture.hold(0.14)
      picture.jolt(0.5)
      picture.flash(0.2)
      e.spark(wx, 1, wz, 0, 0, 0, 0.7, STAR, 4, Spark.Star)
      e.spark(wx, 1, wz, 0, 0, 0, 0.9, { r: 1.6, g: 1.0, b: 0.5 }, 4, Spark.Glow)
      for (let i = 0; i < 4; i++) e.mark(wx, wz, Mark.Ring, 4 + i * 2, 1.1, i % 2 ? times(GOLD, 0.8) : { r: 1.3, g: 1.3, b: 1.4 }, 1, { wait: still ? 0 : i * 0.3 })
      if (!still) for (let i = 0; i < 8; i++) e.mark(wx, wz, Mark.Fan, 3.4, 1.4, WHITE, 0.8, { turn: i * 0.785, from: 0.2, grow: 0.5 })
      e.burst(60, wx, 1, wz, 4, 1.8, GOLD, 0.12, Spark.Star, 1.5, 1.2, 1.4)
      e.glow(wx, 2, wz, 8, { r: 1, g: 0.7, b: 0.35 }, 10, 2)
    },
    goldFound(x, y, gold, anchor) {
      const [wx, wz] = at(x, y)
      e.burst(9, wx, 0.6, wz, 1.6, 0.9, GOLD, 0.03, Spark.Drop, 6, 2)
      numbers.gold(wx, towers.crown(anchor) + 0.2, wz, gold, true)
    },
    levelled(kind, x, y) {
      const [wx, wz] = at(x, y)
      e.mark(wx, wz, Mark.Ring, 1.2, 0.6, times(lightOf(kind), 0.9))
      e.burst(5, wx, 0.8, wz, 1.4, 0.8, GOLD, 0.09, Spark.Star, 0, 1.2)
    },
    leaked(x, y) {
      const [wx, wz] = at(x, y)
      picture.jolt(0.25)
      e.mark(wx, wz, Mark.Ring, 2.6, 0.8, HURT, 1.3, { y: 0.16 })
      e.burst(26, wx, 0.5, wz, 4, 0.7, HURT, 0.034, Spark.Streak, 5, 1)
      e.glow(wx, 1.2, wz, 4, { r: 1, g: 0.1, b: 0.06 }, 5, 4)
    },
    waveEnded() {
      const [wx, wz] = board.end
      e.mark(wx, wz, Mark.Ring, 2.4, 1, BRASS, 1, { y: 0.16 })
    },
    /** The run is through: light goes out from the watch over the whole board. */
    scored() {
      const [wx, wz] = board.end
      picture.flash(0.12)
      for (let i = 0; i < 4; i++) e.mark(wx, wz, Mark.Ring, 8 + i * 9, 2.4, i % 2 ? times(GOLD, 0.8) : { r: 1.2, g: 1.2, b: 1.3 }, 1, { y: 0.16, wait: still ? 0 : i * 0.3 })
      if (!still) for (const s of towers.states.values()) picture.later(Math.hypot(s.x - wx, s.z - wz) * 0.05, () => { s.flash = 1.6; s.kick = 0.1 })
    },
    /** The last life is gone: red light, and the bench goes dark for a moment. */
    lost() {
      const [wx, wz] = board.end
      picture.jolt(0.5)
      picture.light.hush.value = 0.85
      e.glow(wx, 1.5, wz, 9, { r: 1, g: 0.08, b: 0.05 }, 9, 1)
      for (let i = 0; i < 2; i++) e.mark(wx, wz, Mark.Ring, 5 + i * 6, 1.8, HURT, 1, { y: 0.16, wait: i * 0.25 })
      e.burst(40, wx, 0.5, wz, 5, 1.2, HURT, 0.04, Spark.Streak, 4, 1)
    },
  }
}
