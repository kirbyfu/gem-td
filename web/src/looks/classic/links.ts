// Marks on the board that tie gems to each other: what an action takes and where its result stands, and which gems an
// aura comes from or reaches. What to mark is in `View`.
import * as THREE from 'three/webgpu'
import { cameraProjectionMatrix, cameraViewMatrix, fract, positionGeometry, smoothstep, varying, vec2, vec4 } from 'three/tsl'
import { Batch, copy } from './batch'
import { TILE } from './board'
import { worldX, worldZ } from '../../places'
import type { Marks } from './marks'
import { clock } from './materials'
import { middle, type Offer } from '../../sim'
import type { AuraMarks, AuraSort, View } from '../../view'

const GOLD = new THREE.Color('#ffc14d')
const STAYS = new THREE.Color('#fff0c4')
const ROCK = new THREE.Color('#a9b2c4')
/** How far a line stays off the middle of its gems, in tiles, so that it joins their rings. */
const OFF = 0.86

const AURAS: Record<AuraSort, THREE.Color> = { speed: new THREE.Color('#ff9fd8'), damage: new THREE.Color('#b9a0ff') }

/** A line of arrows that run from one place to another. Copy: from x and z, to x and z; colour, opacity; width, speed. */
function lineMaterial(): THREE.Material {
  const [a, b, c] = copy
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false, side: THREE.DoubleSide })
  const way = a.zw.sub(a.xy)
  const length = way.length().max(0.001)
  const ahead = way.div(length)
  const along = positionGeometry.x.add(0.5)
  const at = a.xy.add(way.mul(along)).add(vec2(ahead.y.negate(), ahead.x).mul(positionGeometry.y.mul(2).mul(c.x)))
  material.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(at.x, TILE + 0.06, at.y, 1))
  const across = varying(positionGeometry.y.mul(2)).abs()
  // Bent back at the sides, which makes each dash an arrow head.
  const run = fract(varying(along.mul(length)).mul(1.9).add(across.mul(0.55)).sub(clock.mul(varying(c.y))))
  const dash = smoothstep(0, 0.08, run).mul(smoothstep(0.62, 0.54, run))
  material.colorNode = varying(b.rgb)
  material.opacityNode = dash.mul(0.8).add(0.2).mul(smoothstep(1, 0.8, across)).mul(varying(b.a))
  return material
}

export class Links {
  readonly mesh: THREE.Mesh
  private readonly view: View
  private readonly lines = new Batch(new THREE.PlaneGeometry(1, 1), lineMaterial(), 256)

  constructor(view: View) {
    this.view = view
    this.mesh = this.lines.mesh
    this.mesh.renderOrder = 12
  }

  draw(marks: Marks): void {
    this.lines.begin()
    const { aura, plan } = this.view
    if (aura) this.drawAura(aura, marks)
    if (plan) this.drawPlan(plan, marks)
    this.lines.end()
  }

  private drawPlan({ used, rest, place }: Offer, marks: Marks): void {
    const beat = Math.sin(clock.value * 5) * 0.03
    const [stays, ...others] = used
    for (const anchor of rest) ring(marks, anchor, 0.76, ROCK, 0.8, 0.08, 7)
    for (const anchor of others) {
      ring(marks, anchor, 0.8 + beat, GOLD, 1, 0.13)
      this.line(anchor, stays!, GOLD, 1, 0.15, 1.7)
    }
    if (stays === undefined) return
    // A slate that has to lie a little further off.
    if (place !== stays) {
      ring(marks, stays, 0.8 + beat, GOLD, 1, 0.13)
      ring(marks, place, 0.72, STAYS, 1, 0.1)
      return this.line(stays, place, STAYS, 1, 0.15, 1.7)
    }
    ring(marks, stays, 0.72, STAYS, 1, 0.1)
    ring(marks, stays, 0.96 + beat, others.length > 0 ? GOLD : STAYS, others.length > 0 ? 1 : 0.5, others.length > 0 ? 0.15 : 0.06)
  }

  private drawAura({ anchor, sources, reached, sort }: AuraMarks, marks: Marks): void {
    const color = AURAS[sort]
    for (const { anchor: to, covered } of reached) ring(marks, to, covered ? 0.68 : 0.76, color, covered ? 0.65 : 1, covered ? 0.06 : 0.14)
    for (const source of sources) {
      if (source.anchor === anchor) continue
      ring(marks, source.anchor, 0.86, AURAS[source.sort], 1, 0.1, 5, 0.25)
      this.line(source.anchor, anchor, AURAS[source.sort], 0.85, 0.09, 1.3)
    }
  }

  private line(from: number, to: number, color: THREE.Color, opacity: number, width: number, speed: number): void {
    const [ax, ay] = middle(from)
    const [bx, by] = middle(to)
    const [x, z, toX, toZ] = [worldX(ax), worldZ(ay), worldX(bx), worldZ(by)]
    const length = Math.hypot(toX - x, toZ - z)
    // Neighbours are too close for the full distance, but still get an arrow.
    const off = Math.min(OFF, length * 0.28)
    const [dx, dz] = [((toX - x) / length) * off, ((toZ - z) / length) * off]
    this.lines.put(x + dx, z + dz, toX - dx, toZ - dz, color.r, color.g, color.b, opacity, width, speed, 0, 0, 0, 0, 0, 0)
  }
}

function ring(marks: Marks, anchor: number, radius: number, color: THREE.Color, opacity: number, width: number, dashes = 0, spin = 0): void {
  const [x, y] = middle(anchor)
  marks.circle(worldX(x), worldZ(y), radius, color, opacity, width, dashes, spin)
}
