// The creatures: a walk with weight, a flinch, cracks through which the light inside shows, what ails them, and how they burst.
import * as THREE from 'three'
import { COLOURS } from '../../content'
import { worldX, worldZ } from '../../places'
import { COLUMNS, CREATURE, Effect, ROWS, type Sim } from '../../sim'
import { lin, shader, shared, still, type RGB, type Stage } from './engine'
import { Decal, Mote, type Energy } from './energy'
import { Sign, type Signs } from './signs'
import type { Baked, Batch } from './stock'

const MODELS = ['walker', 'runner', 'heavy', 'mite', 'glider', 'great', 'colossus', 'endless']
export const BOSS = 6
/** Size, strides in a tile, how far the body rises, height of flight, height of the bar over it, half its width, radius of its shade, height of its middle. */
interface Build { size: number; stride: number; bounce: number; fly: number; bar: number; wide: number; foot: number; mid: number }
const BUILD: readonly Build[] = [
  { size: 1.06, stride: 1.5, bounce: 0.02, fly: 0, bar: 0.62, wide: 0.34, foot: 0.50, mid: 0.24 },
  { size: 1.0, stride: 1.05, bounce: 0.045, fly: 0, bar: 0.86, wide: 0.32, foot: 0.50, mid: 0.38 },
  { size: 0.88, stride: 1.05, bounce: 0.035, fly: 0, bar: 0.98, wide: 0.42, foot: 0.66, mid: 0.42 },
  { size: 1.12, stride: 2.4, bounce: 0.018, fly: 0, bar: 0.52, wide: 0.26, foot: 0.34, mid: 0.22 },
  { size: 1.0, stride: 0, bounce: 0, fly: 1.25, bar: 0.42, wide: 0.36, foot: 0.55, mid: 0 },
  { size: 0.92, stride: 0, bounce: 0, fly: 1.4, bar: 0.5, wide: 0.46, foot: 0.8, mid: 0.05 },
  { size: 0.95, stride: 0.55, bounce: 0.05, fly: 0, bar: 1.9, wide: 0.95, foot: 1.2, mid: 0.8 },
  { size: 1.28, stride: 0.42, bounce: 0.05, fly: 0, bar: 3.2, wide: 1.3, foot: 1.7, mid: 1.1 },
]
/** The wave's colour as light from inside a body. */
export const COATS = COLOURS.map(({ color }, i) => {
  const c = new THREE.Color(color)
  const most = Math.max(c.r, c.g, c.b)
  const least = Math.min(c.r, c.g, c.b) * (i === 2 ? 0.2 : i > 7 ? 0.5 : 0.85)
  return lin((c.r - least) / (most - least), (c.g - least) / (most - least), (c.b - least) / (most - least))
})
const [FROST, WEAK, LIFT, VENOM, FIRE, STUN, FUSE] = [lin(0.35, 0.72, 1.0), lin(0.95, 0.30, 0.95), lin(0.80, 0.92, 1.0), lin(0.25, 1.0, 0.25), lin(1.0, 0.30, 0.03), lin(1.0, 0.86, 0.25), lin(1.0, 0.40, 0.45)]
/** What burns in the one that can't die. */
const EMBER = lin(1.0, 0.24, 0.05)

export interface Beast {
  id: number; look: number; coat: THREE.Color; x: number; y: number; z: number; way: number; roll: number; gait: number
  hit: number; pushX: number; pushZ: number; health: number; shown: number; bits: number; seen: number; born: number; raised: number; hurt: number
}
interface Fallen { b: Beast; t: number; burst: boolean; few: number }
interface Chip { kind: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; q: THREE.Quaternion; axis: THREE.Vector3; spin: number; t: number; life: number; size: number; coat: THREE.Color }
const [p, q, euler] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Euler()]
const times = (c: RGB, k: number): RGB => ({ r: c.r * k, g: c.g * k, b: c.b * k })
/** Tiles with one free all round, for finding who is near a place. */
const ACROSS = COLUMNS + 2
const tileOf = (x: number, z: number): number => Math.max(0, Math.min(ROWS + 1, Math.round(z + ROWS / 2 + 0.5))) * ACROSS + Math.max(0, Math.min(COLUMNS + 1, Math.round(x + COLUMNS / 2 + 0.5)))
const [BARS, BAR] = [300, 12]
/** Bars closer than this are over each other. */
const [NEAR_X, NEAR_Z] = [0.62, 0.20]

const BAR_VERTEX = /* glsl */ `attribute vec4 a, b, c; uniform float uThick; varying vec2 vP; varying vec4 vB; varying vec3 vC; varying float vHigh;
void main() { vec4 e = viewMatrix * vec4(a.xyz, 1.0); vHigh = 0.030 * uThick * (b.x > 0.8 ? 1.5 : 1.0); vec2 h = vec2(b.x + 0.08, vHigh + 0.07); vP = position.xy * h; e.xy += vP + vec2(0.0, a.w); vB = b; vC = c.rgb; gl_Position = projectionMatrix * e; }`
const BAR_FRAGMENT = /* glsl */ `varying vec2 vP; varying vec4 vB; varying vec3 vC; varying float vHigh;
void main() {
  float w = vB.x, px = fwidth(vP.y), cut = abs(vP.x) + abs(vP.y) * 0.7, bed = smoothstep(px, 0.0, max(cut - w - 0.034, abs(vP.y) - vHigh - 0.024)), in_ = smoothstep(px, 0.0, max(cut - w - 0.008, abs(vP.y) - vHigh)), at = vP.x / w * 0.5 + 0.5;
  // Bone, whatever burns around it; red when little is left.
  vec3 full = mix(vec3(1.0, 0.92, 0.78), vC, 0.25) * (0.80 + 0.35 * smoothstep(-0.02, 0.024, vP.y)); full = mix(vec3(1.0, 0.14, 0.05), full, smoothstep(0.16, 0.34, vB.y));
  vec3 c = mix(vec3(0.002), at < vB.y ? full : at < vB.z ? vec3(0.60, 0.16, 0.07) : vec3(0.035), in_); gl_FragColor = vec4(c, bed * 0.95);
}`

export class Beasts {
  readonly group = new THREE.Group()
  readonly all = new Map<number, Beast>()
  /** How much thicker bars are drawn from far. */
  readonly thick = { value: 1 }
  private fallen: Fallen[] = []
  private chips: Chip[] = []
  private readonly batches: Batch[]
  private readonly bits: Batch[]
  private readonly bars = new THREE.InstancedInterleavedBuffer(new Float32Array(BARS * BAR), BAR)
  private readonly barMesh: THREE.Mesh<THREE.InstancedBufferGeometry>
  private barList: Beast[] = []
  private over: (Beast | undefined)[] = []
  private frame = 0
  private readonly signs: Signs

  constructor(art: Baked, signs: Signs) {
    this.signs = signs
    this.batches = MODELS.map((name, look) => art.batch(name, look >= BOSS ? 12 : 420))
    this.bits = [0, 1, 2].map((i) => art.batch(`chip${i}`, 200, false))
    const g = new THREE.InstancedBufferGeometry()
    const plane = new THREE.PlaneGeometry(2, 2)
    g.setAttribute('position', plane.getAttribute('position'))
    g.setIndex(plane.getIndex())
    this.bars.setUsage(THREE.DynamicDrawUsage)
    for (const [i, name] of ['a', 'b', 'c'].entries()) g.setAttribute(name, new THREE.InterleavedBufferAttribute(this.bars, 4, i * 4))
    g.instanceCount = 0
    this.barMesh = new THREE.Mesh(g, shader(BAR_VERTEX, BAR_FRAGMENT, { uThick: this.thick }, { transparent: true, depthTest: false, depthWrite: false }))
    this.barMesh.frustumCulled = false
    this.barMesh.renderOrder = 18
    this.group.add(...this.batches.map(({ mesh }) => mesh), ...this.bits.map(({ mesh }) => mesh), this.barMesh)
  }
  set far(on: boolean) { for (const [look, b] of this.batches.entries()) b.far = on && look < BOSS }

  reset(): void {
    this.all.clear()
    this.fallen = []
    this.chips = []
  }
  get(id: number): Beast | undefined { return this.all.get(id) }
  /** How high above the ground one is hit. */
  middle(look: number): number { return BUILD[look]!.fly + BUILD[look]!.mid }
  foot(look: number): number { return BUILD[look]!.foot }
  heightAt(x: number, z: number): number {
    let [best, high] = [1.2, 0.35]
    const tile = tileOf(x, z)
    for (const row of [-ACROSS, 0, ACROSS]) for (let i = tile + row - 1; i < tile + row + 2; i++) {
      const one = this.over[i]
      if (!one) continue
      const d = Math.hypot(one.x - x, one.z - z)
      if (d < best) { best = d; high = this.middle(one.look) + one.raised }
    }
    return high
  }

  flinch(id: number, dx: number, dz: number, force: number): void {
    const b = this.all.get(id)
    if (!b) return
    b.hit = Math.min(1, Math.max(b.hit, 0.3 + force * 0.6))
    b.pushX = dx * force
    b.pushZ = dz * force
    b.hurt = Math.min(0.8, b.hurt + 0.03 + force * 0.12)
  }

  /** Light breaks out, the shell flies apart, and what is left glows away. `few` is the share of small things. */
  die(id: number, look: number, x: number, z: number, few: number): void {
    const b = this.all.get(id) ?? { id, look, coat: COATS[8]!, x, y: 0, z, way: 0, roll: 0, gait: 0, hit: 0, pushX: 0, pushZ: 0, health: 0, shown: 0, bits: 0, seen: 0, born: 1, raised: 0, hurt: 1 }
    this.all.delete(id)
    this.fallen.push({ b, t: 0, burst: false, few })
    if (this.fallen.length > 40) this.fallen.shift()
  }
  private burst({ b, few }: Fallen, e: Energy): void {
    const build = BUILD[b.look]!
    const great = b.look >= BOSS
    const big = great ? 2.4 : b.look === 3 ? 0.6 : b.look === 2 ? 1.25 : 1
    const y = build.fly + build.mid + b.raised
    const hot = { r: b.coat.r * 1.5 + 0.3, g: b.coat.g * 1.5 + 0.25, b: b.coat.b * 1.5 + 0.2 }
    const count = still ? 0 : Math.ceil((great ? 34 : 8) * few)
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.283
      const v = (1.2 + Math.random() * 1.9) * Math.sqrt(big)
      this.chips.push({
        kind: i % 3, x: b.x + Math.cos(a) * 0.16 * big, y: y + Math.random() * 0.1, z: b.z + Math.sin(a) * 0.2 * big, vx: Math.cos(a) * v + b.pushX * 1.6, vy: 1.8 + Math.random() * 2.4, vz: Math.sin(a) * v + b.pushZ * 1.6,
        q: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, 0)), axis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
        spin: 5 + Math.random() * 11, t: 0, life: 1.0 + Math.random() * 0.9, size: (0.75 + Math.random() * 0.6) * Math.sqrt(big), coat: b.coat,
      })
    }
    if (this.chips.length > 300) this.chips.splice(0, this.chips.length - 300)
    e.mote({ x: b.x, y, z: b.z, look: Mote.Flash, life: 0.20, size: 0.70 * big, c: hot })
    if (few > 0.6) e.ring(b.x, y, b.z, 1.1 * big, 0.40, 0.018)
    e.spray(12, b.x, y, b.z, 2.7 * Math.sqrt(big), 0.75, times(hot, 1.4), 0.026, { fall: 1.5, lift: 0.9 })
    e.spray(3, b.x, y, b.z, 0.6, 1.2, { r: 0.05, g: 0.048, b: 0.05 }, 0.34 * big, { look: Mote.Smoke, fall: -0.5, lift: 0.9 })
    if (!build.fly) e.decal(b.x, b.z, Decal.Scorch, 0.55 * big, 2.6, times(b.coat, 0.6), 0.9)
    e.lamp(b.x, y + 0.2, b.z, 3.0, times(b.coat, 5), 0.35)
  }

  /** `caught` is how far the picture has caught up after it stood still. */
  draw(sim: Sim, alpha: number, dt: number, caught: number, e: Energy, stage: Stage): void {
    this.frame++
    this.barList = []
    this.over = []
    for (const b of [...this.batches, ...this.bits]) b.begin()
    const c = sim.creatures
    // In a crowd the dark spot under each has to do for a shadow.
    const crowd = sim.creatureCount > 90
    for (const b of this.batches) b.shadow = !crowd
    for (let i = 0; i < sim.creatureCount; i++) {
      const at = i * CREATURE
      const [id, look] = [c[at]!, c[at + 1]!]
      const build = BUILD[look]!
      const [dx, dz] = [c[at + 4]! - c[at + 2]!, c[at + 5]! - c[at + 3]!]
      let x = worldX(c[at + 2]! + dx * alpha)
      let z = worldZ(c[at + 3]! + dz * alpha)
      const health = Math.max(0, c[at + 6]!)
      let b = this.all.get(id)
      if (!b) this.all.set(id, b = { id, look, coat: look === 7 ? EMBER : COATS[c[at + 8]!] ?? COATS[8]!, x, y: 0, z, way: Math.atan2(dx, dz), roll: 0, gait: (id * 0.37) % 1, hit: 0, pushX: 0, pushZ: 0, health, shown: health, bits: 0, seen: 0, born: 0, raised: 0, hurt: 0 })
      if (caught < 1) { x = b.x + (x - b.x) * caught; z = b.z + (z - b.z) * caught }
      const went = Math.min(1, Math.hypot(x - b.x, z - b.z))
      if (went > 1e-5) {
        let turn = Math.atan2(dx, dz) - b.way
        turn -= Math.round(turn / 6.28318) * 6.28318
        b.way += turn * (1 - Math.exp(-dt * 6 - went * 5))
        b.roll += (Math.max(-0.4, Math.min(0.4, turn)) - b.roll) * (1 - Math.exp(-dt * 7))
      }
      Object.assign(b, { x, z, health, bits: c[at + 7]!, seen: this.frame })
      this.over[tileOf(x, z)] = b
      b.born += dt
      b.shown += (health - b.shown) * (1 - Math.exp(-dt * 4))
      b.hit *= Math.exp(-dt * 8)
      b.hurt += ((1 - health) * 0.75 - b.hurt) * (1 - Math.exp(-dt * 2.2))
      b.gait += build.fly ? dt * (b.bits & Effect.Stun ? 0.4 : look === 5 ? 0.62 : 3.4) : went * build.stride
      b.raised += ((b.bits & Effect.Lifted ? 1.15 : 0) - b.raised) * (1 - Math.exp(-dt * 5))
      this.pose(b, build, e, dt)
      // Light under each, so that it stands out from the dark and from what burns round it.
      const k = (look >= BOSS ? 0.75 : look === 3 ? 0.10 : 0.16) * (1 + b.hit)
      stage.lamp(x, 0.35 + build.fly * 0.6, z, build.foot * 2.4 + (look >= BOSS ? 1.5 : 0), b.coat.r * k, b.coat.g * k, b.coat.b * k, 1)
    }
    for (const [id, b] of this.all) if (b.seen !== this.frame) this.all.delete(id)
    this.drawFallen(dt, e)
    for (const b of [...this.batches, ...this.bits]) b.end()
    this.drawBars()
  }

  private pose(b: Beast, build: Build, e: Energy, dt: number): void {
    const now = shared.uTime.value
    const phase = b.gait * 6.28318
    const { fly } = build
    const grown = 1 - (1 - Math.min(1, b.born * 1.7)) ** 3
    // The body drops onto each set of legs and rolls over it.
    const bob = fly ? fly * grown + Math.sin(phase - 0.6) * (b.look === 5 ? 0.06 : 0.015) + (still ? 0 : Math.sin(now * 1.4 + b.id) * 0.05) : Math.abs(Math.sin(phase)) * build.bounce - (1 - grown) * 0.5 + (b.look === 7 ? 0.32 * grown : 0)
    const y = bob + b.raised
    const jolt = still ? 0 : b.hit * Math.sin(now * 60 + b.id) * 0.045 + (b.bits & Effect.Stun ? Math.sin(now * 46 + b.id) * 0.035 : 0)
    const x = b.x + b.pushX * b.hit * 0.13
    const z = b.z + b.pushZ * b.hit * 0.13
    q.setFromEuler(euler.set((fly ? 0.05 : Math.sin(phase * 2) * 0.022) - b.hit * 0.09, b.way, -b.roll * (fly ? 0.9 : 0.12) + (fly ? 0 : Math.sin(phase) * 0.04) + jolt, 'YXZ'))
    b.y = y
    this.batches[b.look]!.add(p.set(x, y, z), build.size * (0.5 + 0.5 * grown), q, b.coat, b.hit * 0.20 + (b.look === 7 ? 0.05 : 0), b.gait, 1, b.look >= BOSS ? Math.min(0.30, b.hurt * 0.4) : Math.min(1, b.hurt + b.hit * 0.10), 0)
    const high = fly + b.raised > 0.6
    e.shade(x + (high ? 0.45 : 0.04), z + (high ? 0.3 : 0.03), build.foot * (high ? 1.05 : 1.45), high ? 0.45 : 0.92)
    // The heavy ones raise dust.
    if (!fly && (b.look === 2 || b.look >= BOSS) && Math.random() < dt * (b.look >= BOSS ? 6 : 1.5) * e.thin) e.mote({ x: x + (Math.random() - 0.5) * 0.9, y: 0.05, z: z + (Math.random() - 0.5) * 0.7, vy: 0.2, look: Mote.Smoke, life: 0.9, size: b.look >= BOSS ? 0.3 : 0.13, c: { r: 0.05, g: 0.048, b: 0.046 } })
    // The last one burns, and drags its fire along. It treads on the rocks rather than between them.
    if (b.look === 7 && !still) {
      const beat = 1 + 0.25 * Math.sin(now * 3.2)
      e.moteNow(x, y + 0.9, z, Mote.Glow, 2.3, { r: 0.40, g: 0.17, b: 0.06 }, 0.2)
      // Its heart, and the dark that it brings, tell it from the gems that it walks between.
      e.moteNow(x, y + 1.15, z, Mote.Glow, 0.8 * beat, { r: 1.6, g: 0.62, b: 0.18 }, 0.4)
      e.shade(x, z, 3.1, 0.7)
      if (Math.random() < dt * 26) e.mote({ x: x + (Math.random() - 0.5) * 1.2, y: 0.4 + Math.random(), z: z + (Math.random() - 0.5) * 0.9, vy: 0.9, look: Mote.Ember, life: 1.3, size: 0.032, c: { r: 2.4, g: 1.3, b: 0.5 }, fall: -0.5, flow: 0.8 })
    }
    if (b.bits) this.afflicted(b, x, y + build.mid, z, build)
    if (b.health < 0.999) this.barList.push(b)
  }

  /** Bars for those that can be told apart. Of several in one place the great ones go first, then the one worst off. */
  private drawBars(): void {
    const data = this.bars.array as Float32Array
    const taken: Beast[] = []
    this.barList.sort((a, b) => Math.floor(b.look / BOSS) - Math.floor(a.look / BOSS) || a.health - b.health)
    const [nearX, nearZ] = [NEAR_X, NEAR_Z * Math.max(1, this.thick.value)]
    const grid = new Map<number, Beast[]>()
    for (const b of this.barList) {
      if (taken.length >= BARS) break
      const { bar } = BUILD[b.look]!
      const high = b.z - bar * 0.62 - b.y * 0.5
      const [column, row] = [Math.floor(b.x / 1.3), Math.floor(high / 0.6)]
      let free = true
      for (let i = -1; i < 2 && free; i++) for (let j = -1; j < 2 && free; j++) free = !grid.get((row + j) * 1000 + column + i)?.some((o) => Math.abs(o.x - b.x) < nearX * (o.look >= BOSS ? 2 : 1) && Math.abs(o.z - BUILD[o.look]!.bar * 0.62 - o.y * 0.5 - high) < nearZ * (o.look >= BOSS ? 1.8 : 1))
      if (!free) continue
      const key = row * 1000 + column
      grid.set(key, [...(grid.get(key) ?? []), b])
      data.set([b.x, b.y, b.z, bar * 0.62 + 0.12, BUILD[b.look]!.wide, b.health, b.shown, 0, b.coat.r, b.coat.g, b.coat.b, 0], taken.length * BAR)
      taken.push(b)
    }
    this.barMesh.geometry.instanceCount = taken.length
    this.barMesh.visible = taken.length > 0
    this.bars.clearUpdateRanges()
    this.bars.addUpdateRange(0, taken.length * BAR)
    this.bars.needsUpdate = true
  }

  private drawFallen(dt: number, e: Energy): void {
    this.fallen = this.fallen.filter((f) => {
      f.t += dt
      const { b } = f
      const build = BUILD[b.look]!
      if (f.t > 0.13 && !f.burst) { f.burst = true; this.burst(f, e) }
      if (f.t > 0.95) return false
      const fresh = f.t < 0.13
      const fall = build.fly ? Math.max(0, build.fly - 5 * f.t * f.t) : 0
      q.setFromEuler(euler.set(0.1 * f.t, b.way, b.roll + f.t * 0.25, 'YXZ'))
      this.batches[b.look]!.add(p.set(b.x, fall + b.raised, b.z), build.size * (fresh ? 1 + f.t * 1.2 : 1.1), q, b.coat, fresh ? 0.4 + f.t * 5 : Math.max(0, 1 - f.t * 3), b.gait, 0.4, 1, fresh ? 0 : 0.18 + (f.t - 0.13) / 0.82)
      return true
    })
    this.chips = this.chips.filter((o) => (o.t += dt) < o.life)
    for (const o of this.chips) {
      o.vy -= 10 * dt
      o.x += o.vx * dt
      o.y += o.vy * dt
      o.z += o.vz * dt
      if (o.y < 0.04) {
        o.y = 0.04
        o.vy = o.vy < -0.9 ? -o.vy * 0.34 : 0
        o.vx *= 0.6
        o.vz *= 0.6
        o.spin *= 0.5
      }
      if (o.spin > 0.4) o.q.premultiply(q.setFromAxisAngle(o.axis, o.spin * dt))
      const t = o.t / o.life
      this.bits[o.kind]!.add(p.set(o.x, o.y, o.z), o.size, o.q, o.coat, Math.max(0, 0.7 - o.t * 2), 0, 0, 0, t < 0.35 ? 0.001 : (t - 0.35) / 0.65)
    }
  }

  /** What holds one, whose middle is at y: each in a place of its own. */
  private afflicted({ bits, look, raised }: Beast, x: number, y: number, z: number, build: Build): void {
    const s = this.signs
    const { foot } = build
    const big = Math.max(1, foot * 1.4)
    if (bits & Effect.Slow) s.under(Sign.Frost, x, z, foot + 0.34, FROST, 0.8)
    if (bits & Effect.Weakened) s.under(Sign.Weak, x, z, foot + 0.42, WEAK, 0.95)
    if (bits & Effect.Lifted) { s.under(Sign.Gone, x, z, foot + 0.5, LIFT, 0.8); s.up(Sign.Up, x, y - build.mid - (build.fly + raised) * 0.4, z, 0.3, LIFT) }
    if (bits & Effect.Poison) s.up(Sign.Drops, x - foot * 0.72, y, z, 0.42, VENOM, 1)
    if (bits & Effect.Burn) s.up(Sign.Flame, x, y + 0.30 * big, z, 0.6 * big, FIRE, 0.42 * big)
    if (bits & Effect.Stun) s.up(Sign.Shock, x, y + 0.34 * big, z, 0.6 * big, STUN, 0.36 * big)
    if (bits & Effect.Marked) s.up(Sign.Fuse, x + foot * 0.85, y + (look >= BOSS ? 0.6 : 0.12), z, 0.3 * Math.sqrt(big), FUSE)
  }
  /** One of everything, so that all of it is on the graphics card before it is needed. */
  warm(): void {
    for (const b of [...this.batches, ...this.bits]) { b.begin(); b.add(p.set(0, 0.1, 0), 1, q.identity(), COATS[0]!, 0, 0, 1, 0.4, 0.1); b.end() }
    this.barMesh.geometry.instanceCount = 1
    this.barMesh.visible = true
  }
}
