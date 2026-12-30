import * as THREE from 'three/webgpu'
import { abs, attribute, float, fract, mix, select, sin, smoothstep, time, uniform, vec3 } from 'three/tsl'
import { LEGS } from './content'
import { CELLS, COLUMNS, ROWS, type Route } from './sim'

const MAX_POINTS = (CELLS + 2) * LEGS.length
const colors = LEGS.map((hex) => new THREE.Color(hex))

/** The route drawn on the ground, with arrows running along it, coloured by leg. */
export class Ribbon {
  readonly mesh: THREE.Mesh
  /** 0 hides it, 1 is full strength. */
  readonly strength = uniform(1)
  /** The leg that flashes red, or -1. */
  readonly blockedLeg = uniform(-1)
  private readonly position = new THREE.BufferAttribute(new Float32Array(MAX_POINTS * 6), 3)
  private readonly color = new THREE.BufferAttribute(new Float32Array(MAX_POINTS * 6), 3)
  /** Tiles from the start, side of the ribbon (-1 or 1), leg. */
  private readonly place = new THREE.BufferAttribute(new Float32Array(MAX_POINTS * 6), 3)
  private readonly index = new THREE.BufferAttribute(new Uint32Array(MAX_POINTS * 6), 1)

  private readonly halfWidth: number

  constructor(height: number, halfWidth = 0.17) {
    this.halfWidth = halfWidth
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', this.position)
    geometry.setAttribute('color', this.color)
    geometry.setAttribute('place', this.place)
    geometry.setIndex(this.index)
    const place = attribute<'vec3'>('place', 'vec3')
    const arrow = fract(place.x.add(abs(place.y).mul(0.4)).sub(time.mul(1.6)).mul(0.5))
    const glow = smoothstep(float(0.5), float(0.95), arrow)
    const blocked = abs(place.z.sub(this.blockedLeg)).lessThan(0.5)
    const pulse = sin(time.mul(16)).mul(0.2).add(0.8)
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })
    material.colorNode = select(blocked, vec3(1, 0.12, 0.1), mix(attribute<'vec3'>('color', 'vec3'), vec3(1), glow.mul(0.25)))
    material.opacityNode = select(blocked, pulse, glow.mul(0.6).add(0.3)).mul(this.strength)
    this.mesh = new THREE.Mesh(geometry, material)
    this.mesh.position.y = height
    this.mesh.frustumCulled = false
  }

  /** `where` answers where a point of the route is, in tiles; `tint` its colour, if not that of its leg. */
  set(route: Route, where: (point: number) => [number, number], tint?: (index: number) => THREE.Color): void {
    let start = 0
    let vertex = 0
    let index = 0
    let walked = 0
    route.legs.forEach((count, leg) => {
      const at = (i: number): [number, number] => {
        const [x, y] = where(route.points[start + Math.max(0, Math.min(count - 1, i))]!)
        return [x - (COLUMNS - 1) / 2, y - (ROWS - 1) / 2]
      }
      // Legs that share points sit side by side.
      const shift = tint ? 0 : (leg - (LEGS.length - 1) / 2) * 0.055
      for (let i = 0; i < count; i++) {
        const [x, z] = at(i)
        const [ax, az] = at(i - 1)
        const [bx, bz] = at(i + 1)
        const length = Math.hypot(bx - ax, bz - az) || 1
        const nx = -(bz - az) / length
        const nz = (bx - ax) / length
        const color = tint ? tint(start + i) : colors[leg]!
        for (const side of [-1, 1]) {
          const out = side * this.halfWidth + shift
          this.position.setXYZ(vertex, x + nx * out, leg * 0.002, z + nz * out)
          color.toArray(this.color.array, vertex * 3)
          this.place.setXYZ(vertex, walked, side, leg)
          vertex++
        }
        if (i < count - 1) {
          const v = vertex - 2
          for (const corner of [v, v + 1, v + 2, v + 1, v + 3, v + 2]) this.index.setX(index++, corner)
          walked += Math.hypot(at(i + 1)[0] - x, at(i + 1)[1] - z)
        }
      }
      start += count
    })
    // Upload only what is drawn: the buffers hold the longest route there could be.
    for (const [attribute, count] of [[this.position, vertex * 3], [this.color, vertex * 3], [this.place, vertex * 3], [this.index, index]] as const) {
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(0, count)
      attribute.needsUpdate = true
    }
    this.mesh.geometry.setDrawRange(0, index)
  }
}
