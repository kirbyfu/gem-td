// What is drawn on the board to tell things: circles, ranges, the cursor, burning ground, signs over gems and prey.
import * as THREE from 'three/webgpu'
import { abs, cameraProjectionMatrix, cameraViewMatrix, float, floor, fract, max, mix, mod, positionGeometry, select, sin, smoothstep, uniform, uv, varying, vec3, vec4 } from 'three/tsl'
import { Batch, copy } from './batch'
import { TILE } from './board'
import { clock } from './materials'

const [a, b, c] = copy

/** Whether the viewer asked for less motion. */
export const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches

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

/** How far a column of light goes up, in tiles. From above it looks less than half as long. */
const COLUMN = 4.4
/** A soft column of light that stands behind the gem it marks. Copy: x, height, z, half its width; colour, power. */
function columnMaterial(): THREE.Material {
  const material = flat(true)
  const p = positionGeometry.xy
  material.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(a.x.add(p.x.mul(a.w)), a.y.add(p.y.add(0.5).mul(COLUMN)), a.z, 1))
  const off = abs(varying(p.x)).oneMinus()
  const up = varying(p.y.add(0.5))
  const fade = up.oneMinus().mul(smoothstep(0.06, 0.22, up))
  material.colorNode = mix(varying(c.rgb), vec3(1), off.pow(4).mul(0.8)).mul(off.pow(2).mul(0.55).add(off.pow(6))).mul(fade).mul(varying(c.a))
  return material
}

export class Marks {
  readonly meshes: THREE.Object3D[]
  private readonly circles = new Batch(new THREE.RingGeometry(1, 2, 72, 1), circleMaterial(), 4096)
  private readonly fires = new Batch(new THREE.PlaneGeometry(2, 2), fireMaterial(), 400)
  private readonly signs = new Batch(new THREE.PlaneGeometry(2, 2), signMaterial(), 1500)
  private readonly columns = new Batch(new THREE.PlaneGeometry(2, 1), columnMaterial(), 16)
  private readonly fill: THREE.Mesh
  private readonly fillColor = uniform(new THREE.Color())
  private readonly cursor: THREE.Mesh
  private readonly cursorColor = uniform(new THREE.Color())
  private readonly cursorPower = uniform(0.5)
  private readonly placing = uniform(0)
  private readonly taken = uniform(0)

  constructor() {
    const fill = flat()
    const off = uv().sub(0.5).length().mul(2)
    fill.colorNode = this.fillColor
    fill.opacityNode = smoothstep(1, 0.985, off).mul(off.pow(4).mul(0.09).add(0.03))
    this.fill = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), fill)
    const cursor = flat()
    const p = abs(uv().sub(0.5)).mul(2)
    const out = max(p.x, p.y)
    // Brackets at the corners, and where a gem would go its four cells: free ones pale, taken ones red with a cross.
    const cell = select(uv().x.greaterThan(0.5), 1, 0).add(select(uv().y.lessThan(0.5), 2, 0))
    const taken = mod(floor(this.taken.div(float(2).pow(cell))), 2)
    const q = abs(fract(uv().mul(2)).sub(0.5))
    const inside = smoothstep(0.45, 0.42, max(q.x, q.y))
    const cross = smoothstep(0.1, 0.06, abs(q.x.sub(q.y))).mul(smoothstep(0.36, 0.32, max(q.x, q.y)))
    const fill4 = inside.mul(mix(float(0.3), cross.mul(0.4).add(0.6), taken)).mul(this.placing)
    const line = smoothstep(1, 0.97, out).mul(smoothstep(0.86, 0.89, out))
    const corner = smoothstep(0.42, 0.5, p.x).mul(smoothstep(0.42, 0.5, p.y))
    // Where some cells are taken the others stay pale: they are not what is wrong.
    const free = mix(this.cursorColor, vec3(0.62, 0.75, 1), this.taken.greaterThan(0).select(1, 0))
    cursor.colorNode = mix(mix(this.cursorColor, vec3(1), line.mul(0.25)), mix(free, mix(vec3(0.9, 0.05, 0.03), vec3(1, 0.75, 0.7), cross), taken), inside.mul(this.placing))
    cursor.opacityNode = max(line.mul(corner).mul(1.7), mix(smoothstep(1, 0.97, out).mul(0.12), fill4, this.placing)).mul(this.cursorPower).clamp(0, 1)
    // Over what stands there, or a taken cell would be hidden by the rock that takes it.
    cursor.depthTest = false
    this.cursor = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 1.06).rotateX(-Math.PI / 2), cursor)
    this.fill.renderOrder = 2
    this.fires.mesh.renderOrder = this.circles.mesh.renderOrder = 3
    this.columns.mesh.renderOrder = 4
    this.cursor.renderOrder = 11
    this.signs.mesh.renderOrder = 13
    this.meshes = [this.fires.mesh, this.circles.mesh, this.signs.mesh, this.columns.mesh, this.fill, this.cursor]
  }

  begin(): void {
    this.circles.begin()
    this.fires.begin()
    this.signs.begin()
    this.columns.begin()
    this.fill.visible = this.cursor.visible = false
  }
  end(): void {
    this.circles.end()
    this.fires.end()
    this.signs.end()
    this.columns.end()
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
  column(x: number, z: number, half: number, color: THREE.Color, power: number): void {
    this.columns.put(x, TILE, z - 0.4, half, 0, 0, 0, 0, color.r, color.g, color.b, power, 0, 0, 0, 0)
  }
  /** The one filled range. */
  area(x: number, z: number, radius: number, color: THREE.Color): void {
    this.fill.visible = true
    this.fill.position.set(x, TILE + 0.01, z)
    this.fill.scale.setScalar(radius)
    this.fillColor.value.copy(color)
  }
  /** The tile under the pointer; `taken` has a bit for each of its cells that a new gem can't have. */
  point(x: number, z: number, color: THREE.Color, power: number, taken?: number): void {
    this.placing.value = taken === undefined ? 0 : 1
    this.taken.value = taken ?? 0
    this.cursor.visible = true
    this.cursor.position.set(x, TILE + 0.03, z)
    this.cursorColor.value.copy(color)
    this.cursorPower.value = power
  }
}
