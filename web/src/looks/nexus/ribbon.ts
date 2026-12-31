// The way of the creatures as light at the bottom of a channel cut into the floor, with darts that run along it. Where legs share a
// stretch it is the white of bone, and has no darts where they go both ways.
import * as THREE from 'three'
import { LEGS } from '../../content'
import { worldX, worldZ } from '../../places'
import type { Route } from '../../sim'
import { shared } from './engine'

const MOST = 5200
const KEY = 65536
const WAYS = LEGS.map((hex) => new THREE.Color(hex))
const SHARED = new THREE.Color('#e8e0d4')

export interface Style { half: number; apart: number; speed: number; band?: boolean }
export class Ribbon {
  readonly mesh: THREE.Mesh
  readonly strength = { value: 1 }
  /** 1 takes the colour out. */
  readonly grey = { value: 0 }
  /** 1 lets it flash red. */
  readonly alarm = { value: 0 }
  private readonly half: number
  private readonly places = new THREE.BufferAttribute(new Float32Array(MOST * 12), 3)
  private readonly tints = new THREE.BufferAttribute(new Float32Array(MOST * 12), 3)
  /** Tiles from the start of its leg, side, whether it has arrows. */
  private readonly along = new THREE.BufferAttribute(new Float32Array(MOST * 12), 3)

  constructor({ half, apart, speed, band = false }: Style, order: number) {
    this.half = half
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', this.places)
    geometry.setAttribute('tint', this.tints)
    geometry.setAttribute('along', this.along)
    const index = new Uint32Array(MOST * 6)
    for (let i = 0; i < MOST; i++) [0, 1, 2, 1, 3, 2].forEach((corner, j) => (index[i * 6 + j] = i * 4 + corner))
    geometry.setIndex(new THREE.BufferAttribute(index, 1))
    geometry.setDrawRange(0, 6)
    const material = new THREE.ShaderMaterial({
      uniforms: { ...shared, strength: this.strength, grey: this.grey, alarm: this.alarm, half_: { value: half }, apart: { value: apart }, speed: { value: speed } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec3 tint, along; varying vec3 vC, vL; void main() { vC = tint; vL = along; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `varying vec3 vC, vL; uniform float uTime, strength, grey, alarm, half_, apart, speed;
        void main() {
          float y = abs(vL.y) * half_, px = fwidth(vL.y) * half_ * 0.7;
          vec3 own = mix(vC, vec3(dot(vC, vec3(0.33)) * 0.55), grey);
          float beat = 1.0;
          if (alarm > 0.5) { own = vec3(1.0, 0.07, 0.03); beat = 0.65 + 0.35 * sin(uTime * 16.0); }
          // A dart: a long point in front, swept back behind.
          float long_ = half_ * 3.4, back = fract((vL.x - uTime * speed) / apart) * apart - y * 0.9;
          float dart = (1.0 - smoothstep(-px, px, y - half_ * 0.74 * (1.0 - back / long_))) * smoothstep(0.0, px * 2.0, back) * step(back, long_) * vL.z;
          ${band ? /* glsl */ `
          float in_ = 1.0 - smoothstep(half_ * 0.80 - px, half_ * 0.80, y), all_ = 1.0 - smoothstep(half_ - px, half_, y);
          vec3 c = own * (0.55 + 0.45 * smoothstep(half_, 0.0, y)) * in_ + dart * vec3(0.30); float a = max(in_ * 0.92, all_ * 0.85);`
          : /* glsl */ `
          // Black walls, a faint glow on them, and the light in the middle.
          float w = max(half_ * 0.17, px * 0.8), thread = 1.0 - smoothstep(w - px * 0.5, w + px * 0.5, y), bed = 1.0 - smoothstep(half_ - px, half_, y), glow = pow(1.0 - min(1.0, y / half_), 1.5);
          vec3 c = own * (glow * 0.20 + thread * 1.05); c = mix(c, own * 1.15 + 0.06, dart); float a = max(bed * 0.86, max(thread, dart));`}
          gl_FragColor = vec4(c, a) * strength * beat;
        }`,
    })
    this.mesh = new THREE.Mesh(geometry, material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = order
    this.mesh.visible = false
  }

  /** `where` answers the place of a point of the route in tiles; `tint` its colour, if not that of its leg. */
  set(route: Route, where: (point: number) => readonly [number, number], legs: (leg: number) => boolean = () => true, tint?: (index: number) => THREE.Color): void {
    const users = new Map<number, { count: number; oneWay: boolean; from: number; leg: number }>()
    const { points } = route
    const starts: number[] = []
    let first = 0
    for (const count of route.legs) { starts.push(first); first += count }
    const key = (a: number, b: number): number => Math.min(a, b) * KEY + Math.max(a, b)
    route.legs.forEach((count, leg) => {
      if (!legs(leg)) return
      for (let i = starts[leg]!; i < starts[leg]! + count - 1; i++) {
        const known = users.get(key(points[i]!, points[i + 1]!))
        if (!known) users.set(key(points[i]!, points[i + 1]!), { count: 1, oneWay: true, from: points[i]!, leg })
        else {
          known.count++
          known.oneWay &&= known.from === points[i]
        }
      }
    })
    let quad = 0
    route.legs.forEach((count, leg) => {
      if (!legs(leg)) return
      const [start, end] = [starts[leg]!, starts[leg]! + count - 1]
      const at = (i: number): [number, number, number, number] => {
        const [ax, ay] = where(points[Math.max(start, i - 1)]!)
        const [bx, by] = where(points[Math.min(end, i + 1)]!)
        const [x, y] = where(points[i]!)
        const long = Math.hypot(bx - ax, by - ay) || 1
        return [worldX(x), worldZ(y), (-(by - ay) / long) * this.half, ((bx - ax) / long) * this.half]
      }
      let gone = 0
      let from = at(start)
      for (let i = start; i < end; i++) {
        const to = at(i + 1)
        const long = Math.hypot(to[0] - from[0], to[1] - from[1])
        const use = users.get(key(points[i]!, points[i + 1]!))!
        // The first leg to use a stretch draws it.
        if (use.leg === leg && use.from === points[i] && quad < MOST) {
          const own = use.count > 1 ? SHARED : WAYS[leg]!
          for (const [j, end] of [from, to].entries()) {
            const c = tint ? tint(i + j) : own
            for (const side of [-1, 1]) {
              const v = quad * 4 + j * 2 + (side + 1) / 2
              this.places.setXYZ(v, end[0] + end[2] * side, 0.047, end[1] + end[3] * side)
              this.tints.setXYZ(v, c.r, c.g, c.b)
              this.along.setXYZ(v, gone + j * long, side, use.oneWay ? 1 : 0)
            }
          }
          quad++
        }
        gone += long
        from = to
      }
    })
    for (const part of [this.places, this.tints, this.along]) {
      part.clearUpdateRanges()
      if (quad > 0) { part.addUpdateRange(0, quad * 12); part.needsUpdate = true }
    }
    this.mesh.geometry.setDrawRange(0, Math.max(1, quad) * 6)
    this.mesh.visible = quad > 0
  }
}
