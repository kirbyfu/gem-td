// What is drawn on the board to tell things: circles, ranges, the cursor, burning ground, signs over gems and prey.
import * as THREE from 'three/webgpu'
import { abs, cameraProjectionMatrix, cameraViewMatrix, float, fract, max, mix, positionGeometry, select, sin, smoothstep, uniform, uv, varying, vec3, vec4 } from 'three/tsl'
import { Batch, copy } from './batch'
import { TILE } from './board'
import { clock } from './materials'

const [a, b, c] = copy

function flat(additive = false): THREE.MeshBasicNodeMaterial {
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide })
  if (additive) material.blending = THREE.AdditiveBlending
  return material
}

/** Copy: x, height, z, radius; width of the line, dashes, turns a second, unused; colour, opacity. */
function circleMaterial(): THREE.Material {
  const material = flat()
  const length = positionGeometry.xy.length()
  const way = positionGeometry.xy.div(length)
  const at = way.mul(a.w.sub(b.x.mul(float(2).sub(length))))
  material.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(a.x.add(at.x), a.y, a.z.add(at.y), 1))
  const across = varying(length.sub(1))
  const turn = varying(way)
  const dashes = varying(b.y)
  const spin = varying(b.z)
  const angle = turn.y.atan(turn.x).div(Math.PI * 2).add(0.5)
  const part = fract(angle.mul(dashes).add(clock.mul(spin)))
  const cut = select(dashes.greaterThan(0.5), smoothstep(0, 0.04, part).mul(smoothstep(0.62, 0.58, part)), 1)
  material.colorNode = varying(c.rgb)
  material.opacityNode = smoothstep(0, 0.35, across).mul(smoothstep(1, 0.65, across)).mul(cut).mul(varying(c.a))
  return material
}

/** Ground that burns, round towers that burn all in range. Copy: x, height, z, radius; colour, heat. */
function fireMaterial(): THREE.Material {
  const material = flat(true)
  material.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(a.x.add(positionGeometry.x.mul(a.w)), a.y, a.z.add(positionGeometry.y.mul(a.w)), 1))
  const p = varying(positionGeometry.xy)
  const off = p.length()
  const angle = p.y.atan(p.x)
  const tongues = sin(angle.mul(9).add(off.mul(7)).sub(clock.mul(1.7))).mul(sin(angle.mul(5).sub(off.mul(11)).add(clock.mul(2.3)))).mul(0.5).add(0.5)
  const edge = smoothstep(1, 0.96, off).mul(smoothstep(0.86, 0.98, off))
  const inner = tongues.mul(tongues).mul(smoothstep(0.98, 0.5, off)).mul(0.2)
  material.colorNode = varying(c.rgb).mul(edge.mul(0.2).add(inner.mul(0.7))).mul(varying(c.a))
  return material
}

export const Sign = { Prey: 0, OtherPrey: 1, Ready: 2 } as const
/** Faces the viewer, over everything. Copy: place, size; look; colour, opacity. */
function signMaterial(): THREE.Material {
  const material = flat()
  material.depthTest = false
  const seen = cameraViewMatrix.mul(vec4(a.xyz, 1)).xyz
  material.vertexNode = cameraProjectionMatrix.mul(vec4(seen.add(vec3(positionGeometry.xy.mul(a.w), 0)), 1))
  const p = varying(positionGeometry.xy)
  const look = varying(b.x)
  // Four corners of a diamond that closes in.
  const [x, y] = [abs(p.x), abs(p.y)]
  const reach = x.add(y)
  const corners = smoothstep(0.98, 0.94, reach).mul(smoothstep(0.78, 0.82, reach)).mul(smoothstep(0.2, 0.28, abs(x.sub(y))))
  const point = smoothstep(0.03, 0, max(abs(p.y.add(0.2)).sub(0.24), x.sub(p.y.add(0.44).mul(0.75))).max(p.y.sub(0.04)))
  material.colorNode = varying(c.rgb)
  material.opacityNode = select(look.lessThan(1.5), corners, point).mul(varying(c.a))
  return material
}

export class Marks {
  readonly meshes: THREE.Object3D[]
  private readonly circles = new Batch(new THREE.RingGeometry(1, 2, 72, 1), circleMaterial(), 4096)
  private readonly fires = new Batch(new THREE.PlaneGeometry(2, 2), fireMaterial(), 400)
  private readonly signs = new Batch(new THREE.PlaneGeometry(2, 2), signMaterial(), 1500)
  private readonly fill: THREE.Mesh
  private readonly fillColor = uniform(new THREE.Color())
  private readonly cursor: THREE.Mesh
  private readonly cursorColor = uniform(new THREE.Color())
  private readonly cursorPower = uniform(0.5)

  constructor() {
    const fill = flat()
    const off = uv().sub(0.5).length().mul(2)
    fill.colorNode = this.fillColor
    fill.opacityNode = smoothstep(1, 0.985, off).mul(off.pow(4).mul(0.09).add(0.03))
    this.fill = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), fill)
    const cursor = flat()
    const p = abs(uv().sub(0.5)).mul(2)
    const out = max(p.x, p.y)
    // Brackets at the corners and a thin fill.
    const line = smoothstep(1, 0.97, out).mul(smoothstep(0.86, 0.89, out))
    const corner = smoothstep(0.42, 0.5, p.x).mul(smoothstep(0.42, 0.5, p.y))
    cursor.colorNode = mix(this.cursorColor, vec3(1), line.mul(0.25))
    cursor.opacityNode = max(line.mul(corner).mul(1.7), smoothstep(1, 0.97, out).mul(0.24)).mul(this.cursorPower).clamp(0, 1)
    this.cursor = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 1.06).rotateX(-Math.PI / 2), cursor)
    this.fill.renderOrder = 2
    this.fires.mesh.renderOrder = this.circles.mesh.renderOrder = this.cursor.renderOrder = 3
    this.signs.mesh.renderOrder = 13
    this.meshes = [this.fires.mesh, this.circles.mesh, this.signs.mesh, this.fill, this.cursor]
  }

  begin(): void {
    this.circles.begin()
    this.fires.begin()
    this.signs.begin()
    this.fill.visible = this.cursor.visible = false
  }
  end(): void {
    this.circles.end()
    this.fires.end()
    this.signs.end()
  }

  circle(x: number, z: number, radius: number, color: THREE.Color, opacity = 1, width = 0.09, dashes = 0, spin = 0): void {
    this.circles.put(x, TILE + 0.05, z, radius, width, dashes, spin, 0, color.r, color.g, color.b, opacity, 0, 0, 0, 0)
  }
  fire(x: number, z: number, radius: number, color: THREE.Color, heat: number): void {
    this.fires.put(x, TILE + 0.02, z, radius, 0, 0, 0, 0, color.r, color.g, color.b, heat, 0, 0, 0, 0)
  }
  sign(x: number, y: number, z: number, size: number, look: number, color: THREE.Color, opacity = 1): void {
    this.signs.put(x, y, z, size, look, 0, 0, 0, color.r, color.g, color.b, opacity, 0, 0, 0, 0)
  }
  /** The one filled range. */
  area(x: number, z: number, radius: number, color: THREE.Color): void {
    this.fill.visible = true
    this.fill.position.set(x, TILE + 0.01, z)
    this.fill.scale.setScalar(radius)
    this.fillColor.value.copy(color)
  }
  point(x: number, z: number, color: THREE.Color, power: number): void {
    this.cursor.visible = true
    this.cursor.position.set(x, TILE + 0.03, z)
    this.cursorColor.value.copy(color)
    this.cursorPower.value = power
  }
}
