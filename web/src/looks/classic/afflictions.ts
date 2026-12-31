// What a creature suffers from, each in a shape and a place of its own so that several can be told apart at once: a
// snowflake and a broken ring on the ground, flames and bubbles round the body, stars over the head, wind under it, a
// ring that closes in. The creature's own colour stays free; frost, cracks and glow on the body are in materials.ts.
import * as THREE from 'three/webgpu'
import { abs, cameraProjectionMatrix, cameraViewMatrix, cos, float, floor, Fn, fract, If, max, mix, mod, positionGeometry, select, sin, smoothstep, varying, vec2, vec3, vec4 } from 'three/tsl'
import { Batch, copy, Stream } from './batch'
import { layered, Look, type Effects } from './effects'
import type { Float, Spill } from './light'
import { beat, clock, STILL } from './materials'
import { Effect } from '../../sim'

const color = (hex: string): THREE.Color => new THREE.Color(hex)
const ICE = color('#bfe8ff')
const VENOM = color('#8dff3a')
const FIRE = color('#ff7a26')

/** The shapes. The first two lie on the ground, the others face the viewer. */
const Shape = { Flake: 0, Ring: 1, Bubbles: 2, Flames: 3, Stars: 4, Wind: 5, Fuse: 6 } as const
/** Half the width of the feet that the shapes are drawn for; others get them bigger or smaller. */
const FOOT = 0.42
/** Seconds of play, or none for who wants less motion: every shape also reads while it stands still. */
const time = (STILL ? float(0.4) : clock) as Float

/** Copy: place, shape; half width and height, how far up on the screen, size; seed, height of the wind, strength, unused. */
function shapeMaterial(): THREE.Material {
  const material = layered(THREE.DoubleSide)
  const [a, b, c] = copy
  const corner = positionGeometry.xy.mul(b.xy)
  const at = corner.mul(b.w)
  const lies = a.w.lessThan(1.5)
  const flat = cameraViewMatrix.mul(vec4(a.x.add(at.x), a.y, a.z.sub(at.y), 1)).xyz
  // Before the body, which reaches further for the great ones, but not before the next creature.
  const facing = cameraViewMatrix.mul(vec4(a.xyz, 1)).xyz.add(vec3(at.x, at.y.add(b.z), b.w.sub(1).max(0).mul(1.5).add(0.5)))
  material.vertexNode = cameraProjectionMatrix.mul(vec4(select(lies, flat, facing), 1))

  const p = varying(corner)
  const shape = varying(a.w)
  const seed = varying(c.x)
  const tall = varying(c.y)
  const strength = varying(c.z)
  const turn = Math.PI * 2
  const random = (n: number): Float => fract(sin(seed.mul(12.9).add(n * 78.2)).mul(43758.5)) as unknown as Float

  const seen = Fn(() => {
    /** Light in rgb, and in a how much of what is behind it hides. */
    const out = vec4(0).toVar()
    If(shape.lessThan(0.5), () => {
      // Six arms with two pairs of twigs, on cold mist.
      const r = p.length()
      const angle = p.y.atan(p.x).add(time.mul(0.25)).add(seed)
      const sixth = turn / 6
      const fold = abs(mod(angle, sixth).sub(sixth / 2))
      const [x, y] = [r.mul(cos(fold)), r.mul(sin(fold))]
      const twig = (from: number, long: number): Float => smoothstep(0.045, 0.018, abs(x.sub(from).mul(0.8).sub(y.mul(0.6)))).mul(smoothstep(long, long - 0.03, y)) as unknown as Float
      const arms = max(max(smoothstep(0.045, 0.02, y), twig(0.4, 0.2)), twig(0.6, 0.15)).mul(smoothstep(0.86, 0.82, r))
      const drift = sin(p.x.mul(7).add(time.mul(1.1)).add(seed)).mul(sin(p.y.mul(8).sub(time.mul(0.8)))).mul(0.25).add(0.75)
      const mist = smoothstep(0.88, 0.25, r).mul(drift)
      out.assign(vec4(vec3(0.16, 0.36, 0.62).mul(mist).mul(0.55).add(vec3(0.62, 0.95, 1.3).mul(arms).mul(0.85)), max(mist.mul(0.35), arms.mul(0.7))))
    }).ElseIf(shape.lessThan(1.5), () => {
      // A shield that has burst: shards of a ring, pointed at their ends, each knocked out of its place and askew.
      const r = p.length()
      const round = p.y.atan(p.x).div(turn).add(0.5).add(seed).mul(5)
      const middle = fract(round).sub(0.5)
      const knocked = fract(sin(floor(mod(round, 5)).add(1).mul(12.9)).mul(437.5))
      const edge = abs(r.sub(0.6).sub(knocked.mul(0.14)).sub(middle.mul(knocked.sub(0.5)).mul(0.6)))
      const thick = float(0.1).sub(abs(middle).mul(0.24))
      const all = smoothstep(thick, thick.sub(0.035), edge).mul(smoothstep(0.43, 0.39, abs(middle)))
      const shine = STILL ? float(1) : sin(time.mul(3).add(seed)).mul(0.18).add(1)
      out.assign(vec4(vec3(0.62, 0.13, 1.3).mul(all).mul(shine), all.mul(0.9)))
    }).ElseIf(shape.lessThan(2.5), () => {
      // Bubbles that rise, swell and burst.
      for (let i = 0; i < 5; i++) {
        const age = fract(time.mul(0.5 + i * 0.05).add(random(i)).add(i * 0.2))
        const x = sin(random(i + 9).mul(turn).add(time.mul(2.2))).mul(0.05).add((i - 2) * 0.17)
        const y = mix(-0.42, 0.6, age)
        const size = random(i + 20).mul(0.05).add(0.07).mul(age.mul(0.5).add(0.65))
        const way = p.sub(vec2(x, y))
        const far = way.length()
        const there = smoothstep(0, 0.12, age).mul(smoothstep(1, 0.94, age))
        const skin = smoothstep(0.034, 0.012, abs(far.sub(size)))
        const inside = smoothstep(size.add(0.01), size.sub(0.01), far)
        const glint = smoothstep(0.035, 0.012, way.sub(vec2(size.mul(-0.4), size.mul(0.4))).length())
        out.addAssign(vec4(vec3(0.42, 1.0, 0.1).mul(skin).add(vec3(0.1, 0.34, 0.03).mul(inside)).add(vec3(0.8, 1, 0.6).mul(glint)), max(skin.mul(0.6), inside.mul(0.35))).mul(there))
      }
    }).ElseIf(shape.lessThan(3.5), () => {
      // Tongues that run up, thin before the body and full beside and above it.
      const [x, y] = [p.x, p.y.add(0.5)]
      const run = time.mul(5.5).add(seed.mul(7))
      const sway = sin(y.mul(6).sub(run)).mul(0.06).mul(y)
      const wave = sin(x.add(sway).mul(17).add(seed)).mul(sin(y.mul(7).sub(run.mul(1.3)).add(x.mul(4)))).mul(0.5).add(sin(x.mul(29).sub(run)).mul(0.2))
      const wide = abs(x.add(sway)).div(smoothstep(-0.35, 0.25, y).mul(0.6).sub(y.mul(0.3)))
      const heat = float(1).sub(wide.mul(wide)).sub(y.mul(0.78)).add(wave.mul(y.mul(0.55).add(0.18)))
      const fire = smoothstep(0.02, 0.3, heat).mul(smoothstep(-0.02, 0.12, y))
      const body = smoothstep(0.75, 1.15, vec2(x.div(0.4), y.sub(0.36).div(0.4)).length())
      const hue = mix(vec3(1.0, 0.1, 0.01), mix(vec3(1.35, 0.42, 0.03), vec3(1.6, 1.15, 0.35), smoothstep(0.35, 0.8, heat)), smoothstep(0.05, 0.4, heat))
      const thick = fire.mul(body.mul(0.88).add(0.03))
      out.assign(vec4(hue.mul(thick), thick.mul(0.55)))
    }).ElseIf(shape.lessThan(4.5), () => {
      // Three stars that go round the head.
      const orbit = abs(vec2(p.x, p.y.div(0.4)).length().sub(0.42))
      out.assign(vec4(vec3(0.7, 0.55, 0.12).mul(smoothstep(0.05, 0.01, orbit)).mul(0.5), 0))
      for (let i = 0; i < 3; i++) {
        const angle = time.mul(3.4).add(i * (turn / 3)).add(seed)
        const near = sin(angle).negate()
        const way = p.sub(vec2(cos(angle).mul(0.42), sin(angle).mul(0.17)))
        const five = abs(fract(way.x.atan(way.y).div(turn).mul(5)).sub(0.5)).mul(2)
        const edge = way.length().sub(near.mul(0.03).add(0.17).mul(mix(0.42, 1, five)))
        const star = smoothstep(0.015, -0.015, edge)
        const rim = smoothstep(0.055, 0.02, edge)
        out.assign(mix(out, vec4(0.03, 0.02, 0, 1), rim.mul(0.8)))
        out.assign(mix(out, vec4(mix(vec3(1.5, 0.95, 0.08), vec3(1.6, 1.4, 0.7), smoothstep(-0.03, -0.09, edge)), 1), star))
      }
    }).ElseIf(shape.lessThan(5.5), () => {
      // Hoops of wind that widen as they climb from the ground to the feet.
      const foot = p.y.add(tall.mul(0.5))
      for (let i = 0; i < 4; i++) {
        const age = fract(time.mul(0.8).add(i / 4).add(seed))
        const wide = mix(0.14, 0.52, age)
        const way = vec2(p.x.sub(sin(age.mul(6).add(seed)).mul(0.05)), foot.sub(age.mul(tall))).div(vec2(wide, wide.mul(0.36)))
        const line = smoothstep(0.24, 0.06, abs(way.length().sub(1)))
        const angle = fract(way.y.atan(way.x).div(turn).add(time.mul(1.7)).add(i * 0.37))
        const gust = line.mul(smoothstep(0, 0.75, angle)).mul(smoothstep(0, 0.15, age)).mul(smoothstep(1, 0.8, age))
        out.addAssign(vec4(vec3(0.72, 0.86, 1.0), 0.6).mul(gust))
      }
    }).Else(() => {
      // A ring that closes in and a flash when it arrives, again and again.
      const r = p.length()
      const run = STILL ? float(0.45) : fract(clock.mul(beat))
      const line = smoothstep(0.07, 0.02, abs(r.sub(mix(0.92, 0.4, run)))).mul(smoothstep(0, 0.3, run))
      const flash = smoothstep(0.92, 0.1, r).mul(STILL ? 0.35 : run.mul(-4).exp())
      out.assign(vec4(vec3(1.5, 0.05, 0.1).mul(line).add(vec3(1.3, 0.1, 0.08).mul(flash)), line.mul(0.5)))
    })
    return out.mul(strength)
  })()
  material.colorNode = seen.rgb
  material.opacityNode = seen.a.clamp(0, 1)
  return material
}

/** Drops of poison on the ground. Copy: x, height, z, birth; radius, life, unused, seed. */
function spotMaterial(): THREE.Material {
  const material = layered(THREE.DoubleSide)
  const [a, b] = copy
  const age = clock.sub(a.w).div(b.y)
  const at = positionGeometry.xy.mul(b.x)
  material.vertexNode = select(age.greaterThanEqual(0).and(age.lessThan(1)), cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(a.x.add(at.x), a.y, a.z.sub(at.y), 1)), vec4(0, 0, -10, 1))
  const p = varying(positionGeometry.xy)
  const seed = varying(b.w)
  const left = varying(age).oneMinus()
  const r = p.length().add(sin(p.y.atan(p.x).mul(3).add(seed)).mul(0.13)).add(0.1)
  const pool = smoothstep(0.95, 0.8, r)
  const rim = smoothstep(0.2, 0.06, abs(r.sub(0.8)))
  const shown = smoothstep(0, 0.45, left)
  material.colorNode = vec3(0.06, 0.24, 0.015).mul(pool).add(vec3(0.26, 0.75, 0.06).mul(rim)).mul(shown)
  material.opacityNode = pool.mul(0.75).mul(shown)
  return material
}

/** Where a creature is and how big. `y` is the height of its feet, `raised` how far it is held in the air, `moved` its way since the last frame. */
export interface Sufferer { x: number; y: number; z: number; foot: number; above: number; raised: number; flies: boolean; seed: number; moved: number }

export class Afflictions {
  readonly meshes: THREE.Mesh[]
  private readonly shapes: Batch
  private readonly spots: Stream
  private readonly spill: Spill
  private strength = 1

  constructor(spill: Spill) {
    this.spill = spill
    this.shapes = new Batch(new THREE.PlaneGeometry(2, 2), shapeMaterial(), 4096)
    this.spots = new Stream(new THREE.PlaneGeometry(2, 2), spotMaterial(), 256)
    this.spots.mesh.renderOrder = 1
    this.shapes.mesh.renderOrder = 3
    this.meshes = [this.spots.mesh, this.shapes.mesh]
  }

  clear(): void { this.spots.clear() }
  /** For so many creatures. More than any wave has would run together to one white band. */
  begin(count: number): void {
    this.shapes.begin()
    this.strength = Math.min(1, 60 / Math.max(1, count)) ** 0.45
  }
  end(): void {
    this.shapes.end()
    this.spots.flush()
  }

  /** `few` is the share of sparks each creature gets, less in a crowd. The shapes are always there. */
  put(one: Sufferer, bits: number, dt: number, few: number, effects: Effects): void {
    const { x, y, z, foot, above, raised, flies, seed } = one
    const grown = 0.55 + 0.45 * (foot / FOOT)
    const has = (bit: number): boolean => (bits & bit) !== 0
    const middle = y + above * 0.4
    const under = flies ? y - 0.2 : y + 0.03
    const shape = (shape: number, at: number, wide: number, high: number, lift = 0, tall = 0, size = grown): void =>
      this.shapes.put(x, at, z, shape, wide, high, lift, size, seed, tall, this.strength, 0, 0, 0, 0, 0)
    const often = (rate: number): boolean => !STILL && Math.random() < dt * rate * few
    const off = (): number => (Math.random() - 0.5) * foot

    if (has(Effect.Slow)) {
      shape(Shape.Flake, under, 0.88, 0.88)
      if (often(5)) effects.particle(x + off() * 2, middle + 0.5, z + off() * 2, off() * 0.4, -0.45, off() * 0.4, ICE, 1.2, 0.12, 1.1, Look.Star, 0, 0, 0.2)
    }
    if (has(Effect.Weakened)) shape(Shape.Ring, under + 0.02, 0.9, 0.9)
    if (has(Effect.Lifted) && raised > 0.2) {
      // Wider than the body that is over it.
      const wide = Math.max(grown, (foot / FOOT) * 1.15)
      shape(Shape.Wind, y - raised * 0.5, 0.65, raised * 0.5 / wide + 0.2, (FOOT - foot) * 0.6, raised * 0.45 / wide, wide)
    }
    if (has(Effect.Marked)) {
      shape(Shape.Fuse, middle, 1, 1)
      const now = STILL ? 0.35 : Math.exp(-4 * ((clock.value * beat) % 1))
      this.spill.add(x, z, 1.7 * grown, now * 1.6, now * 0.12, now * 0.1)
    }
    if (has(Effect.Burn)) {
      shape(Shape.Flames, middle, 0.62, 0.75, 0.1 * grown)
      const flicker = STILL ? 0.8 : 0.75 + Math.sin(clock.value * 17 + seed) * 0.13 + Math.sin(clock.value * 29 + seed * 3) * 0.12
      this.spill.add(x, z, 1.9 * grown, flicker * 0.95, flicker * 0.36, flicker * 0.07)
      if (often(9)) effects.particle(x + off(), middle + 0.3, z + off() - 0.2, off(), 1.2 + Math.random(), off() - 0.4, FIRE, 2, 0.08, 0.7, Look.Glow, -0.8)
    }
    if (has(Effect.Poison)) {
      shape(Shape.Bubbles, middle, 0.6, 0.75, 0.12 * grown)
      if (often(4)) effects.particle(x + off() * 1.6, middle, z + off() * 1.6, off() * 0.6, 0.4, off() * 0.6, VENOM, 1.1, 0.1, 0.5, Look.Glow, 7, 0, 0)
      // One for so much of its way, so that they stay apart.
      if (!flies && raised < 0.2 && Math.random() < one.moved * 2.6 * few) this.spot(x + off() * 1.2, z + off() * 1.2, (0.1 + Math.random() * 0.12) * grown)
    }
    if (has(Effect.Stun)) shape(Shape.Stars, y + above * 0.75, 0.65, 0.42, 0.22 * grown)
  }

  private spot(x: number, z: number, radius: number): void {
    const at = this.spots.add()
    const to = this.spots.values
    to[at] = x; to[at + 1] = 0.025; to[at + 2] = z; to[at + 3] = clock.value
    to[at + 4] = radius; to[at + 5] = 2.2 + Math.random(); to[at + 7] = Math.random() * 6
  }
}
