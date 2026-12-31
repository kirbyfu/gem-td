// Draws what the simulation reports, and what `View` marks, one frame after another: cut stones in gold on a jeweller's board.
import * as THREE from 'three'
import { KIND_LOOKS } from '../../content'
import type { Picture, Settings, Stage } from '../../look'
import { worldX, worldZ } from '../../places'
import { CELLS, CREATURE, kindOf, LEGS, middle, What, whatOf, type Sim } from '../../sim'
import type { AuraSort, Coverage, RouteMarks, View } from '../../view'
import { Board } from './board'
import { Combat } from './combat'
import { Creatures } from './creatures'
import { Effects, Mark, Spark, still } from './fx'
import { iconOf, paintIcons } from './icons'
import { imagesLoaded, loadModels, loadTextures } from './kit'
import { Light, shared } from './light'
import { Numbers } from './numbers'
import { Ribbon } from './ribbon'
import { Sign, Signs } from './signs'
import { Plates } from './slates'
import { effort, loadCuts } from './stones'
import { looks, makeLooks, Towers } from './towers'

const color = (hex: string): THREE.Color => new THREE.Color(hex)
export const KINDS = KIND_LOOKS.map((look) => color(look.color))
const [IVORY, GOLD, BRASS, READY, DOOMED, BAD, STONE, PREY, OTHER, FLIGHT] = ['#fff3da', '#ffc34f', '#d9ac62', '#74f0a4', '#ff7a35', '#ff3a2c', '#b4b0a8', '#ff4632', '#b06a5c', '#cfe9ff'].map(color) as [THREE.Color, THREE.Color, THREE.Color, THREE.Color, THREE.Color, THREE.Color, THREE.Color, THREE.Color, THREE.Color, THREE.Color]
const AURAS: Record<AuraSort, THREE.Color> = { speed: color('#ff9fd8'), damage: color('#b9a0ff') }
/** From no damage to the most. The first is only for places that nothing reaches. */
const DAMAGE = ['#c4283a', '#8f3a14', '#cf7a1e', '#e2c23a', '#8fe08a', '#d6fff2'].map(color)
/** Below so many pixels a tile the simple models do. */
const CLOSE = 62
/** How far a line stays off the middle of its gems, so that it joins their rings. */
const OFF = 0.8

export class JewellerPicture implements Picture {
  readonly light: Light
  readonly effects = new Effects()
  readonly towers: Towers
  readonly plates: Plates
  readonly creatures: Creatures
  readonly board: Board
  readonly combat: Combat
  readonly numbers: Numbers
  readonly signs = new Signs()
  readonly route = new Ribbon({ half: 0.125, apart: 2.5, speed: 0 }, 2)
  /** Legs in the course that a placement would give them. */
  readonly trial = new Ribbon({ half: 0.155, apart: 1.6, speed: 1 }, 3)
  /** The leg in focus. */
  readonly lit = new Ribbon({ half: 0.2, apart: 1.2, speed: 1.5 }, 4)
  /** The route by the damage it gets. */
  readonly coverage = new Ribbon({ half: 0.2, apart: 1.5, speed: 1, band: true }, 2)

  private readonly scene = new THREE.Scene()
  private readonly view: View
  private readonly sim: Sim
  private ratio = 1
  private shaking = 1
  private shake = 0
  /** Seconds that the picture still stands still, and how far it has caught up since. */
  private held = 0
  private caught = 1
  private lastTick = -1
  private drafted: ReadonlySet<number> = new Set()
  /** What has to wait, such as for a flash, by the picture's clock. */
  private waiting: { at: number; act: () => void }[] = []

  static async open(stage: Stage): Promise<JewellerPicture> {
    const light = new Light(stage.canvas)
    const fonts = ['700 40px "Jeweller Serif"', '600 40px "Jeweller Sans"'].map((font) => document.fonts.load(font, '0123456789VI'))
    await Promise.all([light.load(), loadModels(), loadCuts(), ...fonts])
    return new JewellerPicture(stage, light)
  }

  readonly stage: Stage

  private constructor(stage: Stage, light: Light) {
    const { sim, view } = stage
    this.stage = stage
    this.view = view
    this.sim = sim
    this.light = light
    loadTextures()
    makeLooks()
    const { scene } = this
    scene.background = color('#050302')
    scene.environment = light.room
    scene.environmentIntensity = 0.8
    this.board = new Board(view.stops, view.terrain)
    this.towers = new Towers(light.gemRoom)
    this.plates = new Plates(view)
    this.creatures = new Creatures(this.effects, this.signs, this.towers.stones)
    this.combat = new Combat(this.effects, this.towers, this.creatures)
    this.numbers = new Numbers(view.camera)
    scene.add(light.sun, light.sun.target, this.board.group, this.plates.mesh, this.towers.group, this.creatures.group, this.effects.group, ...this.signs.meshes, ...this.ribbons.map(({ mesh }) => mesh), this.numbers.mesh)
  }
  private get ribbons(): Ribbon[] { return [this.route, this.trial, this.lit, this.coverage] }
  // For the scripts that check and time it. `aside`: how far all but the new gems has stepped back, 0 to 1.
  get aside(): number { return shared.uAside.value }
  get renderer(): THREE.WebGLRenderer { return this.light.renderer }

  size(width: number, height: number, ratio: number): void {
    this.ratio = ratio
    this.light.resize(width, height, ratio)
  }
  set({ detail, shake, numbers, coins }: Settings): void {
    this.effects.detail = detail
    this.shaking = shake ? 1 : 0
    this.numbers.on = numbers
    this.numbers.coins = coins
  }

  /** Draws one of everything, so that no shader or model has to be made ready while playing. */
  async warm(): Promise<void> {
    const { scene, renderer, view } = this
    await Promise.all([imagesLoaded(), ...this.board.lying])
    this.towers.warm()
    this.creatures.warm()
    this.plates.one(KIND_LOOKS.length - 1, 0, 0)
    for (const look of Object.values(Spark)) this.effects.sparkNow(0, 1, 0, IVORY, 0.1, look)
    for (const look of Object.values(Mark)) this.effects.markNow(0, 0, look, 0.1, IVORY, 1, 0)
    this.effects.rayNow([0, 1, 0], [1, 1, 0], 0, 0.1, IVORY)
    this.signs.ring(0, 0, 1, IVORY)
    this.signs.up(Sign.Ready, 0, 1, 0, 0.3, IVORY)
    this.numbers.mesh.visible = true
    const hidden = this.ribbons.filter(({ mesh }) => !mesh.visible)
    for (const { mesh } of hidden) mesh.visible = true
    this.effects.flush(0)
    this.signs.flush()
    this.board.draw(0, 1, false, -2, false, undefined)
    // Where shaders can't be compiled beside the page, asking for it only gives a warning.
    if (renderer.extensions.has('KHR_parallel_shader_compile')) await renderer.compileAsync(scene, view.camera)
    else renderer.compile(scene, view.camera)
    this.light.render(scene, view.camera)
    for (const { mesh } of hidden) mesh.visible = false
    await paintIcons(this.light, this.towers, this.plates)
    this.creatures.reset()
    this.effects.clear()
  }
  icon(kind: number): string { return iconOf(kind) }

  reset(): void {
    this.towers.reset()
    this.plates.reset()
    this.creatures.reset()
    this.board.reset()
    this.effects.clear()
    this.numbers.clear()
    this.waiting = []
    this.held = this.shake = 0
  }
  showBoard(): void {
    const { cells, pieces } = this.view
    this.towers.read(pieces)
    this.board.read(cells, pieces)
    this.drafted = new Set(pieces.filter(({ what }) => what === What.Drafted).map(({ anchor }) => anchor))
  }
  loop(frame: ((now: number) => void) | null): void { this.renderer.setAnimationLoop(frame) }
  creatureHeight(look: number): number { return this.creatures.middle(look) }

  // ---------- The route ----------

  private readonly where = (point: number): readonly [number, number] => {
    if (point >= CELLS) return middle(this.view.stops[point - CELLS]!)
    const [x, y] = middle(point)
    return [x - 0.25, y - 0.25]
  }
  showRoute({ now, shown, focus, blocked, next, changed, considering, building }: RouteMarks): void {
    this.route.set(now, this.where, (leg) => !changed[leg] && leg !== focus)
    this.route.grey.value = focus >= 0 ? 1 : 0
    this.route.strength.value = !shown ? 0 : focus >= 0 ? 0.4 : next ? 0.45 : building ? 0.85 : 0.5
    if (next) this.trial.set(next, this.where, (leg) => changed[leg]!)
    this.trial.strength.value = next ? 1 : 0
    this.lit.alarm.value = blocked >= 0 ? 1 : 0
    const one = blocked >= 0 ? blocked : focus
    if (one >= 0) this.lit.set(now, this.where, (leg) => leg === one)
    this.lit.strength.value = one >= 0 ? 1 : 0
    for (const ribbon of [this.route, this.trial, this.lit]) ribbon.mesh.visible = ribbon.mesh.visible && ribbon.strength.value > 0
    this.coverage.strength.value = considering ? 0.4 : 1
  }
  showCoverage(coverage: Coverage | undefined): void {
    this.coverage.mesh.visible = coverage !== undefined
    if (!coverage) return
    const { route, damage, most } = coverage
    const mixed = new THREE.Color()
    this.coverage.set(route, this.where, undefined, (point) => {
      const value = damage[point]!
      if (value <= 0 || most === 0) return DAMAGE[0]!
      const at = 1 + (value / most) * (DAMAGE.length - 2)
      const step = Math.min(Math.floor(at), DAMAGE.length - 2)
      return mixed.copy(DAMAGE[step]!).lerp(DAMAGE[step + 1]!, at - step)
    })
  }

  // ---------- What moments may do to the whole picture ----------

  jolt(force: number): void { if (!still) this.shake = Math.min(this.shake + force * this.shaking, 0.6) }
  /** Lets it stand still for a moment. The simulation goes on, and the picture then catches up with it. */
  hold(seconds: number): void { if (!still) this.held = Math.max(this.held, seconds) }
  /** Lights up everything. */
  flash(power: number): void { this.light.flash.value = Math.max(this.light.flash.value, still ? power * 0.3 : power) }
  later(seconds: number, act: () => void): void { this.waiting.push({ at: shared.uTime.value + seconds, act }) }

  // ---------- Drawing ----------

  draw(sim: Sim, alpha: number, dt: number): void {
    this.light.keepUp(performance.now())
    let step = dt
    if (this.held > 0) {
      this.held -= dt
      step = this.caught = 0
    } else this.caught = Math.min(1, this.caught + dt * 7)
    shared.uTime.value += step
    const now = shared.uTime.value
    if (this.waiting.some(({ at }) => at <= now)) {
      const due = this.waiting.filter(({ at }) => at <= now)
      this.waiting = this.waiting.filter(({ at }) => at > now)
      for (const { act } of due) act()
    }
    const { view, light, effects, towers } = this
    this.shake *= Math.exp(-dt * 9)
    view.aim(this.shake)
    const { camera } = view
    const high = 2 * Math.tan((camera.fov * Math.PI) / 360) * view.distance
    const tile = (innerHeight * this.ratio) / high
    const far = tile < CLOSE
    towers.far = this.creatures.far = this.board.far = far
    effort.uBounces.value = far ? 3 : 5
    effort.uSamples.value = far ? 2 : tile > 120 ? 2 : 4
    towers.deep = 0.5 + 0.35 * Math.min(1, Math.max(0, (70 - tile) / 40))
    this.creatures.thick.value = Math.min(2, Math.max(1, 46 / tile))
    light.aim(view.focus.x, view.focus.z, high * camera.aspect)
    towers.frustum = this.frustum.setFromProjectionMatrix(this.seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))

    const { uAside } = shared
    uAside.value += ((this.drafted.size > 0 ? 1 : 0) - uAside.value) * (1 - Math.exp(-dt * 4))
    if (this.drafted.size === 0 && uAside.value < 0.004) uAside.value = 0
    towers.draw(sim, step, view.speed, effects, view.told, this.drafted)
    this.creatures.draw(sim, alpha, step, this.caught ** 2)
    towers.end()
    this.plates.draw()
    if (sim.ticks !== this.lastTick) {
      this.lastTick = sim.ticks
      this.combat.follow(sim)
    }
    this.combat.draw(sim, alpha, step, tile > 40)
    const target = view.target >= 0 ? middle(view.target) : undefined
    this.board.draw(step, view.lives, view.waving, view.rockTool ? view.target : -2, view.building, target && [worldX(target[0]), worldZ(target[1])])
    this.drawSigns()
    this.drawDrafted()
    this.drawFocus(sim)
    this.drawPointers()
    this.drawPlan()
    this.drawAura()
    if (view.showFlight) this.drawFlight()
    this.numbers.scale = Math.sqrt(view.fitted / view.distance) * Math.max(0.85, Math.min(1.3, innerHeight / 900))
    this.numbers.pace = view.speed > 2 ? 0.7 : 1
    this.numbers.draw()
    effects.flush(step)
    this.signs.flush()
    light.hush.value += (towers.hush() - light.hush.value) * (1 - Math.exp(-dt * 22))
    light.flash.value *= Math.exp(-dt * 9)
    light.render(this.scene, camera)
  }
  private readonly frustum = new THREE.Frustum()
  private readonly seen = new THREE.Matrix4()

  private ringAt(anchor: number, radius: number, tint: THREE.Color, power = 1, half = 0.035, more: { dashes?: number; spin?: number; over?: boolean } = { over: true }): void {
    const [x, y] = middle(anchor)
    this.signs.ring(worldX(x), worldZ(y), radius, tint, power, half, more)
  }

  /** What is marked on gems: ground that burns or is blessed, those that can become something, and those of a recipe. */
  private drawSigns(): void {
    const now = shared.uTime.value
    const { view, sim, signs } = this
    const calm = 1 - 0.6 * shared.uAside.value
    const hazes: { x: number; z: number; reach: number; kind: number; seed: number }[] = []
    const mark = (anchor: number, x: number, z: number, kind: number, ready: boolean, high: number, seen: number): void => {
      if (ready && !view.covers(anchor)) {
        // While new gems are to be chosen from, the arrow is enough for the old ones.
        if (seen > 0.9) signs.ring(x, z, 0.62, READY, 0.9 * seen, 0.03, { dashes: 8, spin: still ? 0 : 0.5, over: true })
        signs.up(Sign.Ready, x, high + (still ? 0 : Math.sin(now * 4) * 0.06), z, 0.28 + 0.12 * seen, READY, 1.15, seen)
      }
      if (!view.highlight.has(kind)) return
      const beat = still ? 0 : Math.sin(now * 7) * 0.07
      this.ringAt(anchor, 0.78 + beat, IVORY, 1, 0.05)
      this.ringAt(anchor, 1.05 + beat * 1.5, GOLD, 0.6, 0.025)
    }
    const haze = (x: number, z: number, kind: number, seed: number): void => {
      const { burn, burnReach, range, hasteRadius, mightRadius } = sim.kinds[kind]!
      const reach = burn > 0 ? burnReach || range : hasteRadius || mightRadius
      if (reach > 0) hazes.push({ x, z, reach: Math.min(reach, burn > 0 ? 5 : 1.4), kind, seed })
    }
    for (const { anchor, x, z, what, kind, ready } of view.pieces) {
      if (what === What.Rock) continue
      if (what === What.Tower) haze(x, z, kind, anchor)
      mark(anchor, x, z, kind, ready, 1.45, what === What.Drafted ? 1 : calm)
    }
    for (const { anchor, x, z, kind, ready } of view.slates.all.values()) {
      haze(x, z, kind, anchor)
      mark(anchor, x, z, kind, ready, 0.6, calm)
    }
    // The more there are close together the fainter each is, or their light would drown the board.
    for (const { x, z, reach, kind, seed } of hazes) {
      const near = hazes.filter((other) => Math.hypot(other.x - x, other.z - z) < (reach + other.reach) * 0.5).length
      this.effects.markNow(x, z, Mark.Haze, reach, looks[kind]!.light, (0.09 * calm) / near, (seed * 0.137) % 5, 0.05)
    }
  }

  /** Fine circles that close on the new gems while there are any to choose from. */
  private drawDrafted(): void {
    if (this.drafted.size === 0) return
    const { view } = this
    const { picked } = view
    const calm = view.selected.length > 0 || view.plan !== undefined
    let i = 0
    for (const { anchor, what, kind } of view.pieces) {
      if (what !== What.Drafted) continue
      const chosen = anchor === picked
      const power = chosen ? 1 : calm || picked >= 0 ? 0.3 : 0.75
      const end = 0.56 + KIND_LOOKS[kind]!.step * 0.04
      const way = still ? 0.8 : (shared.uTime.value / 0.55 + i++ * 0.618) % 1
      const radius = still ? 0.9 : (chosen ? 1.6 : 1.4) + (end - 1.4) * way ** 1.8
      this.ringAt(anchor, radius, KINDS[kind]!, power * Math.min(1, way * 5), chosen ? 0.045 : 0.03, { dashes: 4, spin: 0 })
      this.ringAt(anchor, end, KINDS[kind]!, power * 0.8, chosen ? 0.045 : 0.025, {})
    }
  }

  /** Claws round each creature that a tower was told to attack. */
  private drawFocus(sim: Sim): void {
    const prey = this.view.prey(sim)
    if (prey.size === 0) return
    const c = sim.creatures
    for (let i = 0; i < sim.creatureCount; i++) {
      const bright = prey.get(c[i * CREATURE]!)
      const at = bright === undefined ? undefined : this.creatures.get(c[i * CREATURE]!)
      if (at) this.signs.up(Sign.Prey, at.x, at.y + 0.2, at.z, this.creatures.foot(at.look) + 0.7, bright ? PREY : OTHER, this.creatures.foot(at.look) + (bright ? 0.45 : 0.35), bright ? 1 : 0.75)
    }
  }

  /** The cursor, the selection and the ranges. */
  private drawPointers(): void {
    const { view, signs } = this
    const now = shared.uTime.value
    const doomed = view.dooms
    const stop = view.stopAt(view.hover)
    for (const one of [stop, view.pinned]) if (one >= 0) this.ringAt(view.stops[one]!, one === 0 || one === LEGS ? 1.15 : 0.55, one === view.pinned ? GOLD : IVORY, 1, one === view.pinned ? 0.06 : 0.035)
    if (view.target >= 0 && stop < 0) {
      const [x, y] = middle(view.target)
      const [wx, wz] = [worldX(x), worldZ(y)]
      const tint = view.hoverBad ? BAD : doomed ? DOOMED : IVORY
      const removing = view.erasing || view.rockTool
      if (view.building && !view.onSlate) signs.cells(wx, wz, tint, view.takenAt(view.target))
      else signs.brackets(wx, wz, 0.52, tint, removing && !doomed ? 0.4 : 1, doomed ? 0.05 : 0.035)
      if (doomed) for (const turn of [1, -1]) signs.line(wx - 0.3, wz - 0.3 * turn, wx + 0.3, wz + 0.3 * turn, DOOMED, 0.05, 0)
    }
    const beat = still ? 0 : Math.sin(now * 6) * 0.025
    for (const anchor of view.selected) {
      if (view.covers(anchor)) continue
      const [x, y] = middle(anchor)
      const rock = whatOf(view.cells[anchor]!) === What.Rock
      if (view.filling?.anchor === anchor) {
        signs.brackets(worldX(x), worldZ(y), 0.56 + beat, KINDS[view.filling.kind]!, 1, 0.055)
        this.ringAt(anchor, 0.78 + beat, KINDS[view.filling.kind]!, 1, 0.045)
      } else if (rock) signs.brackets(worldX(x), worldZ(y), 0.54 + beat, IVORY, 1, 0.045)
      else {
        this.ringAt(anchor, 0.68 + beat, IVORY, 1, 0.045)
        this.ringAt(anchor, 0.79 + beat, KINDS[kindOf(view.cells[anchor]!)]!, 0.8, 0.02)
      }
    }
    // Many circles get fainter, so that they don't hide the board.
    const many = view.selected.length > 1 ? view.ranges.length : 1
    for (const { anchor, radius, kind, aura } of view.ranges) {
      const [x, y] = middle(anchor)
      const tint = aura ? BRASS : KINDS[kind]!
      signs.ring(worldX(x), worldZ(y), radius, tint, many === 1 ? 1 : Math.max(0.18, 0.62 - many * 0.025), 0.04, aura ? { dashes: Math.round(radius * 9) } : {})
      if (many === 1 && view.ranges.length === 1) signs.area(worldX(x), worldZ(y), radius, tint)
    }
  }

  private link(from: number, to: number, tint: THREE.Color, half: number, speed: number): void {
    const [[ax, ay], [bx, by]] = [middle(from), middle(to)]
    const long = Math.hypot(bx - ax, by - ay) || 1
    // Neighbours are too close for the full distance, but still get an arrow.
    const off = Math.min(OFF, long * 0.28)
    const [dx, dy] = [((bx - ax) / long) * off, ((by - ay) / long) * off]
    this.signs.line(worldX(ax + dx), worldZ(ay + dy), worldX(bx - dx), worldZ(by - dy), tint, half, still ? 0 : speed)
  }
  /** What an action takes and where its result stands. */
  private drawPlan(): void {
    const { plan } = this.view
    if (!plan) return
    const beat = still ? 0 : Math.sin(shared.uTime.value * 5) * 0.03
    const [stays, ...others] = plan.used
    for (const anchor of plan.rest) this.ringAt(anchor, 0.74, STONE, 0.75, 0.035, { dashes: 7, over: true })
    for (const anchor of others) {
      this.ringAt(anchor, 0.76 + beat, GOLD, 1, 0.055)
      this.link(anchor, stays!, GOLD, 0.13, 1.7)
    }
    if (stays === undefined) return
    if (plan.place !== stays) {
      this.ringAt(stays, 0.76 + beat, GOLD, 1, 0.055)
      this.ringAt(plan.place, 0.7, IVORY, 1, 0.045)
      this.link(stays, plan.place, IVORY, 0.13, 1.7)
    } else {
      this.ringAt(stays, 0.7, IVORY, 1, 0.045)
      this.ringAt(stays, 0.93 + beat, others.length > 0 ? GOLD : IVORY, others.length > 0 ? 1 : 0.6, others.length > 0 ? 0.06 : 0.025)
    }
  }
  /** Where the buffs of a gem come from, and what its own reach. */
  private drawAura(): void {
    const { aura } = this.view
    if (!aura) return
    for (const { anchor, covered } of aura.reached) this.ringAt(anchor, covered ? 0.66 : 0.74, AURAS[aura.sort], covered ? 0.6 : 1, covered ? 0.018 : 0.034, {})
    for (const { anchor, sort } of aura.sources) {
      if (anchor === aura.anchor) continue
      this.ringAt(anchor, 0.84, AURAS[sort], 1, 0.04, { dashes: 5, spin: still ? 0 : 0.25, over: true })
      this.link(anchor, aura.anchor, AURAS[sort], 0.09, 1.3)
    }
  }
  /** The way of fliers: a thread of light from stop to stop, along which sparks run. */
  private drawFlight(): void {
    const { stops } = this.view
    const run = still ? 0.5 : (shared.uTime.value * 1.6) % 1
    for (let leg = 0; leg < LEGS; leg++) {
      const [[x, y], [toX, toY]] = [middle(stops[leg]!), middle(stops[leg + 1]!)]
      const long = Math.hypot(toX - x, toY - y)
      const [from, to] = [[worldX(x), 0.9, worldZ(y)] as const, [worldX(toX), 0.9, worldZ(toY)] as const]
      this.effects.rayNow(from, to, 3, 0.05, { r: FLIGHT.r * 0.5, g: FLIGHT.g * 0.5, b: FLIGHT.b * 0.5 })
      for (let s = run; s < long; s++) this.effects.sparkNow(from[0] + ((to[0] - from[0]) * s) / long, 0.9, from[2] + ((to[2] - from[2]) * s) / long, FLIGHT, 0.24, Spark.Star)
    }
  }
}
