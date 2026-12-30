// Critical hits: how big each is, which gem it came from, and what it does to the picture.
import * as THREE from 'three/webgpu'
import { worldX, worldZ } from './board'
import { Band, Look } from './effects'
import { game, on, sim, view } from './game'
import { STILL } from './marks'
import { clock } from './materials'
import { Size, sizeOf } from './numbers'
import { CELLS, Event, EVENT, middle, TOWER } from './sim'
import { kindColors } from './towers'

const WHITE = new THREE.Color('#ffffff')
const HEAT = new THREE.Color('#ffb347')
/** Added to the force of a blow that kills. */
const KILL = 0.17
const TICKS = 30

/** What a hit that isn't critical deals on average of late. */
let usual = 0
/** The tick at which the tower at an anchor last fired. */
const firedAt = new Float64Array(CELLS).fill(-1e6)

on('start', () => {
  usual = 0
  firedAt.fill(-1e6)
  checked.fill(0)
  nudgedAt = -10
})
export function fired(anchor: number): void { firedAt[anchor] = game.state.tick }
export function hit(damage: number): void { usual = usual === 0 ? damage : usual + (damage - usual) * 0.03 }

/**
 * How big a critical hit is, 0 to 1: by what it multiplies damage with, and by how far it is above what is usual. The
 * second counts for less when the first is low, so that a double hit stays a snap beside weak gems.
 */
export function forceOf(kind: number, damage: number, kill: boolean): number {
  const share = (n: number): number => Math.max(0, Math.min(1, n))
  const multiple = share((Math.log2(sim.kinds[kind]!.crit) - 1) / 2)
  const above = share((Math.log2(damage / Math.max(usual, 1)) - 1) / 3)
  return Math.min(1, multiple * 0.6 + above * (0.19 + 0.26 * multiple) + (kill ? KILL : 0))
}

/** Whether the hit at event `i` killed: its death follows at once. */
export function kills(all: Float32Array, count: number, i: number): boolean {
  const id = all[i * EVENT + 7]!
  for (let j = i + 1; j < count; j++) {
    const event = all[j * EVENT]
    if (event === Event.Died) return all[j * EVENT + 7] === id
    if (event === Event.Hit || event === Event.Fired) return false
  }
  return false
}

/** The anchor of the gem that dealt it, or -1. Events don't say: it is the one whose shot should be arriving now. */
function source(kind: number, x: number, y: number): number {
  const { shotSpeed, range } = sim.kinds[kind]!
  let best = -1
  let nearest = Infinity
  for (let i = 0; i < sim.towerCount; i++) {
    const anchor = sim.towers[i * TOWER]!
    if (sim.towers[i * TOWER + 1] !== kind) continue
    const [column, row] = middle(anchor)
    const far = Math.hypot(column - x, row - y)
    if (far > range + 3) continue
    const off = Math.abs(game.state.tick - firedAt[anchor]! - (shotSpeed > 0 ? far / shotSpeed * TICKS : 0))
    if (off < nearest) [best, nearest] = [anchor, off]
  }
  return best
}

/** Room for so many a second of each size, with a few at once: a crowd has to stay readable. */
const RATES = [9, 9, 6]
const spent = [0, 0, 0]
const checked = [0, 0, 0]
function allowed(size: number): boolean {
  const passed = Math.max(0, clock.value - checked[size]!)
  checked[size] = clock.value
  spent[size] = Math.max(0, spent[size]! - passed * RATES[size]!)
  if (spent[size]! > 2) return false
  spent[size]!++
  return true
}
let nudgedAt = -10

/** Shows a critical hit. Answers its size, for the sound. */
export function crit(kind: number, x: number, y: number, damage: number, id: number, kill: boolean): number {
  const own = kindColors[kind]!
  const force = forceOf(kind, damage, kill)
  const size = sizeOf(force)
  const { creatures, effects, numbers, towers } = view
  const at = creatures.where(id)
  const [wx, wz] = at ? [at.x, at.z] : [worldX(x), worldZ(y)]
  const high = view.airborne ? 1.6 : 0.5
  numbers.pace = game.speed > 2 ? 0.62 : 1
  numbers.add(id, wx, high, wz, damage, force, kill, own)

  const from = source(kind, x, y)
  let [dx, dz] = [0, -1]
  if (from >= 0) {
    const [column, row] = middle(from)
    const far = Math.hypot(x - column, y - row) || 1
    ;[dx, dz] = [(x - column) / far, (y - row) / far]
    towers.surge(from, 0.35 + force * 0.65)
  }
  creatures.knock(id, dx, dz, 0.3 + force * 0.7)
  if (!allowed(size)) return size

  // The cut, along the way of the shot and out behind.
  const long = 1.5 + force * 2.8
  const cut = (turn: number, share: number, tint: THREE.Color, wide: number, wait: number): void => {
    const [ax, az] = [dx * Math.cos(turn) - dz * Math.sin(turn), dx * Math.sin(turn) + dz * Math.cos(turn)]
    const reach = long * share
    effects.slash(wx - ax * reach * 0.42, high + 0.1, wz - az * reach * 0.42, wx + ax * reach * 0.58, high + 0.1, wz + az * reach * 0.58, tint, wide, 0.16 + force * 0.12, wait)
  }
  cut(0, 1, own, 0.17 + force * 0.3, 0)
  if (size === Size.Huge) {
    cut(0.62, 0.75, HEAT, 0.28, 0.035)
    cut(-0.62, 0.75, HEAT, 0.28, 0.05)
  }
  effects.particle(wx, high + 0.1, wz, 0, 0, 0, WHITE, 1.3 + force * 0.5, 0.65 + force * 0.95, 0.1 + force * 0.07, Look.Star)
  effects.particle(wx, high, wz, 0, 0, 0, own, 1.1 + force * 0.4, 0.6 + force * 0.9, 0.15 + force * 0.08)
  // Shards fly on where the shot was going.
  const shards = Math.ceil((5 + force * 20) * effects.detail)
  for (let i = 0; i < shards; i++) {
    const turn = (Math.random() + Math.random() - 1) * 0.75
    const speed = (4 + force * 7) * (0.4 + Math.random() * 0.7)
    effects.particle(wx, high + 0.1, wz, (dx * Math.cos(turn) - dz * Math.sin(turn)) * speed, 0.6 + Math.random() * (1.5 + force * 2.5), (dx * Math.sin(turn) + dz * Math.cos(turn)) * speed,
      i % 3 === 0 ? WHITE : own, 2, (0.07 + force * 0.06) * (0.7 + Math.random() * 0.6), 0.22 + Math.random() * (0.16 + force * 0.25), Look.Streak, 8, 1.3, 2)
  }
  if (size === Size.Small) return size
  effects.ring(x, y, 0.15, 0.9 + force * 1.7, 0.26 + force * 0.14, own, Band.Shock, 0.35 + force * 0.3, 0.9)
  if (size < Size.Huge) return size
  effects.shatter(x, y, high, own, 5 + Math.round(force * 5), 4.2, 0.09, 0.8)
  if (kill) effects.ring(x, y, 0.2, 3.4, 0.5, HEAT, Band.Shock, 0.6, 0.9, 0.05)
  // A breath for the very biggest, seldom, and only for who lets the picture shake.
  if (!STILL && view.shaking > 0 && force > 0.7 && clock.value - nudgedAt > 1.2) {
    nudgedAt = clock.value
    if (game.speed <= 2) view.hold(0.04)
    view.jolt(0.07 + (kill ? 0.05 : 0))
  }
  return size
}
