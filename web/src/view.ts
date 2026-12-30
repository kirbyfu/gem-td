// Draws what the simulation reports. Grey-box shapes: milestone 3 brings the real models.
import * as THREE from 'three/webgpu'
import { varyingProperty } from 'three/tsl'
import { Batch } from './batch'
import { buildBoard, Lamp, TILE, worldX, worldZ } from './board'
import { COLOURS, KIND_LOOKS } from './content'
import { Effects } from './effects'
import { Ribbon } from './ribbon'
import { creatureShapes, gemShapes, specialShapes } from './shapes'
import { anchorOf, CELLS, COLUMNS, CREATURE, Effect, HEIGHT, isReady, kindOf, LEGS, middle, ROWS, SHOT, TOWER, WIDTH, What, whatOf, type Sim } from './sim'

const color = (hex: string): THREE.Color => new THREE.Color(hex)
const WHITE = color('#ffffff')
const ROCK = color('#6c6d74')
const ROCK_TOOL = color('#c98a63')
const DOOMED = color('#ff6a3a')
const STONE = color('#4a5468')
const GOLD_STONE = color('#a8823f')
const GOLD_BEAD = color('#ffd45e')
const READY = color('#8dffb8')
const BAR_BACK = color('#10131c')
const HEALTH = color('#8cf0a8')
const HEALTH_LOW = color('#ff7a5c')
const FOCUS = color('#ff5a4a')
const FOCUS_OTHER = color('#a85a55')
const FLIGHT = color('#8fefff')
const STUN = color('#ffe14d')
const CURSOR = color('#dfe9ff')
const REFUSED = color('#ff4a40')

/** How effects on a creature are marked above it, by their bit. The HUD explains them with the same colours. */
export const EFFECT_MARKS = [
  { bit: Effect.Slow, name: 'slow', color: '#62c4ff' },
  { bit: Effect.Poison, name: 'poison', color: '#4fe066' },
  { bit: Effect.Burn, name: 'burning', color: '#ff8a2e' },
  { bit: Effect.Stun, name: 'stunned', color: '#ffe14d' },
  { bit: Effect.ArmourDown, name: 'armour down', color: '#d08bff' },
] as const
const effectColors = EFFECT_MARKS.map((mark) => color(mark.color))

/** The colour of each kind, and the same made duller or brighter by quality for the gem itself. */
export const kindColors = KIND_LOOKS.map((look) => color(look.color))
const BRIGHTNESS = [0.5, 0.65, 0.8, 0.95, 1.1, 1.25]
const SIZE = [0.78, 0.88, 0.98, 1.1, 1.24, 1.42]
const gemColors = KIND_LOOKS.map((look, kind) => kindColors[kind]!.clone().multiplyScalar(look.special ? 1.1 + look.step * 0.15 : BRIGHTNESS[look.step]!))
/** For the rings of attacks that reach far: many of them overlap. */
export const faintColors = kindColors.map((one) => one.clone().multiplyScalar(0.4))
const gemSizes = KIND_LOOKS.map((look) => (look.special ? 1.12 + look.step * 0.1 : SIZE[look.step]!))
export const armourColors = COLOURS.map((colour) => color(colour.color))

/** By look. */
const CREATURE_HEIGHT = [0.42, 0.36, 0.36, 0.3, 1.5, 1.6, 0.85, 1.25]
const BAR_WIDTH = [0.6, 0.55, 0.7, 0.45, 0.65, 0.9, 1.7, 2]
const BAR_ABOVE = [0.5, 0.45, 0.6, 0.4, 0.5, 0.6, 1.1, 1.7]
const FOOT = [0.36, 0.36, 0.46, 0.28, 0.4, 0.5, 0.85, 1.2]

/** The part of the window the HUD leaves free, in pixels: beside the hand and under the header. */
const HUD_LEFT = 226
/** Share of the width at the right, so that the panel there covers no more than the edge of the board. */
const HUD_RIGHT = 0.08
const HUD_TOP = 66
/** Under the board, for the report on the last wave. */
const HUD_BOTTOM = 30
const MARGIN = 14
/** The camera's angle above the floor. */
const TILT = 1.1

interface Piece { anchor: number; x: number; z: number; what: number; kind: number; ready: boolean }
export interface Range { anchor: number; radius: number; color: THREE.Color }

export class View {
  readonly renderer: THREE.WebGPURenderer
  readonly route = new Ribbon(TILE + 0.03)
  readonly trial = new Ribbon(TILE + 0.04)
  /** The route tinted by the damage it gets. */
  readonly coverage = new Ribbon(TILE + 0.05, 0.36)
  readonly effects: Effects
  /** The cell under the pointer, or -1. */
  hover = -1
  /** The anchor of the tile a click would act on: what stands under the pointer, or else where a gem would go. */
  target = -1
  /** Anchors of the selected gems, or of one selected rock. */
  selected: readonly number[] = []
  /** Kinds to point out on the board. */
  highlight: ReadonlySet<number> = new Set()
  /** Range circles; a single one is filled. */
  ranges: Range[] = []
  hoverBad = false
  /** While the tool for removing rocks is on. */
  rockTool = false
  showFlight = false
  /** Whether what is on the board now flies: shots and beams go higher then. */
  airborne = false

  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(38, 1, 0.5, 200)
  private readonly focus = new THREE.Vector3(0, 0, 0)
  private distance = 0
  /** The distance at which the whole board is in view. */
  private fitted = 0
  /** Tiles below the focus to aim for, per tile of distance, so that the board looks centred. */
  private lean = 0
  private shake = 0
  private clock = 0
  private alpha = 0
  private cells: Uint32Array = new Uint32Array(CELLS)
  private pieces: Piece[] = []
  private readonly bornAt = new Float32Array(CELLS).fill(-10)
  private readonly firedAt = new Float32Array(CELLS).fill(-10)
  private readonly gems: Batch[]
  private readonly creatures: Batch[]
  private readonly sockets: Batch
  private readonly rocks: Batch
  private readonly shots: Batch
  private readonly bars: Batch
  private readonly marks: Batch
  private readonly reticles: Batch
  private readonly circles: Batch
  private readonly lines: Batch
  private readonly discs: Batch
  private readonly flight: Batch
  private readonly rangeFill: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  private readonly cursor: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  private readonly lineMaterial: THREE.MeshBasicMaterial
  private readonly focused: number[] = []
  private readonly stops: readonly number[]
  private readonly burns: readonly number[]
  private readonly lamp: Lamp
  private readonly tint = new THREE.Color()
  private readonly right = new THREE.Vector3()
  private readonly up = new THREE.Vector3()
  private readonly spot = new THREE.Vector3()

  constructor(canvas: HTMLCanvasElement, sim: Sim) {
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.15
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.scene.background = new THREE.Color('#070a12')
    this.scene.fog = new THREE.Fog('#070a12', 55, 110)
    this.stops = sim.stops
    this.burns = sim.kinds.map((kind) => (kind.burn > 0 ? kind.range : 0))

    const moon = new THREE.DirectionalLight('#cfe0ff', 2.6)
    moon.position.set(-14, 26, -10)
    moon.castShadow = true
    moon.shadow.mapSize.set(2048, 2048)
    Object.assign(moon.shadow.camera, { left: -24, right: 24, top: 22, bottom: -22, near: 1, far: 60 })
    moon.shadow.normalBias = 0.04
    this.scene.add(moon, new THREE.HemisphereLight('#8fa8d8', '#1c1a24', 1.9))
    this.scene.add(buildBoard(sim.terrain(), sim.stops))
    const [endX, endY] = middle(sim.stops[LEGS]!)
    this.lamp = new Lamp(worldX(endX), worldZ(endY))
    this.scene.add(this.lamp.group)

    /** Glows in each copy's own colour. */
    const glowing = (glow: number, roughness: number): THREE.Material => {
      const material = new THREE.MeshStandardNodeMaterial({ roughness, metalness: 0.1, flatShading: true, side: THREE.DoubleSide })
      material.emissiveNode = varyingProperty('vec3', 'vInstanceColor').mul(glow)
      return material
    }
    const gemMaterial = glowing(0.45, 0.18)
    const creatureMaterial = glowing(0.3, 0.6)
    this.gems = [...gemShapes(), ...specialShapes()].map((shape) => this.batch(shape, gemMaterial, 512, true))
    this.creatures = creatureShapes().map((shape) => this.batch(shape, creatureMaterial, 1024, true))
    const stone = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true })
    this.sockets = this.batch(new THREE.CylinderGeometry(0.36, 0.45, 0.22, 8).translate(0, 0.11, 0), stone, COLUMNS * ROWS, true)
    this.rocks = this.batch(new THREE.DodecahedronGeometry(0.46), stone, COLUMNS * ROWS, true)
    this.shots = this.batch(new THREE.OctahedronGeometry(0.12), new THREE.MeshBasicMaterial(), 2048)
    this.marks = this.batch(new THREE.OctahedronGeometry(0.1), new THREE.MeshBasicMaterial(), 4096)
    const facing = (): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ depthTest: false, fog: false, transparent: true })
    this.bars = this.batch(new THREE.PlaneGeometry(1, 1), facing(), 1024 * 7)
    this.bars.mesh.renderOrder = 8
    this.reticles = this.batch(new THREE.RingGeometry(0.78, 1, 4), facing(), 64)
    this.reticles.mesh.renderOrder = 9
    const flat = (opacity: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false })
    this.circles = this.batch(new THREE.RingGeometry(0.84, 1, 32).rotateX(-Math.PI / 2), flat(0.85), 3072)
    this.lineMaterial = flat(0.9)
    this.lines = this.batch(new THREE.RingGeometry(0.989, 1, 96).rotateX(-Math.PI / 2), this.lineMaterial, 1280)
    this.discs = this.batch(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true, opacity: 0.2, depthWrite: false }), 1280)
    this.flight = this.batch(new THREE.BoxGeometry(0.5, 0.03, 0.09), flat(0.75), 400)
    this.rangeFill = new THREE.Mesh(new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2), flat(0.09))
    this.cursor = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.94).rotateX(-Math.PI / 2), flat(0.4))
    this.scene.add(this.rangeFill, this.cursor, this.route.mesh, this.trial.mesh, this.coverage.mesh)
    this.trial.strength.value = this.coverage.strength.value = 0
    this.coverage.mesh.visible = false
    this.effects = new Effects(this.scene)
  }

  private batch(geometry: THREE.BufferGeometry, material: THREE.Material, capacity: number, shadows = false): Batch {
    const batch = new Batch(geometry, material, capacity, shadows)
    this.scene.add(batch.mesh)
    return batch
  }

  /** Forgets the last run. */
  reset(): void {
    this.bornAt.fill(-10)
    this.firedAt.fill(-10)
    this.effects.clear()
    this.home()
  }

  setCells(cells: Uint32Array): void {
    this.cells = cells
    this.pieces = []
    for (let at = 0; at < CELLS; at++) {
      const cell = cells[at]!
      if (whatOf(cell) === What.Empty || anchorOf(cells, at) !== at) continue
      const [x, y] = middle(at)
      this.pieces.push({ anchor: at, x: worldX(x), z: worldZ(y), what: whatOf(cell), kind: kindOf(cell), ready: isReady(cell) })
    }
  }

  /** Starts the drop animation of a new gem. */
  drop(anchor: number): void { this.bornAt[anchor] = this.clock }
  recoil(anchor: number): void { this.firedAt[anchor] = this.clock }
  /** Share of the lives left. */
  setLives(share: number): void { this.lamp.strength = Math.min(1, share) }
  jolt(amount: number): void { this.shake = Math.min(this.shake + amount, 0.6) }
  beam(x: number, y: number, x2: number, y2: number, width: number, color: THREE.Color): void {
    this.effects.beam(x, y, x2, y2, this.airborne ? 1.15 : 0.55, width, color)
  }

  // ---------- Camera ----------

  resize(): void {
    const [left, top, right] = this.hud()
    this.renderer.setSize(innerWidth, innerHeight, false)
    this.camera.aspect = innerWidth / innerHeight
    // Slides the picture so that the camera looks at the middle of what the HUD leaves free.
    this.camera.setViewOffset(innerWidth, innerHeight, (right - left) / 2, (HUD_BOTTOM - top) / 2, innerWidth, innerHeight)
    // Another window shows the same part of the board.
    const before = this.fitted
    this.fitted = this.fit()
    this.distance = this.distance === 0 ? this.fitted : (this.distance * this.fitted) / before
    this.aim()
  }

  /** Pixels the HUD covers at the left, the top and the right. */
  private hud(): [number, number, number] { return [Math.min(HUD_LEFT, innerWidth * 0.2), HUD_TOP, innerWidth * HUD_RIGHT] }

  /** The distance from which the whole board fits in what the HUD leaves free. */
  private fit(): number {
    const [left, top, right] = this.hud()
    const pixels = innerHeight / 2 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))
    const wide = (innerWidth - left - right) / 2 - MARGIN
    const high = (innerHeight - top - HUD_BOTTOM) / 2 - MARGIN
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

  /** Shows the whole board. */
  home(): void {
    this.focus.set(0, 0, 0)
    this.distance = this.fitted
  }

  zoom(factor: number): void { this.distance = Math.max(12, Math.min(this.fitted * 1.15, this.distance * factor)) }

  /** Moves the view by tiles at the usual distance. */
  pan(dx: number, dz: number): void {
    const scale = this.distance / 40
    this.lookAt(this.focus.x + dx * scale, this.focus.z + dz * scale)
  }

  /** Puts these gems in the middle, closer by if the whole board was in view. */
  centre(anchors: readonly number[]): void {
    if (anchors.length === 0) return
    let x = 0
    let z = 0
    for (const anchor of anchors) {
      const [column, row] = middle(anchor)
      x += worldX(column) / anchors.length
      z += worldZ(row) / anchors.length
    }
    this.distance = Math.min(this.distance, this.fitted * 0.6)
    this.lookAt(x, z)
  }

  private lookAt(x: number, z: number): void {
    this.focus.x = Math.max(-COLUMNS / 2, Math.min(COLUMNS / 2, x))
    this.focus.z = Math.max(-ROWS / 2, Math.min(ROWS / 2, z))
  }

  private aim(): void {
    const jitter = (): number => (Math.random() - 0.5) * this.shake
    const z = this.focus.z + this.distance * this.lean
    this.camera.position.set(this.focus.x + jitter(), Math.sin(TILT) * this.distance + jitter(), z + Math.cos(TILT) * this.distance)
    this.camera.lookAt(this.focus.x, 0, z)
    this.camera.updateMatrixWorld()
  }

  // ---------- Between screen and board ----------

  /** Points at a place on the screen: sets `hover` and `target`. */
  pointAt(clientX: number, clientY: number): void {
    this.hover = this.target = -1
    const ray = this.spot.set((clientX / innerWidth) * 2 - 1, 1 - (clientY / innerHeight) * 2, 0.5).unproject(this.camera).sub(this.camera.position)
    const t = -this.camera.position.y / ray.y
    if (t <= 0) return
    // In cells from the corner of the board.
    const x = (this.camera.position.x + ray.x * t) * 2 + WIDTH / 2
    const y = (this.camera.position.z + ray.z * t) * 2 + HEIGHT / 2
    if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT) return
    this.hover = Math.floor(y) * WIDTH + Math.floor(x)
    // The two by two cells whose middle is nearest the pointer.
    const snap = (at: number, size: number): number => Math.max(0, Math.min(size - 2, Math.round(at) - 1))
    this.target = whatOf(this.cells[this.hover]!) === What.Empty ? snap(y, HEIGHT) * WIDTH + snap(x, WIDTH) : anchorOf(this.cells, this.hover)
  }

  /** Where a place on the board, given in tiles, is on the screen. */
  projectTile(column: number, row: number, height = 0): { x: number; y: number } {
    this.spot.set(worldX(column), height, worldZ(row)).project(this.camera)
    return { x: ((this.spot.x + 1) / 2) * innerWidth, y: ((1 - this.spot.y) / 2) * innerHeight }
  }

  /** Where the middle of the tile anchored at a cell is on the screen. */
  project(anchor: number): { x: number; y: number } { return this.projectTile(...middle(anchor)) }

  /** Where the creature in place `index` of the sim's buffer is on the screen now. */
  projectCreature(sim: Sim, index: number): { x: number; y: number } {
    const c = sim.creatures
    const at = index * CREATURE
    const between = (from: number, to: number): number => from + (to - from) * this.alpha
    return this.projectTile(between(c[at + 2]!, c[at + 4]!), between(c[at + 3]!, c[at + 5]!), CREATURE_HEIGHT[c[at + 1]!]!)
  }

  /** The id of the creature drawn nearest to a place on the screen, or 0 when none is within `reach` pixels. */
  creatureAt(sim: Sim, x: number, y: number, reach: number): number {
    let best = 0
    let nearest = reach
    for (let i = 0; i < sim.creatureCount; i++) {
      const at = this.projectCreature(sim, i)
      const off = Math.hypot(at.x - x, at.y - y)
      if (off < nearest) [best, nearest] = [sim.creatures[i * CREATURE]!, off]
    }
    return best
  }

  // ---------- Drawing ----------

  /** Draws one frame. `alpha` is how far between the last two ticks it is, `dt` the seconds since the last. */
  render(sim: Sim, alpha: number, dt: number): void {
    this.clock += dt
    this.alpha = alpha
    this.shake *= Math.exp(-dt * 9)
    this.aim()
    this.right.setFromMatrixColumn(this.camera.matrixWorld, 0)
    this.up.setFromMatrixColumn(this.camera.matrixWorld, 1)
    this.marks.begin()
    this.circles.begin()
    this.drawPieces()
    this.drawCreatures(sim)
    this.drawFocus(sim)
    this.drawShots(sim)
    this.drawPointers()
    this.drawFlight()
    this.marks.end()
    this.circles.end()
    this.effects.draw(dt)
    this.lamp.flicker(this.clock)
    this.renderer.render(this.scene, this.camera)
  }

  private drawPieces(): void {
    for (const batch of this.gems) batch.begin()
    this.sockets.begin()
    this.rocks.begin()
    this.discs.begin()
    for (const { anchor, x, z, what, kind, ready } of this.pieces) {
      const age = this.clock - this.bornAt[anchor]!
      if (what === What.Rock) {
        const settle = Math.min(1, age / 0.25)
        const doomed = this.rockTool && anchor === this.target
        this.rocks.add(x, 0.2, z, 0.92, 0.62 * (0.6 + 0.4 * settle), 0.92, anchor * 1.7, doomed ? DOOMED : this.rockTool ? ROCK_TOOL : ROCK)
        continue
      }
      const look = KIND_LOOKS[kind]!
      // Fall for 0.1 s, squash, then settle.
      const falling = Math.max(0, 1 - age / 0.1)
      const squash = age > 0.1 && age < 0.4 ? Math.sin(((age - 0.1) / 0.3) * Math.PI * 2) * 0.28 * (1 - (age - 0.1) / 0.3) : 0
      const kick = Math.max(0, 1 - (this.clock - this.firedAt[anchor]!) / 0.14) * 0.18
      const size = gemSizes[kind]!
      const wide = size * (1 + squash + kick)
      const tall = size * (1 - squash + kick * 0.4)
      const drafted = what === What.Drafted
      const lift = drafted ? 0.45 + Math.sin(this.clock * 3 + anchor) * 0.05 : 0.6
      const yaw = look.special ? 0 : anchor + (drafted ? this.clock * 0.8 : 0)
      this.gems[look.shape]!.add(x, lift + falling * 1.4 - squash * 0.2, z, wide, tall, wide, yaw, gemColors[kind]!)
      if (!drafted) this.sockets.add(x, 0, z, look.special ? 1.12 : 1, look.special ? 1.2 : 1, look.special ? 1.12 : 1, 0, look.special ? GOLD_STONE : STONE)
      if (look.special) {
        // One gold bead for each upgrade, going round.
        for (let i = 0; i < look.step; i++) {
          const angle = this.clock * 0.9 + (i / look.step) * Math.PI * 2
          this.marks.add(x + Math.cos(angle) * 0.62, 0.75, z + Math.sin(angle) * 0.62, 1.1, 1.5, 1.1, angle, GOLD_BEAD)
        }
      }
      const burn = this.burns[kind]!
      if (burn > 0) {
        const heat = 0.8 + Math.sin(this.clock * 5 + anchor) * 0.12
        this.tint.copy(kindColors[kind]!).multiplyScalar(heat)
        this.discs.add(x, TILE + 0.02, z, burn, 1, burn, 0, this.tint)
      }
      if (ready) {
        const pulse = 0.66 + Math.sin(this.clock * 5) * 0.05
        this.circles.add(x, TILE + 0.07, z, pulse, 1, pulse, 0, READY)
        this.marks.add(x, 1.35 + Math.sin(this.clock * 4) * 0.08, z, 1.5, 1.9, 1.5, this.clock * 2, READY)
      }
      if (this.highlight.has(kind)) {
        const pulse = 0.85 + Math.sin(this.clock * 7) * 0.1
        this.circles.add(x, TILE + 0.08, z, pulse, 1, pulse, 0, WHITE)
      }
    }
    for (const batch of this.gems) batch.end()
    this.sockets.end()
    this.rocks.end()
    this.discs.end()
  }

  private drawCreatures(sim: Sim): void {
    for (const batch of this.creatures) batch.begin()
    this.bars.begin()
    const { right, up } = this
    const c = sim.creatures
    for (let i = 0; i < sim.creatureCount; i++) {
      const at = i * CREATURE
      const id = c[at]!
      const look = c[at + 1]!
      const dx = c[at + 4]! - c[at + 2]!
      const dy = c[at + 5]! - c[at + 3]!
      const x = worldX(c[at + 2]! + dx * this.alpha)
      const z = worldZ(c[at + 3]! + dy * this.alpha)
      const effects = c[at + 7]!
      const y = CREATURE_HEIGHT[look]! + (effects & Effect.Stun ? 0 : Math.sin(this.clock * 6 + id * 2.1) * 0.05)
      const facing = effects & Effect.Stun ? id : look === 7 ? this.clock * 0.6 : Math.atan2(dx, dy)
      this.creatures[look]!.add(x, y, z, 1, 1, 1, facing, armourColors[c[at + 8]!]!)
      const health = Math.max(0, c[at + 6]!)
      const width = BAR_WIDTH[look]!
      const top = y + BAR_ABOVE[look]!
      if (health < 1) {
        this.bars.addFacing(x, top, z, width + 0.08, 0.16, right, up, BAR_BACK)
        const back = ((1 - health) * width) / 2
        this.bars.addFacing(x - right.x * back, top, z - right.z * back, width * health, 0.09, right, up, health > 0.35 ? HEALTH : HEALTH_LOW)
      }
      if (effects === 0) continue
      if (effects & Effect.Slow) this.circles.add(x, TILE + 0.05, z, FOOT[look]!, 1, FOOT[look]!, 0, effectColors[0]!)
      if (effects & Effect.Stun) {
        for (let star = 0; star < 3; star++) {
          const angle = this.clock * 5 + (star * Math.PI * 2) / 3
          const out = FOOT[look]! * 0.9
          this.marks.add(x + Math.cos(angle) * out, top, z + Math.sin(angle) * out, 0.8, 0.8, 0.8, angle, STUN)
        }
      }
      // A row of small squares over the health bar.
      let count = 0
      for (const mark of EFFECT_MARKS) if (effects & mark.bit) count++
      let place = -(count - 1) / 2
      for (let bit = 0; bit < EFFECT_MARKS.length; bit++) {
        if (!(effects & EFFECT_MARKS[bit]!.bit)) continue
        const off = place++ * 0.2
        this.bars.addFacing(x + right.x * off + up.x * 0.2, top + up.y * 0.2, z + right.z * off + up.z * 0.2, 0.16, 0.16, right, up, effectColors[bit]!)
      }
    }
    for (const batch of this.creatures) batch.end()
    this.bars.end()
  }

  /** A diamond round each creature that a tower was told to attack, bright if a selected one was. */
  private drawFocus(sim: Sim): void {
    const t = sim.towers
    const c = sim.creatures
    this.focused.length = 0
    for (let j = 0; j < sim.towerCount; j++) {
      const id = t[j * TOWER + 9]!
      if (id === 0) continue
      const bright = this.selected.includes(t[j * TOWER]!)
      const known = this.focused.findIndex((focus) => Math.abs(focus) === id)
      // Negative for the dim ones.
      if (known < 0) this.focused.push(bright ? id : -id)
      else if (bright) this.focused[known] = id
    }
    this.reticles.begin()
    for (let i = 0; i < sim.creatureCount && this.focused.length > 0; i++) {
      const at = i * CREATURE
      const bright = this.focused.includes(c[at]!)
      if (!bright && !this.focused.includes(-c[at]!)) continue
      const look = c[at + 1]!
      const size = (FOOT[look]! + 0.45) * (1 + Math.sin(this.clock * 9) * 0.07)
      this.reticles.addFacing(
        worldX(c[at + 2]! + (c[at + 4]! - c[at + 2]!) * this.alpha), CREATURE_HEIGHT[look]!, worldZ(c[at + 3]! + (c[at + 5]! - c[at + 3]!) * this.alpha),
        size, size, this.right, this.up, bright ? FOCUS : FOCUS_OTHER,
      )
    }
    this.reticles.end()
  }

  private drawShots(sim: Sim): void {
    this.shots.begin()
    const s = sim.shots
    const height = this.airborne ? 1.2 : 0.6
    for (let i = 0; i < sim.shotCount; i++) {
      const at = i * SHOT
      const kind = s[at]!
      const dx = s[at + 3]! - s[at + 1]!
      const dy = s[at + 4]! - s[at + 2]!
      const size = 0.55 + gemSizes[kind]! * 0.5
      this.shots.add(worldX(s[at + 1]! + dx * this.alpha), height, worldZ(s[at + 2]! + dy * this.alpha), size, size, size * 2.6, Math.atan2(dx, dy), kindColors[kind]!)
    }
    this.shots.end()
  }

  /** The cursor, the selection and the range circles. */
  private drawPointers(): void {
    const overRock = this.target >= 0 && whatOf(this.cells[this.target]!) === What.Rock
    this.cursor.visible = this.target >= 0
    if (this.target >= 0) {
      const [x, y] = middle(this.target)
      this.cursor.position.set(worldX(x), TILE + 0.02, worldZ(y))
      this.cursor.material.color.copy(this.hoverBad ? REFUSED : this.rockTool && overRock ? DOOMED : CURSOR)
      this.cursor.material.opacity = this.rockTool && !overRock ? 0.12 : 0.4
    }
    const pulse = 0.66 + Math.sin(this.clock * 6) * 0.04
    for (const anchor of this.selected) {
      const [x, y] = middle(anchor)
      this.circles.add(worldX(x), TILE + 0.08, worldZ(y), pulse, 1, pulse, 0, WHITE)
    }
    this.lines.begin()
    for (const { anchor, radius, color } of this.ranges) {
      const [x, y] = middle(anchor)
      this.lines.add(worldX(x), TILE + 0.01, worldZ(y), radius, 1, radius, 0, color)
    }
    this.lines.end()
    // Many circles get fainter, so that they don't hide the board.
    const many = this.selected.length > 1 ? this.ranges.length : 1
    this.lineMaterial.opacity = many === 1 ? 0.9 : Math.max(0.16, 0.6 - many * 0.025)
    const only = many === 1 ? this.ranges[0] : undefined
    this.rangeFill.visible = only !== undefined
    if (only) {
      const [x, y] = middle(only.anchor)
      this.rangeFill.position.set(worldX(x), TILE + 0.01, worldZ(y))
      this.rangeFill.scale.setScalar(only.radius)
      this.rangeFill.material.color.copy(only.color)
    }
  }

  private drawFlight(): void {
    this.flight.begin()
    if (this.showFlight) {
      for (let leg = 0; leg < LEGS; leg++) {
        const from = this.stops[leg]!
        const to = this.stops[leg + 1]!
        const dx = ((to % WIDTH) - (from % WIDTH)) / 2
        const dz = (Math.floor(to / WIDTH) - Math.floor(from / WIDTH)) / 2
        const x = worldX((from % WIDTH) / 2)
        const z = worldZ(Math.floor(from / WIDTH) / 2)
        const length = Math.hypot(dx, dz)
        for (let s = (this.clock * 1.6) % 1; s < length; s += 1) {
          this.flight.add(x + (dx / length) * s, 1.1, z + (dz / length) * s, 1, 1, 1, -Math.atan2(dz, dx), FLIGHT)
        }
      }
    }
    this.flight.end()
  }
}

