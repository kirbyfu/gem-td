// Clockwork beetles and moths: how they walk, shake under a hit, freeze, corrode, and come apart.
// What holds one is told by shape and place as well as by colour: frost lies under it, wedges close in round it, bubbles rise at its
// left, a flame stands on its back, stars circle over its head, a fuse burns at its right, and in the air rings rise below it.
import * as THREE from 'three'
import { COLOURS } from '../../content'
import { worldX, worldZ } from '../../places'
import { CREATURE, Effect, type Sim } from '../../sim'
import { shared } from './light'
import { Batch, models } from './kit'
import { Mark, Spark, still, type Effects } from './fx'
import { Sign, type Signs } from './signs'
import { Body, type Stones } from './stones'

/** By look: model, height of flight, size, strides to a tile, how far it bobs, half its width, height of its middle. */
interface Build { model: string; fly: number; size: number; stride: number; bob: number; foot: number; middle: number }
const BUILDS: Build[] = [
  { model: 'walker', fly: 0, size: 1.22, stride: 1.7, bob: 0.012, foot: 0.42, middle: 0.26 },
  { model: 'runner', fly: 0, size: 1.22, stride: 1.25, bob: 0.03, foot: 0.42, middle: 0.22 },
  { model: 'heavy', fly: 0, size: 1.12, stride: 1.05, bob: 0.028, foot: 0.62, middle: 0.4 },
  { model: 'mite', fly: 0, size: 1.3, stride: 2.4, bob: 0.014, foot: 0.32, middle: 0.2 },
  { model: 'moth', fly: 1.25, size: 1.0, stride: 0, bob: 0.07, foot: 0.6, middle: 0 },
  { model: 'dragonfly', fly: 1.4, size: 1.12, stride: 0, bob: 0.06, foot: 0.7, middle: 0 },
  { model: 'colossus', fly: 0, size: 1.15, stride: 0.6, bob: 0.03, foot: 1.2, middle: 0.8 },
  { model: 'endless', fly: 0, size: 1.2, stride: 0.55, bob: 0.03, foot: 1.3, middle: 0.8 },
]
/** Enamel is deeper than the colour of a mark on the screen. */
const PLATES = COLOURS.map(({ color }) => { const c = new THREE.Color(color); const l = (c.r + c.g + c.b) / 3; const deep = (v: number): number => Math.max(0.012, (v + (v - l) * 0.55) * 0.95); return new THREE.Color(deep(c.r), deep(c.g), deep(c.b)) })
export const plate = (colour: number): THREE.Color => PLATES[colour]!

interface One { id: number; look: number; x: number; z: number; y: number; yaw: number; lean: number; gait: number; born: number; hit: number; pushX: number; pushZ: number; health: number; shown: number; raised: number; colour: number; bits: number; seen: boolean }
interface Bit { kind: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; q: THREE.Quaternion; axis: THREE.Vector3; spin: number; born: number; life: number; size: number; color: THREE.Color }
const [FROST, VENOM, FIRE, STUN, WEAK, LIFT, FUSE] = ['#9fdcff', '#58e86a', '#ff8a2e', '#ffdf5a', '#c98bff', '#e4f0ff', '#ff4a66'].map((hex) => new THREE.Color(hex)) as [THREE.Color, THREE.Color, THREE.Color, THREE.Color, THREE.Color, THREE.Color, THREE.Color]
/** From this look on they are bosses: always drawn in full, and set with stones. */
const BOSS = 6
const UPRIGHT = new THREE.Matrix4().makeRotationX(-Math.PI / 2)
const [stone, move, spin] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()]
const WHITE = new THREE.Color(0.97, 0.98, 1)
const BITS = ['bit-gear', 'bit-cog', 'bit-plate', 'bit-leg', 'bit-spring', 'bit-screw']

/** Tiles in rows, with some to spare round the board. */
const ACROSS = 60
const tileOf = (x: number, z: number): number => (Math.floor(z) + 30) * ACROSS + Math.floor(x) + 30

const matrix = new THREE.Matrix4()
const [place, size3] = [new THREE.Vector3(), new THREE.Vector3()]
const [q, q2] = [new THREE.Quaternion(), new THREE.Quaternion()]
const euler = new THREE.Euler()
const UP = new THREE.Vector3(0, 1, 0)

/** Health: a strip of jet in a hairline of brass, with the scale of a gauge under it. */
function gauge(most: number, thick: { value: number }): THREE.Mesh<THREE.InstancedBufferGeometry> {
  const geometry = new THREE.InstancedBufferGeometry()
  const quad = new THREE.PlaneGeometry(2, 2)
  geometry.setAttribute('position', quad.getAttribute('position'))
  geometry.setIndex(quad.getIndex())
  geometry.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4))
  geometry.setAttribute('b', new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4))
  geometry.setAttribute('c', new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4))
  geometry.instanceCount = 0
  const material = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, uniforms: { thick },
    vertexShader: /* glsl */`uniform float thick; attribute vec4 a, b, c; varying vec2 vP; varying vec4 vB; varying vec4 vC;
      void main() { vec4 e = viewMatrix * vec4(a.xyz, 1.0); vP = position.xy * vec2(a.w + 0.05, 0.085); e.y += b.w + 0.06 * (thick - 1.0); vB = b; vC = vec4(c.rgb, a.w); e.xy += vP * vec2(1.0 + (thick - 1.0) * 0.25, thick); gl_Position = projectionMatrix * e; }`,
    fragmentShader: /* glsl */`varying vec2 vP; varying vec4 vB; varying vec4 vC;
      float box(vec2 p, vec2 h) { vec2 d = abs(p) - h; return max(d.x, d.y); }
      void main() {
        float w = vC.w, px = fwidth(vP.y); vec2 p = vP - vec2(0.0, 0.012);
        float outer = box(p, vec2(w + 0.022, 0.044)), inner = box(p, vec2(w, 0.026));
        float back = 1.0 - smoothstep(-px, px * 0.5, outer), line = back * smoothstep(-px * 2.2, -px * 0.9, outer);
        float at = p.x / w * 0.5 + 0.5, in_ = 1.0 - smoothstep(-px * 0.5, px * 0.5, inner);
        vec3 full = mix(vec3(0.85, 0.10, 0.05), vC.rgb * 0.9 + 0.08, smoothstep(0.12, 0.45, vB.x));
        full *= 0.75 + 0.6 * smoothstep(-0.03, 0.026, p.y);
        vec3 c = vec3(0.008, 0.006, 0.005); float a = back * 0.92;
        c = mix(c, vec3(1.0, 0.9, 0.7), in_ * step(at, vB.y) * 0.75);
        c = mix(c, full, in_ * step(at, vB.x));
        c = mix(c, vec3(0.62, 0.42, 0.17), line);
        float tick = (1.0 - smoothstep(px * 0.4, px * 1.1, abs(fract(at * 10.0 + 0.5) - 0.5) / 10.0 * 2.0 * w)) * step(vP.y, -0.034) * step(-0.056, vP.y) * step(abs(p.x), w + 0.01);
        c = mix(c, vec3(0.8, 0.58, 0.28), tick); a = max(a, tick * 0.85);
        gl_FragColor = vec4(c, a);
      }`,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 12
  return mesh
}

export class Creatures {
  readonly group = new THREE.Group()
  private readonly batches: Batch[]
  private readonly simple: (Batch | undefined)[]
  /** Whether a tile is so small on the screen that the simple models do. */
  far = false
  private readonly bits: Batch[]
  /** How much thicker than usual the health bars are, for when all is small. */
  readonly thick = { value: 1 }
  private readonly bars = gauge(512, this.thick)
  private readonly known = new Map<number, One>()
  private pieces: Bit[] = []
  private readonly effects: Effects
  private readonly signs: Signs
  private readonly stones: Stones

  constructor(effects: Effects, signs: Signs, stones: Stones) {
    this.effects = effects
    this.signs = signs
    this.stones = stones
    this.batches = BUILDS.map(({ model }, i) => new Batch(model, i < BOSS ? 512 : 24))
    this.simple = BUILDS.map(({ model }, i) => (i < BOSS ? new Batch(`${model}~`, 512) : undefined))
    this.bits = BITS.map((name) => new Batch(`${name}~`, 220, { shadows: false }))
    this.group.add(...[...this.batches, ...this.simple, ...this.bits].flatMap((b) => (b ? [b.mesh] : [])), this.bars)
  }
  reset(): void { this.known.clear(); this.pieces = [] }
  get(id: number): One | undefined { return this.known.get(id) }
  all(): Iterable<[number, One]> { return this.known }
  middle(look: number): number { const b = BUILDS[look]!; return b.fly + b.middle }
  /** One creature of each tile, so that a shot needn't look through all of them. */
  private over: (One | undefined)[] = []
  /** How high the middle of the creature near a point is. */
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
    const one = this.known.get(id)
    if (!one) return
    one.hit = Math.min(1.2, one.hit + 0.2 + force * 0.4)
    one.pushX = dx * force
    one.pushZ = dz * force
  }

  foot(look: number): number { return BUILDS[look]!.foot }

  /** Comes apart into plates, wheels and springs. */
  die(id: number, look: number, x: number, z: number, few: number): void {
    const one = this.known.get(id)
    const build = BUILDS[look]!
    const color = plate(one?.colour ?? 8)
    const yaw = one?.yaw ?? 0
    const big = look >= BOSS ? 2 : look === 3 ? 0.65 : look === 2 ? 1.2 : 1
    const y = build.fly + build.middle * 0.8
    const [px, pz] = [one?.pushX ?? 0, one?.pushZ ?? 0]
    const throw_ = (kind: number, all: number, speed: number, size: number): void => {
      const count = still ? 0 : Math.ceil(all * few * (look >= BOSS ? 5 : 1))
      for (let i = 0; i < count; i++) {
        const a = Math.random() * 6.28
        const v = speed * (0.4 + Math.random() * 0.8)
        this.pieces.push({
          kind, x: x + Math.cos(a) * 0.15 * big, y: y + Math.random() * 0.15, z: z + Math.sin(a) * 0.15 * big, vx: Math.cos(a) * v + px * 1.4, vy: 1.6 + Math.random() * 2.6, vz: Math.sin(a) * v + pz * 1.4,
          q: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6, yaw, Math.random() * 6)), axis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), spin: 6 + Math.random() * 14,
          born: shared.uTime.value, life: 2.0 + Math.random() * 1.6, size: size * big * (0.8 + Math.random() * 0.45), color,
        })
      }
    }
    throw_(0, 2, 1.7, 1.15); throw_(1, 3, 2.1, 1); throw_(2, look < 6 ? 5 : 10, 1.5, 1.15); throw_(3, 5, 2.0, 1.1); throw_(4, 2, 2.4, 1); throw_(5, 4, 2.6, 1)
    if (this.pieces.length > 340) this.pieces.splice(0, this.pieces.length - 340)
    const e = this.effects
    e.burst(look >= BOSS ? 90 : 14, x, y, z, look >= BOSS ? 6 : 2.8, look >= BOSS ? 1.2 : 0.55, { r: 2.6, g: 1.5, b: 0.6 }, 0.028)
    e.burst(5, x, y, z, 0.7, 1.1, { r: 0.10, g: 0.085, b: 0.075 }, 0.34 * big, Spark.Smoke, -0.2, 0.5, 1.6)
    e.spark(x, y, z, 0, 0, 0, 0.2, { r: 2.2, g: 1.7, b: 1.0 }, 0.75 * big, Spark.Star)
    e.mark(x, z, Mark.Shade, 0.6 * big, 3.5, { r: 0, g: 0, b: 0 }, 0.35)
    e.glow(x, y + 0.3, z, 3, { r: 1, g: 0.7, b: 0.35 }, 1.6)
    this.known.delete(id)
  }

  /** `caught` is how far the picture has caught up after it stood still. */
  draw(sim: Sim, alpha: number, dt: number, caught: number): void {
    const now = shared.uTime.value
    for (const batch of [...this.batches, ...this.simple, ...this.bits]) batch?.begin()
    for (const one of this.known.values()) one.seen = false
    this.over = []
    const c = sim.creatures
    // In a crowd the dark spot under each has to do for a shadow.
    for (const batch of this.simple) if (batch) batch.mesh.castShadow = sim.creatureCount < 120
    let bars = 0
    const [a, b, d] = ['a', 'b', 'c'].map((name) => this.bars.geometry.getAttribute(name) as THREE.InstancedBufferAttribute) as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute]
    for (let i = 0; i < sim.creatureCount; i++) {
      const at = i * CREATURE
      const [id, look] = [c[at]!, c[at + 1]!]
      const build = BUILDS[look]!
      const [dx, dz] = [c[at + 4]! - c[at + 2]!, c[at + 5]! - c[at + 3]!]
      let x = worldX(c[at + 2]! + dx * alpha)
      let z = worldZ(c[at + 3]! + dz * alpha)
      const health = Math.max(0, c[at + 6]!)
      const bits = c[at + 7]!
      let one = this.known.get(id)
      if (!one) this.known.set(id, one = { id, look, x, z, y: 0, yaw: Math.atan2(dx, dz), lean: 0, gait: (id * 0.37) % 1, born: now, hit: 0, pushX: 0, pushZ: 0, health, shown: health, raised: 0, colour: c[at + 8]!, bits, seen: true })
      if (caught < 1) { x = one.x + (x - one.x) * caught; z = one.z + (z - one.z) * caught }
      one.seen = true
      one.bits = bits
      one.health = health
      const moved = Math.min(1, Math.hypot(x - one.x, z - one.z))
      one.x = x
      one.z = z
      this.over[tileOf(x, z)] = one
      if (moved > 1e-5) {
        let turn = Math.atan2(dx, dz) - one.yaw
        turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2
        one.yaw += turn * (1 - Math.exp(-moved * 6 - dt * 5))
        one.lean += (Math.max(-0.4, Math.min(0.4, turn * (build.fly ? 0.6 : 0.12))) - one.lean) * (1 - Math.exp(-dt * 6))
      }
      one.gait += build.stride > 0 ? moved * build.stride : dt * (look === 5 ? 6.5 : 2.7) * (bits & Effect.Stun ? 0.3 : 1)
      one.shown += (health - one.shown) * (1 - Math.exp(-dt * 4))
      one.hit *= Math.exp(-dt * 9)
      one.raised += ((bits & Effect.Lifted ? 1.1 : 0) - one.raised) * (1 - Math.exp(-dt * 5))
      const age = Math.min(1, (now - one.born) / 0.6)
      const grown = 1 - (1 - age) ** 3
      // The weight goes from one set of three legs to the other.
      const phase = one.gait * Math.PI * 2
      const step = build.stride > 0 ? Math.abs(Math.sin(phase)) * build.bob : Math.sin(phase) * build.bob * 0.6 + Math.sin(now * 1.7 + id) * 0.05
      const shake = still ? 0 : one.hit * Math.sin(now * 55 + id) * 0.05
      const stunned = bits & Effect.Stun && !still ? Math.sin(now * 38 + id) * 0.03 : 0
      const y = build.fly * grown + one.raised + step - (1 - grown) * 0.4 * (build.fly ? 0 : 1)
      one.y = y
      q.setFromAxisAngle(UP, one.yaw)
      q2.setFromEuler(euler.set((build.stride > 0 ? Math.sin(phase * 2) * 0.018 : 0.06) - one.hit * 0.06, 0, -one.lean + (build.stride > 0 ? Math.sin(phase) * 0.035 : 0) + shake + stunned))
      place.set(x + one.pushX * one.hit * 0.1, y, z + one.pushZ * one.hit * 0.1)
      matrix.compose(place, q.multiply(q2), size3.setScalar(build.size * (0.6 + 0.4 * grown)))
      const color = plate(one.colour)
      const state = (bits & Effect.Slow ? 1 : 0) + (bits & Effect.Poison ? 2 : 0) + (bits & Effect.Burn ? 4 : 0)
      ;(this.far && this.simple[look] || this.batches[look]!).put(matrix, color.r, color.g, color.b, Math.min(1, one.hit) ** 2 * 0.14 + state * 4, one.gait, (id * 0.61) % 7, 0, -1, 0)
      if (look >= BOSS) for (const [k, side] of models.get(build.model)!.stones.entries()) {
        const turn = look === 7 ? now * 0.8 : 0
        stone.copy(matrix).multiply(move.makeTranslation(...side.at)).multiply(spin.makeRotationFromEuler(euler.set(side.tilt[1], turn, -side.tilt[0]))).multiply(UPRIGHT).scale(size3.setScalar(side.size))
        this.stones.put('round', stone, look === 7 ? WHITE : color, Body.Clear, 0.25 + one.hit * 0.5, k, look === 7 ? 2.3 : 1.8, 0.03, 0)
      }
      const high = build.fly + one.raised
      if (bars < 400) this.effects.markNow(x + high * 0.45, z + high * 0.3, Mark.Shade, build.foot * (high > 0.5 ? 1.05 : 1.25), { r: 0, g: 0, b: 0 }, high > 0.5 ? 0.35 : 0.8, 0, 0.016)
      if (health < 0.999 && bars < 512) {
        const wide = look >= BOSS ? 0.95 : look === 2 ? 0.44 : 0.36
        a.setXYZW(bars, x, y, z, wide)
        b.setXYZW(bars, health, one.shown, 0, build.fly ? 0.5 : build.foot * 0.62 + build.middle * 0.9 + 0.1)
        d.setXYZW(bars, color.r * 1.5, color.g * 1.5, color.b * 1.5, 0)
        bars++
      }
      if (bits) this.afflicted(bits, x, y + build.middle, z, build, high)
    }
    for (const [id, one] of this.known) if (!one.seen) this.known.delete(id)
    this.bars.geometry.instanceCount = bars
    for (const one of [a, b, d]) one.needsUpdate = true

    this.pieces = this.pieces.filter((bit) => now - bit.born < bit.life)
    for (const bit of this.pieces) {
      bit.vy -= 11 * dt
      bit.x += bit.vx * dt; bit.y += bit.vy * dt; bit.z += bit.vz * dt
      const floor = 0.035
      if (bit.y < floor) {
        bit.y = floor
        bit.vy = bit.vy < -0.8 ? -bit.vy * 0.38 : 0
        bit.vx *= 0.62; bit.vz *= 0.62
        bit.spin *= 0.5
      }
      if (Math.abs(bit.spin) > 0.3) bit.q.premultiply(q.setFromAxisAngle(bit.axis, bit.spin * dt))
      const left = 1 - (now - bit.born) / bit.life
      matrix.compose(place.set(bit.x, bit.y - Math.max(0, 0.15 - left) * 0.5, bit.z), bit.q, size3.setScalar(bit.size * Math.min(1, left * 6)))
      this.bits[bit.kind]!.put(matrix, bit.color.r, bit.color.g, bit.color.b, Math.max(0, 0.5 - (now - bit.born) * 1.2))
    }
    for (const batch of [...this.batches, ...this.simple, ...this.bits]) batch?.end()
  }

  /** What holds a creature, whose middle is at y. */
  private afflicted(bits: number, x: number, y: number, z: number, build: Build, high: number): void {
    const s = this.signs
    const { foot } = build
    const big = Math.max(1, foot * 1.5)
    if (bits & Effect.Slow) s.under(Sign.Frost, x, z, foot + 0.3, FROST, 0.6)
    if (bits & Effect.Weakened) s.under(Sign.Weak, x, z, foot + 0.3, WEAK, 0.95)
    if (bits & Effect.Lifted) { s.under(Sign.Gone, x, z, foot + 0.45, LIFT, 0.8); s.up(Sign.Wings, x, y - build.middle - high * 0.35, z, 0.3, LIFT) }
    if (bits & Effect.Poison) s.up(Sign.Bubbles, x - foot * 0.62, y + 0.12, z, 0.5, VENOM, 1)
    if (bits & Effect.Burn) s.up(Sign.Flame, x + foot * 0.1, y + 0.2 * big, z, 0.6 * big, FIRE, 0.52 * big)
    if (bits & Effect.Stun) s.up(Sign.Stars, x, y + 0.34 * big, z, 0.55 * big, STUN, 0.36 * big)
    if (bits & Effect.Marked) s.up(Sign.Mark, x + foot * 0.72, y + 0.12, z, 0.3, FUSE)
  }
  /** One of everything, so that all of it is on the graphics card before it is needed. */
  warm(): void {
    for (const batch of [...this.batches, ...this.simple, ...this.bits]) { batch?.begin(); batch?.put(matrix.makeTranslation(0, 0.1, 0)); batch?.end() }
    this.bars.geometry.instanceCount = 1
  }
}
