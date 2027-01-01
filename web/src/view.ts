// Between the game and its look: the camera, what is under the pointer, and all that is shown on the board without having
// happened in the simulation, such as the selection. The rest of the page writes that here, and the look reads it when it draws.
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import type { Insets, Look } from './look'
import { worldX, worldZ } from './places'
import { Slates } from './slates'
import { anchorOf, CELLS, COLUMNS, CREATURE, HEIGHT, isReady, kindOf, middle, ROWS, TOWER, WIDTH, What, whatOf, type Offer, type Reached, type Route, type Sim } from './sim'

/** Pixels left free round the board. */
const MARGIN = 14

/** What stands on a tile: a rock, a new gem or a tower, by `What`. */
export interface Piece { anchor: number; x: number; z: number; what: number; kind: number; ready: boolean }
/** How far the gem at an anchor attacks, or with `aura` how far its aura goes where that differs. */
export interface Range { anchor: number; radius: number; kind: number; aura: boolean }

/** What an aura raises. */
export type AuraSort = 'speed' | 'damage'
/** What the auras of one gem have to do with others. */
export interface AuraMarks {
  /** The gem with the buffs, and the ones they come from. */
  anchor: number
  sources: { anchor: number; sort: AuraSort }[]
  /** The gems that its own aura reaches. */
  reached: Reached[]
  sort: AuraSort
}

/** What is to be seen of the route. Legs count from 0. */
export interface RouteMarks {
  now: Route
  /** Whether the way as it is now is shown: the player can hide it, and the coverage takes its place. */
  shown: boolean
  /** The leg in focus, to be shown in full whatever `shown` says, or -1. The others step back. */
  focus: number
  /** A leg that would be cut off, or was just now refused for it, or -1. It goes before `focus`. */
  blocked: number
  /** The way that a click under the pointer would give, if that is to be shown, and which legs it changes. Those take the place of theirs in `now`. */
  next: Route | undefined
  changed: readonly boolean[]
  /** A click is being considered, or a leg looked at: the coverage steps back. */
  considering: boolean
  /** Between waves, when the route matters more. */
  building: boolean
}
/** Damage a second to ground creatures at each point of the route, and the most of it. */
export interface Coverage { route: Route; damage: ArrayLike<number>; most: number }

export class View {
  readonly camera = new PerspectiveCamera(38, 1, 0.5, 200)
  /** The point on the floor that the camera looks at. */
  readonly focus = new Vector3(0, 0, 0)
  distance = 0
  /** The distance at which the whole board is in view. */
  fitted = 0

  // ---------- What there is ----------

  /** The board as `sim.cells()` gives it, and the same as a list. */
  cells: Uint32Array = new Uint32Array(CELLS)
  pieces: Piece[] = []
  readonly slates = new Slates()
  readonly terrain: Uint8Array
  readonly stops: readonly number[]
  /** Share of the lives left. */
  lives = 1
  /** Times the game goes faster than usual; 0 is paused. */
  speed = 1
  /** Whether a wave is on. */
  waving = false
  /** Whether what is on the board now flies. */
  airborne = false

  // ---------- What is pointed at ----------

  /** The cell under the pointer, or -1. */
  hover = -1
  /** The anchor of the tile a click would act on: what stands under the pointer, or else where a gem would go. */
  target = -1
  /** Whether the pointer is on a slate, whose anchor is then the target. */
  onSlate = false
  /** Whether nothing can go to the target. */
  hoverBad = false
  /** Whether gems can be placed: the grid lights up round the pointer. */
  building = false
  /** While the tool for removing rocks is on. */
  rockTool = false
  /** While the dev mode's tools are in use: one replaces whatever stands under the pointer, the other takes it away. */
  replacing = false
  erasing = false
  /** While something is laid that goes where the pointer is, whatever stands there. */
  laying = false
  /** A slate that is only being considered: where it would lie, and whether it may. */
  ghost: { anchor: number; kind: number; bad: boolean } | undefined
  /** The anchor of a drafted gem to point out, as its card is pointed at, or -1. */
  spotlight = -1

  // ---------- What is marked ----------

  /** Anchors of the selected gems and rocks. */
  selected: readonly number[] = []
  /** The selected rock that the next gem goes on, and the kind of that gem. */
  filling: { anchor: number; kind: number } | undefined
  /** Kinds to point out on the board. */
  highlight: ReadonlySet<number> = new Set()
  /** Range circles; a single one is filled. */
  ranges: Range[] = []
  /** What the action that is shown would take: the first of `used` stays, `rest` only turns to rock. */
  plan: Offer | undefined
  aura: AuraMarks | undefined
  route: RouteMarks | undefined
  /** The stop whose leg is pinned, or -1. */
  pinned = -1
  /** Whether to show the way of fliers. */
  showFlight = false

  /** Pixels at the right that a docked panel takes. Call `resize` after a change. */
  dock = 0
  /** Optional snap hook for the maze guide while placing on empty ground. */
  snapTarget?: (cellX: number, cellY: number) => number
  private look!: Look
  /** Pixels drawn for each of the window's. */
  private ratio = 1
  /** Tiles below the focus to aim for, per tile of distance, so that the board looks centred. */
  private lean = 0
  private alpha = 0
  private heardFrom = 0
  private heardWide = 1
  private readonly spot = new Vector3()
  private readonly focused = new Map<number, boolean>()

  constructor(sim: Sim) {
    this.stops = sim.stops
    this.terrain = sim.terrain()
  }

  /** Gives it the look that draws. */
  use(look: Look): void {
    this.look = look
    this.camera.fov = look.framing.fov
  }

  /** Forgets the last run. */
  reset(): void {
    this.ghost = undefined
    this.look.picture.reset()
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
    this.look.picture.showBoard()
  }

  setRoute(route: RouteMarks): void {
    this.route = route
    this.look.picture.showRoute(route)
  }

  // ---------- What a look may ask ----------

  /** Whether a gem or rock stands on a cell, and what kind it is or was. */
  stands(anchor: number): boolean { return whatOf(this.cells[anchor]!) !== What.Empty }
  kindAt(anchor: number): number { return kindOf(this.cells[anchor]!) }

  /** The number of the stop on a cell, or -1. */
  stopAt(cell: number): number {
    if (cell < 0 || this.terrain[cell] === 0) return -1
    const [x, y] = middle(cell)
    const far = this.stops.map((stop) => Math.hypot(middle(stop)[0] - x + 0.25, middle(stop)[1] - y + 0.25))
    return far.indexOf(Math.min(...far))
  }

  /** The anchor of the new gem that is pointed out, on the board, by its card or as the only one selected, or -1. */
  get picked(): number {
    const drafted = (anchor: number): boolean => anchor >= 0 && whatOf(this.cells[anchor]!) === What.Drafted
    return [this.spotlight, this.target, this.selected.length === 1 ? this.selected[0]! : -1].find(drafted) ?? -1
  }

  /** Whether the plan marks this gem, so that it needs no other ring. */
  covers(anchor: number): boolean { return this.plan !== undefined && (this.plan.used.includes(anchor) || this.plan.rest.includes(anchor)) }

  /** Whether something is told about a gem, so that it shouldn't step back behind new ones. */
  readonly told = (anchor: number, kind: number): boolean =>
    anchor === this.target || this.selected.includes(anchor) || this.highlight.has(kind) || this.covers(anchor)

  /** Whether a click on the target would take away what is there, with one of the tools for that. */
  get dooms(): boolean {
    const over = this.onSlate ? What.Tower : this.target >= 0 ? whatOf(this.cells[this.target]!) : What.Empty
    return this.erasing ? over !== What.Empty : this.rockTool && over === What.Rock
  }

  /** Which of the four cells of a new gem are taken, as bits: left and right above, then below. What it replaces doesn't count. */
  takenAt(anchor: number): number {
    const own = !this.laying && (this.replacing || whatOf(this.cells[anchor]!) === What.Rock) && anchorOf(this.cells, anchor) === anchor
    let bits = 0
    ;[0, 1, WIDTH, WIDTH + 1].forEach((part, i) => {
      const cell = anchor + part
      if ((this.terrain[cell] !== 0 && !this.laying) || (!own && whatOf(this.cells[cell]!) !== What.Empty)) bits |= 1 << i
    })
    return bits
  }

  /** The creatures that towers were told to attack, by id, and whether a selected one was. */
  prey(sim: Sim): ReadonlyMap<number, boolean> {
    const t = sim.towers
    this.focused.clear()
    for (let j = 0; j < sim.towerCount; j++) {
      const id = t[j * TOWER + 9]!
      if (id !== 0) this.focused.set(id, this.focused.get(id) === true || this.selected.includes(t[j * TOWER]!))
    }
    return this.focused
  }

  // ---------- Camera ----------

  /** Fits the picture to the window. Another window shows the same part of the board. */
  resize(): void {
    const { left, top, right, bottom } = this.insets()
    this.look.picture.size(innerWidth, innerHeight, this.ratio)
    this.camera.aspect = innerWidth / innerHeight
    // Slides the picture so that the camera looks at the middle of what the HUD leaves free.
    this.camera.setViewOffset(innerWidth, innerHeight, (right - left) / 2, (bottom - top) / 2, innerWidth, innerHeight)
    const before = this.fitted
    this.fitted = this.fit()
    this.distance = this.distance === 0 ? this.fitted : (this.distance * this.fitted) / before
    this.aim()
  }

  /** How many pixels to draw for each of the window's. */
  setRatio(ratio: number): void {
    this.ratio = ratio
    this.look.picture.size(innerWidth, innerHeight, ratio)
  }

  /** Pixels the page covers at each side. */
  insets(): Insets {
    const own = this.look.framing.insets(innerWidth, innerHeight)
    return { ...own, right: Math.max(this.dock, own.right) }
  }

  /** The distance from which the whole board fits in what the HUD leaves free. */
  private fit(): number {
    const { left, top, right, bottom } = this.insets()
    const { rim, tilt } = this.look.framing
    const pixels = innerHeight / 2 / Math.tan(MathUtils.degToRad(this.camera.fov / 2))
    const wide = (innerWidth - left - right) / 2 - MARGIN
    const high = (innerHeight - top - bottom) / 2 - MARGIN
    const edge = ROWS / 2 + rim
    // Nearer rows look bigger. The aim moves towards them, which changes the distance a little: settle both.
    let distance = 50
    for (let i = 0; i < 8; i++) {
      this.lean = (edge * edge * Math.cos(tilt)) / (distance * distance)
      const near = edge - this.lean * distance
      distance = near * Math.cos(tilt) + Math.max(((COLUMNS / 2 + rim) * pixels) / wide, (near * Math.sin(tilt) * pixels) / high)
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

  lookAt(x: number, z: number): void {
    this.focus.x = Math.max(-COLUMNS / 2, Math.min(COLUMNS / 2, x))
    this.focus.z = Math.max(-ROWS / 2, Math.min(ROWS / 2, z))
  }

  /** Puts the camera in its place, `shake` tiles off it at most. It is there before each `draw`; a look calls this again if it shakes. */
  aim(shake = 0): void {
    const { tilt } = this.look.framing
    const jitter = (): number => (Math.random() - 0.5) * shake
    const z = this.focus.z + this.distance * this.lean
    this.camera.position.set(this.focus.x + jitter(), Math.sin(tilt) * this.distance + jitter(), z + Math.cos(tilt) * this.distance)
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
    else if (this.snapTarget) {
      const guided = this.snapTarget(x, y)
      if (guided >= 0) this.target = guided
    }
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
    return this.projectTile(between(c[at + 2]!, c[at + 4]!), between(c[at + 3]!, c[at + 5]!), this.look.picture.creatureHeight(c[at + 1]!))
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

  // ---------- Where sounds come from ----------

  /** Takes the camera's place for `ear`, once for each call of events. Answers how near the battle is, 0 to 1. */
  hearFrom(): number {
    this.heardFrom = this.projectTile(0, ROWS / 2).x
    this.heardWide = this.projectTile(COLUMNS, ROWS / 2).x - this.heardFrom
    return Math.max(0, Math.min(1, Math.log2(this.heardWide / innerWidth) / 1.5))
  }
  /** Where a column of the board is heard, -1 to 1. Never quite at one ear. */
  readonly ear = (column: number): number => Math.max(-1, Math.min(1, ((this.heardFrom + (column / COLUMNS) * this.heardWide) / innerWidth) * 2 - 1)) * 0.6

  // ---------- Drawing ----------

  /** Draws one frame. `alpha` is how far between the last two ticks it is, `dt` the seconds since the last. */
  render(sim: Sim, alpha: number, dt: number): void {
    this.alpha = alpha
    this.aim()
    this.look.picture.draw(sim, alpha, dt)
  }

  /** Calls `frame` for each frame of the screen, or with null stops. */
  loop(frame: ((now: number) => void) | null): void { this.look.picture.loop(frame) }
}
