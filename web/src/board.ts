// The board and the cave it stands in: ground, waystones, the portal at the start and the lamp at the end.
import * as THREE from 'three/webgpu'
import {
  abs, cameraPosition, dot, Fn, float, floor, fract, max, min, mix, normalize, positionWorld, reflect, select, sin, smoothstep, texture, transformNormalToView, uniform,
  uv, vec2, vec3, vec4,
} from 'three/tsl'
import { Batch } from './batch'
import { MOON, type Spill, type Vec3 } from './light'
import { clock, stoneMaterial } from './materials'
import type { Models } from './models'
import { COLUMNS, LEGS, middle, ROWS, WIDTH } from './sim'

/** Height of a waystone. The route and the marks on the ground run just above it. */
export const TILE = 0.1
/** The camera's angle above the floor. */
export const TILT = 1.1

export const worldX = (column: number): number => column - (COLUMNS - 1) / 2
export const worldZ = (row: number): number => row - (ROWS - 1) / 2

const LAMP = new THREE.Color('#ffb15a')
const PORTAL = new THREE.Color('#9a5cff')
const BRASS_LIGHT = new THREE.Color('#ff9f3d')
const STONE = new THREE.Color('#646b7c')
const CAVE = new THREE.Color('#2a3248')

/** A number to lie on a waystone. */
function label(text: string, color: string): THREE.Mesh {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const pen = canvas.getContext('2d')!
  pen.font = '800 104px ui-serif, Georgia, serif'
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.lineWidth = 12
  pen.strokeStyle = '#05070d'
  pen.strokeText(text, 64, 70)
  pen.fillStyle = color
  pen.fillText(text, 64, 70)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
  material.color.setScalar(1.25)
  return new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72).rotateX(-Math.PI / 2), material)
}

/** Tileable cloudy noise in red, fine grain in green, cracks in blue. */
function noiseMap(): THREE.DataTexture {
  const size = 256
  let s = 7
  const random = (): number => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff)
  const layer = (cells: number): ((x: number, y: number) => number) => {
    const grid = Float32Array.from({ length: cells * cells }, random)
    return (x, y) => {
      const [u, v] = [(x / size) * cells, (y / size) * cells]
      const [i, j] = [Math.floor(u), Math.floor(v)]
      const ease = (t: number): number => t * t * (3 - 2 * t)
      const [a, b] = [ease(u - i), ease(v - j)]
      const at = (p: number, q: number): number => grid[(q % cells) * cells + (p % cells)]!
      return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
    }
  }
  const layers = [4, 8, 16, 32].map(layer)
  const grain = [64, 128].map(layer)
  const seeds = Array.from({ length: 22 }, () => [random() * size, random() * size] as const)
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = (y * size + x) * 4
      data[at] = 255 * layers.reduce((sum, noise, i) => sum + noise(x, y) * 0.533 * 0.5 ** i, 0)
      data[at + 1] = 255 * (grain[0]!(x, y) * 0.5 + grain[1]!(x, y) * 0.5)
      // Close to the line between the two nearest seeds is a crack.
      let [near, next] = [1e9, 1e9]
      const [wx, wy] = [x + (layers[3]!(x, y) - 0.5) * 16, y + (layers[3]!(y, x) - 0.5) * 16]
      for (const [sx, sy] of seeds) {
        const [dx, dy] = [Math.abs(wx - sx), Math.abs(wy - sy)]
        const far = Math.hypot(Math.min(dx, size - dx), Math.min(dy, size - dy))
        if (far < near) [near, next] = [far, near]
        else if (far < next) next = far
      }
      data[at + 2] = 255 * Math.max(0, 1 - (next - near) / 2.2)
      data[at + 3] = 255
    }
  }
  const map = new THREE.DataTexture(data, size, size)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

/** For each tile: on the straight walk between the stops in red, bare ground round the ends and on the last leg in green, waystones in blue. */
function planMap(terrain: Uint8Array, stops: readonly number[]): THREE.DataTexture {
  const data = new Uint8Array(COLUMNS * ROWS * 4)
  for (let i = 0; i < COLUMNS * ROWS; i++) {
    const what = terrain[Math.floor(i / COLUMNS) * 2 * WIDTH + (i % COLUMNS) * 2]!
    data[i * 4 + 1] = what === 1 ? 255 : 0
    data[i * 4 + 2] = what === 2 ? 255 : 0
  }
  for (let leg = 0; leg < LEGS; leg++) {
    let [x, y] = middle(stops[leg]!)
    const [toX, toY] = middle(stops[leg + 1]!)
    while (x !== toX || y !== toY) {
      data[(y * COLUMNS + x) * 4] = 255
      x += Math.sign(toX - x)
      y += Math.sign(toY - y)
    }
  }
  const map = new THREE.DataTexture(data, COLUMNS, ROWS)
  map.needsUpdate = true
  return map
}

export class Board {
  readonly group = new THREE.Group()
  /** Share of the lives left. */
  lives = 1
  /** How far the portal is open: 0 is idle, 1 a boss stepping out. */
  open = 0
  /** Where the grid is lit for building, and how much. */
  readonly focus = uniform(new THREE.Vector3(0, 0, 0))
  private readonly spill: Spill
  private readonly lampAt: readonly [number, number]
  private readonly startAt: readonly [number, number]
  private readonly stones: readonly (readonly [number, number])[]
  private readonly flame: THREE.Mesh
  private readonly strength = uniform(1)
  private readonly gate = uniform(0)

  constructor(models: Models, stone: THREE.Material, spill: Spill, terrain: Uint8Array, stops: readonly number[]) {
    this.spill = spill
    const place = (anchor: number): [number, number] => {
      const [x, y] = middle(anchor)
      return [worldX(x), worldZ(y)]
    }
    this.startAt = place(stops[0]!)
    this.lampAt = place(stops[LEGS]!)
    this.stones = stops.slice(1, LEGS).map(place)
    this.group.add(this.ground(terrain, stops), this.floor())

    /** Copies that never move. */
    const stand = (name: string, copies: [x: number, y: number, z: number, yaw: number, size: number][], glow: THREE.Color, power: number, body: THREE.Color, shadows = true, material = stone): void => {
      const batch = new Batch(models(name), material, copies.length, shadows)
      batch.begin()
      for (const [x, y, z, yaw, size] of copies) batch.put(x, y, z, yaw, size, size, 0, 0, glow.r, glow.g, glow.b, power, body.r, body.g, body.b, 0)
      batch.end()
      this.group.add(batch.mesh)
    }
    stand('waystone', this.stones.map(([x, z], i) => {
      const [nextX, nextZ] = place(stops[i + 2]!)
      return [x, 0, z, -Math.atan2(nextZ - z, nextX - x), 1]
    }), BRASS_LIGHT, 1.7, new THREE.Color('#8a5f34'), false)
    const [nextX, nextZ] = this.stones[0]!
    stand('portal', [[this.startAt[0], 0, this.startAt[1], -Math.atan2(nextZ - this.startAt[1], nextX - this.startAt[0]), 1]], PORTAL, 2.6, STONE)
    stand('lamp', [[this.lampAt[0], 0, this.lampAt[1], 0.3, 1]], LAMP, 1.8, STONE)
    stand('frame', [[0, 0, 0, 0, 1]], new THREE.Color('#5f8dff'), 1.2, new THREE.Color('#3c4660'), false)
    this.cave(stand)
    this.group.add(this.portal())

    this.stones.forEach(([x, z], i) => {
      const number = label(String(i + 1), '#ffe2ab')
      number.position.set(x, TILE + 0.02, z)
      number.renderOrder = 3
      this.group.add(number)
    })
    this.flame = this.fire()
    this.group.add(this.flame)
  }

  /** Slabs of dark stone. The grooves between them are the grid: a slab is a tile, and its halves show faintly. */
  private ground(terrain: Uint8Array, stops: readonly number[]): THREE.Mesh {
    const noise = noiseMap()
    const plan = planMap(terrain, stops)
    const material = new THREE.MeshLambertNodeMaterial()
    const place = positionWorld.xz.add(vec2(COLUMNS / 2, ROWS / 2))
    const tile = floor(place)
    const within = fract(place)
    const chance = (a: number, b: number): THREE.Node<'float'> => fract(sin(dot(tile, vec2(a, b))).mul(43758.5453))
    const [one, two] = [chance(12.9898, 78.233), chance(39.346, 11.135)]
    const cloud = texture(noise, place.mul(0.083).add(one.mul(0.37))).toVar()
    const fine = texture(noise, place.mul(0.41)).toVar()
    const edge = min(within, within.oneMinus())
    const near = min(edge.x, edge.y)
    const groove = smoothstep(0.012, 0.04, near)
    const halves = min(abs(within.x.sub(0.5)), abs(within.y.sub(0.5)))
    const half = smoothstep(0.022, 0.008, halves).mul(smoothstep(0.06, 0.12, near))
    const what = texture(plan, tile.add(0.5).div(vec2(COLUMNS, ROWS)))
    const crack = cloud.b.mul(smoothstep(0.55, 0.75, two)).mul(0.55)

    const slate = mix(vec3(0.038, 0.044, 0.062), vec3(0.068, 0.077, 0.104), cloud.r.mul(0.75).add(one.mul(0.35)))
    const paved = mix(vec3(0.1, 0.112, 0.15), vec3(0.15, 0.16, 0.2), cloud.r.mul(0.6).add(two.mul(0.4)))
    const bare = vec3(0.055, 0.045, 0.07)
    const color = mix(mix(slate, paved, what.r.mul(0.8)), bare, what.g).mul(fine.g.mul(0.5).add(0.75)).mul(crack.oneMinus())

    // Slabs lie a little askew and have worn edges, which catch the light.
    const lip = float(0.075)
    const bevel = vec2(
      smoothstep(lip, 0.02, within.x).negate().add(smoothstep(lip, 0.02, within.x.oneMinus())),
      smoothstep(lip, 0.02, within.y).negate().add(smoothstep(lip, 0.02, within.y.oneMinus())),
    )
    const askew = vec2(one.sub(0.5), two.sub(0.5)).mul(0.1)
    const rough = vec2(fine.r.sub(0.5), fine.g.sub(0.5)).mul(0.22)
    const normal = normalize(vec3(bevel.x.mul(0.65).add(askew.x).add(rough.x), 1, bevel.y.mul(0.65).add(askew.y).add(rough.y)))
    material.normalNode = transformNormalToView(normal)

    const spilt = this.spill.at(positionWorld as unknown as Vec3)
    const dark = spilt.a.clamp(0, 0.82).oneMinus()
    const lines = groove.mul(0.62).add(0.38).mul(half.mul(0.3).oneMinus())
    material.colorNode = color.mul(lines).mul(dark).mul(0.95)

    const view = normalize(cameraPosition.sub(positionWorld))
    // Slabs that lie the right way answer the moon with a soft sheen.
    const sheen = reflect(view.negate(), normal).dot(vec3(MOON.clone().normalize())).max(0).pow(7)
    // The light of a gem shines on the polish between it and the viewer.
    const shine = this.spill.at(positionWorld.sub(vec3(normal.x.mul(1.4), 0, float(0.55).add(normal.z.mul(1.4)))) as unknown as Vec3).rgb
    const lit = this.focus.z.mul(smoothstep(7, 0.5, positionWorld.xz.sub(this.focus.xy).length()))
    const grid = groove.oneMinus().mul(0.16).add(half.mul(0.17)).mul(lit)
    material.emissiveNode = spilt.rgb.mul(color.mul(4.5).add(0.02)).mul(lines).mul(dark.mul(0.6).add(0.4))
      .add(vec3(0.5, 0.62, 0.95).mul(sheen).mul(0.035).mul(groove).mul(dark))
      .add(shine.mul(0.035).mul(groove))
      .add(vec3(0.5, 0.75, 1.3).mul(grid))
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(COLUMNS, ROWS).rotateX(-Math.PI / 2), material)
    ground.receiveShadow = true
    // After all that stands on it, so that nothing is shaded twice.
    ground.renderOrder = 1
    return ground
  }

  /** The bottom of the cave, far below, where light only comes from the crystals. */
  private floor(): THREE.Mesh {
    const material = new THREE.MeshBasicNodeMaterial()
    const off = positionWorld.xz.div(vec2(COLUMNS / 2 + 16, ROWS / 2 + 14)).length()
    material.colorNode = mix(vec3(0.014, 0.02, 0.042), vec3(0.003, 0.004, 0.009), smoothstep(0.55, 1.25, off))
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 160).rotateX(-Math.PI / 2), material)
    floor.position.y = -5
    floor.renderOrder = 2
    return floor
  }

  /** Rocks and crystals round the board. */
  private cave(stand: (name: string, copies: [number, number, number, number, number][], glow: THREE.Color, power: number, body: THREE.Color, shadows?: boolean, material?: THREE.Material) => void): void {
    const plain = stoneMaterial(this.spill, false)
    let s = 5
    const random = (): number => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff)
    /** Places along the four sides, `out` tiles from the edge. */
    const round = (count: number, near: number, far: number, low: number, big: number): [number, number, number, number, number][] =>
      Array.from({ length: count }, (_, i) => {
        const angle = ((i + random() * 0.8) / count) * Math.PI * 2
        const out = near + random() * (far - near)
        const [x, z] = [COLUMNS / 2 + out, ROWS / 2 + out]
        // On the outline of a rectangle, seen from its middle.
        const reach = Math.min(x / Math.max(1e-6, Math.abs(Math.cos(angle))), z / Math.max(1e-6, Math.abs(Math.sin(angle))))
        return [Math.cos(angle) * reach, low, Math.sin(angle) * reach, random() * 7, big * (0.7 + random() * 0.7)]
      })
    stand('cliff_0', round(30, 2.2, 6, -4.6, 1.5), CAVE, 0, CAVE, false, plain)
    stand('cliff_1', round(26, 4, 13, -5, 2.1), CAVE, 0, CAVE, false, plain)
    stand('outcrop_0', round(14, 2.4, 6, -3.4, 1.25), new THREE.Color('#3f5cd0'), 0.9, CAVE, false, plain)
    stand('outcrop_1', round(11, 2.6, 8, -3.6, 1.4), new THREE.Color('#6d3fc4'), 0.8, CAVE, false, plain)
    stand('outcrop_2', round(9, 2.4, 7, -3.4, 1.3), new THREE.Color('#1a8f9c'), 0.8, CAVE, false, plain)
  }

  private portal(): THREE.Mesh {
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
    material.colorNode = Fn(() => {
      const p = uv().sub(0.5).mul(2)
      const off = p.length()
      const turn = p.y.atan(p.x)
      const arms = sin(turn.mul(3).add(off.mul(9)).sub(clock.mul(2.2))).mul(0.5).add(0.5)
      const finer = sin(turn.mul(7).sub(off.mul(16)).sub(clock.mul(3.1))).mul(0.5).add(0.5)
      const rim = smoothstep(0.45, 0.98, off)
      const glow = arms.mul(0.5).add(finer.mul(0.3)).mul(rim.mul(1.3).add(0.12)).add(rim.pow(4).mul(1.1))
      const deep = vec3(0.012, 0.004, 0.035)
      const heart = smoothstep(0.75, 0, off).mul(this.gate).mul(2.4)
      return vec4(deep.add(vec3(0.42, 0.16, 1.15).mul(glow).mul(this.gate.mul(2).add(1))).add(vec3(0.95, 0.75, 1.5).mul(heart)), 1)
    })()
    material.opacityNode = smoothstep(1, 0.96, uv().sub(0.5).length().mul(2))
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(1.96, 1.96).rotateX(-Math.PI / 2), material)
    disc.position.set(this.startAt[0], 0.05, this.startAt[1])
    disc.renderOrder = 1
    return disc
  }

  /** The flame in the lamp: a ball that is hottest in the middle. */
  private fire(): THREE.Mesh {
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
    material.blending = THREE.AdditiveBlending
    const p = uv().sub(0.5).mul(2)
    const waver = sin(clock.mul(9).add(p.y.mul(5))).mul(0.06).mul(p.y.add(1))
    const off = vec2(p.x.add(waver).mul(1.15), select(p.y.greaterThan(-0.25), p.y.add(0.25).mul(0.8), p.y.add(0.25).mul(1.33))).length()
    const heat = max(off.oneMinus(), 0)
    material.colorNode = mix(vec3(1.0, 0.28, 0.05), vec3(1.0, 0.85, 0.55), smoothstep(0.2, 0.75, heat)).mul(heat.mul(heat).mul(5)).mul(this.strength)
    const flame = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.1), material)
    flame.position.set(this.lampAt[0], 1.05, this.lampAt[1])
    flame.renderOrder = 6
    return flame
  }

  /** Moves the lights of the board and adds them to the map. */
  draw(camera: THREE.Camera, dt: number): void {
    const t = clock.value
    this.open = Math.max(0, this.open - dt * 0.7)
    this.gate.value = Math.min(1, this.open)
    const flicker = 0.94 + Math.sin(t * 7) * 0.03 + Math.sin(t * 17.3) * 0.03
    const strength = (0.22 + 0.78 * this.lives) * flicker
    this.strength.value = strength
    this.flame.quaternion.copy(camera.quaternion)
    this.flame.scale.setScalar(0.55 + 0.45 * strength)
    const add = (x: number, z: number, radius: number, color: THREE.Color, power: number): void => this.spill.add(x, z, radius, color.r * power, color.g * power, color.b * power)
    add(this.lampAt[0], this.lampAt[1], 6.5, LAMP, 1.5 * strength)
    add(this.startAt[0], this.startAt[1], 3.6 + this.open * 5, PORTAL, 1.1 + this.open * 4)
    for (const [x, z] of this.stones) add(x, z, 2.6, BRASS_LIGHT, 0.42)
  }
}
