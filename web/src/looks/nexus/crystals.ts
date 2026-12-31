// Raw crystals. Each one is the solid inside a list of planes, or a ball; the same planes are in a texture, so that the shader can
// follow a ray through the inside: veils, ghosts of earlier growth, fractures, a core that glows.
import * as THREE from 'three'
import { LIGHT, shader, TURN } from './engine'
import { Batch, depthOf } from './stock'

export const Body = { Clear: 0, Opal: 1, Metal: 2, Banded: 3, Jade: 4, Glow: 5, Two: 6 } as const
type Plane = [number, number, number, number]
interface Crystal {
  planes: Plane[]
  origin: THREE.Vector3
  axis: THREE.Vector3
  radius: number
  length: number
  seed: number
  body: number
  along: number
  ball?: number
}
const WIDE = 24
const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z)
const rad = THREE.MathUtils.degToRad

class Dice {
  private s: number
  constructor(seed: number) {
    this.s = (seed * 2654435761) >>> 0 || 1
  }
  next(): number {
    this.s = (Math.imul(this.s, 1664525) + 1013904223) >>> 0
    return ((this.s ^ (this.s >>> 13)) >>> 0) / 4294967296
  }
  in(a: number, b: number): number {
    return a + (b - a) * this.next()
  }
}

/** Planes round the y axis, from the ground up: how the eight kinds grow. `r` is the radius, `l` the length. */
type Habit = (r: number, l: number, d: Dice) => Plane[]
const slope = (a: number, up: number, d: number): Plane => [Math.cos(a) * Math.cos(up), Math.sin(up), Math.sin(a) * Math.cos(up), d]
const through = (a: number, up: number, r: number, y: number): Plane => slope(a, up, Math.cos(up) * r + Math.sin(up) * y)
const ring = (n: number, turn = 0): number[] => Array.from({ length: n }, (_, i) => turn + (i / n) * Math.PI * 2)
const FLOOR = (y = 0.1): Plane => [0, -1, 0, y]
const quartz: Habit = (r, l, d) => [
  ...ring(6).map((a) => through(a, 0, r * d.in(0.82, 1.04), 0)),
  ...ring(6).map((a, i) => through(a, rad(40), 0, l - r * (i % 2 ? d.in(0.04, 0.16) : d.in(-0.1, 0.04)))),
  FLOOR(),
]
const tooth: Habit = (r, l, d) => [
  ...ring(6, 0.2).map((a, i) => through(a + (i % 2 ? 0.14 : -0.14), rad(13), r * d.in(0.94, 1.04), l * 0.3)),
  ...ring(3, 0.7).map((a) => through(a, rad(50), 0, l - r * d.in(0.0, 0.12))),
  ...ring(6, 0.5).map((a) => through(a, rad(-24), r * 1.0, l * 0.26)),
  FLOOR(),
]
const octa: Habit = (r, l, d) => [
  ...ring(4, 0.78).map((a) => through(a, rad(37), 0, l * d.in(0.97, 1.02))),
  ...ring(4, 0.78).map((a) => through(a, rad(-37), r * 1.12 * d.in(0.95, 1.03), l * 0.47)),
  ...ring(4).map((a) => through(a, 0, r * d.in(1.02, 1.16), 0)),
  [0, 1, 0, l * d.in(0.86, 0.94)],
  FLOOR(0.02),
]
const column: Habit = (r, l, d) => [
  ...ring(6).map((a) => through(a, 0, r * d.in(0.86, 1.03), 0)),
  [0, 1, 0, l],
  ...ring(6).map((a) => through(a, rad(45), r * d.in(0.8, 0.93), l)),
  FLOOR(),
]
/** Thinner for the specials that have many. */
let thick = 0.17
const blade: Habit = (r, l, d) => [
  [0, 0, 1, r * thick],
  [0, 0, -1, r * thick],
  through(0, rad(-7), r * 0.86, l * 0.5),
  through(Math.PI, rad(-7), r * 0.86, l * 0.5),
  through(0.0, rad(38), 0, l * d.in(0.98, 1.08)),
  through(Math.PI, rad(48), 0, l * d.in(0.92, 1.04)),
  ...[1, -1].flatMap((s) => [through(s * 0.95, rad(18), r * 0.62, l * 0.6), through(Math.PI - s * 0.95, rad(22), r * 0.6, l * 0.6)]),
  FLOOR(),
]
const needle: Habit = (r, l, d) => [
  ...ring(6).map((a, i) => through(a, rad(4), r * (i % 2 ? 0.8 : 1), 0)),
  ...ring(3, d.next()).map((a) => through(a, rad(18), 0, l)),
  FLOOR(),
]
const cube: Habit = (r, _l, d) => {
  const s = [d.in(0.9, 1.05), d.in(0.9, 1.05), d.in(0.9, 1.05)].map((v) => v * r) as [number, number, number],
    c = 1 / Math.SQRT2
  return [
    [1, 0, 0, s[0]],
    [-1, 0, 0, s[0]],
    [0, 1, 0, s[1]],
    [0, -1, 0, s[1]],
    [0, 0, 1, s[2]],
    [0, 0, -1, s[2]],
    ...(
      [
        [c, c, 0],
        [-c, c, 0],
        [0, c, c],
        [0, c, -c],
        [c, 0, c],
        [-c, 0, c],
        [c, 0, -c],
        [-c, 0, -c],
      ] as const
    ).map(([x, y, z]): Plane => [x, y, z, (Math.abs(x) * s[0] + Math.abs(y) * s[1] + Math.abs(z) * s[2]) * d.in(0.9, 0.95)]),
  ]
}
const trigon: Habit = (r, l, d) => [
  ...ring(9).map((a, i) => through(a, 0, r * (i % 3 === 0 ? 0.8 : 0.98), 0)),
  ...ring(3, 0.5).map((a) => through(a, rad(68), 0, l * d.in(0.98, 1.01))),
  FLOOR(),
]
const HABITS: Habit[] = [quartz, tooth, octa, column, quartz, blade, needle, cube]

/** Grows clusters out of single crystals. */
class Cluster {
  readonly list: Crystal[] = []
  readonly d: Dice
  body = 0
  constructor(seed: number) {
    this.d = new Dice(seed + 5)
  }
  /** One that leans `tilt` degrees towards `way`, from a place on the ground. */
  stand(habit: Habit, r: number, l: number, tilt = 0, way = 0, at = V(), roll = this.d.in(0, 6.28), body = this.body): this {
    const q = new THREE.Quaternion()
      .setFromAxisAngle(
        V(Math.cos(way), 0, -Math.sin(way))
          .cross(V(0, 1, 0))
          .normalize()
          .negate(),
        rad(tilt),
      )
      .multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), roll))
    return this.put(habit(r, l, this.d), q, at, r, l, body)
  }
  /** With `ball` it is one of that radius, its middle `high` over the place, and cut by at most one plane. */
  put(planes: Plane[], q: THREE.Quaternion, at: THREE.Vector3, r: number, l: number, body = this.body, ball?: number, high = 0): this {
    this.list.push({
      planes: planes.map((p) => {
        const n = V(p[0], p[1], p[2]).normalize().applyQuaternion(q)
        return [n.x, n.y, n.z, p[3] + n.dot(at)]
      }),
      origin: V(0, high, 0).applyQuaternion(q).add(at),
      axis: V(0, 1, 0).applyQuaternion(q),
      radius: r,
      length: l,
      seed: this.d.next(),
      body,
      along: habitGrain,
      ...(ball === undefined ? {} : { ball }),
    })
    return this
  }
  ball(x: number, y: number, z: number, r: number, body = this.body): this {
    this.list.push({ planes: [], origin: V(x, y, z), axis: V(0, 1, 0), radius: r, length: r, seed: this.d.next(), body, along: 0, ball: r })
    return this
  }
}
/** Fine lines on the sides: 0 across, 1 along, as in nature. */
let habitGrain = 0
const GRAIN = [0, 1, 0.5, 1, 0, 0.5, 1, 0.5]

function balls(c: Cluster, count: number, wide: number, high: number, size: number): void {
  // On a dome, the largest in the middle.
  c.ball(0, high * 0.56, 0, size)
  for (let i = 1; i < count; i++) {
    const t = i / count,
      a = i * 2.39996,
      r = Math.sqrt(t) * wide
    c.ball(Math.cos(a) * r, high * 0.56 * (1 - t * 0.85) + size * 0.1, Math.sin(a) * r, size * (0.88 - 0.42 * t) * c.d.in(0.85, 1.12))
  }
}
/** One crystal of a type before it is set down: its planes from its foot, or a ball `high` over it. */
interface Part {
  planes: Plane[]
  r: number
  l: number
  ball?: number
  high?: number
}
/** How thick against how long the types are. Opals are balls and Topaz blocks, sized by their thickness. */
const FORM = [
  [1, 1],
  [1.08, 1.06],
  [1.42, 0.86],
  [1.12, 0.84],
  [1.3, 1],
  [1.4, 0.96],
  [0.86, 1.14],
  [1, 1],
] as const
/** The same for those that float. */
const FLOATING = [
  [1, 1.02],
  [1.06, 1.1],
  [1.2, 1],
  [1.06, 0.74],
  [1.12, 1],
  [1.28, 1.02],
  [0.93, 1.1],
  [0.92, 1],
] as const
const OPAL = 4
const TOPAZ = 7
const raised = (planes: Plane[], by: number): Plane[] => planes.map(([x, y, z, d]) => [x, y, z, d + y * by])
/** One that stands on the ground, whole. */
function whole(type: number, r: number, l: number, d: Dice): Part {
  const [wide, long] = [r * FORM[type]![0], l * FORM[type]![1]]
  if (type === OPAL) return { planes: [], r: wide, l: wide * 2, ball: wide, high: wide * 0.92 }
  if (type === TOPAZ) return { planes: raised(cube(wide, wide, d), wide), r: wide, l: wide * 2 }
  return { planes: HABITS[type]!(wide, long, d), r: wide, l: long }
}
/** One that never touched the ground: it ends below as it does above. */
function floating(type: number, r: number, l: number, d: Dice): Part {
  const [wide, long] = [r * FLOATING[type]![0], l * FLOATING[type]![1]]
  const pointed = (n: number, turn: number, waist = 0.5): Plane[] =>
    ring(n, turn).flatMap((a) => [through(a, Math.atan(wide / (long * (1 - waist))), wide * d.in(0.95, 1.03), long * waist), through(a, -Math.atan(wide / (long * waist)), wide, long * waist)])
  if (type === OPAL) return { planes: [], r: wide, l: wide * 2, ball: wide, high: long / 2 }
  if (type === TOPAZ) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.615, 0, 0)).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 4))
    const turned = cube(wide, wide, d).map(([x, y, z, far]): Plane => {
      const n = V(x, y, z).applyQuaternion(q)
      return [n.x, n.y, n.z, far]
    })
    return { planes: raised(turned, long / 2), r: wide, l: long }
  }
  const planes: Plane[][] = [
    [...ring(6).map((a) => through(a, 0, wide * d.in(0.92, 1), 0)), ...ring(6).flatMap((a) => [through(a, rad(50), 0, long), through(a, rad(-50), 0, 0)])],
    pointed(6, 0.2, 0.42),
    pointed(4, 0.5),
    [...ring(6).map((a) => through(a, 0, wide, 0)), [0, 1, 0, long], [0, -1, 0, 0], ...ring(6).flatMap((a) => [through(a, rad(45), wide * 0.72, long), through(a, rad(-45), wide * 0.72, 0)])],
    [],
    [[0, 0, 1, wide * 0.24], [0, 0, -1, wide * 0.24], ...pointed(2, 0, 0.45), ...[0.75, -0.75, Math.PI - 0.75, Math.PI + 0.75].flatMap((a) => [through(a, rad(24), wide * 0.62, long * 0.62), through(a, rad(-24), wide * 0.62, long * 0.34)])],
    pointed(6, 0, 0.4),
  ]
  return { planes: planes[type]!, r: wide, l: long }
}

/** The parts that a gem consists of, and what travels with them: see `basic`. */
export const ROOT = 'root'
export const SHARD = 'shard'
/**
 * The qualities. Each is a form of its own, the same for all types:
 * a snapped stump beside its crumbs; one split in two halves that fell apart; a whole one; four round an open middle; a large
 * one that floats over the root it broke from; and a heart with a ring of shards round it. The last two come in two parts, as they move apart from each other.
 */
function basic(type: number, tier: number, part = ''): Cluster {
  const c = new Cluster(type * 7 + tier * 31)
  const { d } = c
  habitGrain = GRAIN[type]!
  thick = 0.27
  if (type === OPAL) c.body = Body.Opal
  const stand = (one: Part, { x = 0, y = 0, z = 0, tilt = 0, way = 0, roll = 0, cuts = [] }: { x?: number; y?: number; z?: number; tilt?: number; way?: number; roll?: number; cuts?: Plane[] } = {}): void => {
    const q = new THREE.Quaternion().setFromAxisAngle(V(Math.sin(way), 0, Math.cos(way)), -rad(tilt)).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), roll))
    // Cuts are given as the crystal stands, whatever its roll.
    const back = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -roll)
    const more = cuts.map(([a, b, e, far]): Plane => {
      const n = V(a, b, e).normalize().applyQuaternion(back)
      return [n.x, n.y, n.z, far]
    })
    c.put([...one.planes, ...more], q, V(x, y, z), one.r, one.l, c.body, one.ball, one.high)
  }
  const crumb = (x: number, z: number, r: number, roll: number): void =>
    stand(whole(type, r, r * 2.6, d), { x, z, roll, tilt: type === OPAL ? 0 : 62, way: roll, cuts: [[0.3, 1, 0, r * 1.5]] })
  /** The great Sapphires bristle: needles round the one in the middle. */
  const spray = (y: number, l: number, tilt: number): void => {
    if (type === 6) for (const a of ring(6, 0.5)) stand(whole(type, 0.055, l, d), { y, tilt, way: a, roll: a })
  }
  const broken = (h: number): Plane[] => [
    [0.42, 1, 0.12, h],
    [-0.5, 1, 0.5, h * 1.12],
  ]
  if (tier === 0) {
    stand(whole(type, 0.15, 0.7, d), { x: -0.13, z: -0.05, tilt: 7, way: Math.PI, cuts: type === OPAL ? [[0.5, 1, 0.35, 0.18]] : broken(0.23) })
    crumb(0.22, 0.04, 0.075, 0.4)
    crumb(0.07, 0.22, 0.06, 2.1)
  } else if (tier === 1) {
    const [r, l] = [0.19, 0.58]
    stand(whole(type, r, l, d), { x: -0.09, tilt: 12, way: Math.PI, cuts: [[1, 0.06, 0, -0.012]] })
    stand(whole(type, r, l, d), { x: 0.12, tilt: 46, way: 0, cuts: [[-1, 0.06, 0, -0.012]] })
  } else if (tier === 2) stand(whole(type, 0.21, 0.76, d))
  else if (tier === 3) {
    for (const a of ring(4, Math.PI / 4)) stand(whole(type, type === 5 ? 0.15 : 0.138, 0.36, d), { x: Math.cos(a) * 0.39, z: -Math.sin(a) * 0.39, tilt: 20, way: a })
  } else if (tier === 4) {
    if (part === ROOT) stand(whole(type, 0.17, 0.7, d), { z: 0.05, cuts: type === OPAL ? [[0.1, 1, 0.1, 0.1]] : broken(0.09) })
    else {
      stand(floating(type, 0.315, 0.8, d))
      spray(0.36, 0.34, 58)
    }
  } else if (part === SHARD) stand(floating(type, 0.1, 0.28, d), { y: -0.14 * FLOATING[type]![1] })
  else {
    stand(floating(type, 0.26, 0.66, d), { y: -0.33 * FLOATING[type]![1] })
    spray(-0.05, 0.3, 58)
  }
  return c
}
/** The specials, in the order of `SPECIALS`. */
const SPECIAL: ((c: Cluster) => void)[] = [
  (c) => {
    c.body = Body.Banded
    balls(c, 15, 0.38, 0.72, 0.27)
  },
  (c) => {
    c.body = Body.Metal
    habitGrain = 0.5
    c.stand(octa, 0.24, 0.72, 0)
    for (const a of ring(5, 0.3)) c.stand(octa, 0.15, 0.5, 36, a, V(Math.cos(a) * 0.22, 0.04, -Math.sin(a) * 0.22))
    for (const a of ring(5, 0.9)) c.stand(needle, 0.05, 0.62, 24, a, V(Math.cos(a) * 0.1, 0.1, -Math.sin(a) * 0.1))
  },
  (c) => {
    habitGrain = 1
    c.stand(column, 0.33, 0.56, 0, 0, V(), 0.3)
    for (const a of ring(6, 0.3)) c.stand(blade, 0.17, 0.66, 40, a, V(Math.cos(a) * 0.26, 0, -Math.sin(a) * 0.26), a + Math.PI / 2)
  },
  (c) => {
    c.body = Body.Jade
    c.ball(0, 0.36, 0, 0.32).ball(0.2, 0.2, 0.13, 0.22).ball(-0.22, 0.2, 0.1, 0.2).ball(0.03, 0.17, -0.22, 0.21).ball(-0.04, 0.64, 0.02, 0.18)
  },
  (c) => {
    for (const [i, a] of [0, ...ring(6, 0.2)].entries())
      c.stand(quartz, i ? 0.1 : 0.15, i ? 0.62 + 0.1 * (i % 3) : 1.02, i ? 17 + 6 * (i % 2) : 0, a, V(i ? Math.cos(a) * 0.13 : 0, 0, i ? -Math.sin(a) * 0.13 : 0))
  },
  (c) => {
    habitGrain = 0.5
    for (const [i, a] of ring(7, 0.1).entries())
      c.stand(blade, 0.3, 0.84 - 0.14 * (i % 2), 22 + 12 * (i % 2), a, V(Math.cos(a) * 0.13, 0, -Math.sin(a) * 0.13), a + Math.PI / 2)
    c.ball(0, 0.36, 0, 0.17, Body.Glow)
  },
  (c) => {
    c.body = Body.Opal
    c.ball(0, 0.38, 0, 0.36)
    for (const [i, a] of ring(7, 0.3).entries()) c.ball(Math.cos(a) * 0.33, 0.16 + 0.05 * (i % 2), Math.sin(a) * 0.33, 0.14 + 0.03 * (i % 2))
  },
  (c) => {
    habitGrain = 1
    c.stand(column, 0.22, 0.98, 0, 0, V(), 0.4)
    for (const [i, a] of ring(6, 0.4).entries()) c.stand(column, 0.15, 0.8 - 0.13 * (i % 3), 4, a, V(Math.cos(a) * 0.29, 0, -Math.sin(a) * 0.29))
  },
  (c) => {
    c.body = Body.Metal
    for (const [i, a] of [0, ...ring(6, 0.5)].entries())
      c.put(
        cube(i ? 0.135 : 0.23, 0.2, c.d),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0.6 + i, 0.78, 0.3 * i)),
        V(i ? Math.cos(a) * 0.29 : 0, i ? 0.17 + 0.1 * (i % 2) : 0.42, i ? Math.sin(a) * 0.29 : 0),
        0.18,
        0.18,
      )
  },
  (c) => {
    habitGrain = 0.5
    c.stand(octa, 0.4, 1.02, 0, 0, V(), 0.4)
    for (const a of ring(5, 0.2)) c.stand(octa, 0.15, 0.36, 28, a, V(Math.cos(a) * 0.36, 0, -Math.sin(a) * 0.36))
  },
  (c) => {
    c.body = Body.Glow
    habitGrain = 1
    for (const [i, a] of [0, ...ring(6, 0.5)].entries())
      c.stand(column, i ? 0.13 : 0.22, i ? 0.34 + 0.09 * (i % 3) : 0.7, i ? 10 : 0, a, V(i ? Math.cos(a) * 0.31 : 0, 0, i ? -Math.sin(a) * 0.31 : 0))
  },
  (c) => {
    habitGrain = 1
    c.stand(tooth, 0.27, 1.12, 0)
    for (const a of ring(6, 0.2)) c.stand(tooth, 0.135, 0.64, 32, a, V(Math.cos(a) * 0.17, 0, -Math.sin(a) * 0.17))
  },
  (c) => {
    c.body = Body.Two
    habitGrain = 1
    for (const [i, a] of [0, ...ring(5, 0.2)].entries())
      c.stand(trigon, i ? 0.13 : 0.21, i ? 0.72 : 1.06, i ? 19 : 0, a, V(i ? Math.cos(a) * 0.2 : 0, 0, i ? -Math.sin(a) * 0.2 : 0))
  },
  (c) => {
    c.stand(quartz, 0.32, 1.72, 0, 0, V(), 0.5)
    for (const [i, a] of ring(8, 0.2).entries()) c.stand(quartz, 0.17, 1.12 - 0.28 * (i % 2), 15 + 9 * (i % 2), a, V(Math.cos(a) * 0.27, 0, -Math.sin(a) * 0.27))
    for (const a of ring(10, 0.4)) c.stand(quartz, 0.09, 0.5, 46, a, V(Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4))
  },
]

/** The solid inside planes: each face is a big square cut down by all the others. */
function solid(one: Crystal, row: number, out: number[], index: number[], coarse: boolean): void {
  const count = (): number => out.length / 7
  if (one.ball) {
    const p = new THREE.IcosahedronGeometry(1, coarse ? 1 : 4).getAttribute('position')
    const [cut] = one.planes
    const far = (n: THREE.Vector3): number => (cut ? cut[0] * (one.origin.x + n.x * one.ball!) + cut[1] * (one.origin.y + n.y * one.ball!) + cut[2] * (one.origin.z + n.z * one.ball!) - cut[3] : -1)
    const add = (n: THREE.Vector3, face = n): void => void out.push(one.origin.x + n.x * one.ball!, one.origin.y + n.y * one.ball!, one.origin.z + n.z * one.ball!, face.x, face.y, face.z, row)
    const fan = (loop: THREE.Vector3[], face?: THREE.Vector3): void => {
      const at = count()
      for (const n of loop) add(n, face)
      for (let i = 1; i + 1 < loop.length; i++) index.push(at, at + i, at + i + 1)
    }
    for (let i = 0; i < p.count; i += 3) {
      const loop = [0, 1, 2].map((k) => V().fromBufferAttribute(p, i + k).normalize())
      const kept = loop.flatMap((n, k) => {
        const next = loop[(k + 1) % 3]!
        const [a, b] = [far(n), far(next)]
        return [...(a <= 0 ? [n] : []), ...(a * b < 0 ? [n.clone().lerp(next, a / (a - b)).normalize()] : [])]
      })
      if (kept.length > 2) fan(kept)
    }
    if (cut) {
      const n = V(cut[0], cut[1], cut[2])
      const off = (cut[3] - n.dot(one.origin)) / one.ball
      const a = V(Math.abs(n.y) < 0.9 ? 0 : 1, Math.abs(n.y) < 0.9 ? 1 : 0, 0).cross(n).normalize()
      const b = V().crossVectors(n, a)
      const wide = Math.sqrt(Math.max(0, 1 - off * off))
      fan(ring(coarse ? 12 : 40).map((t) => n.clone().multiplyScalar(off).addScaledVector(a, Math.cos(t) * wide).addScaledVector(b, Math.sin(t) * wide)), n)
    }
    return
  }
  one.planes.forEach((plane, k) => {
    const n = V(plane[0], plane[1], plane[2]),
      a = V(Math.abs(n.y) < 0.9 ? 0 : 1, Math.abs(n.y) < 0.9 ? 1 : 0, 0)
        .cross(n)
        .normalize(),
      b = V().crossVectors(n, a)
    let loop = [
      [-3, -3],
      [3, -3],
      [3, 3],
      [-3, 3],
    ].map(([x, y]) => n.clone().multiplyScalar(plane[3]).addScaledVector(a, x!).addScaledVector(b, y!))
    one.planes.forEach((q, j) => {
      if (j === k || !loop.length) return
      const next: THREE.Vector3[] = [],
        far = (p: THREE.Vector3): number => p.x * q[0] + p.y * q[1] + p.z * q[2] - q[3]
      loop.forEach((p, i) => {
        const r = loop[(i + 1) % loop.length]!,
          [fp, fr] = [far(p), far(r)]
        if (fp <= 0) next.push(p)
        if (fp * fr < 0) next.push(p.clone().lerp(r, fp / (fp - fr)))
      })
      loop = next
    })
    if (loop.length < 3) return
    const at = count()
    for (const p of loop) out.push(p.x, p.y, p.z, n.x, n.y, n.z, row)
    for (let i = 1; i + 1 < loop.length; i++) index.push(at, at + i, at + i + 1)
  })
}

const PLACE = /* glsl */ `
in vec3 normal2; in float row; in vec4 aPos, aTurn, aTint, aAnim; uniform float uTime; ${TURN}
vec3 place(vec3 p) {
#ifdef GROW
  // Ice comes up out of the ground and later sinks into frost.
  p *= vec3(mix(0.55, 1.0, aAnim.x), aAnim.x, mix(0.55, 1.0, aAnim.x));
#endif
  return spin(aTurn, p * aPos.w) + aPos.xyz;
}`
const VERTEX = `${PLACE}
flat out vec3 vN, vEye; flat out vec4 vTurn, vTint, vAnim; flat out float vRow; out vec3 vP, vW, vSmooth;
void main() { vec3 p = place(position); vW = p; vP = position; vN = normal2; vSmooth = normal2; vRow = row; vTurn = aTurn; vTint = aTint; vAnim = aAnim; vEye = spin(vec4(-aTurn.xyz, aTurn.w), cameraPosition - aPos.xyz) / aPos.w; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`
const FRAGMENT = /* glsl */ `
${LIGHT} ${TURN}
flat in vec3 vN, vEye; flat in vec4 vTurn, vTint, vAnim; flat in float vRow; in vec3 vP, vW, vSmooth; uniform sampler2D uPlanes; uniform float uTone, uEdge;
vec4 P(int k) { return texelFetch(uPlanes, ivec2(k + 3, int(vRow + 0.5)), 0); }
int count; bool ball; vec4 origin, axis, own;
/** How far it is to the far side from a place inside, and which way that looks. */
float leave(vec3 p, vec3 d, out vec3 n) {
  if (ball) { vec3 q = p - origin.xyz; float b = dot(q, d), t = -b + sqrt(max(b * b - dot(q, q) + axis.w * axis.w, 0.0)); n = normalize(q + d * t); if (count > 0) { vec4 k = P(0); float c = dot(k.xyz, d); if (c > 1e-4) { float t2 = max((k.w - dot(k.xyz, p)) / c, 0.0); if (t2 < t) { t = t2; n = k.xyz; } } } return t; }
  float best = 9.0; n = -d; for (int i = 0; i < count; i++) { vec4 q = P(i); float c = dot(q.xyz, d); if (c > 1e-4) { float t = (q.w - dot(q.xyz, p)) / c; if (t < best) { best = t; n = q.xyz; } } } return max(best, 0.0);
}
/** Distance to the nearest edge of the face that a place is on. */
float edgeOf(vec3 p, vec3 n) { if (ball) { if (count == 0) return 1.0; vec4 q = P(0); float off = q.w - dot(q.xyz, p); return off > 0.002 ? off : axis.w - length(p - origin.xyz); } float e = 9.0; for (int i = 0; i < count; i++) { vec4 q = P(i); float c = dot(q.xyz, n); if (c < 0.995) e = min(e, (q.w - dot(q.xyz, p)) / sqrt(1.0 - c * c)); } return e; }
float inside(vec3 p) { if (ball) return axis.w - length(p - origin.xyz); float e = 9.0; for (int i = 0; i < count; i++) { vec4 q = P(i); if (q.y > -0.5) e = min(e, q.w - dot(q.xyz, p)); } return e; }
/** What a small one skips, as nobody could see it: fewer steps through the inside, no fractures, no second bounce. */
#ifdef FAR
const int STEPS = 3;
#else
const int STEPS = 9;
#endif
vec3 seen(vec3 d, float soft) { vec3 w = spin(vTurn, d); vec3 c = room(w, soft); return c + vec3(0.05, 0.052, 0.06) * smoothstep(0.2, -0.6, w.y); }
void main() {
  int r = int(vRow + 0.5); origin = texelFetch(uPlanes, ivec2(0, r), 0); axis = texelFetch(uPlanes, ivec2(1, r), 0); own = texelFetch(uPlanes, ivec2(2, r), 0); ball = origin.w < 0.5; count = int(abs(origin.w) + 0.5);
  float R = axis.w, L = own.x, seed = own.y; int body = int(own.z + 0.5);
  vec3 p = vP, n = ball ? normalize(vSmooth) : vN, d = normalize(p - vEye), v = -spin(vTurn, d); float e = edgeOf(p, n), along = dot(p - origin.xyz, axis.xyz); vec3 side = cross(axis.xyz, n);
  // Growth on the faces: fine steps across or along the sides, low hills, chips at the edges.
  float flank = 1.0 - smoothstep(0.15, 0.5, abs(dot(n, axis.xyz))); vec3 bend = vec3(0);
#ifndef FAR
  if (!ball) {
    float x = own.w < 0.75 ? along : dot(p, side), y = own.w < 0.75 ? dot(p, side) : along; float s = texture(uNoise, vec2(x * 3.6 + seed * 7.0, y * 0.22 + seed)).b + texture(uNoise, vec2(x * 1.5 + seed, y * 0.12)).g * 0.8 - 0.9; bend += (own.w < 0.75 ? axis.xyz : side) * s * 0.20 * flank;
    vec3 h = texture(uNoise3, p * 2.3 + seed * 5.0).rgb - 0.5; bend += h * 0.16;
    float chip = smoothstep(0.035, 0.0, e) * smoothstep(0.55, 0.75, texture(uNoise3, p * 7.0 + seed).b); bend += (texture(uNoise3, p * 11.0).rgb - 0.5) * chip * 1.5;
  } else bend = (texture(uNoise3, p * 2.6 + seed * 3.0).rgb - 0.5) * 0.16;
#endif
  vec3 m = normalize(n + bend), wn = spin(vTurn, m); float nd = clamp(dot(m, -d), 0.02, 1.0); if (dot(m, d) > -0.02) m = n;
  float sun = sunAt(vW, spin(vTurn, n)); vec3 way, lamp = lampAt(vW, wn, way);
  vec3 tint = vTint.rgb, glow = (tint * tint * 0.75 + tint * 0.35) * mix(1.55, 0.42, dot(tint, vec3(0.25, 0.60, 0.15))); float power = vAnim.x, pale = smoothstep(0.45, 0.85, min(tint.r, min(tint.g, tint.b))), high = clamp(along / L, 0.0, 1.0); if (ball) high = clamp((p.y - origin.y) / R * 0.5 + 0.5, 0.0, 1.0);
  float f = 0.10 + 0.90 * pow(1.0 - nd, 5.0); vec3 mirror = reflect(d, m), c = vec3(0);
  vec3 gleam = seen(mirror, 0.05) * f * (0.4 + 0.6 * sun); vec3 half_ = normalize(uSun + v); gleam += uKey * sun * (pow(max(dot(wn, half_), 0.0), 180.0) * 3.2 + pow(max(dot(wn, half_), 0.0), 22.0) * 0.14); gleam += lamp * pow(max(dot(wn, normalize(way + v)), 0.0), 26.0) * 0.45;
  if (body == 2) {
    // Native metal: hackly, bright on its edges.
    vec3 base = tint * tint * 0.5 + tint * 0.45; vec3 k = normalize(m + (texture(uNoise3, p * 6.0 + seed).rgb - 0.5) * 0.55); vec3 wk = spin(vTurn, k); float nl = max(dot(wk, uSun), 0.0);
    c = base * (uKey * nl * sun * 0.75 + 0.12 + lamp * max(dot(wk, way), 0.0)) + base * seen(reflect(d, k), 0.25) * 1.6 + base * uKey * pow(max(dot(wk, half_), 0.0), 30.0) * 1.8 * sun + base * smoothstep(0.03, 0.0, e) * 0.35;
    c += glow * (power * 0.35 + vTint.a) * pow(1.0 - nd, 1.5); gl_FragColor = vec4(back(c, vAnim.z), 1.0); return;
  }
  vec3 t = refract(d, m, 1.0 / 1.62), out_; float s = leave(p, t, out_); vec3 T = vec3(1.0 - f), sum = vec3(0);
  vec3 dark = -log(clamp(tint, 0.02, 0.96)) * 0.95 + 0.10; float cloudy = body == 4 ? 3.2 : body == 3 ? 7.0 : body == 1 ? 1.25 : 0.24;
  vec3 light = uKey * (0.12 + 0.88 * sun) * (0.10 + 0.90 * pow(max(dot(wn, uSun), 0.0), 1.5)) + 0.05 + lamp * 0.45;
  float shake = texture(uNoise, gl_FragCoord.xy / 256.0).a - 0.5; float ds = s / float(STEPS), dn = ds / R;
  vec3 crack1 = normalize(vec3(sin(seed * 40.0), 0.6 + seed, cos(seed * 40.0))), crack2 = normalize(vec3(cos(seed * 91.0), 0.3 - seed, sin(seed * 61.0)));
  float c1 = R * (seed - 0.5) + L * 0.42, c2 = R * (0.5 - seed) + L * 0.24, before1 = dot(p - origin.xyz, crack1) - c1, before2 = dot(p - origin.xyz, crack2) - c2;
  for (int i = 0; i < STEPS; i++) {
    vec3 x = p + t * ds * (float(i) + 0.5 + shake * 0.8), y = x - origin.xyz; float a = dot(y, axis.xyz), h = clamp(a / L, 0.0, 1.0), off = length(y - axis.xyz * a) / R; vec4 q = texture(uNoise3, x * vec3(1.35, 0.9, 1.35) + seed * 3.0);
    // Veils that hang in it, milk at the root, ghosts of the shapes it had.
    float veil = smoothstep(0.54, 0.70, q.r + (1.0 - h) * 0.13) * (0.35 + 1.3 * q.b), root = ball ? 0.0 : smoothstep(0.34, 0.0, h), deep = ball || body == 3 ? inside(x) / R : 0.5;
#ifdef FAR
    float ghost = 0.0;
#else
    if (!ball) deep = inside(x) / R;
    float ghost = ball ? 0.0 : (smoothstep(0.045, 0.0, abs(deep - 0.24)) * 0.8 + smoothstep(0.04, 0.0, abs(deep - 0.46)) * 0.55) * smoothstep(0.30, 0.7, h) * (0.3 + q.g);
#endif
    float milk = (cloudy + veil * 1.35 + root * 0.9 + ghost * 1.5) * (body == 1 ? 1.0 : mix(1.0, 0.42, pale)); vec3 hue = mix(tint, vec3(1), 0.03 + 0.30 * (ghost * 0.5 + root) * (1.0 - pale));
    if (body == 1) {
      // Opal: small plates of pure colour that change with the angle.
      vec3 cell = floor(x * 13.0 + (q.rgb - 0.5) * 3.2); vec3 z = fract(sin(vec3(dot(cell, vec3(12.99, 78.23, 37.72)), dot(cell, vec3(39.35, 11.14, 83.16)), dot(cell, vec3(73.16, 52.24, 9.15)))) * 43758.55) * 2.0 - 1.0; float fire = pow(abs(dot(normalize(z), normalize(d + vec3(0.2, 0.5, 0.1)))), 2.0);
      hue = mix(hue, spectrum(z.x * 0.6 + dot(z, d) * 0.7 + uTime * 0.02) * 1.5, 0.95 * smoothstep(0.15, 0.6, fire)); milk *= 0.55 + 2.6 * fire * smoothstep(0.55, 0.2, deep);
    }
    if (body == 3) { float band = sin(deep * 62.0 + q.r * 9.0); hue = mix(tint * 0.30, mix(tint, vec3(0.6, 1.0, 0.8), 0.25), smoothstep(-0.3, 0.5, band)); }
    if (body == 6) { hue = mix(vec3(1.0, 0.18, 0.48), tint, smoothstep(0.42, 0.62, off + (h - 0.5) * 0.5)); }
    vec3 give = hue * light * milk * (0.10 + 0.26 * q.b * q.b * 2.0); if (body == 1) give += hue * smoothstep(1.0, 1.4, max(hue.r, max(hue.g, hue.b))) * smoothstep(0.6, 0.1, deep) * 1.6;
    // The core: a thread of light up the axis, fed from the root, that breathes.
    float core = exp(-off * off * (ball ? 2.6 : 11.0)) * (ball ? 0.75 : mix(1.9, 0.25, smoothstep(0.0, 0.95, h))); float flow = 0.72 + 0.5 * q.g * (0.7 + 0.3 * sin(uTime * 2.2 - h * 9.0 + seed * 6.0));
    if (body == 5) core = core * 1.6 + 0.35; vec3 hot = body == 6 ? mix(vec3(1.0, 0.25, 0.5), glow, 0.4) : mix(glow, vec3(1.0), 0.16 * core); give += hot * core * flow * (0.22 + power * 2.3) * 1.25 * (1.0 - 0.45 * pale); give += glow * vTint.a * 1.1;
    vec3 fade = exp(-(dark * (body == 1 ? 0.35 : 1.0) + milk * 0.34) * dn); sum += T * give * dn * 0.95; T *= fade;
#ifndef FAR
    // Fractures: flat mirrors inside that flash in the colours of thin air.
    float now1 = dot(y, crack1) - c1, now2 = dot(y, crack2) - c2; if (!ball && body < 2) { if (now1 * before1 < 0.0 && q.g > 0.44) sum += T * (spectrum(q.r * 2.0 + q.b) * 0.5 + tint * 0.5) * light * smoothstep(0.44, 0.60, q.g) * pow(abs(dot(crack1, reflect(d, n))), 3.0) * 0.8; if (now2 * before2 < 0.0 && q.b > 0.47) sum += T * mix(tint, vec3(1), 0.5) * light * smoothstep(0.47, 0.62, q.b) * 0.20; } before1 = now1; before2 = now2;
#endif
  }
#ifndef FAR
  // The far side: its edges show through, and light goes on from face to face once more.
  vec3 far_ = p + t * s; float e2 = edgeOf(far_, out_); vec3 t2 = reflect(t, out_), n3; float s2 = leave(far_, t2, n3); vec3 mid = far_ + t2 * s2 * 0.5 - origin.xyz; float a2 = dot(mid, axis.xyz), o2 = length(mid - axis.xyz * a2) / R;
  vec3 T2 = T * exp(-dark * s2 / R * 0.7); sum += T * tint * (0.25 + 0.75 * sun) * (pow(max(dot(spin(vTurn, t), -uSun) * 0.5 + 0.5, 0.0), 9.0) * 0.9 + pow(max(dot(spin(vTurn, t2), uSun), 0.0), 5.0) * 1.5); sum += T2 * (seen(t2, 0.12) * 1.2 + glow * exp(-o2 * o2 * 4.0) * (0.35 + power * 1.6) * 0.6 * s2 / R) * (ball ? 0.4 : 1.0); sum += T * mix(tint, vec3(1), 0.35) * light * smoothstep(0.016, 0.002, e2) * 0.24;
#else
  vec3 t2 = reflect(t, out_), T2 = T; sum += T * tint * (0.25 + 0.75 * sun) * pow(max(dot(spin(vTurn, t), -uSun) * 0.5 + 0.5, 0.0), 9.0) * 0.9 + T * seen(t2, 0.12) * 0.6;
#endif
  // Each face looks into another part of it: those turned to the window are full of light, the others deep.
  float face = ball ? 0.5 : fract(sin(dot(n, vec3(12.99, 78.23, 37.72)) + seed * 9.0) * 43758.55), turned = dot(spin(vTurn, ball ? m : n), normalize(vec3(-0.58, 0.66, 0.30))); sum *= mix(0.16, 1.75, smoothstep(-0.35, 1.0, turned) * smoothstep(-0.35, 1.0, turned)) * mix(0.62, 1.35, face);
  sum += pale * (1.0 - float(body == 1)) * T2 * spectrum(face * 3.0 + dot(t2, vec3(1.7, 2.3, 0.9))) * smoothstep(0.55, 1.0, fract(face * 7.0 + dot(t2, vec3(2.1, 1.3, 1.9)) * 1.5)) * 0.32 * (0.3 + sun);
  c = sum + gleam;
  // Worn edges are white where they face the window; the thin tip lets light through.
  float line = smoothstep(uEdge, uEdge * 0.15, e) * (0.45 + 0.55 * texture(uNoise3, p * 5.0 + seed).b); c += mix(tint, vec3(1), 0.45) * light * line * 0.55 * (0.35 + 0.65 * max(dot(wn, uSun) + 0.3, 0.0)); c += mix(glow, vec3(1), 0.2) * line * (power * 0.7 + vTint.a * 0.8);
  c += (tint * 0.5 + 0.06) * pow(1.0 - nd, 2.5) * vec3(0.7, 0.8, 1.0) * 0.30; c += glow * vTint.a * (0.35 + 0.9 * high);
#ifdef GROW
  c *= 0.75 + 0.25 * vAnim.x; if (vAnim.y > 0.0) { float z = texture(uNoise3, p * 3.0).r * 0.75 + texture(uNoise3, p * 9.0).b * 0.25; if (z < vAnim.y) discard; c += glow * smoothstep(0.08, 0.0, z - vAnim.y) * 1.5; }
#endif
  // Deep where little light gets, clear where it does.
  c *= mix(0.50, 1.22, smoothstep(0.03, 0.55, max(c.r, max(c.g, c.b))));
  gl_FragColor = vec4(back(c * uTone, vAnim.z), 1.0);
}`

export class Crystals {
  /** Close by, and for when they are small. */
  private readonly near: THREE.ShaderMaterial
  private readonly small: THREE.ShaderMaterial
  private readonly ice: THREE.ShaderMaterial
  private readonly depth: THREE.ShaderMaterial
  private readonly iceDepth: THREE.ShaderMaterial
  private readonly shapes = new Map<string, THREE.BufferGeometry[]>()
  private readonly batches: Batch[] = []
  /** How bright they are, and how wide the light on their edges is. */
  readonly tone = { value: 1 }
  readonly edge = { value: 0.013 }

  constructor() {
    const list: [string, Cluster][] = []
    for (let type = 0; type < 8; type++) {
      for (let tier = 0; tier < 6; tier++) list.push([`${type}-${tier}`, basic(type, tier)])
      list.push([`${type}-${ROOT}`, basic(type, 4, ROOT)], [`${type}-${SHARD}`, basic(type, 5, SHARD)])
    }
    SPECIAL.forEach((grow, i) => {
      const c = new Cluster(900 + i)
      habitGrain = 0
      thick = 0.17
      grow(c)
      list.push([`s${i}`, c])
    })
    habitGrain = 1
    for (let i = 0; i < 3; i++) {
      const c = new Cluster(400 + i)
      c.stand(needle, 0.115, 0.62, 10, 1.2)
      for (let k = 0; k < 4; k++)
        c.stand(needle, c.d.in(0.055, 0.085), c.d.in(0.24, 0.44), c.d.in(20, 40), k * 1.57 + i, V(Math.cos(k * 1.57 + i) * 0.07, 0, -Math.sin(k * 1.57 + i) * 0.07))
      list.push([`ice${i}`, c])
    }
    const rows = list.reduce((n, [, c]) => n + c.list.length, 0)
    const data = new Float32Array(WIDE * rows * 4)
    let row = 0
    for (const [name, c] of list) {
      const first = row
      this.shapes.set(
        name,
        (c.list.some((one) => one.ball) ? [false, true] : [false]).map((coarse) => {
          const [out, index]: [number[], number[]] = [[], []]
          row = first
          for (const one of c.list) {
            data.set(
              [one.origin.x, one.origin.y, one.origin.z, one.ball ? -one.planes.length : one.planes.length, one.axis.x, one.axis.y, one.axis.z, one.radius, one.length, one.seed, one.body, one.along],
              row * WIDE * 4,
            )
            one.planes.forEach((p, i) => data.set(p, (row * WIDE + 3 + i) * 4))
            solid(one, row++, out, index, coarse)
          }
          const buffer = new THREE.InterleavedBuffer(new Float32Array(out), 7)
          const g = new THREE.BufferGeometry()
          g.setAttribute('position', new THREE.InterleavedBufferAttribute(buffer, 3, 0))
          g.setAttribute('normal2', new THREE.InterleavedBufferAttribute(buffer, 3, 3))
          g.setAttribute('row', new THREE.InterleavedBufferAttribute(buffer, 1, 6))
          g.setIndex(index)
          return g
        }),
      )
    }
    const planes = new THREE.DataTexture(data, WIDE, rows, THREE.RGBAFormat, THREE.FloatType)
    planes.needsUpdate = true
    const uniforms = { uPlanes: { value: planes }, uTone: this.tone, uEdge: this.edge }
    this.near = shader(VERTEX, FRAGMENT, uniforms)
    this.small = shader(VERTEX, FRAGMENT, uniforms, { defines: { FAR: '' } })
    this.ice = shader(VERTEX, FRAGMENT, uniforms, { defines: { GROW: '', FAR: '' } })
    const depth = `${PLACE} void main() { gl_Position = projectionMatrix * viewMatrix * vec4(place(position), 1.0); }`
    this.depth = depthOf(depth)
    this.iceDepth = depthOf(depth, { GROW: '' })
  }
  batch(name: string, most: number): Batch {
    const ice = name.startsWith('ice')
    const [shape, coarse] = this.shapes.get(name)!
    const batch = new Batch(shape!, ice ? this.ice : this.near, most, ice ? this.iceDepth : this.depth, coarse)
    if (!ice) this.batches.push(batch)
    return batch
  }
  /** Whether they are so small on the screen that the simple ones do. */
  set far(on: boolean) {
    for (const one of this.batches) {
      one.far = on
      one.mesh.material = on ? this.small : this.near
    }
  }
}
