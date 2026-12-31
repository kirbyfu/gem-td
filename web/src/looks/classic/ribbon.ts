// A line along the route on the ground, with arrows. Where several legs share a stretch it is drawn once.
import * as THREE from 'three/webgpu'
import { abs, attribute, float, fract, max, mix, select, sin, smoothstep, time, uniform, vec3 } from 'three/tsl'
import { LEGS } from '../../content'
import { CELLS, COLUMNS, ROWS, type Route } from '../../sim'

/** Each cell has eight neighbours, and a stretch is shared by two. */
const MOST = CELLS * 4
/** Points between which nothing is a stretch twice, for the keys of stretches. */
const KEY = CELLS + LEGS.length + 1
const colors = LEGS.map((hex) => new THREE.Color(hex))
/** For stretches that several legs share. */
const SHARED = new THREE.Color('#7d88a8')
const GREY = vec3(0.3, 0.34, 0.44)

export interface Style {
  /** Half the width of the arrows, in tiles, and the share of it that the line takes. */
  half: number
  line: number
  /** Tiles from arrow to arrow, and how many of them they run in a second. */
  apart: number
  speed: number
  /** How strong the dark border is that lifts the line off the ground. */
  border: number
  /** An arrow every so often on a solid band instead, in the colours that `tint` gives. */
  band?: boolean
}

export class Ribbon {
  readonly mesh: THREE.Mesh
  /** 0 hides it, 1 is full strength. */
  readonly strength = uniform(1)
  /** 1 takes the colour out. */
  readonly grey = uniform(0)
  /** 1 lets it flash red. */
  readonly alarm = uniform(0)
  private readonly position = new THREE.BufferAttribute(new Float32Array(MOST * 12), 3)
  private readonly color = new THREE.BufferAttribute(new Float32Array(MOST * 12), 3)
  /** Tiles from the start of its leg, side (-1 or 1), whether it has arrows. */
  private readonly place = new THREE.BufferAttribute(new Float32Array(MOST * 12), 3)
  private readonly half: number

  constructor({ half, line, apart, speed, border, band = false }: Style, order: number) {
    this.half = half
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', this.position)
    geometry.setAttribute('color', this.color)
    geometry.setAttribute('place', this.place)
    const index = new Uint32Array(MOST * 6)
    for (let i = 0; i < MOST; i++) [0, 1, 2, 1, 3, 2].forEach((corner, j) => (index[i * 6 + j] = i * 4 + corner))
    geometry.setIndex(new THREE.BufferAttribute(index, 1))
    // One stretch without a size, to compile the shader with.
    geometry.setDrawRange(0, 6)
    const place = attribute<'vec3'>('place', 'vec3')
    const across = abs(place.y)
    // An arrow head: widest at its back, a point in front.
    const long = half * 2.2
    const back = fract(place.x.sub(time.mul(speed)).div(apart)).mul(apart)
    const head = smoothstep(0.06, -0.06, across.sub(float(1).sub(back.div(long)))).mul(smoothstep(0, 0.02, back)).mul(place.z)
    const thread = smoothstep(line + 0.1, line - 0.1, across)
    const shape = max(thread, head)
    const color = attribute<'vec3'>('color', 'vec3')
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })
    const plain = mix(color, GREY, this.grey)
    const pulse = sin(time.mul(16)).mul(0.25).add(0.75)
    const dark = smoothstep(1, 0.75, across).mul(border)
    material.colorNode = select(this.alarm.greaterThan(0.5), vec3(1.7, 0.1, 0.06), band ? plain.mul(head.mul(0.7).add(0.7)) : plain).mul(band ? 1 : shape)
    material.opacityNode = (band ? smoothstep(1, 0.85, across).mul(0.85) : max(shape, dark)).mul(select(this.alarm.greaterThan(0.5), pulse, 1)).mul(this.strength)
    this.mesh = new THREE.Mesh(geometry, material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = order
    this.mesh.visible = false
  }

  /** `where` answers the place of a point of the route in tiles and its height; `tint` its colour, if not that of its leg. */
  set(route: Route, where: (point: number) => [number, number, number], legs: (leg: number) => boolean = () => true, tint?: (index: number) => THREE.Color): void {
    // Who walks each stretch, and whether all of them go the same way.
    const users = new Map<number, { count: number; oneWay: boolean; from: number; leg: number }>()
    const each = (act: (leg: number, start: number, count: number) => void): void => {
      let start = 0
      route.legs.forEach((count, leg) => {
        if (legs(leg)) act(leg, start, count)
        start += count
      })
    }
    const key = (a: number, b: number): number => Math.min(a, b) * KEY + Math.max(a, b)
    const { points } = route
    each((leg, start, count) => {
      for (let i = start; i < start + count - 1; i++) {
        const [from, to] = [points[i]!, points[i + 1]!]
        const known = users.get(key(from, to))
        if (!known) users.set(key(from, to), { count: 1, oneWay: true, from, leg })
        else {
          known.count++
          known.oneWay &&= known.from === from
        }
      }
    })
    let quad = 0
    each((leg, start, count) => {
      let walked = 0
      /** The two sides of the line at a point. */
      const at = (i: number): { x: number; y: number; z: number; nx: number; nz: number } => {
        const [ax, az] = where(points[Math.max(start, i - 1)]!)
        const [bx, bz] = where(points[Math.min(start + count - 1, i + 1)]!)
        const [x, z, y] = where(points[i]!)
        const length = Math.hypot(bx - ax, bz - az) || 1
        return { x: x - (COLUMNS - 1) / 2, y, z: z - (ROWS - 1) / 2, nx: -(bz - az) / length * this.half, nz: (bx - ax) / length * this.half }
      }
      let from = at(start)
      for (let i = start; i < start + count - 1; i++) {
        const to = at(i + 1)
        const long = Math.hypot(to.x - from.x, to.z - from.z)
        const use = users.get(key(points[i]!, points[i + 1]!))!
        if (use.leg === leg && use.from === points[i] && quad < MOST) {
          const own = use.count > 1 ? SHARED : colors[leg]!
          ;[from, to].forEach((end, j) => {
            const c = tint ? tint(i + j) : own
            for (const side of [-1, 1]) {
              const v = quad * 4 + j * 2 + (side + 1) / 2
              this.position.setXYZ(v, end.x + end.nx * side, end.y, end.z + end.nz * side)
              this.color.setXYZ(v, c.r, c.g, c.b)
              this.place.setXYZ(v, walked + j * long, side, use.oneWay ? 1 : 0)
            }
          })
          quad++
        }
        walked += long
        from = to
      }
    })
    // Upload only what is drawn: the buffers hold the longest route there could be.
    for (const attribute of [this.position, this.color, this.place]) {
      attribute.clearUpdateRanges()
      if (quad === 0) continue
      attribute.addUpdateRange(0, quad * 12)
      attribute.needsUpdate = true
    }
    this.mesh.geometry.setDrawRange(0, Math.max(1, quad) * 6)
    this.mesh.visible = quad > 0
  }
}
