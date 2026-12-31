// Shots in flight. The simulation only says where each is and was, so this remembers where it set out: that gives the
// trail its length, and lobbed shots their height.
import type * as THREE from 'three/webgpu'
import { worldX, worldZ } from '../../places'
import { ATTACKS } from './attacks'
import { KIND_LOOKS } from '../../content'
import type { Effects } from './effects'
import type { Spill } from './light'
import { middle, SHOT, TOWER, type Sim } from '../../sim'
import { kindColors } from './towers'

const MOST = 2048
/** Height at which a shot leaves its gem. */
const MUZZLE = 0.85
/** The same for a slate. */
const FLOOR = 0.1

const key = (x: number, y: number): number => Math.round(x * 512) * 131072 + Math.round(y * 512)

export class Shots {
  /** From x, y and the whole way it was going to go, by place in the simulation's buffer. */
  private starts = new Float32Array(MOST * 3)
  private spare = new Float32Array(MOST * 3)
  private readonly known = new Map<number, number>()

  /** Call after each step of the simulation. */
  follow(sim: Sim): void {
    const s = sim.shots
    const count = Math.min(sim.shotCount, MOST)
    ;[this.starts, this.spare] = [this.spare, this.starts]
    for (let i = 0; i < count; i++) {
      const at = i * SHOT
      // The second when the buffer was read again without a step in between.
      const old = this.known.get(key(s[at + 1]!, s[at + 2]!)) ?? this.known.get(key(s[at + 3]!, s[at + 4]!))
      if (old !== undefined) for (let j = 0; j < 3; j++) this.starts[i * 3 + j] = this.spare[old * 3 + j]!
      else {
        this.starts[i * 3] = s[at + 1]!
        this.starts[i * 3 + 1] = s[at + 2]!
        this.starts[i * 3 + 2] = ATTACKS[KIND_LOOKS[s[at]!]!.shape]!.lob > 0 ? this.way(sim, s[at + 1]!, s[at + 2]!) : 0
      }
    }
    this.known.clear()
    for (let i = 0; i < count; i++) this.known.set(key(s[i * SHOT + 3]!, s[i * SHOT + 4]!), i)
  }

  /** How far the target of the tower at a place is, or 0 if there is none. */
  private way(sim: Sim, x: number, y: number): number {
    const t = sim.towers
    for (let i = 0; i < sim.towerCount; i++) {
      const at = i * TOWER
      const [column, row] = middle(t[at]!)
      if (Math.abs(column - x) < 0.6 && Math.abs(row - y) < 0.6 && t[at + 3]! >= 0) return Math.hypot(t[at + 3]! - x, t[at + 4]! - y)
    }
    return 0
  }

  draw(sim: Sim, alpha: number, target: number, effects: Effects, spill: Spill): void {
    const s = sim.shots
    const count = Math.min(sim.shotCount, MOST)
    // Many lights at once add up to a glare.
    const dim = Math.min(1, 90 / Math.max(1, count))
    for (let i = 0; i < count; i++) {
      const at = i * SHOT
      const kind = s[at]!
      const look = KIND_LOOKS[kind]!
      const attack = ATTACKS[look.shape]!
      const muzzle = look.slate ? FLOOR : MUZZLE
      const dx = s[at + 3]! - s[at + 1]!
      const dy = s[at + 4]! - s[at + 2]!
      const x = s[at + 1]! + dx * alpha
      const y = s[at + 2]! + dy * alpha
      const gone = Math.hypot(x - this.starts[i * 3]!, y - this.starts[i * 3 + 1]!)
      const whole = this.starts[i * 3 + 2]!
      let height = target + (muzzle - target) * Math.max(0, 1 - gone / 2)
      let climb = 0
      if (whole > 0.5) {
        const share = Math.min(1, gone / whole)
        const top = attack.lob * Math.min(2, whole * 0.35)
        height = muzzle + (target - muzzle) * share + 4 * top * share * (1 - share)
        climb = (4 * top * (1 - 2 * share)) / whole
      }
      const speed = Math.hypot(dx, dy) || 1
      const size = attack.size * (0.85 + look.rank * 0.09)
      const trail = Math.min(attack.trail, gone + 0.05)
      const color: THREE.Color = kindColors[kind]!
      const [wx, wz] = [worldX(x), worldZ(y)]
      effects.shot(wx, height, wz, attack.shot, (-dx / speed) * trail, -climb * trail, (-dy / speed) * trail, size, color)
      spill.add(wx, wz, 1.3, color.r * 0.6 * dim, color.g * 0.6 * dim, color.b * 0.6 * dim)
    }
  }
}
