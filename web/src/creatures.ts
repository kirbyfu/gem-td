// The creatures: how they walk, fly, lean, flinch and die, and what is marked on them.
import * as THREE from 'three/webgpu'
import { abs, cameraProjectionMatrix, cameraViewMatrix, float, floor, Fn, max, min, mix, mod, positionGeometry, smoothstep, step, varying, vec2, vec3, vec4 } from 'three/tsl'
import { Batch, copy } from './batch'
import { worldX, worldZ } from './board'
import { COLOURS } from './content'
import { Look, type Effects } from './effects'
import type { Spill } from './light'
import { STILL } from './marks'
import { clock } from './materials'
import { CREATURE_MODELS, type Models } from './models'
import { CREATURE, Effect, type Sim } from './sim'

const color = (hex: string): THREE.Color => new THREE.Color(hex)
export const plateColors = COLOURS.map((colour) => color(colour.color))

/** How effects on a creature are marked above it, by their bit. The HUD explains them with the same colours. */
export const EFFECT_MARKS = [
  { bit: Effect.Slow, name: 'slow', color: '#62c4ff' },
  { bit: Effect.Poison, name: 'poison', color: '#4fe066' },
  { bit: Effect.Burn, name: 'burning', color: '#ff8a2e' },
  { bit: Effect.Stun, name: 'stunned', color: '#ffe14d' },
  { bit: Effect.Weakened, name: 'takes more damage', color: '#d08bff' },
  { bit: Effect.Lifted, name: 'in the air', color: '#d9ecff' },
  { bit: Effect.Marked, name: 'will blow up', color: '#ff4f6e' },
] as const
const POISON = color('#59e06a')
const FIRE = color('#ff7a26')
const STARS = color('#ffe14d')

/** By look: how high it flies, its size, half the width of its feet, how wide its health bar is and how high above it, strides in a tile. */
interface Build { fly: number; size: number; foot: number; bar: number; above: number; stride: number; bob: number }
const BUILDS: readonly Build[] = [
  { fly: 0, size: 0.98, foot: 0.42, bar: 0.84, above: 0.8, stride: 1.5, bob: 0.02 },
  { fly: 0, size: 0.95, foot: 0.4, bar: 0.8, above: 0.86, stride: 0.95, bob: 0.06 },
  { fly: 0, size: 0.98, foot: 0.56, bar: 0.96, above: 1.05, stride: 1.1, bob: 0.03 },
  { fly: 0, size: 1.05, foot: 0.32, bar: 0.72, above: 0.62, stride: 2.4, bob: 0.03 },
  { fly: 1.35, size: 1.0, foot: 0.42, bar: 0.84, above: 0.5, stride: 0, bob: 0.08 },
  { fly: 1.45, size: 0.95, foot: 0.55, bar: 1.0, above: 0.6, stride: 0, bob: 0.1 },
  { fly: 0, size: 1.2, foot: 1.0, bar: 1.9, above: 2.0, stride: 0.55, bob: 0.03 },
  { fly: 0.12, size: 1.4, foot: 1.2, bar: 2.2, above: 2.4, stride: 0, bob: 0.1 },
]
const BOSS = 6
/** How high a lift takes what walks. */
const LIFT = 1.15

/** Creatures are remembered by the low bits of their number: those alive at once are born close together. */
const SLOTS = 4096
const DYING = 128
const DEATH = 0.62

/** One quad for all that is marked over a creature. Copy: place, half width; health, effects, their number, health a moment ago; height above the place on the screen. */
function barMaterial(): THREE.Material {
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false })
  const [place, state, above] = copy
  // Lifted on the screen and not in the world, where perspective would push it aside.
  const seen = cameraViewMatrix.mul(vec4(place.xyz, 1)).xyz.add(vec3(0, above.x, 0.6))
  const high = float(0.28)
  material.vertexNode = cameraProjectionMatrix.mul(vec4(seen.add(vec3(positionGeometry.x.mul(place.w.add(0.06)), positionGeometry.y.mul(high), 0)), 1))
  const p = varying(vec2(positionGeometry.x.mul(place.w.add(0.06)), positionGeometry.y.mul(high)))
  const wide = varying(place.w)
  const health = varying(state.x)
  const bits = varying(state.y)
  const count = varying(state.z)
  const hurt = varying(state.w)
  const result = Fn(() => {
    // The bar is the lower half, a row of beads for the effects the upper.
    const y = p.y.add(0.13)
    const outside = max(abs(p.x).sub(wide.add(0.03)), abs(y).sub(0.12))
    const inside = max(abs(p.x).sub(wide), abs(y).sub(0.09))
    const back = smoothstep(0.012, -0.004, outside).mul(health.lessThan(0.9995).select(1, 0))
    const at = p.x.div(wide).mul(0.5).add(0.5)
    const full = mix(vec3(0.9, 0.08, 0.05), mix(vec3(0.95, 0.55, 0.04), vec3(0.08, 0.72, 0.2), smoothstep(0.35, 0.7, health)), smoothstep(0.15, 0.4, health))
    const shine = y.mul(3).add(0.95)
    const fill = smoothstep(0.012, -0.004, inside).mul(step(at, health))
    // What it just lost stays white for a moment.
    const lost = smoothstep(0.012, -0.004, inside).mul(step(health, at)).mul(step(at, hurt))
    const color = mix(mix(vec3(0.012, 0.016, 0.028), vec3(1.3, 1.25, 1.1), lost), full.mul(shine), fill).toVar()
    const alpha = back.mul(0.88).toVar()
    const cell = p.x.div(0.17).add(count.mul(0.5))
    const index = floor(cell)
    const off = vec2(cell.fract().sub(0.5).mul(0.17), p.y.sub(0.18)).length()
    const bead = smoothstep(0.072, 0.058, off).mul(step(0, cell)).mul(step(cell, count))
    // The bead's effect is the one with `index` others set before it.
    let before = float(0) as THREE.Node<'float'>
    let bead1 = vec3(0) as unknown as THREE.Node<'vec3'>
    for (const mark of EFFECT_MARKS) {
      const set = floor(mod(bits.div(mark.bit), 2))
      const c = new THREE.Color(mark.color)
      bead1 = bead1.add(vec3(c.r, c.g, c.b).mul(set).mul(step(abs(before.sub(index)), 0.5))) as unknown as THREE.Node<'vec3'>
      before = before.add(set) as unknown as THREE.Node<'float'>
    }
    const core = smoothstep(0.058, 0.044, off)
    color.assign(mix(color, bead1.mul(core).mul(1.15), bead))
    alpha.assign(max(alpha, bead))
    return vec4(color, alpha)
  })()
  material.colorNode = result.rgb
  material.opacityNode = min(result.a, 1)
  return material
}

export class Creatures {
  readonly meshes: THREE.Mesh[]
  private readonly batches: Batch[]
  private readonly bars: Batch
  private readonly spill: Spill
  // What each looks like now, by slot.
  private readonly ids = new Float64Array(SLOTS)
  private readonly bornAt = new Float32Array(SLOTS)
  private readonly hitAt = new Float32Array(SLOTS)
  // A critical hit knocks it: when, which way, how hard.
  private readonly knockAt = new Float32Array(SLOTS).fill(-10)
  private readonly knockX = new Float32Array(SLOTS)
  private readonly knockZ = new Float32Array(SLOTS)
  private readonly x = new Float32Array(SLOTS)
  private readonly z = new Float32Array(SLOTS)
  private readonly yaw = new Float32Array(SLOTS)
  private readonly lean = new Float32Array(SLOTS)
  private readonly gait = new Float32Array(SLOTS)
  /** How high a creature that walks is held in the air. */
  private readonly raised = new Float32Array(SLOTS)
  private readonly shownHealth = new Float32Array(SLOTS)
  /** The dying: look, x, z, yaw, since, colour, height. */
  private readonly dying: { look: number; x: number; z: number; yaw: number; since: number; plate: number; way: number; pushX: number; pushZ: number }[] = []

  constructor(models: Models, material: THREE.Material, spill: Spill) {
    this.spill = spill
    this.batches = CREATURE_MODELS.map((name, look) => new Batch(models(name), material, look < BOSS ? 1024 + DYING : 64, true))
    this.bars = new Batch(new THREE.PlaneGeometry(2, 2), barMaterial(), 1024)
    this.bars.mesh.renderOrder = 12
    this.meshes = [...this.batches, this.bars].map(({ mesh }) => mesh)
  }

  reset(): void {
    this.ids.fill(0)
    this.dying.length = 0
  }

  /** How high above the ground a creature of a look is hit. */
  middle(look: number): number { return BUILDS[look]!.fly + BUILDS[look]!.above * 0.45 }
  foot(look: number): number { return BUILDS[look]!.foot }

  /** Where creature `id` is drawn, or undefined before its first frame. */
  where(id: number): { x: number; z: number; raised: number } | undefined {
    const slot = id % SLOTS
    return this.ids[slot] === id ? { x: this.x[slot]!, z: this.z[slot]!, raised: this.raised[slot]! } : undefined
  }

  flinch(id: number): void {
    const slot = id % SLOTS
    // Under steady fire it blinks now and then, and keeps its colour in between.
    if (this.ids[slot] === id && clock.value - this.hitAt[slot]! > 0.45) this.hitAt[slot] = clock.value
  }

  /** A blow along (dx, dz), only for the eye: it is still where the simulation says. */
  knock(id: number, dx: number, dz: number, force: number): void {
    const slot = id % SLOTS
    if (this.ids[slot] !== id) return
    // Blow upon blow doesn't push it further than the hardest would.
    const now = clock.value
    if (now - this.knockAt[slot]! < 0.15 && force <= Math.hypot(this.knockX[slot]!, this.knockZ[slot]!)) return
    this.knockAt[slot] = now
    this.knockX[slot] = dx * force
    this.knockZ[slot] = dz * force
  }

  die(id: number, look: number, x: number, z: number, plate: number): void {
    if (this.dying.length >= DYING) this.dying.shift()
    const slot = id % SLOTS
    const known = this.ids[slot] === id
    const pushed = known && !STILL && clock.value - this.knockAt[slot]! < 0.1
    this.dying.push({ look, x, z, yaw: known ? this.yaw[slot]! : 0, since: clock.value, plate, way: id % 2 ? 1 : -1, pushX: pushed ? this.knockX[slot]! : 0, pushZ: pushed ? this.knockZ[slot]! : 0 })
    this.ids[slot] = 0
  }

  /** `follow` is how far each goes towards where it is now, below 1 while the picture catches up. */
  draw(sim: Sim, alpha: number, dt: number, follow: number, effects: Effects): void {
    const now = clock.value
    for (const batch of this.batches) batch.begin()
    this.bars.begin()
    const c = sim.creatures
    // Fewer embers for each when there are many.
    const few = Math.min(1, 60 / Math.max(1, sim.creatureCount)) * effects.detail
    for (let i = 0; i < sim.creatureCount; i++) {
      const at = i * CREATURE
      const id = c[at]!
      const look = c[at + 1]!
      const build = BUILDS[look]!
      const dx = c[at + 4]! - c[at + 2]!
      const dz = c[at + 5]! - c[at + 3]!
      const x = worldX(c[at + 2]! + dx * alpha)
      const z = worldZ(c[at + 3]! + dz * alpha)
      const slot = id % SLOTS
      const bits = c[at + 7]!
      const stunned = (bits & Effect.Stun) !== 0
      const health = Math.max(0, c[at + 6]!)
      if (this.ids[slot] !== id) {
        this.ids[slot] = id
        this.bornAt[slot] = now
        this.hitAt[slot] = this.knockAt[slot] = -10
        this.x[slot] = x
        this.z[slot] = z
        this.yaw[slot] = Math.atan2(dx, dz)
        this.lean[slot] = 0
        this.gait[slot] = (id * 0.37) % 1
        this.shownHealth[slot] = health
        this.raised[slot] = 0
      }
      const [oldX, oldZ] = [this.x[slot]!, this.z[slot]!]
      this.x[slot] = oldX + (x - oldX) * follow
      this.z[slot] = oldZ + (z - oldZ) * follow
      const moved = Math.min(1, Math.hypot(this.x[slot]! - oldX, this.z[slot]! - oldZ))
      if (moved > 1e-5) {
        let turn = Math.atan2(dx, dz) - this.yaw[slot]!
        turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2
        const step = turn * (1 - Math.exp(-moved * 7 - dt * 5))
        this.yaw[slot]! += step
        const into = Math.max(-0.4, Math.min(0.4, turn * (build.fly > 1 ? 0.6 : 0.22)))
        this.lean[slot]! += (into - this.lean[slot]!) * (1 - Math.exp(-dt * 7))
      } else this.lean[slot]! *= Math.exp(-dt * 7)
      this.gait[slot]! += build.stride > 0 ? moved * build.stride : stunned ? dt * 0.4 : dt * (look === 5 ? 2.6 : 1.7)
      this.shownHealth[slot]! += (health - this.shownHealth[slot]!) * (1 - Math.exp(-dt * 5))

      this.raised[slot]! += ((bits & Effect.Lifted ? LIFT : 0) - this.raised[slot]!) * (1 - Math.exp(-dt * 5))
      const raised = this.raised[slot]!

      const yaw = this.yaw[slot]!
      const gait = this.gait[slot]!
      const age = now - this.bornAt[slot]!
      const slowBirth = look >= BOSS ? 1.5 : 0.35
      const grown = age < slowBirth ? 1 - (1 - age / slowBirth) ** 3 : 1
      const since = now - this.hitAt[slot]!
      const flash = since < 0.12 ? 1 - since / 0.12 : 0
      const blown = now - this.knockAt[slot]!
      const [knockX, knockZ] = [this.knockX[slot]!, this.knockZ[slot]!]
      const hard = blown < 0.5 ? Math.hypot(knockX, knockZ) : 0
      // Out at once, then back with a swing. The great ones hardly give way.
      const swing = hard === 0 || STILL ? 0 : Math.exp(-blown * 9) * Math.cos(blown * 13) * (look >= BOSS ? 0.35 : 1)
      const blaze = hard === 0 ? 0 : Math.max(0, 1 - blown / (0.09 + hard * 0.07)) * (0.6 + hard * 0.6)
      const size = build.size * grown * (1 + flash * 0.05)
      const wave = build.stride > 0 ? Math.abs(Math.sin(gait * Math.PI * 2)) * build.bob : Math.sin(now * 2.4 + id) * build.bob
      const y = build.fly * grown + raised * (1 + Math.sin(now * 2.1 + id) * 0.06) + (stunned ? 0 : wave) - (stunned && build.fly > 1 ? 0.35 : 0)
      const plate = plateColors[c[at + 8]!]!
      const side = this.lean[slot]! + (stunned ? Math.sin(now * 11 + id) * 0.09 : 0)
      const [px, pz] = [this.x[slot]!, this.z[slot]!]
      this.batches[look]!.put(px + knockX * swing * 0.42, y, pz + knockZ * swing * 0.42, yaw, size * (1 + swing * hard * 0.12), size * (1 - flash * 0.08 - swing * hard * 0.16), Math.cos(yaw) * side + knockX * swing * 0.55, -Math.sin(yaw) * side + knockZ * swing * 0.55, plate.r, plate.g, plate.b, Math.max(flash * 0.6, blaze), gait, 0, bits, id % 97)
      this.spill.shade(px, pz, build.foot * (build.fly > 1 ? 1.1 : 1.45), build.fly > 1 || raised > 0.5 ? 0.35 : 0.62)
      if (look >= BOSS) this.spill.add(px, pz, look === BOSS ? 3 : 5, plate.r * 0.3, plate.g * 0.3, plate.b * 0.3)

      if (health < 1 || bits !== 0) {
        let count = 0
        for (const mark of EFFECT_MARKS) if (bits & mark.bit) count++
        this.bars.put(px, y + build.above * 0.35, pz, build.bar / 2, health, bits, count, this.shownHealth[slot]!, build.above * size * 0.35 + build.foot * 0.62 + 0.12, 0, 0, 0, 0, 0, 0, 0)
      }
      if (bits !== 0) this.fume(px, y, pz, build, bits, dt * few, effects)
    }
    this.drawDying(effects)
    for (const batch of this.batches) batch.end()
    this.bars.end()
  }

  /** What rises from a creature that burns, is poisoned or sees stars. */
  private fume(x: number, y: number, z: number, build: Build, bits: number, dt: number, effects: Effects): void {
    const off = (): number => (Math.random() - 0.5) * build.foot * 1.5
    const high = y + build.above * 0.5
    if (bits & Effect.Burn && Math.random() < dt * 26) effects.particle(x + off(), high + off() * 0.4, z + off(), off() * 0.4, 1 + Math.random(), 0, FIRE, 1.8, 0.13, 0.45, Look.Glow, -1)
    if (bits & Effect.Poison && Math.random() < dt * 7) effects.particle(x + off(), high, z + off(), 0, 0.6 + Math.random() * 0.4, 0, POISON, 0.9, 0.09, 0.7, Look.Bubble)
    if (bits & Effect.Stun && Math.random() < dt * 16) {
      const angle = clock.value * 6 + (Math.random() < 0.5 ? 0 : Math.PI)
      effects.particle(x + Math.cos(angle) * build.foot, y + build.above * 0.92, z + Math.sin(angle) * build.foot, 0, 0, 0, STARS, 1.5, 0.17, 0.4, Look.Star)
    }
  }

  private drawDying(effects: Effects): void {
    const now = clock.value
    let kept = 0
    for (const one of this.dying) {
      const long = one.look >= BOSS ? 1.7 : DEATH
      const share = (now - one.since) / long
      if (share >= 1) continue
      this.dying[kept++] = one
      const { size, fly } = BUILDS[one.look]!
      const plate = plateColors[one.plate]!
      const boss = one.look >= BOSS
      // Thrown up and over, then it falls to dust.
      const over = boss ? Math.sin(share * 40) * 0.06 : Math.min(1, share * 2.4) * 2.7 * one.way
      const hop = boss ? 0 : Math.sin(Math.min(1, share * 2) * Math.PI) * 0.4
      const high = fly > 1 ? fly * (1 - share * share) : 0
      const dust = Math.max(0, (share - 0.25) / 0.75)
      const slid = 1 - (1 - share) ** 3
      this.batches[one.look]!.put(one.x + one.pushX * slid * 1.5, high + hop, one.z + one.pushZ * slid * 1.5, one.yaw, size, size, 0, 0, plate.r, plate.g, plate.b, dust > 0 ? 1 + dust : 1 - share * 3, 0, over, 0, 0)
      if (boss) {
        const power = 1 + share * 4
        this.spill.add(one.x, one.z, 6, plate.r * power, plate.g * power, plate.b * power)
        if (Math.random() < 0.5) effects.particle(one.x + Math.random() - 0.5, 0.6 + Math.random(), one.z + Math.random() - 0.5, (Math.random() - 0.5) * 6, 3 + Math.random() * 3, (Math.random() - 0.5) * 6, plate, 2.4, 0.2, 0.6, Look.Streak, 6, 1)
      }
    }
    this.dying.length = kept
  }
}
