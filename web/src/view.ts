// Draws what the simulation reports. Grey-box shapes: milestone 3 brings the real models.
import * as THREE from 'three/webgpu'
import { Batch } from './batch'
import { CREATURES, FAMILIES } from './content'
import { Ribbon } from './ribbon'
import { CELLS, COLUMNS, HEIGHT, LEGS, middle, ROWS, WIDTH, What, type Cell, type Sim } from './sim'

const WHITE = new THREE.Color(1, 1, 1)
const SLAG = new THREE.Color('#a3abbc')
const STONE = new THREE.Color('#4a5468')
const CHILLED = new THREE.Color('#58b8ff')
const VENOMED = new THREE.Color('#4be06f')
const HEALTH_BACK = new THREE.Color('#10131c')
const HEALTH = new THREE.Color('#8cf0a8')
const HEALTH_LOW = new THREE.Color('#ff7a5c')

export const familyColors = FAMILIES.map((family) => new THREE.Color(family.color))
export const creatureColors = CREATURES.map((creature) => new THREE.Color(creature.color))
export const worldX = (column: number): number => column - (COLUMNS - 1) / 2
export const worldZ = (row: number): number => row - (ROWS - 1) / 2
/** The middle of the tile anchored at a cell. */
const worldOf = (anchor: number): [x: number, z: number] => {
  const [x, y] = middle(anchor)
  return [worldX(x), worldZ(y)]
}

const gemShapes = (): THREE.BufferGeometry[] => [
  new THREE.DodecahedronGeometry(0.36),
  new THREE.IcosahedronGeometry(0.36, 1),
  new THREE.CylinderGeometry(0.2, 0.34, 0.66, 5),
  new THREE.OctahedronGeometry(0.4).scale(0.85, 1.25, 0.85),
  new THREE.BoxGeometry(0.46, 0.62, 0.46),
  new THREE.TetrahedronGeometry(0.46).rotateX(-0.615).rotateZ(Math.PI / 4),
]

const creatureShapes = (): THREE.BufferGeometry[] => [
  new THREE.IcosahedronGeometry(0.3, 0),
  new THREE.ConeGeometry(0.2, 0.75, 5).rotateX(Math.PI / 2),
  new THREE.BoxGeometry(0.55, 0.5, 0.6),
  new THREE.TetrahedronGeometry(0.24),
  new THREE.ConeGeometry(0.42, 0.24, 3).rotateY(Math.PI / 3),
  new THREE.DodecahedronGeometry(0.72),
]
const CREATURE_HEIGHT = [0.42, 0.34, 0.32, 0.28, 1.5, 0.8]
const BAR_WIDTH = [0.6, 0.55, 0.7, 0.4, 0.6, 1.5]

interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; full: number; size: number; color: THREE.Color }
interface Bolt { x: number; z: number; x2: number; z2: number; life: number; color: THREE.Color }
interface Ring { x: number; z: number; from: number; to: number; life: number; full: number; color: THREE.Color }

/** The part of the window the HUD leaves free, in pixels: beside the hand and under the header. */
const HUD_LEFT = 226
const HUD_TOP = 66
const MARGIN = 14

/** The camera's angle above the floor. */
const TILT = 1.1

/** Height of a waystone. The route and the marks on the ground run just above it. */
const TILE = 0.1

/** A number on a dark disc, lying flat. */
function label(text: string, color: string): THREE.Mesh {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const pen = canvas.getContext('2d')!
  pen.fillStyle = '#0b101c'
  pen.beginPath()
  pen.arc(64, 64, 62, 0, Math.PI * 2)
  pen.fill()
  pen.fillStyle = color
  pen.font = '700 96px ui-sans-serif, system-ui, sans-serif'
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillText(text, 64, 70)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  )
}

/** A T whose stem ends in a point, lying flat and pointing along +x from the middle of its bar. */
function waystoneShape(): THREE.BufferGeometry {
  const outline = [[-0.38, -1.38], [0.38, -1.38], [0.38, -0.38], [0.95, -0.38], [1.42, 0], [0.95, 0.38], [0.38, 0.38], [0.38, 1.38], [-0.38, 1.38]]
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)))
  const bevel = 0.04
  return new THREE.ExtrudeGeometry(shape, { depth: TILE - bevel, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1 }).rotateX(-Math.PI / 2)
}

/** The floor: where building is possible, and the straight walk between the stops. */
function groundTexture(terrain: Uint8Array, stops: number[]): THREE.CanvasTexture {
  const size = 48
  const canvas = document.createElement('canvas')
  canvas.width = COLUMNS * size
  canvas.height = ROWS * size
  const pen = canvas.getContext('2d')!
  // Everything on the bare board is whole tiles: only gems go in between.
  const tiles = Array.from({ length: COLUMNS * ROWS }, (_, i) => ({ x: i % COLUMNS, y: Math.floor(i / COLUMNS) }))
  const kind = (x: number, y: number): number => terrain[y * 2 * WIDTH + x * 2]!
  const straight = new Set<number>()
  for (let leg = 0; leg < LEGS; leg++) {
    let [x, y] = middle(stops[leg]!)
    const [toX, toY] = middle(stops[leg + 1]!)
    while (x !== toX || y !== toY) {
      straight.add(y * COLUMNS + x)
      x += Math.sign(toX - x)
      y += Math.sign(toY - y)
    }
  }
  for (const { x, y } of tiles) {
    const shade = (x + y) % 2 === 0 ? 0 : 5
    const [red, green, blue] = kind(x, y) !== 0 ? [66, 62, 66] : straight.has(y * COLUMNS + x) ? [66, 78, 100] : [40, 50, 68]
    pen.fillStyle = `rgb(${red! + shade} ${green! + shade} ${blue! + shade})`
    pen.fillRect(x * size, y * size, size, size)
    pen.fillStyle = 'rgb(0 0 0 / 17%)'
    pen.fillRect((x + 0.5) * size - 1, y * size, 2, size)
    pen.fillRect(x * size, (y + 0.5) * size - 1, size, 2)
    pen.strokeStyle = 'rgb(0 0 0 / 30%)'
    pen.lineWidth = 2
    pen.strokeRect(x * size, y * size, size, size)
  }
  // Light the waystones spill on the floor around them.
  pen.fillStyle = pen.shadowColor = '#c98a3e'
  pen.shadowBlur = 0.9 * size
  const waystones = (): void => {
    for (const { x, y } of tiles) if (kind(x, y) === 2) pen.fillRect(x * size, y * size, size, size)
  }
  waystones()
  pen.shadowBlur = 0
  // Dark under the waystones, so that the point of the stem stands out.
  pen.fillStyle = '#33291f'
  waystones()
  // The breach is a hole in the floor, lit from below.
  const [x, y] = middle(stops[0]!).map((n) => (n + 0.5) * size) as [number, number]
  const glow = pen.createRadialGradient(x, y, 0, x, y, 1.5 * size)
  glow.addColorStop(0, '#0a0614')
  glow.addColorStop(0.45, '#2a1450')
  glow.addColorStop(0.75, '#8d55f0')
  glow.addColorStop(1, 'rgb(141 85 240 / 0%)')
  pen.fillStyle = glow
  pen.fillRect(x - 1.5 * size, y - 1.5 * size, 3 * size, 3 * size)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

export class View {
  readonly renderer: THREE.WebGPURenderer
  readonly route = new Ribbon(TILE + 0.03)
  readonly trial = new Ribbon(TILE + 0.04)
  /** The cell under the pointer, or -1. */
  hover = -1
  /** The anchor of the tile a click would act on: what stands under the pointer, or else where a gem would go. */
  target = -1
  /** The anchor of the selected gem or slag, or -1. */
  selected = -1
  /** Range circle: the anchor of its gem, and its radius. */
  range: { anchor: number; radius: number; color: THREE.Color } | undefined
  hoverBad = false
  showFlight = false

  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(38, 1, 0.5, 200)
  private readonly focus = new THREE.Vector3(0, 0, 0)
  private distance = 0
  /** Tiles below the focus to aim for, per tile of distance, so that the board looks centred. */
  private lean = 0
  private shake = 0
  private clock = 0
  private cells: Cell[] = []
  private readonly bornAt = new Float32Array(CELLS).fill(-10)
  private readonly firedAt = new Float32Array(CELLS).fill(-10)
  private readonly gems: Batch[]
  private readonly creatures: Batch[]
  private readonly sockets: Batch
  private readonly slag: Batch
  private readonly shots: Batch
  private readonly sparksBatch: Batch
  private readonly bolts: Batch
  private readonly bars: Batch
  private readonly rings: Batch
  private readonly flight: Batch
  private readonly rangeRing: THREE.Mesh
  private readonly rangeFill: THREE.Mesh
  private readonly cursor: THREE.Mesh
  private readonly lantern: THREE.Mesh
  private readonly lamp = new THREE.PointLight('#ffb45e', 60, 22, 1.6)
  private lampStrength = 1
  private readonly sparks: Spark[] = []
  private readonly boltList: Bolt[] = []
  private readonly ringList: Ring[] = []
  private stops: number[] = []

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.15
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.scene.background = new THREE.Color('#070a12')
    this.scene.fog = new THREE.Fog('#070a12', 55, 110)

    const moon = new THREE.DirectionalLight('#cfe0ff', 2.6)
    moon.position.set(-14, 26, -10)
    moon.castShadow = true
    moon.shadow.mapSize.set(2048, 2048)
    Object.assign(moon.shadow.camera, { left: -24, right: 24, top: 22, bottom: -22, near: 1, far: 60 })
    moon.shadow.normalBias = 0.04
    this.scene.add(moon, new THREE.HemisphereLight('#8fa8d8', '#1c1a24', 1.9))

    const gemMaterial = () => new THREE.MeshStandardMaterial({ roughness: 0.18, metalness: 0.1, flatShading: true })
    this.gems = gemShapes().map((shape, family) => {
      const material = gemMaterial()
      material.emissive.copy(familyColors[family]!).multiplyScalar(0.45)
      return this.batch(shape, material, 300, true)
    })
    this.creatures = creatureShapes().map((shape, kind) => {
      const material = new THREE.MeshStandardMaterial({ roughness: 0.6, flatShading: true })
      material.emissive.copy(creatureColors[kind]!).multiplyScalar(0.18)
      return this.batch(shape, material, kind === 5 ? 64 : 1024, true)
    })
    const stone = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true })
    this.sockets = this.batch(new THREE.CylinderGeometry(0.36, 0.45, 0.22, 8).translate(0, 0.11, 0), stone, COLUMNS * ROWS, true)
    this.slag = this.batch(new THREE.DodecahedronGeometry(0.46), stone, COLUMNS * ROWS, true)
    this.shots = this.batch(new THREE.OctahedronGeometry(0.12), new THREE.MeshBasicMaterial(), 2048)
    this.sparksBatch = this.batch(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 1500)
    this.bolts = this.batch(new THREE.BoxGeometry(1, 0.05, 0.07), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9 }), 400)
    this.bars = this.batch(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ depthTest: false, fog: false }), 2048)
    this.bars.mesh.renderOrder = 8
    const flat = (inner: number): THREE.BufferGeometry => new THREE.RingGeometry(inner, 1, 48).rotateX(-Math.PI / 2)
    // Added to what is behind them, so fading to black fades them out.
    this.rings = this.batch(flat(0.88), new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true, opacity: 0.6, depthWrite: false }), 200)
    this.flight = this.batch(new THREE.BoxGeometry(0.5, 0.03, 0.09), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.75 }), 400)

    const clear = (opacity: number) => new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false })
    this.rangeRing = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 96).rotateX(-Math.PI / 2), clear(0.9))
    this.rangeFill = new THREE.Mesh(new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2), clear(0.09))
    this.cursor = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.94).rotateX(-Math.PI / 2), clear(0.4))
    this.lantern = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 16), new THREE.MeshBasicMaterial({ color: '#ffd89a' }))
    this.scene.add(this.rangeRing, this.rangeFill, this.cursor, this.route.mesh, this.trial.mesh)
    this.trial.strength.value = 0
  }

  private batch(geometry: THREE.BufferGeometry, material: THREE.Material, capacity: number, shadows = false): Batch {
    const batch = new Batch(geometry, material, capacity, shadows)
    this.scene.add(batch.mesh)
    return batch
  }

  /** Builds the parts of the board that never change. */
  setBoard(terrain: Uint8Array, stops: number[]): void {
    this.stops = stops
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(COLUMNS, ROWS).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: groundTexture(terrain, stops), roughness: 0.75 }),
    )
    ground.receiveShadow = true
    const slab = new THREE.Mesh(new THREE.BoxGeometry(COLUMNS + 1, 1, ROWS + 1), new THREE.MeshStandardMaterial({ color: '#1a2130', roughness: 0.9 }))
    slab.position.y = -0.52
    this.scene.add(ground, slab)

    const tile = waystoneShape()
    const glow = new THREE.MeshStandardMaterial({ color: '#b98a45', emissive: '#ff9f3d', emissiveIntensity: 0.4, roughness: 0.6 })
    stops.forEach((cell, i) => {
      const [x, z] = worldOf(cell)
      if (i === stops.length - 1) {
        const stone = new THREE.MeshStandardMaterial({ color: '#7d879c', roughness: 0.85, flatShading: true })
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.75, 0.9, 8), stone)
        base.position.set(x, 0.45, z)
        base.castShadow = true
        this.lantern.position.set(x, 1.35, z)
        this.lamp.position.set(x, 2.4, z)
        this.scene.add(base, this.lantern, this.lamp)
        return
      }
      if (i > 0) {
        const [nextX, nextZ] = worldOf(stops[i + 1]!)
        const mark = new THREE.Mesh(tile, glow)
        mark.position.set(x, 0, z)
        mark.rotation.y = -Math.atan2(nextZ - z, nextX - x)
        mark.receiveShadow = true
        this.scene.add(mark)
      }
      const number = label(i === 0 ? '▶' : String(i), i === 0 ? '#c9a4ff' : '#ffd89a')
      number.position.set(x, TILE + 0.05, z)
      number.renderOrder = 2
      this.scene.add(number)
    })
  }

  setCells(cells: Cell[]): void { this.cells = cells }

  /** Starts the drop animation of a new gem. */
  drop(anchor: number): void { this.bornAt[anchor] = this.clock }
  recoil(anchor: number): void { this.firedAt[anchor] = this.clock }
  setLantern(share: number): void { this.lampStrength = 0.25 + 0.75 * share }
  jolt(amount: number): void { this.shake = Math.min(this.shake + amount, 0.6) }

  burst(column: number, row: number, height: number, color: THREE.Color, count: number, speed: number, size = 0.09): void {
    for (let i = 0; i < count && this.sparks.length < 1500; i++) {
      const angle = Math.random() * Math.PI * 2
      const out = speed * (0.4 + Math.random() * 0.6)
      const full = 0.3 + Math.random() * 0.35
      this.sparks.push({
        x: worldX(column), y: height, z: worldZ(row), vx: Math.cos(angle) * out, vz: Math.sin(angle) * out,
        vy: speed * (0.5 + Math.random()), life: full, full, size: size * (0.6 + Math.random() * 0.8), color,
      })
    }
  }

  ring(column: number, row: number, from: number, to: number, seconds: number, color: THREE.Color): void {
    if (this.ringList.length < 200) this.ringList.push({ x: worldX(column), z: worldZ(row), from, to, life: seconds, full: seconds, color })
  }

  bolt(x: number, y: number, x2: number, y2: number, color: THREE.Color): void {
    if (this.boltList.length < 400) this.boltList.push({ x: worldX(x), z: worldZ(y), x2: worldX(x2), z2: worldZ(y2), life: 0.13, color })
  }

  resize(): void {
    const [left, top] = this.hud()
    this.renderer.setSize(innerWidth, innerHeight, false)
    this.camera.aspect = innerWidth / innerHeight
    // Slides the picture so that the camera looks at the middle of what the HUD leaves free.
    this.camera.setViewOffset(innerWidth, innerHeight, -left / 2, -top / 2, innerWidth, innerHeight)
    const fit = this.fit()
    if (this.distance === 0) this.distance = fit
    this.aim()
  }

  /** Pixels the HUD covers at the left and the top. */
  private hud(): [number, number] { return [Math.min(HUD_LEFT, innerWidth * 0.2), HUD_TOP] }

  /** The distance from which the whole board fits in what the HUD leaves free. */
  private fit(): number {
    const [left, top] = this.hud()
    const pixels = innerHeight / 2 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))
    const wide = (innerWidth - left) / 2 - MARGIN
    const high = (innerHeight - top) / 2 - MARGIN
    const edge = ROWS / 2 + 0.5
    // Nearer rows look bigger. The aim moves towards them, which changes the distance a little: settle both.
    let distance = 50
    for (let i = 0; i < 8; i++) {
      this.lean = (edge * edge * Math.cos(TILT)) / (distance * distance)
      const near = edge - this.lean * distance
      distance = near * Math.cos(TILT) + Math.max(((COLUMNS / 2 + 0.5) * pixels) / wide, (near * Math.sin(TILT) * pixels) / high)
    }
    return distance
  }

  zoom(factor: number): void { this.distance = Math.max(12, Math.min(this.fit() * 1.15, this.distance * factor)) }

  pan(dx: number, dz: number): void {
    const scale = this.distance / 40
    this.focus.x = Math.max(-COLUMNS / 2, Math.min(COLUMNS / 2, this.focus.x + dx * scale))
    this.focus.z = Math.max(-ROWS / 2, Math.min(ROWS / 2, this.focus.z + dz * scale))
  }

  private aim(): void {
    const jitter = (): number => (Math.random() - 0.5) * this.shake
    const z = this.focus.z + this.distance * this.lean
    this.camera.position.set(this.focus.x + jitter(), Math.sin(TILT) * this.distance + jitter(), z + Math.cos(TILT) * this.distance)
    this.camera.lookAt(this.focus.x, 0, z)
    this.camera.updateMatrixWorld()
  }

  /** Points at a place on the screen: sets `hover` and `target`. */
  pointAt(clientX: number, clientY: number): void {
    this.hover = this.target = -1
    const ray = new THREE.Vector3((clientX / innerWidth) * 2 - 1, 1 - (clientY / innerHeight) * 2, 0.5).unproject(this.camera).sub(this.camera.position)
    const t = -this.camera.position.y / ray.y
    if (t <= 0) return
    // In cells from the corner of the board.
    const x = (this.camera.position.x + ray.x * t) * 2 + WIDTH / 2
    const y = (this.camera.position.z + ray.z * t) * 2 + HEIGHT / 2
    if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT) return
    this.hover = Math.floor(y) * WIDTH + Math.floor(x)
    const under = this.cells[this.hover]!
    // The two by two cells whose middle is nearest the pointer.
    const snap = (at: number, size: number): number => Math.max(0, Math.min(size - 2, Math.round(at) - 1))
    this.target = under.what === What.Empty ? snap(y, HEIGHT) * WIDTH + snap(x, WIDTH) : under.anchor
  }

  /** Where the middle of the tile anchored at a cell is on the screen. */
  project(anchor: number): { x: number; y: number } {
    const [x, z] = worldOf(anchor)
    const at = new THREE.Vector3(x, 0, z).project(this.camera)
    return { x: ((at.x + 1) / 2) * innerWidth, y: ((1 - at.y) / 2) * innerHeight }
  }

  /** Draws one frame. `alpha` is how far between the last two ticks it is, `dt` the seconds since the last. */
  render(sim: Sim, alpha: number, dt: number): void {
    this.clock += dt
    this.shake *= Math.exp(-dt * 9)
    this.aim()
    this.drawCells()
    this.drawCreatures(sim, alpha)
    this.drawShots(sim, alpha)
    this.drawEffects(dt)
    this.drawMarks()
    const flicker = 0.94 + Math.sin(this.clock * 7) * 0.03 + Math.sin(this.clock * 17.3) * 0.03
    this.lamp.intensity = 60 * this.lampStrength * flicker
    this.lantern.scale.setScalar((0.6 + 0.4 * this.lampStrength) * (0.98 + 0.02 * flicker))
    this.renderer.render(this.scene, this.camera)
  }

  private drawCells(): void {
    for (const batch of this.gems) batch.begin()
    this.sockets.begin()
    this.slag.begin()
    this.cells.forEach((cell, at) => {
      if (cell.what === What.Empty || cell.anchor !== at) return
      const [x, z] = worldOf(at)
      const age = this.clock - this.bornAt[at]!
      if (cell.what === What.Slag) {
        const settle = Math.min(1, age / 0.25)
        this.slag.add(x, 0.2, z, 0.92, 0.62 * (0.6 + 0.4 * settle), 0.92, at * 1.7, SLAG)
        return
      }
      // Fall for 0.1 s, squash, then settle.
      const falling = Math.max(0, 1 - age / 0.1)
      const squash = age > 0.1 && age < 0.4 ? Math.sin(((age - 0.1) / 0.3) * Math.PI * 2) * 0.28 * (1 - (age - 0.1) / 0.3) : 0
      const kick = Math.max(0, 1 - (this.clock - this.firedAt[at]!) / 0.14) * 0.22
      const size = 1.05 + cell.cut * 0.13
      const wide = size * (1 + squash + kick)
      const tall = size * (1 - squash + kick * 0.4)
      const drafted = cell.what === What.Drafted
      const lift = drafted ? 0.42 + Math.sin(this.clock * 3 + at) * 0.05 : 0.58
      this.gems[cell.family]!.add(x, lift + falling * 1.4 - squash * 0.2, z, wide, tall, wide, at + (drafted ? this.clock * 0.8 : 0), familyColors[cell.family]!)
      if (!drafted) this.sockets.add(x, 0, z, 1, 1, 1, 0, STONE)
    })
    for (const batch of this.gems) batch.end()
    this.sockets.end()
    this.slag.end()
  }

  private readonly tint = new THREE.Color()

  private drawCreatures(sim: Sim, alpha: number): void {
    for (const batch of this.creatures) batch.begin()
    this.bars.begin()
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0)
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1)
    const data = sim.creatures
    for (let i = 0; i < sim.creatureCount; i++) {
      const at = i * 10
      const id = data[at]!
      const kind = data[at + 1]!
      const dx = data[at + 4]! - data[at + 2]!
      const dy = data[at + 5]! - data[at + 3]!
      const x = worldX(data[at + 2]! + dx * alpha)
      const z = worldZ(data[at + 3]! + dy * alpha)
      const y = CREATURE_HEIGHT[kind]! + Math.sin(this.clock * 6 + id * 2.1) * 0.05
      this.tint.copy(creatureColors[kind]!)
      if (data[at + 7]! > 0) this.tint.lerp(CHILLED, 0.7)
      if (data[at + 8]! > 0) this.tint.lerp(VENOMED, 0.5)
      this.creatures[kind]!.add(x, y, z, 1, 1, 1, Math.atan2(dx, dy), this.tint)
      const health = Math.max(0, data[at + 6]!)
      if (health < 1) {
        const width = BAR_WIDTH[kind]!
        const top = y + 0.5 + (kind === 5 ? 0.5 : 0)
        this.bars.addFacing(x, top, z, width + 0.08, 0.15, right, up, HEALTH_BACK)
        const back = ((1 - health) * width) / 2
        this.bars.addFacing(x - right.x * back, top, z - right.z * back, width * health, 0.08, right, up, health > 0.35 ? HEALTH : HEALTH_LOW)
      }
    }
    for (const batch of this.creatures) batch.end()
    this.bars.end()
  }

  private drawShots(sim: Sim, alpha: number): void {
    this.shots.begin()
    const data = sim.shots
    for (let i = 0; i < sim.shotCount; i++) {
      const at = i * 6
      const dx = data[at + 4]! - data[at + 2]!
      const dy = data[at + 5]! - data[at + 3]!
      const size = 0.9 + data[at + 1]! * 0.25
      this.shots.add(worldX(data[at + 2]! + dx * alpha), 0.6, worldZ(data[at + 3]! + dy * alpha), size, size, size * 2.4, Math.atan2(dx, dy), familyColors[data[at]!]!)
    }
    this.shots.end()
  }

  private drawEffects(dt: number): void {
    this.sparksBatch.begin()
    keep(this.sparks, (s) => {
      s.life -= dt
      if (s.life <= 0) return false
      s.vy -= 14 * dt
      s.x += s.vx * dt
      s.y = Math.max(0.05, s.y + s.vy * dt)
      s.z += s.vz * dt
      const size = s.size * (s.life / s.full)
      this.sparksBatch.add(s.x, s.y, s.z, size, size, size, s.life * 9, s.color)
      return true
    })
    this.sparksBatch.end()

    this.bolts.begin()
    keep(this.boltList, (b) => {
      b.life -= dt
      if (b.life <= 0) return false
      const dx = b.x2 - b.x
      const dz = b.z2 - b.z
      const thick = b.life / 0.06
      this.bolts.add((b.x + b.x2) / 2, 0.55, (b.z + b.z2) / 2, Math.hypot(dx, dz), thick, thick, -Math.atan2(dz, dx), b.color)
      return true
    })
    this.bolts.end()

    this.rings.begin()
    keep(this.ringList, (r) => {
      r.life -= dt
      if (r.life <= 0) return false
      const share = 1 - r.life / r.full
      const size = r.from + (r.to - r.from) * (1 - (1 - share) ** 3)
      this.tint.copy(r.color).multiplyScalar(1 - share)
      this.rings.add(r.x, TILE + 0.06, r.z, size, 1, size, 0, this.tint)
      return true
    })
    this.rings.end()
  }

  private drawMarks(): void {
    this.cursor.visible = this.target >= 0
    if (this.target >= 0) {
      const [x, z] = worldOf(this.target)
      this.cursor.position.set(x, TILE + 0.02, z)
      ;(this.cursor.material as THREE.MeshBasicMaterial).color.set(this.hoverBad ? '#ff4a40' : '#dfe9ff')
    }
    if (this.selected >= 0) {
      const pulse = 0.62 + Math.sin(this.clock * 6) * 0.04
      this.rings.mesh.visible = true
      const [x, z] = worldOf(this.selected)
      this.rings.add(x, TILE + 0.06, z, pulse, 1, pulse, 0, WHITE)
      this.rings.end()
    }
    this.rangeRing.visible = this.rangeFill.visible = this.range !== undefined
    if (this.range) {
      const { anchor, radius, color } = this.range
      const [x, z] = worldOf(anchor)
      for (const mesh of [this.rangeRing, this.rangeFill]) {
        mesh.position.set(x, TILE + 0.01, z)
        mesh.scale.setScalar(radius)
        ;(mesh.material as THREE.MeshBasicMaterial).color.copy(color)
      }
    }
    this.flight.begin()
    if (this.showFlight) {
      for (let leg = 0; leg < LEGS; leg++) {
        const [x, z] = worldOf(this.stops[leg]!)
        const [toX, toZ] = worldOf(this.stops[leg + 1]!)
        const dx = toX - x
        const dz = toZ - z
        const length = Math.hypot(dx, dz)
        for (let s = (this.clock * 1.6) % 1; s < length; s += 1) {
          this.flight.add(x + (dx / length) * s, 1.1, z + (dz / length) * s, 1, 1, 1, -Math.atan2(dz, dx), creatureColors[4]!)
        }
      }
    }
    this.flight.end()
  }
}

/** Removes the items for which `alive` is false, in place. */
function keep<T>(items: T[], alive: (item: T) => boolean): void {
  let kept = 0
  for (const item of items) if (alive(item)) items[kept++] = item
  items.length = kept
}
