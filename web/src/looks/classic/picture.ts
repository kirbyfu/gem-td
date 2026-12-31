// Draws what the simulation reports, and what `View` marks, one frame after another.
import * as THREE from 'three/webgpu'
import { Board, TILE, TILT } from './board'
import { worldX, worldZ } from '../../places'
import { KIND_LOOKS } from '../../content'
import { Closing } from './closing'
import { Coins } from './coins'
import { Creatures } from './creatures'
import { Effects, Look } from './effects'
import { MOON, Spill } from './light'
import { Links } from './links'
import { paintIcons } from './icons'
import { Marks, Sign } from './marks'
import { aside, clock, creatureMaterial, gemMaterial, stoneMaterial } from './materials'
import type { Framing, Picture, Settings, Stage } from '../../look'
import { reset as forgetCrits } from './crits'
import type { Models } from './models'
import { Numbers } from './numbers'
import { Plates } from './plates'
import { Post } from './post'
import { Ribbon } from './ribbon'
import { Shots } from './shots'
import { Slates } from './slates'
import { CELLS, COLUMNS, CREATURE, kindOf, LEGS, middle, ROWS, What, whatOf, type Sim } from '../../sim'
import type { Coverage, RouteMarks, View } from '../../view'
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

/** Of the circle of an aura, where that differs from the gem's own. */
const AURA = color('#d9c7a4')
/** From no damage to the most, dark red to light. The first is only for places that nothing reaches. The legend in style.css has them too. */
const DAMAGE = ['#ff2f3f', '#b4541e', '#d9962a', '#d8d24a', '#7fe08a', '#c9fff0'].map(color)
const mixed = new THREE.Color()

/** The part of the window the page leaves free, in pixels: beside the hand and under the header, and under the board for the report on the last wave. */
const HUD_TOP = 66
export const framing: Framing = {
  fov: 38,
  tilt: TILT,
  rim: 0.5,
  // At the right the panel covers no more than the edge of the board. More in small windows: style.css.
  insets: (width) => ({ left: Math.min(width > 1400 ? 226 : 196, width * 0.2), top: HUD_TOP, right: Math.min(128, width * 0.1), bottom: 30 }),
}

const rangeColor = (kind: number, aura: boolean): THREE.Color => (aura ? AURA : kindColors[kind]!)

export class ClassicPicture implements Picture {
  readonly renderer: THREE.WebGPURenderer
  readonly route = new Ribbon({ half: 0.11, line: 0.3, apart: 3, speed: 0, border: 0.35 }, 2)
  /** Legs in the course that a placement would give them. */
  readonly trial = new Ribbon({ half: 0.12, line: 0.38, apart: 2, speed: 1, border: 0.5 }, 2)
  /** The route tinted by the damage it gets. */
  readonly coverage = new Ribbon({ half: 0.2, line: 0.5, apart: 1.5, speed: 1, border: 0, band: true }, 2)
  /** The leg in focus. */
  readonly lit = new Ribbon({ half: 0.19, line: 0.34, apart: 1.1, speed: 1.6, border: 0.7 }, 3)
  readonly effects: Effects
  /** What ties gems to each other: the ones an action takes, and auras. */
  readonly links: Links
  private doomed = -1
  /** Share of a full jolt that is shown; the setting for shaking. */
  shaking = 1
  readonly towers: Towers
  readonly slates: Slates
  readonly creatures: Creatures
  readonly board: Board
  readonly post: Post

  private readonly scene = new THREE.Scene()
  private readonly view: View
  readonly numbers: Numbers
  readonly coins = new Coins()
  private shake = 0
  /** Seconds that the picture still stands still, and how far it has caught up since. */
  private held = 0
  private caught = 1
  private lastTick = -1
  private readonly spill = new Spill()
  private readonly plates = new Plates(this.spill)
  private readonly marks = new Marks()
  readonly closing = new Closing()
  private readonly shots = new Shots()
  private readonly moon: THREE.DirectionalLight
  private readonly models: Models
  private readonly burns: readonly number[]

  constructor({ canvas, sim, view }: Stage, models: Models) {
    this.view = view
    this.links = new Links(view)
    this.numbers = new Numbers(view.camera, HUD_TOP)
    // The scene is drawn into a texture with its own smoothing (post.ts), so the canvas needs none.
    // `?webgl` tries the fallback.
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: false, powerPreference: 'high-performance', forceWebGL: new URLSearchParams(location.search).has('webgl') })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.scene.background = new THREE.Color('#04060c')
    this.scene.fog = new THREE.Fog('#04060c', 50, 100)
    this.models = models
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
    this.board = new Board(models, stone, this.spill, view.terrain, sim.stops)
    this.towers = new Towers(models, gemMaterial(this.spill, false), gemMaterial(this.spill, true), stone, this.spill)
    this.slates = new Slates(models, this.spill, view)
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
    this.post = new Post(this.renderer, this.scene, view.camera)
  }

  /** Draws one of everything out of sight, so that no shader has to be compiled while playing. */
  async warm(): Promise<void> {
    const ribbons = [this.route, this.trial, this.coverage, this.lit].map(({ mesh }) => mesh)
    const hidden = [...this.towers.meshes, ...this.slates.meshes, ...this.creatures.meshes, ...this.marks.meshes, ...this.effects.meshes, this.numbers.mesh, this.coins.mesh, this.links.mesh, this.plates.mesh, this.closing.mesh, ...ribbons].filter((mesh) => !mesh.visible)
    for (const mesh of hidden) {
      mesh.visible = true
      const { geometry } = mesh as THREE.Mesh<THREE.InstancedBufferGeometry>
      // A copy of zeros has no size.
      if (geometry.isInstancedBufferGeometry) geometry.instanceCount = Math.max(1, geometry.instanceCount)
    }
    await this.renderer.compileAsync(this.scene, this.view.camera)
    this.spill.begin()
    this.spill.draw(this.renderer)
    await paintIcons(this.renderer, this.models, this.spill, TILT)
    this.post.render()
    for (const mesh of hidden) if (ribbons.includes(mesh as THREE.Mesh)) mesh.visible = false
    this.marks.begin()
    this.marks.end()
    // Takes back the plate that was only there to be compiled.
    this.layPlates()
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
    forgetCrits()
  }

  showBoard(): void {
    this.towers.setCells(this.view.cells, this.view.pieces)
    this.layPlates()
  }

  private layPlates(): void {
    this.plates.set(this.view.cells, (anchor, out) => {
      const cell = this.view.cells[anchor]!
      if (whatOf(cell) !== What.Rock) return out.lerp(kindColors[kindOf(cell)]!, 0.6)
      return this.view.rockTool ? out.lerp(DOOMED, anchor === this.doomed ? 0.9 : 0.25) : undefined
    })
  }

  /** Where a point of the route is, in tiles, and its height: over the waystones, but close to the ground elsewhere. */
  private readonly where = (point: number): [number, number, number] => {
    const at = point >= CELLS ? this.view.stops[point - CELLS]! : point
    const [x, y] = middle(at)
    const high = this.view.terrain[at] === 0 ? 0.03 : TILE + 0.03
    return point >= CELLS ? [x, y, high] : [x - 0.25, y - 0.25, high]
  }

  size(width: number, height: number, ratio: number): void {
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(width, height, false)
  }

  set({ detail, shake, numbers, coins }: Settings): void {
    this.effects.detail = detail
    this.shaking = shake ? 1 : 0
    this.numbers.on = numbers
    this.coins.on = coins
  }

  loop(frame: ((now: number) => void) | null): void { void this.renderer.setAnimationLoop(frame) }
  creatureHeight(look: number): number { return this.creatures.middle(look) }

  // ---------- The route ----------

  showRoute({ now, shown, focus, blocked, next, changed, considering, building }: RouteMarks): void {
    const focused = focus >= 0
    this.route.set(now, this.where, (leg) => !changed[leg] && leg !== focus)
    this.route.grey.value = focused ? 1 : 0
    this.route.strength.value = !shown ? 0 : focused ? 0.28 : next ? 0.3 : building ? 0.62 : 0.34
    if (next) this.trial.set(next, this.where, (leg) => changed[leg]!)
    this.trial.strength.value = next ? 0.95 : 0
    this.lit.alarm.value = blocked >= 0 ? 1 : 0
    const one = blocked >= 0 ? blocked : focus
    if (one >= 0) this.lit.set(now, this.where, (leg) => leg === one)
    this.lit.strength.value = one >= 0 ? 1 : 0
    for (const ribbon of [this.route, this.trial, this.lit]) ribbon.mesh.visible &&= ribbon.strength.value > 0
    this.coverage.strength.value = considering ? 0.4 : 1
  }

  /** The route tinted by the damage it gets, so that holes stand out. */
  showCoverage(coverage: Coverage | undefined): void {
    this.coverage.mesh.visible = coverage !== undefined
    if (!coverage) return
    const { route, damage, most } = coverage
    this.coverage.set(route, this.where, undefined, (point) => {
      const value = damage[point]!
      if (value <= 0 || most === 0) return DAMAGE[0]!
      const at = 1 + (value / most) * (DAMAGE.length - 2)
      const step = Math.min(Math.floor(at), DAMAGE.length - 2)
      return mixed.copy(DAMAGE[step]!).lerp(DAMAGE[step + 1]!, at - step)
    })
  }

  /** Lets the picture jump, if the player likes that. */
  jolt(amount: number): void { this.shake = Math.min(this.shake + amount * this.shaking, 0.6) }
  /** Lets the picture stand still for a moment. The simulation goes on, and the picture then catches up with it. */
  hold(seconds: number): void { this.held = Math.max(this.held, seconds) }

  // ---------- Drawing ----------

  draw(sim: Sim, alpha: number, dt: number): void {
    // While the picture stands still nothing moves; after that creatures hurry to where they are.
    let step = dt
    if (this.held > 0) {
      this.held -= dt
      step = this.caught = 0
    } else this.caught = Math.min(1, this.caught + dt * 7)
    clock.value += step
    this.shake *= Math.exp(-dt * 9)
    const { view } = this
    view.aim(this.shake)

    this.spill.begin()
    this.marks.begin()
    const doomed = view.rockTool ? view.target : -1
    if (this.towers.setTool(view.rockTool, doomed)) {
      this.doomed = doomed
      this.layPlates()
    }
    // In a wave the creatures come first.
    this.plates.strength.value += ((view.waving ? 0.25 : 1) - this.plates.strength.value) * Math.min(1, dt * 5)
    this.markDrafted(dt)
    this.towers.draw(sim, step, this.effects, view.told)
    this.slates.draw(step, view.waving)
    this.drawSigns()
    this.creatures.draw(sim, alpha, step, this.caught ** 2, this.effects)
    this.drawFocus(sim)
    if (sim.ticks !== this.lastTick) {
      this.lastTick = sim.ticks
      this.shots.follow(sim)
    }
    this.effects.beginShots()
    this.shots.draw(sim, alpha, view.airborne ? 1.5 : 0.45, this.effects, this.spill)
    this.drawFlight()
    this.effects.endShots()
    this.drawPointers()
    this.links.draw(this.marks)
    this.drawAir(step)
    this.marks.end()
    // Close by they needn't grow as much as the board.
    this.numbers.scale = this.coins.scale = Math.sqrt(view.distance / view.fitted)
    this.numbers.draw()
    this.coins.draw()
    this.board.lives = Math.min(1, view.lives)
    this.board.draw(view.camera, step)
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
    for (const { anchor, x, z, what, kind, ready } of this.view.pieces) {
      if (what === What.Rock) continue
      const burn = this.burns[kind]!
      if (burn > 0 && what === What.Tower) {
        this.marks.fire(x, z, burn, kindColors[kind]!, (1 + KIND_LOOKS[kind]!.step * 0.35 + Math.sin(now * 5 + anchor) * 0.12) * calm)
        const c = kindColors[kind]!
        this.spill.add(x, z, burn, c.r * 0.35 * calm, c.g * 0.35 * calm, c.b * 0.35 * calm)
      }
      this.signs(anchor, x, z, kind, ready, 1.6, what === What.Drafted ? 1 : calm)
    }
    for (const { anchor, x, z, kind, ready } of this.view.slates.all.values()) {
      const burn = this.burns[kind]!
      if (burn > 0) this.marks.fire(x, z, burn, kindColors[kind]!, (1 + Math.sin(now * 5 + anchor) * 0.12) * calm)
      this.signs(anchor, x, z, kind, ready, 0.9, calm)
    }
  }
  private signs(anchor: number, x: number, z: number, kind: number, ready: boolean, high: number, calm: number): void {
    const now = clock.value
    if (ready && !this.view.covers(anchor)) {
      this.marks.circle(x, z, 0.72 + Math.sin(now * 5) * 0.04, READY, 0.95 * calm, 0.11, 6, 0.6)
      this.marks.sign(x, high + Math.sin(now * 4) * 0.08, z, 0.34, Sign.Ready, READY, calm)
    }
    if (this.view.highlight.has(kind)) {
      this.marks.circle(x, z, 0.9 + Math.sin(now * 7) * 0.1, WHITE, 1, 0.14)
      this.marks.circle(x, z, 1.25 + Math.sin(now * 7) * 0.14, WHITE, 0.4, 0.07)
    }
  }

  /** How far everything but the new gems has stepped back, 0 to 1. */
  get aside(): number { return aside.value }

  /** Circles close in on the new gems while there are any to choose from, and everything else steps back. */
  private markDrafted(dt: number): void {
    const drafted = this.view.pieces.filter(({ what }) => what === What.Drafted)
    aside.value += ((drafted.length > 0 ? 1 : 0) - aside.value) * Math.min(1, dt * 4)
    const gems = drafted.map(({ anchor, x, z, kind }) => ({ anchor, x, z, step: KIND_LOOKS[kind]!.step, color: kindColors[kind]! }))
    this.closing.draw(gems, gems.find(({ anchor }) => anchor === this.view.picked), this.view.selected.length > 0 || this.view.plan !== undefined)
  }

  /** A diamond round each creature that a tower was told to attack, bright if a selected one was. */
  private drawFocus(sim: Sim): void {
    const prey = this.view.prey(sim)
    const c = sim.creatures
    for (let i = 0; i < sim.creatureCount && prey.size > 0; i++) {
      const id = c[i * CREATURE]!
      const look = c[i * CREATURE + 1]!
      const bright = prey.get(id)
      if (bright === undefined) continue
      const at = this.creatures.where(id)
      if (at) this.marks.sign(at.x, this.creatures.middle(look), at.z, (this.creatures.foot(look) + 0.55) * (1 + Math.sin(clock.value * 9) * 0.07), bright ? Sign.Prey : Sign.OtherPrey, bright ? FOCUS : FOCUS_OTHER)
    }
  }

  /** The cursor, the selection and the range circles. */
  private drawPointers(): void {
    const { view } = this
    const doomed = view.dooms
    const removing = view.erasing || view.rockTool
    const lit = this.board.focus.value
    let power = 0
    const stop = view.stopAt(view.hover)
    for (const one of [stop, view.pinned]) {
      if (one < 0) continue
      const [x, y] = middle(view.stops[one]!)
      this.marks.circle(worldX(x), worldZ(y), 0.62, WHITE, 1, one === view.pinned ? 0.14 : 0.07)
    }
    if (view.target >= 0 && stop < 0) {
      const [x, y] = middle(view.target)
      this.marks.point(worldX(x), worldZ(y), view.hoverBad ? REFUSED : doomed ? DOOMED : CURSOR, removing && !doomed ? 0.35 : 1, view.building ? view.takenAt(view.target) : undefined)
      if (view.building) {
        lit.x = worldX(x)
        lit.y = worldZ(y)
        power = 1
      }
    }
    lit.z += (power - lit.z) * 0.15
    const pulse = 0.72 + Math.sin(clock.value * 6) * 0.03
    for (const anchor of view.selected) {
      if (this.view.covers(anchor)) continue
      const [x, y] = middle(anchor)
      if (whatOf(view.cells[anchor]!) !== What.Rock) this.marks.circle(worldX(x), worldZ(y), pulse, WHITE, 1, 0.1)
      else if (view.filling?.anchor === anchor) {
        this.marks.circle(worldX(x), worldZ(y), pulse, WHITE, 1, 0.12)
        this.marks.circle(worldX(x), worldZ(y), pulse + 0.18, kindColors[view.filling.kind]!, 1, 0.16)
      } else this.marks.circle(worldX(x), worldZ(y), 0.72, CURSOR, 1, 0.1, 8)
    }
    // Many circles get fainter, so that they don't hide the board.
    const many = view.selected.length > 1 ? view.ranges.length : 1
    const opacity = many === 1 ? 0.95 : Math.max(0.16, 0.6 - many * 0.025)
    for (const { anchor, radius, kind, aura } of view.ranges) {
      const [x, y] = middle(anchor)
      this.marks.circle(worldX(x), worldZ(y), radius, rangeColor(kind, aura), opacity, 0.085)
    }
    const only = many === 1 ? view.ranges[0] : undefined
    if (only) {
      const [x, y] = middle(only.anchor)
      this.marks.area(worldX(x), worldZ(y), only.radius, rangeColor(only.kind, only.aura))
    }
  }

  /** The way of fliers, as lights that run along it. */
  private drawFlight(): void {
    const { view } = this
    if (!view.showFlight) return
    const run = (clock.value * 1.6) % 1
    for (let leg = 0; leg < LEGS; leg++) {
      const [x, y] = middle(view.stops[leg]!)
      const [toX, toY] = middle(view.stops[leg + 1]!)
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
