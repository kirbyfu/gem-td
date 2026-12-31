// The way of the creatures as a thread of enamel let into the floor between two hairs of brass, with arrow heads along it. Where
// legs share a stretch it is ivory, and has no arrows where they go both ways.
import * as THREE from 'three'
import { LEGS } from '../../content'
import { worldX, worldZ } from '../../places'
import type { Route } from '../../sim'
import { shared } from './light'

const MOST = 5200
const KEY = 65536
const WAYS = LEGS.map((hex) => new THREE.Color(hex))
const SHARED = new THREE.Color('#e9dcc0')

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
      fragmentShader: /* glsl */`varying vec3 vC, vL; uniform float uTime, strength, grey, alarm, half_, apart, speed;
        void main() {
          float y = abs(vL.y) * half_, px = fwidth(vL.y) * half_ * 0.7;
          vec3 own = mix(vC, vec3(dot(vC, vec3(0.33)) * 0.55), grey);
          float beat = 1.0;
          if (alarm > 0.5) { own = vec3(1.0, 0.08, 0.04); beat = 0.65 + 0.35 * sin(uTime * 16.0); }
          // An arrow head: widest at its back, a point in front.
          float long_ = half_ * 2.0, back = fract((vL.x - uTime * speed) / apart) * apart;
          float head = (1.0 - smoothstep(-px, px, y - half_ * 0.95 * (1.0 - back / long_))) * smoothstep(0.0, px * 2.0, back) * step(back, long_) * vL.z;
          ${band ? /* glsl */`
          float in_ = 1.0 - smoothstep(half_ * 0.92 - px, half_ * 0.92, y);
          vec3 c = own * (0.75 + 0.25 * sin(vL.x * 24.0) * sin(vL.y * 9.0)) + head * 0.35; float a = in_ * 0.92; c *= a;`
          : /* glsl */`
          float w = half_ * 0.34, thread = 1.0 - smoothstep(w - px, w + px * 0.3, y);
          float hair = 1.0 - smoothstep(0.0, max(px * 1.2, 0.010), abs(y - half_ * 0.62));
          float bed = 1.0 - smoothstep(half_ * 0.75, half_, y);
          vec3 brass = mix(vec3(0.62, 0.44, 0.2), own, 0.25);
          vec3 c = mix(brass * hair * 0.7, own * (0.95 + 0.35 * (1.0 - y / w)), thread); c = mix(c, mix(own, vec3(1.0, 0.9, 0.7), 0.55) * 1.25, head);
          float a = max(max(thread, hair * 0.7), max(head, bed * 0.55));`}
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
