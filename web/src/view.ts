// Draws what the simulation reports: the camera, and one frame after another.
import * as THREE from 'three/webgpu'
import { Board, TILE, TILT, worldX, worldZ } from './board'
import { KIND_LOOKS } from './content'
import { Closing } from './closing'
import { Coins } from './coins'
import { Creatures } from './creatures'
import { Effects, Look } from './effects'
import { MOON, Spill } from './light'
import { Links } from './links'
import { paintIcons } from './icons'
import { Marks, Sign } from './marks'
import { aside, clock, creatureMaterial, gemMaterial, stoneMaterial } from './materials'
import type { Models } from './models'
import { Numbers } from './numbers'
import { Plates } from './plates'
import { Post } from './post'
import { Ribbon } from './ribbon'
import { Shots } from './shots'
import { Slates } from './slates'
import { anchorOf, CELLS, COLUMNS, CREATURE, HEIGHT, kindOf, LEGS, middle, ROWS, TOWER, WIDTH, What, whatOf, type Sim } from './sim'
import { kindColors, Towers } from './towers'

const color = (hex: string): THREE.Color => new THREE.Color(hex)
const WHITE = color('#ffffff')
const DOOMED = color('#ff6a3a')
const READY = color('#7dffb0')
const FOCUS = color('#ff5a4a')
const FOCUS_OTHER = color('#a85a55')
const FLIGHT = color('#8fefff')
const CURSOR = color('#cfe0ff')
const REFUSED = color('#ff4a40')
const MOTE = color('#8fb4ff')

/** The part of the window the HUD leaves free, in pixels: beside the hand and under the header. */
const HUD_LEFT = 226
/** At the right, so that the panel there covers no more than the edge of the board. More in small windows: style.css. */
const HUD_RIGHT = 128
const NARROW = 1400
const HUD_LEFT_NARROW = 196
const HUD_TOP = 66
/** Under the board, for the report on the last wave. */
const HUD_BOTTOM = 30
const MARGIN = 14

export interface Range { anchor: number; radius: number; color: THREE.Color }

export class View {
  readonly renderer: THREE.WebGPURenderer
  readonly route = new Ribbon({ half: 0.11, line: 0.3, apart: 3, speed: 0, border: 0.35 }, 2)
  /** Legs in the course that a placement would give them. */
  readonly trial = new Ribbon({ half: 0.12, line: 0.38, apart: 2, speed: 1, border: 0.5 }, 2)
  /** The route tinted by the damage it gets. */
  readonly coverage = new Ribbon({ half: 0.2, line: 0.5, apart: 1.5, speed: 1, border: 0, band: true }, 2)
  /** The leg in focus. */
  readonly lit = new Ribbon({ half: 0.19, line: 0.34, apart: 1.1, speed: 1.6, border: 0.7 }, 3)
  /** The stop whose leg is pinned, or -1. */
  pinned = -1
  readonly effects: Effects
  /** What ties gems to each other: the ones an action takes, and auras. */
  readonly links = new Links()
  /** The cell under the pointer, or -1. */
  hover = -1
  /** The anchor of the tile a click would act on: what stands under the pointer, or else where a gem would go. */
  target = -1
  /** Anchors of the selected gems and rocks. */
  selected: readonly number[] = []
  /** The selected rock that the next gem goes on, and the colour of that gem. */
  filling: { anchor: number; color: THREE.Color } | undefined
  /** Kinds to point out on the board. */
  highlight: ReadonlySet<number> = new Set()
  /** Range circles; a single one is filled. */
  ranges: Range[] = []
  /** The anchor of a drafted gem to point out, as its card is pointed at, or -1. */
  spotlight = -1
  /** The anchor of the new gem that has the stronger circles, or -1. */
  picked = -1
  hoverBad = false
  /** While the tool for removing rocks is on. */
  rockTool = false
  /** While the dev mode's tools are in use: one replaces whatever stands under the pointer, the other takes it away. */
  replacing = false
  erasing = false
  /** Whether the pointer is on a slate, whose anchor is then the target. */
  onSlate = false
  /** While something is laid that goes where the pointer is, whatever stands there. */
  laying = false
  /** Pixels at the right that a docked panel takes. Call `resize` after a change. */
  dock = 0
  showFlight = false
  /** Whether what is on the board now flies: shots go higher then. */
  airborne = false
  /** Whether gems can be placed: the grid lights up round the pointer. */
  building = false
  /** Whether a wave is on. */
  waving = false
  private doomed = -1
  /** Share of a full jolt that is shown; the setting for shaking. */
  shaking = 1
  readonly towers: Towers
  readonly slates: Slates
  readonly creatures: Creatures
  readonly board: Board
  readonly post: Post

  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(38, 1, 0.5, 200)
  readonly numbers = new Numbers(this.camera, HUD_TOP)
  readonly coins = new Coins()
  private readonly focus = new THREE.Vector3(0, 0, 0)
  private distance = 0
  /** The distance at which the whole board is in view. */
  private fitted = 0
  /** Tiles below the focus to aim for, per tile of distance, so that the board looks centred. */
  private lean = 0
  private shake = 0
  private alpha = 0
  /** Seconds that the picture still stands still, and how far it has caught up since. */
  private held = 0
  private caught = 1
  private lastTick = -1
  private cells: Uint32Array = new Uint32Array(CELLS)
  private readonly spill = new Spill()
  private readonly plates = new Plates(this.spill)
  private readonly terrain: Uint8Array
  private readonly marks = new Marks()
  private readonly closing = new Closing()
  private readonly shots = new Shots()
  private readonly moon: THREE.DirectionalLight
  private readonly models: Models
  private readonly focused: number[] = []
  private readonly stops: readonly number[]
  private readonly burns: readonly number[]
  private readonly spot = new THREE.Vector3()

  constructor(canvas: HTMLCanvasElement, sim: Sim, models: Models) {
    // The scene is drawn into a texture with its own smoothing (post.ts), so the canvas needs none.
    // `?webgl` tries the fallback.
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: false, powerPreference: 'high-performance', forceWebGL: new URLSearchParams(location.search).has('webgl') })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.scene.background = new THREE.Color('#04060c')
    this.scene.fog = new THREE.Fog('#04060c', 50, 100)
    this.models = models
    this.stops = sim.stops
    this.terrain = sim.terrain()
    this.burns = sim.kinds.map((kind) => (kind.burn > 0 ? kind.burnReach || kind.range : 0))

    // Only the ground takes shadows. The rest is lit by hand in materials.ts, from the same side.
    this.moon = new THREE.DirectionalLight('#cfe0ff', 2.3)
    this.moon.position.copy(MOON)
    this.moon.castShadow = true
    this.moon.shadow.mapSize.set(1536, 1536)
    Object.assign(this.moon.shadow.camera, { left: -24, right: 24, top: 22, bottom: -22, near: 1, far: 60 })
    this.moon.shadow.normalBias = 0.03
    this.moon.shadow.radius = 2
    this.scene.add(this.moon, new THREE.HemisphereLight('#7f9ce0', '#20283c', 1.1))

    const stone = stoneMaterial(this.spill)
    this.board = new Board(models, stone, this.spill, this.terrain, sim.stops)
    this.towers = new Towers(models, gemMaterial(this.spill, false), gemMaterial(this.spill, true), stone, this.spill)
    this.slates = new Slates(models, this.spill)
    this.creatures = new Creatures(models, creatureMaterial(this.spill), this.spill)
    this.effects = new Effects(models('chunk'))
    // What hides other things comes first, so that nothing is shaded that won't be seen. The board itself is last.
    for (const mesh of this.towers.meshes) mesh.renderOrder = -3
    // After the circles, which come after everything else that is solid.
    for (const mesh of this.towers.gemMeshes) mesh.renderOrder = -1
    this.closing.mesh.renderOrder = -2
    for (const mesh of this.creatures.meshes) mesh.renderOrder ||= -2
    // Before the floor, like the plates.
    for (const mesh of this.slates.meshes) mesh.renderOrder = -1
    this.trial.strength.value = this.lit.strength.value = 0
    this.scene.add(
      this.board.group, ...this.towers.meshes, ...this.slates.meshes, ...this.creatures.meshes, ...this.effects.meshes, ...this.marks.meshes, this.closing.mesh, this.links.mesh, this.numbers.mesh, this.coins.mesh,
      this.route.mesh, this.trial.mesh, this.coverage.mesh, this.lit.mesh, this.plates.mesh,
    )
    this.post = new Post(this.renderer, this.scene, this.camera)
  }

  /** Draws one of everything out of sight, so that no shader has to be compiled while playing. */
  async warm(sim: Sim): Promise<void> {
    const ribbons = [this.route, this.trial, this.coverage, this.lit].map(({ mesh }) => mesh)
    const hidden = [...this.towers.meshes, ...this.slates.meshes, ...this.creatures.meshes, ...this.marks.meshes, ...this.effects.meshes, this.numbers.mesh, this.coins.mesh, this.links.mesh, this.plates.mesh, this.closing.mesh, ...ribbons].filter((mesh) => !mesh.visible)
    for (const mesh of hidden) {
      mesh.visible = true
      const { geometry } = mesh as THREE.Mesh<THREE.InstancedBufferGeometry>
      // A copy of zeros has no size.
      if (geometry.isInstancedBufferGeometry) geometry.instanceCount = Math.max(1, geometry.instanceCount)
    }
    await this.renderer.compileAsync(this.scene, this.camera)
    this.spill.begin()
    this.spill.draw(this.renderer)
    await paintIcons(this.renderer, this.models, this.spill, TILT)
    this.post.render()
    for (const mesh of hidden) if (ribbons.includes(mesh as THREE.Mesh)) mesh.visible = false
    this.marks.begin()
    this.marks.end()
    // Takes back the plate that was only there to be compiled.
    this.layPlates()
    this.render(sim, 0, 0)
  }

  /** Forgets the last run. */
  reset(): void {
    this.towers.reset()
    this.slates.reset()
    this.creatures.reset()
    this.effects.clear()
    this.numbers.clear()
    this.coins.clear()
    this.held = this.shake = 0
    this.home()
  }

  setCells(cells: Uint32Array): void {
    this.cells = cells
    this.towers.setCells(cells)
    this.layPlates()
  }

  private layPlates(): void {
    this.plates.set(this.cells, (anchor, out) => {
      const cell = this.cells[anchor]!
      if (whatOf(cell) !== What.Rock) return out.lerp(kindColors[kindOf(cell)]!, 0.6)
      return this.rockTool ? out.lerp(DOOMED, anchor === this.doomed ? 0.9 : 0.25) : undefined
    })
  }

  /** Where a point of the route is, in tiles, and its height: over the waystones, but close to the ground elsewhere. */
  readonly where = (point: number): [number, number, number] => {
    const at = point >= CELLS ? this.stops[point - CELLS]! : point
    const [x, y] = middle(at)
    const high = this.terrain[at] === 0 ? 0.03 : TILE + 0.03
    return point >= CELLS ? [x, y, high] : [x - 0.25, y - 0.25, high]
  }

  /** The number of the stop on a cell, or -1. */
  stopAt(cell: number): number {
    if (cell < 0 || this.terrain[cell] === 0) return -1
    const [x, y] = middle(cell)
    const far = this.stops.map((stop) => Math.hypot(middle(stop)[0] - x + 0.25, middle(stop)[1] - y + 0.25))
    return far.indexOf(Math.min(...far))
  }

  /** Share of the lives left. */
  setLives(share: number): void { this.board.lives = Math.min(1, share) }
  jolt(amount: number): void { this.shake = Math.min(this.shake + amount * this.shaking, 0.6) }
  /** Lets the picture stand still for a moment. The simulation goes on, and the picture then catches up with it. */
  hold(seconds: number): void { this.held = Math.max(this.held, seconds) }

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
  private hud(): [number, number, number] { return [Math.min(innerWidth > NARROW ? HUD_LEFT : HUD_LEFT_NARROW, innerWidth * 0.2), HUD_TOP, Math.max(this.dock, Math.min(HUD_RIGHT, innerWidth * 0.1))] }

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
    this.onSlate = false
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
    this.target = snap(y, HEIGHT) * WIDTH + snap(x, WIDTH)
    if (this.laying) return
    const slate = this.slates.find(x / 2 - 0.5, y / 2 - 0.5)
    if (whatOf(this.cells[this.hover]!) !== What.Empty) this.target = anchorOf(this.cells, this.hover)
    else if (slate >= 0) [this.target, this.onSlate] = [slate, true]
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
    return this.projectTile(between(c[at + 2]!, c[at + 4]!), between(c[at + 3]!, c[at + 5]!), this.creatures.middle(c[at + 1]!))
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
    // While the picture stands still nothing moves; after that creatures hurry to where they are.
    let step = dt
    if (this.held > 0) {
      this.held -= dt
      step = this.caught = 0
    } else this.caught = Math.min(1, this.caught + dt * 7)
    clock.value += step
    this.alpha = alpha
    this.shake *= Math.exp(-dt * 9)
    this.aim()

    this.spill.begin()
    this.marks.begin()
    const doomed = this.rockTool ? this.target : -1
    if (this.towers.setTool(this.rockTool, doomed)) {
      this.doomed = doomed
      this.layPlates()
    }
    // In a wave the creatures come first.
    this.plates.strength.value += ((this.waving ? 0.25 : 1) - this.plates.strength.value) * Math.min(1, dt * 5)
    this.markDrafted(dt)
    this.towers.draw(sim, step, this.effects, this.told)
    this.slates.draw(step, this.waving)
    this.drawSigns()
    this.creatures.draw(sim, alpha, step, this.caught ** 2, this.effects)
    this.drawFocus(sim)
    if (sim.ticks !== this.lastTick) {
      this.lastTick = sim.ticks
      this.shots.follow(sim)
    }
    this.effects.beginShots()
    this.shots.draw(sim, alpha, this.airborne ? 1.5 : 0.45, this.effects, this.spill)
    this.drawFlight()
    this.effects.endShots()
    this.drawPointers()
    this.links.draw(this.marks)
    this.drawAir(step)
    this.marks.end()
    // Close by they needn't grow as much as the board.
    this.numbers.scale = this.coins.scale = Math.sqrt(this.distance / this.fitted)
    this.numbers.draw()
    this.coins.draw()
    this.board.draw(this.camera, step)
    this.effects.flush()

    const { hush, flash } = this.post
    hush.value += (this.towers.hush() - hush.value) * Math.min(1, dt * 22)
    flash.value *= Math.exp(-dt * 9)
    this.spill.draw(this.renderer)
    this.post.render()
  }

  /** What is marked on gems: burning ground, those that can become something, and those of a recipe. */
  private drawSigns(): void {
    const now = clock.value
    const calm = 1 - 0.55 * aside.value
    for (const { anchor, x, z, what, kind, ready } of this.towers.pieces) {
      if (what === What.Rock) continue
      const burn = this.burns[kind]!
      if (burn > 0 && what === What.Tower) {
        this.marks.fire(x, z, burn, kindColors[kind]!, (1 + KIND_LOOKS[kind]!.step * 0.35 + Math.sin(now * 5 + anchor) * 0.12) * calm)
        const c = kindColors[kind]!
        this.spill.add(x, z, burn, c.r * 0.35 * calm, c.g * 0.35 * calm, c.b * 0.35 * calm)
      }
      this.signs(anchor, x, z, kind, ready, 1.6, what === What.Drafted ? 1 : calm)
    }
    for (const { anchor, x, z, kind, ready } of this.slates.all.values()) {
      const burn = this.burns[kind]!
      if (burn > 0) this.marks.fire(x, z, burn, kindColors[kind]!, (1 + Math.sin(now * 5 + anchor) * 0.12) * calm)
      this.signs(anchor, x, z, kind, ready, 0.9, calm)
    }
  }
  private signs(anchor: number, x: number, z: number, kind: number, ready: boolean, high: number, calm: number): void {
    const now = clock.value
    if (ready && !this.links.covers(anchor)) {
      this.marks.circle(x, z, 0.72 + Math.sin(now * 5) * 0.04, READY, 0.95 * calm, 0.11, 6, 0.6)
      this.marks.sign(x, high + Math.sin(now * 4) * 0.08, z, 0.34, Sign.Ready, READY, calm)
    }
    if (this.highlight.has(kind)) {
      this.marks.circle(x, z, 0.9 + Math.sin(now * 7) * 0.1, WHITE, 1, 0.14)
      this.marks.circle(x, z, 1.25 + Math.sin(now * 7) * 0.14, WHITE, 0.4, 0.07)
    }
  }

  /** How far everything but the new gems has stepped back, 0 to 1. */
  get aside(): number { return aside.value }

  /** Circles close in on the new gems while there are any to choose from, and everything else steps back. */
  private markDrafted(dt: number): void {
    const drafted = this.towers.pieces.filter(({ what }) => what === What.Drafted)
    aside.value += ((drafted.length > 0 ? 1 : 0) - aside.value) * Math.min(1, dt * 4)
    const gems = drafted.map(({ anchor, x, z, kind }) => ({ anchor, x, z, step: KIND_LOOKS[kind]!.step, color: kindColors[kind]! }))
    const at = (anchor: number | undefined): (typeof gems)[number] | undefined => gems.find((gem) => gem.anchor === anchor)
    const one = at(this.spotlight) ?? at(this.target) ?? (this.selected.length === 1 ? at(this.selected[0]) : undefined)
    this.picked = one?.anchor ?? -1
    this.closing.draw(gems, one, this.selected.length > 0 || this.links.plan !== undefined)
  }

  /** Whether a gem keeps its full colour beside new ones, because something is told about it. */
  private readonly told = (anchor: number, kind: number): boolean =>
    anchor === this.target || this.selected.includes(anchor) || this.highlight.has(kind) || this.links.covers(anchor)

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
    for (let i = 0; i < sim.creatureCount && this.focused.length > 0; i++) {
      const id = c[i * CREATURE]!
      const look = c[i * CREATURE + 1]!
      const bright = this.focused.includes(id)
      if (!bright && !this.focused.includes(-id)) continue
      const at = this.creatures.where(id)
      if (at) this.marks.sign(at.x, this.creatures.middle(look), at.z, (this.creatures.foot(look) + 0.55) * (1 + Math.sin(clock.value * 9) * 0.07), bright ? Sign.Prey : Sign.OtherPrey, bright ? FOCUS : FOCUS_OTHER)
    }
  }

  /** The cursor, the selection and the range circles. */
  private drawPointers(): void {
    const over = this.onSlate ? What.Tower : this.target >= 0 ? whatOf(this.cells[this.target]!) : What.Empty
    const removing = this.erasing || this.rockTool
    const doomed = this.erasing ? over !== What.Empty : this.rockTool && over === What.Rock
    const lit = this.board.focus.value
    let power = 0
    const stop = this.stopAt(this.hover)
    for (const one of [stop, this.pinned]) {
      if (one < 0) continue
      const [x, y] = middle(this.stops[one]!)
      this.marks.circle(worldX(x), worldZ(y), 0.62, WHITE, 1, one === this.pinned ? 0.14 : 0.07)
    }
    if (this.target >= 0 && stop < 0) {
      const [x, y] = middle(this.target)
      this.marks.point(worldX(x), worldZ(y), this.hoverBad ? REFUSED : doomed ? DOOMED : CURSOR, removing && !doomed ? 0.35 : 1, this.building ? this.takenAt(this.target) : undefined)
      if (this.building) {
        lit.x = worldX(x)
        lit.y = worldZ(y)
        power = 1
      }
    }
    lit.z += (power - lit.z) * 0.15
    const pulse = 0.72 + Math.sin(clock.value * 6) * 0.03
    for (const anchor of this.selected) {
      if (this.links.covers(anchor)) continue
      const [x, y] = middle(anchor)
      if (whatOf(this.cells[anchor]!) !== What.Rock) this.marks.circle(worldX(x), worldZ(y), pulse, WHITE, 1, 0.1)
      else if (this.filling?.anchor === anchor) {
        this.marks.circle(worldX(x), worldZ(y), pulse, WHITE, 1, 0.12)
        this.marks.circle(worldX(x), worldZ(y), pulse + 0.18, this.filling.color, 1, 0.16)
      } else this.marks.circle(worldX(x), worldZ(y), 0.72, CURSOR, 1, 0.1, 8)
    }
    // Many circles get fainter, so that they don't hide the board.
    const many = this.selected.length > 1 ? this.ranges.length : 1
    const opacity = many === 1 ? 0.95 : Math.max(0.16, 0.6 - many * 0.025)
    for (const { anchor, radius, color } of this.ranges) {
      const [x, y] = middle(anchor)
      this.marks.circle(worldX(x), worldZ(y), radius, color, opacity, 0.085)
    }
    const only = many === 1 ? this.ranges[0] : undefined
    if (only) {
      const [x, y] = middle(only.anchor)
      this.marks.area(worldX(x), worldZ(y), only.radius, only.color)
    }
  }

  /** Which of the four cells of a new gem are taken, as bits. What it replaces doesn't count. */
  private takenAt(anchor: number): number {
    const own = !this.laying && (this.replacing || whatOf(this.cells[anchor]!) === What.Rock) && anchorOf(this.cells, anchor) === anchor
    let bits = 0
    ;[0, 1, WIDTH, WIDTH + 1].forEach((part, i) => {
      const cell = anchor + part
      if ((this.terrain[cell] !== 0 && !this.laying) || (!own && whatOf(this.cells[cell]!) !== What.Empty)) bits |= 1 << i
    })
    return bits
  }

  /** The way of fliers, as lights that run along it. */
  private drawFlight(): void {
    if (!this.showFlight) return
    const run = (clock.value * 1.6) % 1
    for (let leg = 0; leg < LEGS; leg++) {
      const [x, y] = middle(this.stops[leg]!)
      const [toX, toY] = middle(this.stops[leg + 1]!)
      const length = Math.hypot(toX - x, toY - y)
      const [dx, dy] = [(toX - x) / length, (toY - y) / length]
      for (let s = run; s < length; s += 1) this.effects.shot(worldX(x + dx * s), 0.55, worldZ(y + dy * s), 0, -dx * 0.6, 0, -dy * 0.6, 0.26, FLIGHT)
    }
  }

  /** Dust that hangs in the light. */
  private drawAir(dt: number): void {
    if (Math.random() > dt * 9 * this.effects.detail) return
    const at = (size: number): number => (Math.random() - 0.5) * size
    this.effects.particle(at(COLUMNS + 6), 0.4 + Math.random() * 3, at(ROWS + 6), at(0.5), 0.08 + Math.random() * 0.15, at(0.5), MOTE, 0.5, 0.07 + Math.random() * 0.06, 6, Look.Glow, 0, 0, 0.01)
  }
}
