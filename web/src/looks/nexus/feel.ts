// What moments look like, with weight by how much they mean: a hit is a spark, the Stone of God lights up the whole temple.
// What they sound like is in hear.ts.
import { KIND_LOOKS } from '../../content'
import type { Moments } from '../../look'
import { worldX, worldZ } from '../../places'
import { middle, Shape } from '../../sim'
import { add, FIRE, SMOKE, times, TOPAZ, type Point } from './combat'
import { BOSS } from './beasts'
import { shared, still, type RGB } from './engine'
import { Beam, Decal, Mote } from './energy'
import { flash } from './framing'
import type { NexusPicture } from './picture'
import { looks } from './towers'

const EMBER: RGB = { r: 2.0, g: 1.05, b: 0.35 }
const DUST: RGB = { r: 0.055, g: 0.051, b: 0.047 }
const HURT: RGB = { r: 1.6, g: 0.10, b: 0.04 }
const STAR: RGB = { r: 2.6, g: 2.4, b: 2.1 }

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

export function feelOf(picture: NexusPicture): Moments {
  const { beasts, board, combat, energy: e, numbers, plates, stage: { sim, view }, towers } = picture
  const [flashes, hits, rings, bolts, casts, crits, deaths] = [40, 48, 6, 45, 7, 10, 26].map((rate) => new Allowance(rate)) as [Allowance, Allowance, Allowance, Allowance, Allowance, Allowance, Allowance]
  /** When each tower that strikes all around last sent out its ring. */
  const rung = new Map<number, number>()
  let wait = 0
  let parts: readonly number[] = []

  /** When each creature was last seen to be hit. What a hundred gems do to one great creature mustn't hide it. */
  const struck = new Map<number, number>()
  const seen = (id: number): boolean => {
    const now = shared.uTime.value
    if (now - (struck.get(id) ?? -9) < 0.085) return false
    if (struck.size > 600) struck.clear()
    struck.set(id, now)
    return true
  }

  const lightOf = (kind: number): RGB => looks[kind]!.light
  const at = (x: number, y: number): [number, number] => [worldX(x), worldZ(y)]
  const ring = (x: number, z: number, size: number, life: number, c: RGB, power = 1): void => e.decal(x, z, Decal.Ring, size, life, c, power, { y: 0.05 })
  /** Dust that rolls outwards over the floor. */
  const dust = (x: number, z: number, count: number, speed: number, size: number, c: RGB = DUST): void => {
    if (still) return
    const n = Math.ceil(count * e.thin)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + Math.random() * 0.4
      e.mote({ x: x + Math.cos(a) * 0.35, y: 0.08, z: z + Math.sin(a) * 0.35, vx: Math.cos(a) * speed, vy: 0.12, vz: Math.sin(a) * speed, look: Mote.Smoke, life: 0.8 + Math.random() * 0.5, size, c, drag: 3 })
    }
  }

  /** Something heavy lands: dust from under it, a seal that closes round it. */
  const setDown = (kind: number, x: number, y: number, anchor: number, weight: number): void => {
    const [wx, wz] = at(x, y)
    towers.drop(anchor)
    e.after(0.26, () => {
      dust(wx, wz, 5 + weight * 4, 1.6, 0.24)
      e.spray(4 + weight * 5, wx, 0.12, wz, 2.2, 0.5, times(lightOf(kind), 1.6), 0.022, { lift: 0.8 })
      e.decal(wx, wz, Decal.Seal, 1.0 + weight * 0.12, 1.1, times(lightOf(kind), 1.1), 1, { y: 0.05 })
    })
    picture.later(0.26, () => { e.lamp(wx, 0.7, wz, 3, times(lightOf(kind), 2 + weight * 2), 0.45); if (weight > 1) e.ring(wx, 0.1, wz, 1.6 + weight * 0.4, 0.5, 0.02) })
  }

  /** Crystals become one: it goes dark, and the new one breaks out in light. `size` is 1 for a usual gem. */
  const fusion = (kind: number, x: number, y: number, size: number, after: number): void => {
    const [wx, wz] = at(x, y)
    const light = lightOf(kind)
    const high = looks[kind]!.high + 0.4
    e.after(after, () => {
      e.mote({ x: wx, y: high, z: wz, look: Mote.Flash, life: 0.34, size: 1.5 * size, c: add(light, 1.4, 0.8) })
      ring(wx, wz, 2.0 * size, 0.7, add(light, 1.3, 0.2))
      e.decal(wx, wz, Decal.Seal, 1.35 * size, 1.5, times(light, 1.2), 1, { y: 0.05 })
      if (still) return
      e.beam([wx, 0.2, wz], [wx, 4 + size * 3, wz - 1], Beam.Column, 0.40 * size, 1.0 + size * 0.3, times(light, 1.4))
      e.spray(24 * size, wx, high, wz, 3.4 * size, 0.9, add(light, 1.7, 0.4), 0.026, { fall: 2.5, lift: 1.1, flow: 0.9 })
    })
    picture.later(after, () => {
      e.ring(wx, 0.2, wz, 2.6 * size, 0.6, 0.03 * size)
      e.lamp(wx, 1.0, wz, 4 + size * 1.5, times(light, 9 * size), 0.8)
      picture.jolt(0.09 * size)
      picture.flash(0.03 * size * size)
    })
  }
  /** Embers that rise from a place for a while. */
  const rise = (x: number, y: number, count: number, c: RGB, after: number, long: number): void => {
    if (still) return
    const [wx, wz] = at(x, y)
    e.after(after, () => { for (let i = 0; i < count; i++) e.mote({ x: wx + (Math.random() - 0.5) * 0.9, y: 0.2, z: wz + (Math.random() - 0.5) * 0.9, vy: 1.6 + Math.random() * 3.6, look: Mote.Ember, life: 0.7 + Math.random() * long, size: 0.026, c: i % 3 ? c : EMBER, drag: 0.8, flow: 0.5 }) })
  }
  /** Lightning from a place into the floor all round. */
  const strikes = (x: number, z: number, high: number, reach: number, count: number, c: RGB, life: number): void => {
    if (!still) for (let i = 0; i < count; i++) { const a = (i / count) * 6.28 + Math.random() * 0.5; e.bolt([x, high, z], [x + Math.cos(a) * reach, 0.04, z + Math.sin(a) * reach], 0.05, life, c, 1, 1) }
  }

  const quiet = (): void => {}
  return {
    begin(batch) {
      picture.crowding(batch.crowded)
      wait = still ? 0 : batch.wait
      parts = batch.parts
    },
    end: quiet,

    placed(kind, x, y, anchor) { setDown(kind, x, y, anchor, 0.4 + KIND_LOOKS[kind]!.step * 0.2) },
    kept(kind, x, y, anchor) {
      const { step } = KIND_LOOKS[kind]!
      setDown(kind, x, y, anchor, 1.2 + step * 0.25)
      const [wx, wz] = at(x, y)
      e.after(0.26, () => ring(wx, wz, 1.6 + step * 0.15, 0.7, times(lightOf(kind), 1.2)))
      picture.later(0.26, () => picture.jolt(0.05))
    },
    downgraded(kind, x, y, anchor) {
      const [wx, wz] = at(x, y)
      towers.fuse(anchor, [], 0.18)
      e.spray(10, wx, 0.6, wz, 1.6, 0.7, times(lightOf(kind), 1.5), 0.036, { look: Mote.Flake, fall: 5, lift: 1 })
      e.after(0.18, () => ring(wx, wz, 1.1, 0.45, times(lightOf(kind), 0.8)))
    },
    combined(kind, x, y, anchor) {
      towers.fuse(anchor, parts, wait)
      fusion(kind, x, y, 0.85 + KIND_LOOKS[kind]!.step * 0.08, wait)
    },
    specialMade(kind, x, y, anchor) {
      const [wx, wz] = at(x, y)
      towers.fuse(anchor, parts, wait)
      fusion(kind, x, y, 1.45, wait)
      e.after(wait + 0.08, () => { ring(wx, wz, 4.4, 1.1, add(lightOf(kind), 0.8, 0.15)); e.decal(wx, wz, Decal.Fern, 2.6, 0.9, times(lightOf(kind), 0.9), 1, { y: 0.05 }) })
      rise(x, y, 26, times(lightOf(kind), 1.6), wait, 0.8)
    },
    stoneMade(kind, x, y, anchor) {
      const [wx, wz] = at(x, y)
      const colors = parts.map((part) => lightOf(view.kindAt(part)))
      towers.fuse(anchor, parts, wait)
      fusion(kind, x, y, 2.1, wait)
      e.after(wait + 0.1, () => ring(wx, wz, 14, 2.2, STAR, 0.8))
      e.after(wait + 0.35, () => ring(wx, wz, 8, 1.6, EMBER, 0.9))
      // Light in the colour of each gem that went into it breaks out along the floor, one after another.
      if (!still) for (const [i, color] of colors.entries()) {
        const a = (i / colors.length) * Math.PI * 2 - 1.2
        e.after(wait + i * 0.10, () => {
          e.beam([wx, 0.9, wz], [wx + Math.cos(a) * 11, 0.15, wz + Math.sin(a) * 11], Beam.Lance, 0.34, 1.6, times(color, 1.7))
          e.spray(16, wx, 1, wz, 6, 1.4, times(color, 1.9), 0.045, { look: Mote.Flake, fall: 1.5, lift: 1 })
        })
      }
      if (!still) e.after(wait, () => { e.beam([wx, 0.2, wz], [wx, 16, wz - 4], Beam.Column, 1.5, 3.2, { r: 2.2, g: 1.8, b: 1.3 }); e.decal(wx, wz, Decal.Seal, 3.4, 3.0, { r: 1.3, g: 1.1, b: 0.8 }, 1, { y: 0.05 }) })
      rise(x, y, 90, STAR, wait, 1.8)
      picture.later(wait, () => { picture.jolt(0.35); picture.flash(0.22); e.ring(wx, 0.2, wz, 9, 1.2, 0.07); strikes(wx, wz, 1.4, 3.2, 8, STAR, 0.4); e.lamp(wx, 2.4, wz, 14, { r: 12, g: 10, b: 7.5 }, 2.2) })
    },
    rocked(x, y, anchor) {
      board.drop(anchor, wait)
      // One that goes into the fusion is drawn on its way there.
      if (wait > 0 && !parts.includes(anchor)) towers.linger(anchor, wait)
      e.after(wait, () => dust(...at(x, y), 4, 1.1, 0.24))
    },
    cleared(x, y) {
      const [wx, wz] = at(x, y)
      e.spray(12, wx, 0.2, wz, 2.4, 0.8, { r: 0.10, g: 0.095, b: 0.09 }, 0.07, { look: Mote.Flake, fall: 9, lift: 1 })
      dust(wx, wz, 8, 1.5, 0.32)
    },
    upgraded(kind, x, y, anchor) {
      const [wx, wz] = at(x, y)
      const { step } = KIND_LOOKS[kind]!
      const after = still ? 0 : flash.combine
      towers.fuse(anchor, [], after)
      fusion(kind, x, y, 1.15 + step * 0.28, after)
      e.after(after + 0.08, () => ring(wx, wz, 3 + step * 0.8, 0.9, EMBER, 0.8))
      rise(x, y, 18 + step * 12, times(lightOf(kind), 1.6), after, 0.8)
    },
    /** The dealt crystal lifts off, spins, and breaks open as the one wished for. */
    lucky(kind, dealt, x, y, anchor) {
      const [wx, wz] = at(x, y)
      const after = still ? 0 : flash.special
      towers.fuse(anchor, [], after, dealt)
      fusion(kind, x, y, 1.6, after)
      e.after(after + 0.06, () => { ring(wx, wz, 3.6, 1, EMBER); e.spray(18, wx, 0.8, wz, 3.4, 1.2, EMBER, 0.05, { look: Mote.Flake, fall: 1.5, lift: 1 }) })
      picture.later(after, () => strikes(wx, wz, 1.1, 1.8, 6, add(lightOf(kind), 1.4, 0.3), 0.3))
      rise(x, y, 40, times(lightOf(kind), 1.8), after, 1.2)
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
      e.after(after, () => {
        ring(wx, wz, big ? 2.8 : 1.8, 0.8, times(light, 1.1))
        e.decal(wx, wz, Decal.Fern, big ? 2.4 : 1.5, 0.7, times(light, 0.9), 1, { y: 0.05 })
        e.spray(big ? 26 : 12, wx, 0.1, wz, big ? 4 : 2.8, 0.7, times(light, 1.8), 0.026, { fall: 5 })
        dust(wx, wz, 6, 1.6, 0.26)
      })
      picture.later(after, () => { picture.jolt(big ? 0.13 : 0.06); e.lamp(wx, 0.6, wz, 3.4, times(light, big ? 8 : 4), 0.5) })
    },
    slateTaken: (kind, anchor) => plates.sink(anchor, kind),
    slateMoved(kind, x, y, from, anchor) {
      const [wx, wz] = at(x, y)
      plates.sink(from, kind)
      plates.lay(anchor)
      numbers.follow(from, anchor, wx, wz)
      ring(wx, wz, 1.3, 0.5, lightOf(kind))
      dust(wx, wz, 5, 1.4, 0.24)
    },

    waveStarted(wave) {
      const great = sim.wave(wave).look >= BOSS
      const [wx, wz] = board.start
      board.open = great ? 1.6 : 1
      ring(wx, wz, great ? 5 : 2.8, 0.9, board.rift, great ? 1.2 : 0.8)
      e.spray(great ? 40 : 14, wx, 0.8, wz, 2.8, 0.8, times(board.rift, 1.8), 0.024, { fall: 3, flow: 0.9 })
      e.lamp(wx, 1, wz, 5, times(board.rift, great ? 9 : 4), 0.7)
      if (great) strikes(wx, wz, 2.2, 2.4, 6, times(board.rift, 1.6), 0.35)
      picture.jolt(great ? 0.35 : 0.05)
    },
    finaleStarted() {
      const [wx, wz] = board.start
      board.open = 2
      picture.dim(0.6)
      for (let i = 0; i < 3; i++) e.after(i * 0.25, () => ring(wx, wz, 6 + i * 5, 1.6, i % 2 ? EMBER : board.rift))
      strikes(wx, wz, 2.4, 3.6, 9, times(board.rift, 1.8), 0.6)
      picture.jolt(0.45)
    },
    spawned(look) {
      const [wx, wz] = board.start
      const great = look >= BOSS
      board.open = Math.max(board.open, great ? 2 : 0.6)
      if (!great) return
      picture.jolt(0.45)
      if (look === 7) picture.dim(0.55)
      for (let i = 0; i < 3; i++) e.after(i * 0.2, () => ring(wx, wz, 3 + i * 1.6, 1.1, look === 7 ? EMBER : board.rift))
      dust(wx, wz, 18, 3.2, 0.7)
      strikes(wx, wz, 2.2, 2.8, 8, times(board.rift, 1.7), 0.45)
      e.lamp(wx, 1.5, wz, 7, times(board.rift, 9), 1.4)
    },

    fired(kind, _x, _y, anchor) {
      const { slate, voice } = KIND_LOOKS[kind]!
      const { light } = looks[kind]!
      const { targets, range, cooldown } = sim.kinds[kind]!
      if (slate) plates.light(anchor)
      else towers.fired(anchor, cooldown)
      // One that strikes all around sends out a ring, but not each time, not all of them at once, and faint: full ones are for the selection.
      if (targets >= 1000) {
        const now = shared.uTime.value
        if (now - (rung.get(anchor) ?? -9) < 0.9 || !rings.take()) return
        rung.set(anchor, now)
        const rest = Math.min(1, cooldown / 0.7)
        const [sx, sy, sz] = combat.stoneAt(anchor, kind)
        e.decal(sx, sz, Decal.Ring, Math.min(2.4, Math.max(1, range * 0.6)), 0.45, times(light, 0.14 + rest * 0.16))
        if (voice === TOPAZ && rest > 0.6 && e.thin > 0.5) for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28; const r = 0.6 + Math.random() * 0.7; e.bolt([sx, sy, sz], [sx + Math.cos(a) * r, 0.03, sz + Math.sin(a) * r], 0.035, 0.16, light, 0.9) }
        return
      }
      if (flashes.take()) combat.fired(anchor, kind)
    },
    hit(kind, x, y, id) {
      const one = beasts.get(id)
      if (!seen(id) || !hits.take()) return void beasts.flinch(id, 0, 0, 0.2)
      // Not all in one place on a great one.
      const wide = one ? beasts.foot(one.look) * 0.5 : 0
      const [wx, wz] = one ? [one.x + (Math.random() - 0.5) * wide, one.z + (Math.random() - 0.5) * wide] : at(x, y)
      combat.hit(kind, wx, wz, id, sim, sim.kinds[kind]!)
    },
    crit({ kind, from, x, y, damage, id, kill, force, size }) {
      const one = beasts.get(id)
      const [wx, wz] = one ? [one.x, one.z] : at(x, y)
      const high = one ? beasts.middle(one.look) + one.raised : 0.4
      const source: Point = combat.stoneAt(from, kind)
      const [column, row] = middle(from)
      numbers.hit(from, worldX(column), worldZ(row), KIND_LOOKS[kind]!.slate ? 0.1 : towers.crown(from), damage, force, kill)
      beasts.flinch(id, (wx - source[0]) * 0.15, (wz - source[2]) * 0.15, 0.6 + force)
      if (size === 0 && !crits.take()) return
      combat.crit(wx, high, wz, lightOf(kind), [0, 0.4, 1][size]! + force * 0.2, source)
      if (size === 2) { picture.jolt(0.10 + force * 0.12); picture.flash(0.015 + force * 0.025); picture.hold(0.035) }
    },
    critHeard: quiet,
    beam(kind, x, y, x2, y2) {
      if (!bolts.take()) return
      const [[wx, wz], [tx, tz]] = [at(x, y), at(x2, y2)]
      const high = beasts.heightAt(tx, tz)
      const light = lightOf(kind)
      e.bolt([wx, 0.6, wz], [tx, high, tz], 0.075, 0.20, times(light, 1.5), 1, e.thin > 0.6 ? 1 : 0)
      e.mote({ x: tx, y: high, z: tz, look: Mote.Flash, life: 0.13, size: 0.38, c: times(light, 1.6) })
      e.lamp(tx, high + 0.3, tz, 2, times(light, 2.4), 0.2)
    },
    /** A burst of light round a creature. */
    nova(kind, x, y, radius) {
      if (!rings.take()) return
      const [wx, wz] = at(x, y)
      const light = lightOf(kind)
      ring(wx, wz, Math.max(1, radius), 0.55, times(light, 1.1))
      e.ring(wx, 0.1, wz, Math.max(1, radius), 0.45, 0.018)
      if (!still) for (let i = 0; i < 5; i++) { const a = i * 1.257 + Math.random(); e.beam([wx, 0.5, wz], [wx + Math.cos(a) * radius, 0.1, wz + Math.sin(a) * radius], Beam.Lance, 0.08, 0.28, times(light, 1.4)) }
      e.lamp(wx, 0.9, wz, radius + 1.4, times(light, 5), 0.4)
      e.spray(12, wx, 0.4, wz, 3.4, 0.6, times(light, 1.7), 0.024)
    },
    cast(kind, spell, x, y, x2, y2, anchor) {
      plates.light(anchor)
      if (!casts.take()) return
      const { shape, reach, width } = sim.spells[spell]!
      const light = times(lightOf(kind), 1.3)
      const [[wx, wz], [tx, tz]] = [at(x, y), at(x2, y2)]
      const a = Math.atan2(tz - wz, tx - wx)
      const [dx, dz] = [Math.cos(a), Math.sin(a)]
      e.lamp(wx, 0.8, wz, 3.5, times(light, 4), 0.5)
      if (shape === Shape.Around) {
        ring(wx, wz, reach, 0.7, light)
        e.decal(wx, wz, Decal.Fern, reach, 0.7, times(light, 0.7), 1, { y: 0.05 })
        e.spray(14, wx, 0.2, wz, 5, 0.7, times(light, 1.5), 0.028)
      } else if (shape === Shape.Line) {
        // Something runs on under the floor and breaks out along the way.
        e.beam([wx, 0.12, wz], [wx + dx * reach, 0.12, wz + dz * reach], Beam.Lance, width / 2, 0.55, times(light, 0.7))
        for (let far = 0.8; far < reach; far += 1.2) e.after(far * 0.04, () => e.decal(wx + dx * far, wz + dz * far, Decal.Scorch, width * 0.55, 1.4, times(light, 0.8), 1, { y: 0.05 }))
      } else if (shape === Shape.Cone) {
        for (const off of [-0.55, -0.28, 0, 0.28, 0.55]) e.beam([wx, 0.12, wz], [wx + Math.cos(a + off) * reach, 0.3, wz + Math.sin(a + off) * reach], Beam.Cold, 0.26, 0.45, light)
      } else {
        const high = beasts.heightAt(tx, tz)
        e.bolt([wx, 0.12, wz], [tx, high, tz], 0.09, 0.35, light, 1, 2)
        ring(tx, tz, 1.1, 0.5, light)
        e.mote({ x: tx, y: high, z: tz, look: Mote.Well, life: 0.6, size: 0.7, c: light })
      }
    },
    blast(_, x, y, radius) {
      if (!rings.take()) return
      const [wx, wz] = at(x, y)
      e.mote({ x: wx, y: 0.5, z: wz, look: Mote.Flash, life: 0.26, size: 1.3, c: { r: 2.8, g: 1.2, b: 0.35 } })
      ring(wx, wz, radius, 0.5, { r: 1.3, g: 0.36, b: 0.08 })
      e.ring(wx, 0.1, wz, radius, 0.5, 0.03)
      e.decal(wx, wz, Decal.Scorch, Math.min(1.4, radius * 0.4), 2.6, FIRE, 0.9, { from: 0.4 })
      e.spray(16, wx, 0.4, wz, 5, 0.7, times(FIRE, 1.3), 0.028)
      e.spray(3, wx, 0.4, wz, 0.8, 1.2, SMOKE, 0.4, { look: Mote.Smoke, fall: -0.4 })
      e.lamp(wx, 0.8, wz, radius + 1.4, { r: 7, g: 2.4, b: 0.5 }, 0.4)
    },
    stunned(x, y) {
      const [wx, wz] = at(x, y)
      const high = beasts.heightAt(wx, wz)
      for (let i = 0; i < 2; i++) e.bolt([wx + (Math.random() - 0.5) * 0.7, high + 0.5, wz], [wx + (Math.random() - 0.5) * 0.5, 0.05, wz + (Math.random() - 0.5) * 0.5], 0.035, 0.22, { r: 1.5, g: 1.2, b: 0.45 }, 0.8)
    },
    lifted(kind, x, y) {
      const [wx, wz] = at(x, y)
      ring(wx, wz, 0.95, 0.5, times(lightOf(kind), 1.1))
      rise(x, y, 7, times(lightOf(kind), 1.5), 0, 0.3)
    },

    died(look, x, y, id, gold) {
      const one = beasts.get(id)
      const [wx, wz] = one ? [one.x, one.z] : at(x, y)
      const high = beasts.middle(look) + (one?.raised ?? 0)
      if (gold > 0) numbers.gold(wx, high + 0.2, wz, gold, false)
      const great = look >= BOSS
      beasts.die(id, look, wx, wz, great ? 1 : (deaths.take() ? 1 : 0.35) * e.thin * e.detail)
      if (!great) return
      // Its fire goes out through every crack before it bursts.
      picture.hold(0.14)
      picture.jolt(0.5)
      picture.flash(0.16)
      strikes(wx, wz, 1.4, 3.6, 9, STAR, 0.45)
      e.after(0.13, () => {
        e.mote({ x: wx, y: 1, z: wz, look: Mote.Flash, life: 0.7, size: 3.6, c: STAR })
        e.beam([wx, 0.2, wz], [wx, 12, wz - 3], Beam.Column, 1.2, 2.0, add(one?.coat ?? EMBER, 1.2, 0.5))
        e.spray(70, wx, 1, wz, 5, 1.8, EMBER, 0.034, { fall: 1.5, lift: 1.1, flow: 1 })
        dust(wx, wz, 20, 3.6, 0.8)
      })
      for (let i = 0; i < 4; i++) e.after(i * 0.3, () => ring(wx, wz, 4 + i * 2.4, 1.2, i % 2 ? EMBER : STAR, 0.8))
      e.ring(wx, 0.4, wz, 7, 1.0, 0.07)
      e.lamp(wx, 2, wz, 9, { r: 13, g: 8, b: 4 }, 1.4)
    },
    goldFound(x, y, gold, anchor) {
      const [wx, wz] = at(x, y)
      e.spray(10, wx, 0.6, wz, 1.6, 0.9, EMBER, 0.028, { fall: 5, lift: 1.6 })
      numbers.gold(wx, towers.crown(anchor) + 0.2, wz, gold, true)
    },
    levelled(kind, x, y) {
      const [wx, wz] = at(x, y)
      e.decal(wx, wz, Decal.Seal, 1.1, 0.8, times(lightOf(kind), 1.0), 1, { y: 0.05 })
      rise(x, y, 6, times(lightOf(kind), 1.6), 0, 0.3)
    },
    leaked(x, y) {
      const [wx, wz] = at(x, y)
      picture.jolt(0.25)
      ring(wx, wz, 2.8, 0.8, HURT, 1.2)
      e.ring(wx, 0.1, wz, 3, 0.6, 0.035)
      strikes(wx, wz, 0.7, 1.7, 5, HURT, 0.3)
      e.spray(24, wx, 0.5, wz, 4, 0.7, HURT, 0.032)
      e.lamp(wx, 1.2, wz, 5, { r: 8, g: 0.7, b: 0.3 }, 0.7)
    },
    waveEnded() {
      const [wx, wz] = board.end
      ring(wx, wz, 2.6, 1.1, times(EMBER, 0.45))
    },
    /** The run is through: light goes out from the hearth over the whole board. */
    scored() {
      const [wx, wz] = board.end
      picture.flash(0.10)
      for (let i = 0; i < 4; i++) e.after(i * 0.3, () => ring(wx, wz, 8 + i * 9, 2.4, i % 2 ? EMBER : STAR, 0.7))
      if (still) return
      e.beam([wx, 0.2, wz], [wx, 14, wz - 4], Beam.Column, 1.2, 3.0, EMBER)
      for (const s of towers.states.values()) picture.later(Math.hypot(s.x - wx, s.z - wz) * 0.05, () => { s.flash = 1.4; s.kick = 0.08 })
    },
    /** The last life is gone: the hearth breaks, and the temple goes dark. */
    lost() {
      const [wx, wz] = board.end
      picture.jolt(0.5)
      picture.dim(0.85)
      e.lamp(wx, 1.5, wz, 10, { r: 14, g: 0.8, b: 0.4 }, 2.4)
      for (let i = 0; i < 2; i++) e.after(i * 0.25, () => ring(wx, wz, 5 + i * 6, 1.8, HURT))
      strikes(wx, wz, 0.9, 3.4, 9, HURT, 0.6)
      e.spray(46, wx, 0.6, wz, 5, 1.4, HURT, 0.036, { fall: 3 })
      dust(wx, wz, 14, 2.6, 0.6)
    },
  }
}
