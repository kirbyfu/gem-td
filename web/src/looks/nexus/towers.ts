// The gems as towers. Those of the draft are sculptures on a dais, whose form tells type and quality (gems.ts). The specials are crystals
// over a socket of basalt whose well holds a little of their light; round them turns a cradle that opens while they gather and slams shut when they fire.
import * as THREE from 'three'
import { KIND_LOOKS } from '../../content'
import { worldX, worldZ } from '../../places'
import { BASIC, middle, TOWER, What, type Sim } from '../../sim'
import type { Piece } from '../../view'
import type { Crystals } from './crystals'
import type { Form, Gems } from './gems'
import { ENERGY, LIGHT, lin, shader, shared, still, type RGB, type Stage } from './engine'
import { Beam, Mote, type Energy } from './energy'
import type { Baked, Batch } from './stock'

/** What a crystal is made of, and the light it gives, by type. */
const TYPES: { tint: THREE.Color; light: THREE.Color }[] = [
  { tint: lin(0.46, 0.14, 0.92), light: lin(0.50, 0.14, 1.0) },
  { tint: lin(0.14, 0.88, 0.84), light: lin(0.05, 0.84, 0.80) },
  { tint: lin(0.88, 0.93, 1.0), light: lin(0.82, 0.91, 1.0) },
  { tint: lin(0.05, 0.64, 0.20), light: lin(0.07, 0.86, 0.22) },
  { tint: lin(0.90, 0.52, 0.74), light: lin(1.0, 0.42, 0.72) },
  { tint: lin(0.90, 0.03, 0.05), light: lin(1.0, 0.08, 0.05) },
  { tint: lin(0.06, 0.20, 0.96), light: lin(0.08, 0.26, 1.0) },
  { tint: lin(1.0, 0.60, 0.04), light: lin(1.0, 0.58, 0.05) },
]
/** What the specials are made of, in their order. */
const SPECIAL_TINT = [
  lin(0.05, 0.55, 0.30), lin(0.78, 0.83, 0.92), lin(0.92, 0.10, 0.03), lin(0.25, 0.62, 0.36), lin(0.95, 0.12, 0.30), lin(0.52, 0.01, 0.03), lin(0.15, 0.12, 0.34),
  lin(0.02, 0.42, 0.15), lin(1.0, 0.60, 0.14), lin(1.0, 0.42, 0.66), lin(0.32, 0.66, 0.05), lin(1.0, 0.74, 0.10), lin(0.06, 0.80, 0.92), lin(1.0, 0.90, 0.70),
]
/** Full light of a colour, never quite white. */
const lightOf = (hex: string): THREE.Color => {
  const c = new THREE.Color(hex)
  const most = Math.max(c.r, c.g, c.b)
  const least = Math.min(c.r, c.g, c.b) * 0.6
  return lin((c.r - least) / (most - least), (c.g - least) / (most - least), (c.b - least) / (most - least))
}

/** `tier` is the grade, 6 for a special and 7 for the Stone of God. `top` is how high the socket of a special is, `high` where the crystal begins. */
export interface Look { crystal: string; base: string; tier: number; size: number; tint: THREE.Color; light: THREE.Color; voice: number; top: number; high: number }
export const looks: Look[] = KIND_LOOKS.map((k, kind) => {
  if (kind < BASIC) return { crystal: `${k.shape}-${k.step}`, base: `base${k.step}`, tier: k.step, size: 1, ...TYPES[k.shape]!, voice: k.shape, top: 0, high: 0.2 }
  if (k.special) return { crystal: `s${k.shape - 8}`, base: k.grand ? 'baseG' : 'baseS', tier: k.grand ? 7 : 6, size: k.grand ? 1.12 : 0.98 + k.step * 0.12, tint: SPECIAL_TINT[k.shape - 8]!, light: lightOf(k.color), voice: k.voice, top: k.grand ? 0.29 : 0.20, high: k.grand ? 0.34 : 0.25 }
  return { crystal: `${k.voice}-3`, base: 'base2', tier: 3, size: 0.9, tint: lightOf(k.color), light: lightOf(k.color), voice: k.voice, top: 0, high: 0.12 }
})
/** How far the crystal of a special stands above its foot. */
const tall = (tier: number): number => (tier === 7 ? 1.35 : 0.74)

/** What travels round a crystal: model, how many, distance as a share, size, height, tilt, turns in a second. */
interface Orbit { model: 'arcA' | 'arcB' | 'plate' | 'obelisk'; n: number; r: number; size: number; y: number; tilt: number; pace: number }
/** Only the specials and the Stone of God have any, by tier. */
const ORBITS: Record<number, Orbit[]> = {
  6: [{ model: 'arcB', n: 3, r: 0, size: 1.20, y: 0.02, tilt: 0.05, pace: 0.06 }],
  7: [{ model: 'arcA', n: 5, r: 0, size: 1.78, y: 0.08, tilt: 0, pace: 0.03 }, { model: 'arcB', n: 3, r: 0, size: 1.66, y: 0.50, tilt: 0.24, pace: -0.08 }, { model: 'plate', n: 8, r: 0.92, size: 1.0, y: 0.95, tilt: 0, pace: 0.05 }],
}
/** The crystals lean back, so that they are seen from their side, and stand before the middle of the tile, as what is high needs room behind it. */
const LEAN = -0.62
const FRONT = 0.16

export interface State {
  anchor: number; kind: number; x: number; z: number; way: number; aimed: boolean; lean: number; charge: number; flash: number
  /** How far the cradle is open, and how fast that changes. */
  open: number; speed: number
  kick: number; kickSpeed: number
  turn: number; seed: number; lift: number; size: number
  /** Seconds since it fired. */
  since: number
}
const stateOf = (anchor: number, kind: number, x: number, z: number): State => {
  const seed = (anchor * 0.618) % 1
  return { anchor, kind, x, z, way: 0, aimed: false, lean: 0, charge: 0, flash: 0, open: 0.45, speed: 0, kick: 0, kickSpeed: 0, turn: seed * 6.28, seed, lift: 0, size: 1, since: 9 }
}
/** What happens to a gem that has just been made or set down. */
interface Coming { since: number; flash: number; old: number; parts: { kind: number; x: number; z: number }[] }
const FALL = 0.26
const easeIn = (t: number): number => t * t * t

const [p, off] = [new THREE.Vector3(), new THREE.Vector3()]
const [q, q2, g] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()]
const [UP, RIGHT] = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)]
const FLAT = new THREE.Quaternion()

/** The light that stands in the sockets. aTurn: outline, how clear, how much it is stirred, how bright. */
const WELL_VERTEX = /* glsl */ `
attribute vec4 aPos, aTurn, aTint; varying vec2 vP; varying vec3 vC; varying vec4 vD; varying vec3 vW;
void main() { vP = position.xz * 0.62; vC = aTint.rgb; vD = aTurn; vec3 w = aPos.xyz + vec3(vP.x, 0.0, vP.y) * aPos.w; vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`
const WELL_FRAGMENT = /* glsl */ `${LIGHT}
varying vec2 vP; varying vec3 vC; varying vec4 vD; varying vec3 vW;
float outline(vec2 q, int which) {
  if (which == 8) return length(q) - 0.40 + 0.025 * step(0.0, sin(atan(q.y, q.x) * 12.0));
  return length(q) - 0.50;
}
void main() {
  int which = int(vD.x + 0.5); float px = fwidth(vP.x) * 0.9; float d = outline(vP, which);
  float in_ = smoothstep(px, -px, d), wide = max(0.020, px * 0.9), line = smoothstep(wide + px, wide - px * 0.2, abs(d + wide)), groove = smoothstep(px, -px, d - 0.035);
  // Light that is slowly stirred, deeper in the middle.
  float n = texture2D(uNoise, vP * 0.30 + vW.xz * 0.13 + vec2(uTime * 0.013, -uTime * 0.009)).r, m = texture2D(uNoise, vP * 0.62 - vec2(uTime * 0.021, uTime * 0.011) + n * 0.25).g;
  float veins = smoothstep(0.09, 0.0, abs(m - 0.5)), deep = smoothstep(-0.34, 0.0, d);
  float brink = smoothstep(-0.11, 0.0, d); vec3 c = vC * vC * (0.015 + 0.05 * deep * (0.5 + n)) + vC * (brink * brink * 0.09 + veins * (0.03 + 0.5 * vD.z) + 0.012); c *= vD.w * vD.y * in_;
  // Its rim only hints at the type, so that the crystal's own outline is what is seen.
  c = mix(c, vC * (0.09 + 0.07 * vD.w + 0.5 * vD.z) * vD.y, line);
  float cover = max(in_, groove * 0.85);
  gl_FragColor = vec4(c, cover);
}`

export class Towers {
  readonly group = new THREE.Group()
  readonly states = new Map<number, State>()
  /** Leaves out what is not in view, if set. */
  frustum: THREE.Frustum | undefined
  /** How much of the wells' light is seen: a little more from far. */
  deep = 1
  private small = false
  private readonly batches = new Map<string, Batch>()
  private readonly wells: Batch
  private readonly art: Baked
  private readonly crystals: Crystals
  private readonly drops = new Map<number, number>()
  private readonly fusions = new Map<number, Coming>()
  /** Gems that have turned to rock already, but are still wanted for what is being made. */
  private leaving: { state: State; until: number }[] = []

  readonly gems: Gems
  /** Where the sculptures' glints go while the board is drawn. */
  private sparks: Energy | undefined

  constructor(art: Baked, crystals: Crystals, gems: Gems, make: (shape: THREE.BufferGeometry, material: THREE.Material, most: number) => Batch) {
    this.gems = gems
    this.art = art
    this.crystals = crystals
    this.wells = make(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), shader(WELL_VERTEX, WELL_FRAGMENT, {}, ENERGY), 1300)
    this.wells.mesh.renderOrder = 2
    this.group.add(this.wells.mesh)
  }
  private batch(name: string, crystal = false): Batch {
    let b = this.batches.get(name)
    if (!b) {
      b = crystal ? (name.startsWith('s') ? this.crystals : this.gems).batch(name, 200) : this.art.batch(name, name === 'plate' || name.startsWith('arc') ? 2400 : name === 'obelisk' ? 800 : 400)
      if (!crystal) b.far = this.small
      this.batches.set(name, b)
      this.group.add(b.mesh)
    }
    return b
  }
  /** Whether a tile is so small on the screen that the simple models do. */
  set far(on: boolean) {
    this.small = on
    this.crystals.far = on
    for (const [name, b] of this.batches) if (!/^\d|^s\d/.test(name)) b.far = on
  }
  get far(): boolean { return this.small }
  /** Pixels of a tile, for the sculptures: set after `far`. */
  set tile(pixels: number) { this.gems.size(pixels, this.small) }

  reset(): void {
    this.states.clear()
    this.drops.clear()
    this.fusions.clear()
    this.leaving = []
  }
  /** Takes over what stands on the board. */
  read(pieces: readonly Piece[]): void {
    const seen = new Set<number>()
    for (const { anchor, kind, what, x, z } of pieces) {
      if (what === What.Rock) continue
      seen.add(anchor)
      const known = this.states.get(anchor)
      if (known) known.kind = kind
      else this.states.set(anchor, stateOf(anchor, kind, x, z))
    }
    for (const anchor of this.states.keys()) if (!seen.has(anchor)) this.states.delete(anchor)
  }

  // ---------- Moments, told before the board changes ----------

  /** `rest` are the seconds until it can fire again: one that fires all the time only twitches. */
  fired(anchor: number, rest = 1): void {
    const s = this.states.get(anchor)
    if (!s) return
    const force = Math.min(1, 0.22 + rest * 1.1)
    s.flash = Math.max(s.flash, force)
    s.since = s.charge = 0
    s.kickSpeed = 3.0 * force
  }
  /** Lets a gem that is about to stand there come down. */
  drop(anchor: number): void { if (!still) this.drops.set(anchor, shared.uTime.value) }
  /** Lets the gems at `parts` fly to `anchor`, where after `flash` seconds the new one appears in place of what was there. */
  fuse(anchor: number, parts: readonly number[], flash: number, old = this.states.get(anchor)?.kind ?? -1): void {
    if (still) return
    const from = parts.flatMap((part) => { const s = this.states.get(part); return s ? [{ kind: s.kind, x: s.x, z: s.z }] : [] })
    this.fusions.set(anchor, { since: shared.uTime.value, flash, old, parts: from })
  }
  /** Keeps a gem in view that is about to be a rock. */
  linger(anchor: number, seconds: number): void {
    const s = this.states.get(anchor)
    if (s && !still) this.leaving.push({ state: { ...s }, until: shared.uTime.value + seconds })
  }
  /** How dark it should get round what is being made, 0 to 1. */
  hush(): number {
    let most = 0
    for (const { since, flash } of this.fusions.values()) {
      const t = (shared.uTime.value - since) / flash
      if (t < 1 && flash > 0.4) most = Math.max(most, t)
    }
    return most * 0.55
  }
  /** How high above the floor a gem reaches, as it covers the board behind it. */
  crown(anchor: number): number {
    const s = this.states.get(anchor)
    if (!s) return 0.1
    const { crystal, high, tier } = looks[s.kind]!
    // What goes over a sculpture may cover its tip: it is then still plain whose it is.
    return (this.gems.forms.get(crystal)?.covers ?? 0) * 0.6 || high + tall(tier) * 0.85
  }
  /** Where shots leave from: the light in a sculpture, or near the top of a crystal. */
  muzzle(s: State): [number, number, number] {
    const look = looks[s.kind]!
    const form = this.gems.forms.get(look.crystal)
    if (form) {
      off.copy(form.heart).applyAxisAngle(RIGHT, form.lean)
      return [s.x + off.x + Math.sin(s.way) * 0.12, form.high + off.y, s.z + form.front + off.z + Math.cos(s.way) * 0.12]
    }
    const h = look.high + tall(look.tier) * 0.72 * look.size
    return [s.x + Math.sin(s.way) * 0.12, h * 0.9, s.z + FRONT - 0.16 - h * 0.35 + Math.cos(s.way) * 0.12]
  }

  // ---------- Drawing ----------

  begin(): void {
    for (const b of this.batches.values()) b.begin()
    this.wells.begin()
  }
  /** The models that stand on the board, for the outline of the new ones. */
  get models(): Iterable<Batch> { return this.batches.values() }
  /** Whether a gem is still on its way down. */
  falling(anchor: number): boolean { return this.drops.has(anchor) }
  /** All that was put so far is of new gems. */
  private mark(): void { for (const b of this.batches.values()) b.marked = b.count }
  end(): void {
    for (const b of this.batches.values()) b.end()
    this.wells.end()
  }
  /** Draws one tower. The icons use this too. */
  put(s: State): void {
    const look = looks[s.kind]!
    if (this.frustum && !this.frustum.intersectsSphere(ball.set(p.set(s.x, 0.4, s.z), 1.6))) return
    const { light, tier } = look
    const now = shared.uTime.value
    const grand = tier === 7
    const k = s.size * look.size
    const glow = 0.45 + s.charge * 0.8 + s.flash * 2.6
    const form = this.gems.forms.get(look.crystal)
    if (form) {
      this.batch(form.base ?? look.base).add(p.set(s.x, s.lift, s.z), s.size, FLAT, light, 0, glow)
      this.carved(s, look, form)
      return
    }
    const broad = grand ? 1 : 0.92 + 0.08 * look.size
    this.batch(look.base).add(p.set(s.x, s.lift, s.z), s.size * broad, FLAT, light, 0, glow)
    this.wells.add(p.set(s.x, s.lift + look.top * s.size, s.z), s.size * broad * (grand ? 1.25 : 1.05), q.set(grand ? 9 : 8, 1, Math.min(1, s.charge * 0.5 + s.flash), this.deep * (1 + s.charge * 0.35 + s.flash * 1.5)), light)

    // The crystal and all round it lean back, and towards the target.
    g.setFromAxisAngle(RIGHT, LEAN)
    q.setFromAxisAngle(off.set(Math.cos(s.way), 0, -Math.sin(s.way)), s.lean - s.kick * 1.6)
    g.premultiply(q)
    const bob = still ? 0 : Math.sin(now * 1.3 + s.seed * 20) * 0.022
    const back = s.kick * 0.5
    const x = s.x - Math.sin(s.way) * back
    const y = s.lift + look.high * s.size + bob
    const z = s.z - Math.cos(s.way) * back + FRONT * s.size
    const power = 0.36 + s.charge * 0.60 + s.flash * 0.85
    q.setFromAxisAngle(UP, s.seed * 6.28 + (still ? 0 : now * 0.10)).premultiply(g)
    this.batch(look.crystal, true).add(p.set(x, y, z), k, q, look.tint, s.flash * 0.42, power, s.seed)

    for (const o of ORBITS[tier] ?? []) for (let i = 0; i < o.n; i++) {
      const spread = o.r ? o.r * (0.90 + s.open * 0.26) : (0.30 + s.open * 0.22) * 0.20 + s.open * 0.03
      q.setFromAxisAngle(UP, s.turn * o.pace * 6.28 + (i / o.n) * 6.28318).multiply(q2.setFromAxisAngle(RIGHT, o.tilt))
      const wave = o.model === 'plate' && !still ? Math.sin(now * 1.1 + i * 2.1 + s.seed * 9) * 0.045 : 0
      off.set(0, o.y + wave, o.r ? spread : spread * o.size).applyQuaternion(q).multiplyScalar(k).applyQuaternion(g)
      if (o.model === 'plate') q.multiply(q2.setFromAxisAngle(RIGHT, -0.22 - s.open * 0.25))
      this.batch(o.model).add(p.set(x + off.x, y + off.y, z + off.z), k * o.size * (o.r ? 1 : 0.86 + s.open * 0.14), q.premultiply(g), light, 0, glow)
    }
    if (!grand) return
    // The greatest of all stands between pillars.
    const [n, r, big] = [6, 0.74, 1.75]
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28318 + 0.52
      q.setFromAxisAngle(UP, a).multiply(q2.setFromAxisAngle(RIGHT, 0.10 + s.open * 0.24))
      this.batch('obelisk').add(p.set(s.x + Math.sin(a) * r * s.size, s.lift + 0.06 + bob * 0.5, s.z + Math.cos(a) * r * s.size), big * s.size, q, light, 0, glow)
    }
  }
  /** A sculpture, with the parts of it that move. */
  private carved(s: State, look: Look, form: Form): void {
    const now = still ? 0 : shared.uTime.value
    const k = s.size
    g.setFromAxisAngle(RIGHT, form.lean)
    q.setFromAxisAngle(off.set(Math.cos(s.way), 0, -Math.sin(s.way)), s.lean * 0.5 - s.kick * 1.2)
    g.premultiply(q)
    // Sculptures turn a little to and fro, so that their facets glint.
    if (!still) g.multiply(q2.setFromAxisAngle(UP, Math.sin(now * 0.55 + s.seed * 20) * 0.11))
    const power = 0.30 + s.charge * 0.55 + s.flash * 0.8
    const [x, y, z] = [s.x - Math.sin(s.way) * s.kick * 0.4, s.lift + form.high * k, s.z + form.front * k - Math.cos(s.way) * s.kick * 0.4]
    this.batch(look.crystal, true).add(p.set(x, y, z), k, g, look.tint, s.flash * 0.4, power, s.seed)
    if (this.sparks && s.lift < 1) this.glint(this.sparks, s, look, form, x, y, z, power)
    for (const [i, part] of form.parts.entries()) {
      off.set(part.at[0], part.at[1] + (part.bob ? Math.sin(now * 1.3 + s.seed * 20 + i) * part.bob : 0), part.at[2]).multiplyScalar(k).applyQuaternion(g)
      q.copy(g)
      if (part.pace) q.multiply(q2.setFromAxisAngle(UP, still ? 0 : s.turn * part.pace))
      this.batch(`${look.crystal}+${i}`, true).add(p.set(x + off.x, y + off.y, z + off.z), k, q, look.tint, s.flash * 0.4, power, s.seed)
    }
  }
  /** Small stars on corners and facets, each of which shows for a moment as the gem sways through its one right place. */
  private glint(e: Energy, s: State, look: Look, form: Form, x: number, y: number, z: number, power: number): void {
    const turn = still ? 0.05 : Math.sin(shared.uTime.value * 0.55 + s.seed * 20) * 0.11
    for (const [i, at] of form.glints.entries()) {
      const own = (i * 0.618 + s.seed * 7.3) % 1
      const light = Math.max(0, Math.cos(turn * (34 + own * 22) + own * 6.283)) ** 14 * (0.75 + power * 0.5) * (this.small ? 1.5 : 1)
      if (light < 0.06) continue
      off.copy(at).multiplyScalar(s.size).applyQuaternion(g)
      const size = (this.small ? 0.16 : 0.066) * (0.6 + own * 0.6) * (0.5 + 0.5 * light)
      // A little towards the eye, or the facet would cut it in half.
      e.moteNow(x + off.x, y + off.y + 0.035, z + off.z + 0.018, Mote.Star, size, { r: (0.55 + look.light.r * 0.9) * light * 1.7, g: (0.55 + look.light.g * 0.9) * light * 1.7, b: (0.55 + look.light.b * 0.9) * light * 1.7 }, own)
    }
  }
  /** A gem without what it stands on, in the air. */
  loose(kind: number, x: number, y: number, z: number, turn: number, power: number, size = 1): void {
    const look = looks[kind]!
    q.setFromAxisAngle(RIGHT, LEAN).multiply(q2.setFromAxisAngle(UP, turn))
    p.set(x, y, z)
    const form = this.gems.forms.get(look.crystal)
    // A sculpture hangs by its light.
    if (form) p.y += 0.2 - form.heart.y * size
    this.batch(look.crystal, true).add(p, look.size * size, q, look.tint, power * 0.35, power)
    for (const [i, { at }] of form?.parts.entries() ?? []) this.batch(`${look.crystal}+${i}`, true).add(off.set(...at).multiplyScalar(size).applyQuaternion(q).add(p), size, q, look.tint, power * 0.35, power)
  }

  /** Turns the gems to what they aim at, and moves everything on by `dt`. */
  private follow(sim: Sim, dt: number, pace: number): void {
    const t = sim.towers
    const now = shared.uTime.value
    const busy = new Map<number, number>()
    for (let i = 0; i < sim.towerCount; i++) busy.set(t[i * TOWER]!, i * TOWER)
    const steps = Math.max(1, Math.ceil(dt / 0.006))
    const h = dt / steps
    for (const s of this.states.values()) {
      const at = busy.get(s.anchor)
      s.aimed = at !== undefined && t[at + 3]! >= 0
      if (s.aimed) {
        let turn = Math.atan2(worldX(t[at! + 3]!) - s.x, worldZ(t[at! + 4]!) - s.z) - s.way
        turn -= Math.round(turn / 6.28318) * 6.28318
        s.way += turn * (1 - Math.exp(-dt * 10))
      }
      const ready = s.aimed ? Math.max(0, 1 - t[at! + 2]!) ** 2 : 0
      s.charge += (ready - s.charge) * (1 - Math.exp(-dt * 16 * Math.max(1, pace)))
      s.lean += ((s.aimed ? 0.16 : 0) - s.lean) * (1 - Math.exp(-dt * 5))
      s.since += dt
      s.flash *= Math.exp(-dt * 8)
      // The cradle: a hard spring towards open or shut.
      const shut = s.since < 0.10
      const want = shut ? -0.25 : 0.42 + (still ? 0 : 0.06 * Math.sin(now * 0.9 + s.seed * 9)) + s.charge * 0.62
      for (let k = 0; k < steps; k++) {
        s.speed += ((want - s.open) * (shut ? 2600 : 150) - s.speed * (shut ? 60 : 17)) * h
        s.open += s.speed * h
        s.kickSpeed += (-s.kick * 380 - s.kickSpeed * 18) * h
        s.kick += s.kickSpeed * h
      }
      if (!still) s.turn += dt * (1 + s.charge * 7) * (1 + s.flash * 3)
    }
  }

  /** Draws all, and their light on the ground. */
  draw(sim: Sim, dt: number, pace: number, stage: Stage, e: Energy, drafted: ReadonlySet<number>): void {
    this.follow(sim, dt, pace)
    const now = shared.uTime.value
    this.begin()
    this.sparks = e
    // New gems go first, so that they can be drawn without the others.
    const all = [...this.states.values()]
    const fresh = drafted.size > 0 ? all.filter(({ anchor }) => drafted.has(anchor)) : []
    const order = fresh.length > 0 ? [...fresh, ...all.filter(({ anchor }) => !drafted.has(anchor))] : all
    for (const [i, s] of order.entries()) {
      if (i === fresh.length) this.mark()
      s.lift = 0
      s.size = 1
      const fusion = this.fusions.get(s.anchor)
      if (fusion) {
        const age = now - fusion.since
        if (age < fusion.flash) { this.gather(s, fusion, age / fusion.flash, dt, e, stage); continue }
        const since = age - fusion.flash
        if (since > 0.9) this.fusions.delete(s.anchor)
        if (since < dt * 1.5) { s.flash = 1.8; s.speed = 12 }
        s.size = 1 + Math.exp(-since * 7) * Math.sin(since * 20 + 0.6) * 0.2
      }
      const fell = this.drops.get(s.anchor)
      if (fell !== undefined) {
        const share = Math.min(1, (now - fell) / FALL)
        s.lift = (1 - easeIn(share)) * 2.6
        if (share === 1) { this.drops.delete(s.anchor); s.speed = 9; s.flash = 1 } else e.beamNow([s.x, s.lift + 3, s.z - 0.2], [s.x, s.lift + 0.3, s.z], Beam.Cold, 0.2, looks[s.kind]!.light, 1)
      }
      this.put(s)
      const { light: c, tier } = looks[s.kind]!
      const k = (0.34 + Math.min(tier, 6) * 0.06 + s.charge * 0.18 + s.flash * 1.5) * (tier < 6 ? 1.45 : 1)
      if (s.lift < 1.5) stage.lamp(s.x, 0.42 + tier * 0.03 + s.lift, s.z + 0.05, 1.3 + tier * 0.18 + s.flash * 0.8, c.r * k, c.g * k, c.b * k)
      e.shade(s.x + 0.05, s.z + 0.06, 0.78 + tier * 0.02, 0.8)
      // The best sculptures let go of a spark now and then.
      if ((tier === 4 || tier === 5) && !still && !this.small && Math.random() < dt * 1.1 * e.detail) {
        e.mote({ x: s.x + (Math.random() - 0.5) * 0.7, y: 0.45 + Math.random() * 0.3, z: s.z - 0.1 + Math.random() * 0.3, vy: 0.12, look: Mote.Ember, life: 1.8, size: 0.013, c: { r: c.r * 1.5, g: c.g * 1.5, b: c.b * 1.5 }, flow: 0.25 })
      }
    }
    if (fresh.length === all.length) this.mark()
    this.leaving = this.leaving.filter(({ until }) => until > now)
    for (const { state } of this.leaving) if (![...this.fusions.values()].some(({ parts }) => parts.some(({ x, z }) => x === state.x && z === state.z))) this.put(state)
    this.sparks = undefined
  }

  /** Gems rise from where they stand and are drawn together, faster and faster, with current between them. */
  private gather(s: State, { old, parts }: Coming, share: number, dt: number, e: Energy, stage: Stage): void {
    const now = shared.uTime.value
    const rise = Math.sin((Math.min(1, share / 0.4) * Math.PI) / 2)
    const pull = share < 0.25 ? 0 : easeIn((share - 0.25) / 0.75)
    const { light } = looks[s.kind]!
    const core = { r: light.r * 1.4, g: light.g * 1.4, b: light.b * 1.4 }
    if (old >= 0) this.loose(old, s.x, 0.35 + rise * 0.45, s.z, now * (3 + share * 14), 0.4 + share * 1.4)
    e.moteNow(s.x, 0.8, s.z - 0.1, Mote.Glow, 0.5 + share, { r: light.r * share, g: light.g * share, b: light.b * share })
    stage.lamp(s.x, 0.9, s.z, 2.4 + share * 2, light.r * share * 3, light.g * share * 3, light.b * share * 3)
    for (const [i, { kind, x, z }] of parts.entries()) {
      const a = pull * 1.8 * (i % 2 ? 1 : -1)
      const [dx, dz] = [(x - s.x) * (1 - pull), (z - s.z) * (1 - pull)]
      const at: [number, number, number] = [s.x + dx * Math.cos(a) - dz * Math.sin(a), 0.35 + rise * 0.6 + pull * 0.1, s.z + dx * Math.sin(a) + dz * Math.cos(a)]
      this.loose(kind, ...at, now * 5 + i, 0.4 + pull * 1.3, 1 - pull * 0.25)
      const own = looks[kind]!.light
      stage.lamp(at[0], at[1], at[2], 1.8, own.r * 1.6, own.g * 1.6, own.b * 1.6)
      if (Math.random() < dt * 26) e.bolt([at[0], at[1] + 0.25, at[2]], [s.x, 0.9, s.z], 0.05, 0.13, core, 1)
      if (Math.random() < dt * 60) e.mote({ x: at[0], y: at[1] + 0.2, z: at[2], look: Mote.Ember, life: 0.5, size: 0.026, c: { r: own.r * 2, g: own.g * 2, b: own.b * 2 }, flow: 0.4 })
    }
  }

  /** One by itself at a place, for its icon. */
  single(kind: number, x: number): void { this.put({ ...stateOf(0, kind, x, 0), seed: 0.12, turn: 0.6, charge: 0.4, open: 0.75 }) }
  /** One of everything, so that all of it is on the graphics card before it is needed. */
  warm(): void {
    this.begin()
    for (let kind = 0; kind < looks.length; kind++) if (!KIND_LOOKS[kind]!.slate) { const [x, y] = middle(kind * 4 + 800); this.put({ ...stateOf(kind, kind, worldX(x), worldZ(y)) }) }
    this.mark()
    this.end()
  }
}
const ball = new THREE.Sphere()
export type { RGB }
