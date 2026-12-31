// Sparks, smoke, rings, arcs, flying stones and shots. Everything but the shots is written once, when it starts, and
// then moves by itself on the GPU (`Stream`), so that a busy wave costs no more than a quiet one.
import * as THREE from 'three/webgpu'
import {
  abs, attribute, cameraProjectionMatrix, cameraViewMatrix, cos, Fn, float, floor, fract, max, mix, normalGeometry, normalize, positionGeometry, select, sin,
  smoothstep, uv, varying, vec2, vec3, vec4,
} from 'three/tsl'
import { Batch, copy, Stream } from './batch'
import { TILE } from './board'
import { worldX, worldZ } from '../../places'
import { daylight, type Vec3 } from './light'
import { clock } from './materials'

const [a, b, c, d] = copy

/** What a particle looks like. */
export const Look = { Glow: 0, Streak: 1, Smoke: 2, Star: 3, Bubble: 4 } as const
/** What a ring looks like. */
export const Band = { Soft: 0, Shock: 1, Frost: 2, Rune: 3 } as const

const MOST = { particles: 4096, rings: 512, arcs: 1024, chunks: 768, shots: 2048 }

/** Drawn over what is there: colour is added, and `opacityNode` says how much of what was there it hides. */
export function layered(side: THREE.Side = THREE.FrontSide): THREE.MeshBasicNodeMaterial {
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side })
  material.blending = THREE.CustomBlending
  material.blendSrc = material.blendSrcAlpha = THREE.OneFactor
  material.blendDst = material.blendDstAlpha = THREE.OneMinusSrcAlphaFactor
  return material
}

/** Out of sight, for copies that are over. */
const NOWHERE = vec4(0, 0, -10, 1)

/** Copy: place, birth; speed, life; colour, size; fall, stretch, look, drag. */
function particleMaterial(): THREE.Material {
  const material = layered(THREE.DoubleSide)
  const age = clock.sub(a.w).div(b.w)
  const seconds = clock.sub(a.w)
  const slowed = float(1).sub(d.w.negate().mul(seconds).exp()).div(max(d.w, 0.001))
  const at = a.xyz.add(b.xyz.mul(slowed)).add(vec3(0, d.x.mul(seconds).mul(seconds).mul(-0.5), 0))
  const landed = vec3(at.x, max(at.y, 0.07), at.z)
  const seen = cameraViewMatrix.mul(vec4(landed, 1)).xyz
  const speed = b.xyz.mul(d.w.negate().mul(seconds).exp()).sub(vec3(0, d.x.mul(seconds), 0))
  const way = cameraViewMatrix.mul(vec4(speed, 0)).xy
  const along = select(d.y.greaterThan(0), way.div(max(way.length(), 0.001)), vec2(cos(a.w.mul(91)), sin(a.w.mul(91))))
  const long = d.y.mul(way.length()).mul(0.05).add(1)
  const isSmoke = abs(d.z.sub(Look.Smoke)).lessThan(0.5)
  const size = c.w.mul(select(isSmoke, age.mul(1.6).add(0.6), float(1).sub(age.mul(age))))
  const corner = positionGeometry.xy.mul(size)
  const out = along.mul(corner.x.mul(long)).add(vec2(along.y.negate(), along.x).mul(corner.y))
  material.vertexNode = select(age.greaterThanEqual(0).and(age.lessThan(1)), cameraProjectionMatrix.mul(vec4(seen.xy.add(out), seen.z, 1)), NOWHERE)

  const look = varying(d.z)
  const color = varying(c.rgb)
  const old = varying(age)
  const p = uv().sub(0.5).mul(2)
  const off = p.length()
  const near = off.oneMinus().max(0)
  const glow = near.mul(near).mul(0.7).add(near.pow(5).mul(1.6))
  const star = max(float(1).sub(abs(p.x).mul(abs(p.y)).mul(40).add(off)), 0).mul(1.8).add(near.pow(4))
  const bubble = smoothstep(0.22, 0.0, abs(off.sub(0.7))).mul(0.8).add(smoothstep(0.3, 0, p.sub(vec2(-0.3, 0.3)).length()))
  const smoke = near.mul(near).mul(old.oneMinus())
  const isBubble = look.greaterThan(3.5)
  const isStar = look.greaterThan(2.5)
  const smoky = look.greaterThan(1.5).and(look.lessThan(2.5))
  material.colorNode = color.mul(select(isBubble, bubble, select(isStar, star, select(smoky, smoke.mul(0.55), glow)))).mul(select(smoky, 1, smoothstep(1, 0.55, old)))
  material.opacityNode = select(smoky, smoke.mul(0.6), 0)
  return material
}

const FLAT_BAND = new THREE.RingGeometry(1, 2, 56, 1)

/** Copy: x, height, z, birth; from, to, life, width; colour, look; share of the life at which it is full, unused. */
function ringMaterial(): THREE.Material {
  const material = layered(THREE.DoubleSide)
  const age = clock.sub(a.w).div(b.z)
  const grown = float(1).sub(float(1).sub(age.clamp(0, 1)).pow(3))
  const radius = mix(b.x, b.y, grown)
  const length = positionGeometry.xy.length()
  const side = length.sub(1)
  const way = positionGeometry.xy.div(length)
  const at = max(radius.sub(b.w.mul(side.oneMinus())), 0)
  material.vertexNode = select(age.greaterThanEqual(0).and(age.lessThan(1)),
    cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(a.x.add(way.x.mul(at)), a.y, a.z.add(way.y.mul(at)), 1)), NOWHERE)
  const across = varying(side)
  const turn = varying(way)
  const look = varying(c.w)
  const old = varying(age)
  const left = old.oneMinus()
  const soft = sin(across.mul(Math.PI)).max(0)
  const shock = across.pow(3).mul(smoothstep(1, 0.93, across)).mul(1.7)
  const angle = turn.y.atan(turn.x)
  const frost = across.pow(2).mul(smoothstep(1, 0.9, across)).mul(abs(sin(angle.mul(15).add(across.mul(3)))).mul(0.8).add(0.5)).mul(1.5)
  const rune = smoothstep(0.75, 0.9, across).add(smoothstep(0.1, 0.0, abs(across.sub(0.45))).mul(select(fract(angle.mul(3.5)).lessThan(0.55), 1, 0)))
  material.colorNode = varying(c.rgb).mul(select(look.greaterThan(2.5), rune, select(look.greaterThan(1.5), frost, select(look.greaterThan(0.5), shock, soft)))).mul(left.mul(left.mul(0.4).add(0.6)))
  material.opacityNode = float(0)
  return material
}

/** Copy: from, birth; to, life; colour, width; jag, 1 for a slash, unused, seed. */
function arcMaterial(): THREE.Material {
  const material = layered(THREE.DoubleSide)
  const age = clock.sub(a.w).div(b.w)
  const from = cameraViewMatrix.mul(vec4(a.xyz, 1)).xyz
  const to = cameraViewMatrix.mul(vec4(b.xyz, 1)).xyz
  const way = to.xy.sub(from.xy)
  const along = way.div(max(way.length(), 0.001))
  const side = vec2(along.y.negate(), along.x)
  const share = positionGeometry.x
  // A new path twenty-five times a second.
  const step = floor(clock.mul(25))
  const noise = (n: number): THREE.Node<'float'> => fract(sin(floor(share.mul(12).add(0.5)).mul(n).add(d.w.mul(7.7)).add(step.mul(3.3))).mul(43758.5)).sub(0.5)
  const ends = share.mul(share.oneMinus()).mul(4).min(1)
  const jag = d.x.mul(ends).mul(noise(12.99).add(noise(78.2).mul(0.5)))
  // A slash is pointed at both ends, shoots along its way and is then drawn after itself.
  const cut = d.y.greaterThan(0.5)
  const lens = share.mul(share.oneMinus()).mul(4).max(0).sqrt()
  const width = c.w.mul(float(1).sub(age.mul(0.75))).mul(select(cut, lens, 1))
  const at = mix(from, to, select(cut, mix(age.mul(1.5).sub(0.5).clamp(0, 1), age.mul(4).add(0.35).min(1), share), share))
  material.vertexNode = select(age.greaterThanEqual(0).and(age.lessThan(1)),
    cameraProjectionMatrix.mul(vec4(at.xy.add(side.mul(positionGeometry.y.mul(width).add(jag))), at.z.add(0.2), 1)), NOWHERE)
  const across = varying(positionGeometry.y)
  const near = abs(across).oneMinus()
  const left = varying(age).oneMinus()
  material.colorNode = mix(varying(c.rgb).mul(near.mul(near).mul(1.1)), vec3(1), smoothstep(0.72, 0.95, near).mul(0.75)).mul(left).mul(1.6)
  material.opacityNode = float(0)
  return material
}

/** Pieces of rock and shell. Copy: place, birth; speed, life; colour, size; glow, unused, unused, spin. */
function chunkMaterial(): THREE.Material {
  const material = new THREE.MeshBasicNodeMaterial()
  const seconds = clock.sub(a.w)
  const age = seconds.div(b.w)
  // One bounce, then still.
  const fall = 13
  const lands = b.y.add(b.y.mul(b.y).add(a.y.mul(2 * fall)).sqrt()).div(fall)
  const after = max(seconds.sub(lands), 0)
  const first = a.y.add(b.y.mul(seconds)).sub(seconds.mul(seconds).mul(fall / 2))
  const hop = b.y.abs().mul(0.35)
  const height = select(after.greaterThan(0), max(hop.mul(after).sub(after.mul(after).mul(fall / 2)), 0), first)
  const travelled = seconds.min(lands).add(after.min(0.25).mul(0.4))
  const turn = d.w.mul(travelled)
  const [s, k] = [sin(turn), cos(turn)]
  const spun = (v: Vec3): Vec3 => {
    const p = vec3(v.x, v.y.mul(k).sub(v.z.mul(s)), v.y.mul(s).add(v.z.mul(k)))
    return vec3(p.x.mul(k).add(p.z.mul(s)), p.y, p.z.mul(k).sub(p.x.mul(s))) as unknown as Vec3
  }
  const size = c.w.mul(smoothstep(1, 0.7, age))
  const at = spun(positionGeometry as unknown as Vec3).mul(size).add(vec3(a.x.add(b.x.mul(travelled)), height.add(size.mul(0.5)), a.z.add(b.z.mul(travelled))))
  material.positionNode = select(age.greaterThanEqual(0).and(age.lessThan(1)), at, vec3(0, -100, 0))
  const normal = normalize(varying(spun(normalGeometry as unknown as Vec3)))
  material.colorNode = varying(c.rgb).mul(daylight(normal as unknown as Vec3).add(varying(d.x))).mul(varying(attribute<'vec4'>('color', 'vec4').a))
  return material
}

/** Copy: place, look; way of the trail times its length, size; colour, unused; unused. */
function shotMaterial(): THREE.Material {
  const material = layered(THREE.DoubleSide)
  const head = cameraViewMatrix.mul(vec4(a.xyz, 1)).xyz
  const tail = cameraViewMatrix.mul(vec4(b.xyz, 0)).xyz
  const along = tail.xy.div(max(tail.xy.length(), 0.001))
  const side = vec2(along.y.negate(), along.x)
  // From the head at 0 to the end of the trail at 1, with room for the glow round the head.
  const share = positionGeometry.x
  const at = head.xy.add(tail.xy.mul(max(share, 0))).sub(along.mul(max(share.negate(), 0).mul(b.w)))
  material.vertexNode = cameraProjectionMatrix.mul(vec4(at.add(side.mul(positionGeometry.y.mul(b.w))), head.z.add(tail.z.mul(max(share, 0))).add(0.15), 1))
  const u = varying(share)
  const v = varying(positionGeometry.y)
  const look = varying(a.w)
  const long = varying(tail.xy.length().div(b.w))
  const color = varying(c.rgb)
  material.colorNode = Fn(() => {
    // In sizes of the head: x back along the trail.
    const p = vec2(select(u.lessThan(0), u, u.mul(long)), v).toVar()
    const off = p.length()
    const behind = max(u, 0)
    const wide = float(1).sub(behind).mul(select(look.lessThan(0.5), 0.35, 0.62))
    const trail = smoothstep(wide, 0, abs(v)).mul(behind.oneMinus().pow(1.6)).mul(select(u.greaterThan(0), 0.75, 0))
    const halo = max(off.oneMinus(), 0).pow(2).mul(0.7)
    // Needle, drop, glint, venom, orb, fire, frost: a hard core in the shape of each.
    const needle = smoothstep(1, 0.6, abs(v).mul(6).add(max(p.x.negate(), 0).mul(1.6)).add(p.x.mul(0.25).max(0)))
    const round = smoothstep(0.5, 0.36, off)
    const glint = smoothstep(0.62, 0.3, abs(p.x).add(abs(p.y)).add(abs(p.x.mul(p.y)).mul(9)))
    const shard = smoothstep(0.62, 0.5, abs(p.x).mul(0.75).add(abs(p.y).mul(1.7)))
    const flicker = sin(clock.mul(40).add(p.x.mul(9)).add(v.mul(7))).mul(0.18).add(0.9)
    const core = select(look.lessThan(0.5), needle, select(look.lessThan(1.5), round, select(look.lessThan(2.5), glint, select(look.lessThan(3.5), round, select(look.lessThan(4.5), smoothstep(0.46, 0.3, off), select(look.lessThan(5.5), round.mul(flicker), shard))))))
    // Orbs shimmer in all colours.
    const shimmer = cos(vec3(0, 2.09, 4.19).add(p.y.atan(p.x)).add(clock.mul(9))).mul(0.5).add(0.5)
    const hot = select(look.greaterThan(3.5).and(look.lessThan(4.5)), mix(shimmer, vec3(1), smoothstep(0.3, 0.05, off)), color.mul(1.15).add(smoothstep(0.32, 0, off).mul(0.6)))
    return color.mul(trail.add(halo)).add(hot.mul(core).mul(1.5))
  })()
  material.opacityNode = float(0)
  return material
}

/** A strip along x from `from` to 1, two wide. */
function strip(from: number, pieces: number): THREE.BufferGeometry {
  const plane = new THREE.PlaneGeometry(1, 2, pieces, 1).translate(0.5, 0, 0)
  if (from < 0) {
    const x = plane.attributes.position!
    for (let i = 0; i < x.count; i++) x.setX(i, x.getX(i) === 0 ? from : (x.getX(i) - 1 / pieces) / (1 - 1 / pieces))
  }
  return plane
}

export class Effects {
  readonly meshes: THREE.Mesh[]
  /** Fewer sparks when the machine can't keep up. */
  detail = 1
  private readonly particles: Stream
  private readonly rings: Stream
  private readonly arcs: Stream
  private readonly chunks: Stream
  private readonly shots: Batch

  constructor(chunk: THREE.BufferGeometry) {
    this.particles = new Stream(new THREE.PlaneGeometry(2, 2), particleMaterial(), MOST.particles)
    this.rings = new Stream(FLAT_BAND, ringMaterial(), MOST.rings)
    this.arcs = new Stream(strip(0, 12), arcMaterial(), MOST.arcs)
    this.chunks = new Stream(chunk, chunkMaterial(), MOST.chunks)
    this.shots = new Batch(strip(-1, 4), shotMaterial(), MOST.shots)
    this.meshes = [this.chunks, this.rings, this.particles, this.arcs, this.shots].map(({ mesh }) => mesh)
    this.meshes.forEach((mesh, i) => (mesh.renderOrder = 4 + i))
  }

  clear(): void { for (const stream of [this.particles, this.rings, this.arcs, this.chunks]) stream.clear() }

  /** Sends what started since the last frame. */
  flush(): void { for (const stream of [this.particles, this.rings, this.arcs, this.chunks]) stream.flush() }

  /** One particle at a place in the world. */
  particle(
    x: number, y: number, z: number, vx: number, vy: number, vz: number, color: THREE.Color, power: number, size: number, life: number,
    look: number = Look.Glow, fall = 0, stretch = 0, drag = 1, wait = 0,
  ): void {
    const at = this.particles.add()
    const to = this.particles.values
    to[at] = x; to[at + 1] = y; to[at + 2] = z; to[at + 3] = clock.value + wait
    to[at + 4] = vx; to[at + 5] = vy; to[at + 6] = vz; to[at + 7] = life
    to[at + 8] = color.r * power; to[at + 9] = color.g * power; to[at + 10] = color.b * power; to[at + 11] = size
    to[at + 12] = fall; to[at + 13] = stretch; to[at + 14] = look; to[at + 15] = drag
  }

  /** Particles thrown out from a place on the board, given in tiles. */
  burst(column: number, row: number, height: number, color: THREE.Color, count: number, speed: number, size = 0.09, look: number = Look.Streak, power = 1.6, wait = 0): void {
    const smoke = look === Look.Smoke
    for (let i = Math.ceil(count * this.detail); i > 0; i--) {
      const angle = Math.random() * Math.PI * 2
      const out = speed * (0.35 + Math.random() * 0.65)
      this.particle(
        worldX(column), height, worldZ(row), Math.cos(angle) * out, smoke ? 0.3 + Math.random() * 0.4 : speed * (0.25 + Math.random() * 0.8), Math.sin(angle) * out,
        color, power, size * (0.6 + Math.random() * 0.8), (smoke ? 0.55 : 0.28) + Math.random() * 0.4, look, smoke ? -0.2 : 9, look === Look.Streak ? 1 : 0, smoke ? 3.5 : 1.5, wait,
      )
    }
  }

  ring(column: number, row: number, from: number, to: number, seconds: number, color: THREE.Color, look: number = Band.Shock, width = 0.5, power = 1, wait = 0): void {
    const at = this.rings.add()
    const v = this.rings.values
    v[at] = worldX(column); v[at + 1] = TILE + 0.05; v[at + 2] = worldZ(row); v[at + 3] = clock.value + wait
    v[at + 4] = from; v[at + 5] = to; v[at + 6] = seconds; v[at + 7] = width
    v[at + 8] = color.r * power; v[at + 9] = color.g * power; v[at + 10] = color.b * power; v[at + 11] = look
  }

  /** A ray from one place to another, jagged like lightning if `jag` is above 0. Places are in the world. Answers where it is in `values`. */
  arc(x: number, y: number, z: number, x2: number, y2: number, z2: number, color: THREE.Color, width: number, jag: number, life: number): number {
    const at = this.arcs.add()
    const v = this.arcs.values
    v[at] = x; v[at + 1] = y; v[at + 2] = z; v[at + 3] = clock.value
    v[at + 4] = x2; v[at + 5] = y2; v[at + 6] = z2; v[at + 7] = life
    v[at + 8] = color.r; v[at + 9] = color.g; v[at + 10] = color.b; v[at + 11] = width
    v[at + 12] = jag; v[at + 13] = 0; v[at + 15] = Math.random() * 100
    return at
  }

  /** A cut from one place to another. */
  slash(x: number, y: number, z: number, x2: number, y2: number, z2: number, color: THREE.Color, width: number, life: number, wait = 0): void {
    const at = this.arc(x, y, z, x2, y2, z2, color, width, 0, life)
    this.arcs.values[at + 3]! += wait
    this.arcs.values[at + 13] = 1
  }

  /** Pieces that fly, land and stay a moment. */
  shatter(column: number, row: number, height: number, color: THREE.Color, count: number, speed: number, size: number, glow = 0): void {
    const v = this.chunks.values
    for (let i = Math.ceil(count * this.detail); i > 0; i--) {
      const at = this.chunks.add()
      const angle = Math.random() * Math.PI * 2
      const out = speed * (0.25 + Math.random() * 0.75)
      v[at] = worldX(column) + Math.cos(angle) * 0.2; v[at + 1] = height * (0.5 + Math.random()); v[at + 2] = worldZ(row) + Math.sin(angle) * 0.2; v[at + 3] = clock.value
      v[at + 4] = Math.cos(angle) * out; v[at + 5] = speed * (0.5 + Math.random() * 0.9); v[at + 6] = Math.sin(angle) * out; v[at + 7] = 0.7 + Math.random() * 0.5
      const dim = 0.7 + Math.random() * 0.5
      v[at + 8] = color.r * dim; v[at + 9] = color.g * dim; v[at + 10] = color.b * dim; v[at + 11] = size * (0.5 + Math.random())
      v[at + 12] = glow; v[at + 15] = 6 + Math.random() * 14
    }
  }

  beginShots(): void { this.shots.begin() }
  /** A shot, with the way back along its trail. */
  shot(x: number, y: number, z: number, look: number, bx: number, by: number, bz: number, size: number, color: THREE.Color): void {
    this.shots.put(x, y, z, look, bx, by, bz, size, color.r, color.g, color.b, 0, 0, 0, 0, 0)
  }
  endShots(): void { this.shots.end() }
}
