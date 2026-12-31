// Critical hits: what each does to the picture. The number stands over the gem that dealt it, the blow
// itself is at the creature.
import * as THREE from 'three/webgpu'
import { worldX, worldZ } from '../../places'
import { Band, Look } from './effects'
import { Size, type Crit } from '../../look'
import { STILL } from './marks'
import { clock } from './materials'
import { middle } from '../../sim'
import { picture, view } from './stage'
import { kindColors } from './towers'

const WHITE = new THREE.Color('#ffffff')
const HEAT = new THREE.Color('#ffb347')
/** How far a slate reaches up on the screen from its middle, in tiles. */
const PLATE = 0.9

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

/** Forgets the last run. */
export function reset(): void {
  checked.fill(0)
  nudgedAt = -10
}

export function crit({ kind, x, y, damage, id, kill, from, force, size }: Crit): void {
  const own = kindColors[kind]!
  const { creatures, effects, numbers, towers } = picture
  const at = creatures.where(id)
  const [wx, wz] = at ? [at.x, at.z] : [worldX(x), worldZ(y)]
  const high = view.airborne ? 1.6 : 0.5
  numbers.pace = view.speed > 2 ? 0.62 : 1
  const [column, row] = middle(from)
  const plate = view.slates.all.get(from)
  numbers.add(from, worldX(column), worldZ(row), plate ? PLATE : towers.crown(from), damage, force, kill, own)

  const far = Math.hypot(x - column, y - row) || 1
  const [dx, dz] = [(x - column) / far, (y - row) / far]
  towers.surge(from, 0.35 + force * 0.65)
  creatures.knock(id, dx, dz, 0.3 + force * 0.7)
  if (!allowed(size)) return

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
  if (size === Size.Small) return
  effects.ring(x, y, 0.15, 0.9 + force * 1.7, 0.26 + force * 0.14, own, Band.Shock, 0.35 + force * 0.3, 0.9)
  if (size < Size.Huge) return
  effects.shatter(x, y, high, own, 5 + Math.round(force * 5), 4.2, 0.09, 0.8)
  if (kill) effects.ring(x, y, 0.2, 3.4, 0.5, HEAT, Band.Shock, 0.6, 0.9, 0.05)
  // A breath for the very biggest, seldom, and only for who lets the picture shake.
  if (!STILL && picture.shaking > 0 && force > 0.7 && clock.value - nudgedAt > 1.2) {
    nudgedAt = clock.value
    if (view.speed <= 2) picture.hold(0.04)
    picture.jolt(0.07 + (kill ? 0.05 : 0))
  }
}
