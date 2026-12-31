// Gold as it comes in: a small coin and "+3" that rise from where a creature died, or from the gem that found it. Hundreds
// can die in a few seconds, so those near each other in place and time are one number, and none is ever left out of the sum.
import * as THREE from 'three/webgpu'
import { Batch } from './batch'
import { STILL } from './marks'
import { clock } from './materials'
import { COIN, numberMaterial, PLUS, sheet } from './numbers'

const linear = (hex: string, power = 1): THREE.Color => new THREE.Color(hex).multiplyScalar(power)
const TOP = linear('#fff0a0', 1.05)
const BOTTOM = linear('#f5a81c', 1.05)
const BRIGHT = linear('#fffbe6', 1.35)
const RIM = linear('#1c1002')

/** Height of a digit in tiles. The smallest critical hit has 0.54, and is seen first. */
export const Pay = { Kill: 0.42, Found: 0.5 } as const
/** What a sum gains by growing, at most. */
const GROWTH = 0.07
/** Seconds it lasts after the last coin, and longer for what a gem has found. */
const [LIFE, LONGER] = [0.8, 1.6]
/** How far it rises, in tiles. */
const RISE = 1.05
const MOST = 14
/** Kills within so many seconds and tiles of each other are paid as one, for no longer than `RUN`. */
const [MERGE, RUN, NEAR] = [0.4, 0.9, 1.5]

class Sum {
  x = 0; y = 0; z = 0
  value = 0
  size = 0
  since = 0
  /** When it last grew. */
  struck = -100
  until = -100
}

export class Coins {
  readonly mesh: THREE.Mesh
  on = true
  /** Tiles that a digit shrinks or grows with, as the view is zoomed: set by the view. */
  scale = 1
  /** Above 1 at high speed: numbers go sooner, and take in more. */
  haste = 1
  private readonly batch: Batch
  private readonly shown = Array.from({ length: MOST }, () => new Sum())
  private readonly glyphs = new Uint8Array(10)
  private readonly top = new THREE.Color()
  private readonly bottom = new THREE.Color()

  constructor() {
    const { map, high } = sheet()
    this.batch = new Batch(new THREE.PlaneGeometry(1, 1), numberMaterial(map, high), MOST * 16)
    this.mesh = this.batch.mesh
    // Under the critical hits.
    this.mesh.renderOrder = 13
  }

  clear(): void { for (const one of this.shown) one.until = -100 }

  /** Shows gold paid at a place in the world, or adds it to what was just paid beside it. Answers whether a new number began. */
  add(x: number, y: number, z: number, value: number, size: number): boolean {
    if (!this.on || value <= 0) return false
    const now = clock.value
    const reach = NEAR * this.haste
    let free: Sum | undefined
    let near: Sum | undefined
    let nearest = Infinity
    let off = Infinity
    let beside: Sum | undefined
    for (const one of this.shown) {
      if (one.until <= now) {
        free ??= one
        continue
      }
      const far = Math.hypot(one.x - x, one.z - z)
      if (far < nearest) [nearest, near] = [far, one]
      if (one.size === size && far < Math.min(reach, off) && now - one.struck < MERGE && now - one.since < RUN) [off, beside] = [far, one]
    }
    // With no room left it goes to the nearest, however far that is: the sum has to be right.
    const into = beside ?? (free ? undefined : near)
    const one = into ?? free!
    if (!into) {
      one.x = x; one.y = y; one.z = z
      one.value = 0
      one.size = size
      one.since = now
    }
    one.value += value
    one.struck = now
    one.until = now + (size === Pay.Kill ? LIFE : LONGER) / this.haste
    return !into
  }

  draw(): void {
    const now = clock.value
    this.batch.begin()
    for (const one of this.shown) if (one.until > now) this.put(one, now)
    this.batch.end()
  }

  private put(one: Sum, now: number): void {
    const { advances } = sheet()
    const long = (one.size === Pay.Kill ? LIFE : LONGER) / this.haste
    const age = now - one.struck
    const going = Math.max(0, 1 - (one.until - now) / (long * 0.45))
    const alpha = (1 - going * going) * 0.95
    // It leaps out when it begins, and only twitches as it grows.
    const pop = STILL ? 0 : Math.exp(-age * 16) * Math.cos(age * 20) * (one.struck === one.since ? 0.5 : 0.22)
    const high = (one.size + GROWTH * Math.min(1, Math.log10(one.value) / 2)) * this.scale * (1 + pop)
    const lift = (STILL ? 0.5 : RISE * (1 - Math.exp(-(now - one.since) * 2.6)) + 0.15) * this.scale + high / 2
    const white = STILL ? 0 : Math.max(0, 1 - age / 0.12)
    this.top.copy(TOP).lerp(BRIGHT, white)
    this.bottom.copy(BOTTOM).lerp(BRIGHT, white * 0.7)

    let length = 0
    this.glyphs[length++] = COIN
    this.glyphs[length++] = PLUS
    const text = String(Math.round(one.value))
    for (let i = 0; i < text.length && length < 8; i++) this.glyphs[length++] = text.charCodeAt(i) - 48
    let wide = 0
    for (let i = 0; i < length; i++) wide += advances[this.glyphs[i]!]!
    // All outlines first, or each would cover the digit before it.
    for (let fill = 0; fill < 2; fill++) {
      let along = -wide / 2
      for (let i = 0; i < length; i++) {
        const glyph = this.glyphs[i]!
        const own = advances[glyph]!
        if (fill) this.batch.put(one.x, one.y, one.z, high, along + own / 2, lift, glyph, 1, this.top.r, this.top.g, this.top.b, alpha, this.bottom.r, this.bottom.g, this.bottom.b, 0)
        else this.batch.put(one.x, one.y, one.z, high, along + own / 2, lift, glyph, 0, RIM.r, RIM.g, RIM.b, alpha * 0.95, RIM.r, RIM.g, RIM.b, 0)
        along += own
      }
    }
  }
}
