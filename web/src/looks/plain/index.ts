// The least that a look can be: boxes and circles, a bare page and no sound. Only in development, to show that all a look needs is
// in look.ts, and to start a new one from. docs/LOOKS.md goes through it.
import './style.css'
import * as THREE from 'three'
import { COLOURS, KIND_LOOKS, LEGS } from '../../content'
import type { Look, Moments, Picture, Sound, Stage } from '../../look'
import { walk, worldX, worldZ } from '../../places'
import { CELLS, CREATURE, middle, SHOT, What, WIDTH, type Route, type Sim } from '../../sim'
import type { Coverage, RouteMarks } from '../../view'

const color = (hex: string): THREE.Color => new THREE.Color(hex)
const KINDS = KIND_LOOKS.map((look) => color(look.color))
const PLATES = COLOURS.map((colour) => color(colour.color))
const WAYS = LEGS.map(color)
const LANE = color('#39425a')
const [WHITE, ROCK, READY, DOOMED, BAD, GOLD, GREY] = ['#ffffff', '#5b6170', '#7dffb0', '#ff6a3a', '#ff4a40', '#ffc14d', '#8890a0'].map(color) as [THREE.Color, THREE.Color, THREE.Color, THREE.Color, THREE.Color, THREE.Color, THREE.Color]
const AURA = { speed: color('#ff9fd8'), damage: color('#b9a0ff') }

/** Many copies of one shape, written anew for each frame. */
class Copies {
  readonly mesh: THREE.InstancedMesh
  private count = 0
  private readonly at = new THREE.Matrix4()

  constructor(shape: THREE.BufferGeometry, most: number, material: THREE.Material) {
    this.mesh = new THREE.InstancedMesh(shape, material, most)
    this.mesh.frustumCulled = false
    // Makes room for the colours.
    this.mesh.setColorAt(0, WHITE)
  }
  put(x: number, y: number, z: number, wide: number, high: number, deep: number, tint: THREE.Color): void {
    if (this.count >= this.mesh.instanceMatrix.count) return
    this.mesh.setMatrixAt(this.count, this.at.makeScale(wide, high, deep).setPosition(x, y, z))
    this.mesh.setColorAt(this.count++, tint)
  }
  end(): void {
    this.mesh.count = this.count
    this.count = 0
    this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor!.needsUpdate = true
  }
}

/** Something that happened, as a circle that grows and is gone. */
interface Puff { x: number; y: number; size: number; tint: THREE.Color; age: number }

class PlainPicture implements Picture {
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly boxes = new Copies(new THREE.BoxGeometry(), 6000, new THREE.MeshLambertMaterial())
  private readonly rings = new Copies(new THREE.RingGeometry(0.93, 1, 40).rotateX(-Math.PI / 2), 3000, new THREE.MeshBasicMaterial({ depthTest: false, transparent: true }))
  private readonly stage: Stage
  private route: RouteMarks | undefined
  private coverage: Coverage | undefined
  private puffs: Puff[] = []

  constructor(stage: Stage) {
    this.stage = stage
    this.renderer = new THREE.WebGLRenderer({ canvas: stage.canvas, antialias: true })
    const sun = new THREE.DirectionalLight('#ffffff', 2)
    sun.position.set(-4, 10, 5)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#23293a' }))
    this.scene.add(sun, new THREE.AmbientLight('#ffffff', 1), floor, this.boxes.mesh, this.rings.mesh)
  }

  size(width: number, height: number, ratio: number): void {
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(width, height, false)
  }
  set(): void { /* It neither shakes nor throws sparks, and shows no numbers. */ }
  async warm(): Promise<void> { this.renderer.compile(this.scene, this.stage.view.camera) }
  reset(): void { this.puffs = [] }
  showBoard(): void { /* It reads the board in each frame. */ }
  showRoute(route: RouteMarks): void { this.route = route }
  showCoverage(coverage: Coverage | undefined): void { this.coverage = coverage }
  loop(frame: ((now: number) => void) | null): void { this.renderer.setAnimationLoop(frame) }
  jolt(): void { /* It stands still. */ }
  creatureHeight(): number { return 0.3 }

  puff(x: number, y: number, size: number, tint: THREE.Color): void { if (this.puffs.length < 400) this.puffs.push({ x, y, size, tint, age: 0 }) }

  draw(sim: Sim, alpha: number, dt: number): void {
    this.drawBoard()
    this.drawRoute()
    this.drawBattle(sim, alpha)
    this.drawMarks()
    this.puffs = this.puffs.filter((puff) => (puff.age += dt * 2.5) < 1)
    for (const { x, y, size, tint, age } of this.puffs) this.circle(x, y, size * age, tint)
    this.boxes.end()
    this.rings.end()
    this.renderer.render(this.scene, this.stage.view.camera)
  }

  private circle(x: number, y: number, radius: number, tint: THREE.Color): void { this.rings.put(worldX(x), 0.05, worldZ(y), radius, 1, radius, tint) }
  private ring(anchor: number, radius: number, tint: THREE.Color): void { this.circle(...middle(anchor), radius, tint) }

  private drawBoard(): void {
    const { view } = this.stage
    for (const { x, y } of walk(view.stops)) this.boxes.put(worldX(x), 0, worldZ(y), 0.94, 0.02, 0.94, LANE)
    // Waystones: the cells that they block.
    view.terrain.forEach((what, cell) => { if (what === 2) this.boxes.put(worldX((cell % WIDTH) / 2 - 0.25), 0, worldZ(Math.floor(cell / WIDTH) / 2 - 0.25), 0.5, 0.03, 0.5, GREY) })
    for (const stop of view.stops) {
      const [x, y] = middle(stop)
      this.boxes.put(worldX(x), 0.05, worldZ(y), 1, 0.1, 1, GREY)
    }
    for (const { anchor, x, z, what, kind, ready } of view.pieces) {
      if (what === What.Rock) this.boxes.put(x, 0.2, z, 0.9, 0.4, 0.9, view.rockTool && anchor === view.target ? DOOMED : ROCK)
      else {
        const wide = 0.3 + KIND_LOOKS[kind]!.step * 0.08
        this.boxes.put(x, 0.4, z, wide, 0.8, wide, KINDS[kind]!)
        if (what === What.Drafted) this.ring(anchor, anchor === view.picked ? 1 : 0.75, KINDS[kind]!)
      }
      if (ready) this.ring(anchor, 0.7, READY)
      if (what !== What.Rock && view.highlight.has(kind)) this.ring(anchor, 0.9, WHITE)
    }
    for (const { anchor, x, z, kind, ready, layer } of view.slates.all.values()) {
      this.boxes.put(x, 0.02 + layer * 0.01, z, 0.95, 0.02, 0.95, KINDS[kind]!)
      if (ready) this.ring(anchor, 0.7, READY)
      if (view.highlight.has(kind)) this.ring(anchor, 0.9, WHITE)
    }
    if (!view.ghost) return
    const [x, y] = middle(view.ghost.anchor)
    this.boxes.put(worldX(x), 0.06, worldZ(y), 0.95, 0.03, 0.95, view.ghost.bad ? BAD : KINDS[view.ghost.kind]!)
  }

  /** Dots along the legs of a route that `tint` has a colour for. */
  private way(route: Route, size: number, tint: (leg: number, point: number) => THREE.Color | undefined): void {
    const { view } = this.stage
    let at = 0
    route.legs.forEach((count, leg) => {
      for (const end = at + count; at < end; at++) {
        const own = tint(leg, at)
        const point = route.points[at]!
        // Past the cells the points are the middles of the stops.
        const [x, y] = middle(point >= CELLS ? view.stops[point - CELLS]! : point)
        const off = point >= CELLS ? 0 : 0.25
        if (own) this.boxes.put(worldX(x - off), 0.03, worldZ(y - off), size, 0.02, size, own)
      }
    })
  }
  private drawRoute(): void {
    const { coverage, route } = this
    if (coverage) this.way(coverage.route, 0.3, (_, at) => new THREE.Color().setHSL((coverage.damage[at]! / (coverage.most || 1)) * 0.4, 1, 0.5))
    if (!route) return
    const { now, shown, focus, blocked, next, changed } = route
    if (shown) this.way(now, 0.12, (leg) => (changed[leg] ? undefined : focus >= 0 ? GREY : WAYS[leg]))
    if (next) this.way(next, 0.22, (leg) => (changed[leg] ? WAYS[leg] : undefined))
    const lit = blocked >= 0 ? blocked : focus
    if (lit >= 0) this.way(now, 0.28, (leg) => (leg === lit ? (blocked >= 0 ? BAD : WAYS[leg]) : undefined))
  }

  private drawBattle(sim: Sim, alpha: number): void {
    const prey = this.stage.view.prey(sim)
    const { creatures: c, shots: s } = sim
    const between = (from: number, to: number): number => from + (to - from) * alpha
    for (let i = 0; i < sim.creatureCount; i++) {
      const at = i * CREATURE
      const [x, y] = [between(c[at + 2]!, c[at + 4]!), between(c[at + 3]!, c[at + 5]!)]
      const size = c[at + 1]! >= 6 ? 1.1 : 0.5
      this.boxes.put(worldX(x), size / 2, worldZ(y), size, size, size, PLATES[c[at + 8]!]!)
      this.boxes.put(worldX(x), size + 0.25, worldZ(y), size * c[at + 6]!, 0.08, 0.08, READY)
      const bright = prey.get(c[at]!)
      if (bright !== undefined) this.circle(x, y, 0.6, bright ? BAD : GREY)
    }
    for (let i = 0; i < sim.shotCount; i++) {
      const at = i * SHOT
      this.boxes.put(worldX(between(s[at + 1]!, s[at + 3]!)), 0.6, worldZ(between(s[at + 2]!, s[at + 4]!)), 0.12, 0.12, 0.12, KINDS[s[at]!]!)
    }
  }

  private drawMarks(): void {
    const { view } = this.stage
    const { aura, filling, plan } = view
    const stop = view.stopAt(view.hover)
    if (stop >= 0) this.ring(view.stops[stop]!, 0.7, WHITE)
    else if (view.target >= 0) this.ring(view.target, 0.55, view.hoverBad ? BAD : view.dooms ? DOOMED : GREY)
    for (const anchor of view.selected) this.ring(anchor, 0.68, WHITE)
    if (filling) this.ring(filling.anchor, 0.85, KINDS[filling.kind]!)
    for (const { anchor, radius, kind, aura } of view.ranges) this.ring(anchor, radius, aura ? GREY : KINDS[kind]!)
    if (plan) {
      for (const anchor of plan.used) this.ring(anchor, 0.8, GOLD)
      for (const anchor of plan.rest) this.ring(anchor, 0.8, ROCK)
      this.ring(plan.place, 0.95, GOLD)
    }
    if (aura) {
      for (const { anchor } of aura.reached) this.ring(anchor, 0.75, AURA[aura.sort])
      for (const { anchor, sort } of aura.sources) this.ring(anchor, 0.88, AURA[sort])
    }
    if (!view.showFlight) return
    for (let leg = 0; leg + 1 < view.stops.length; leg++) {
      const [[x, y], [toX, toY]] = [middle(view.stops[leg]!), middle(view.stops[leg + 1]!)]
      for (let i = 0; i < 8; i++) this.boxes.put(worldX(x + ((toX - x) * i) / 8), 1, worldZ(y + ((toY - y) * i) / 8), 0.15, 0.15, 0.15, WHITE)
    }
  }
}

/** A circle for what is built and what dies. The rest shows by itself. */
function momentsOf(picture: PlainPicture): Moments {
  const quiet = (): void => {}
  const built = (kind: number, x: number, y: number): void => picture.puff(x, y, 2, KINDS[kind]!)
  return {
    begin: quiet, end: quiet,
    placed: built, kept: built, downgraded: built, combined: built, specialMade: built, stoneMade: built, upgraded: built, slateMade: built, slateMoved: built,
    lucky: (kind, _, x, y) => built(kind, x, y),
    rocked: quiet, cleared: (x, y) => picture.puff(x, y, 1, ROCK), wished: quiet, chancesRaised: quiet, slateTaken: quiet,
    waveStarted: quiet, finaleStarted: quiet, spawned: quiet, fired: quiet, hit: quiet, critHeard: quiet,
    crit: ({ kind, x, y, force }) => picture.puff(x, y, 1 + force * 2, KINDS[kind]!),
    beam: (kind, _, __, x, y) => picture.puff(x, y, 0.5, KINDS[kind]!),
    nova: (kind, x, y, radius) => picture.puff(x, y, radius, KINDS[kind]!),
    cast: (kind, _, x, y) => picture.puff(x, y, 1.5, KINDS[kind]!),
    blast: (kind, x, y, radius) => picture.puff(x, y, radius, KINDS[kind]!),
    stunned: quiet, lifted: quiet, levelled: quiet,
    died: (_, x, y) => picture.puff(x, y, 1, WHITE),
    goldFound: (x, y) => picture.puff(x, y, 1, GOLD),
    leaked: (x, y) => picture.puff(x, y, 3, BAD),
    waveEnded: quiet, scored: quiet, lost: quiet,
  }
}

const quiet = (): void => {}
const silence: Sound = { open: () => ({ page: { hover: quiet, click: quiet, refuse: quiet, begin: quiet }, mute: quiet, volume: quiet, music: quiet, closeness: quiet }) }

export async function open(stage: Stage): Promise<Look> {
  const picture = new PlainPicture(stage)
  return {
    framing: { fov: 38, tilt: 1.25, rim: 0.5, insets: () => ({ left: 220, top: 60, right: 40, bottom: 34 }) },
    picture,
    moments: momentsOf(picture),
    sound: silence,
    icon: (kind) => `<i class="icon" style="background:${KIND_LOOKS[kind]!.color}"></i>`,
    rockIcon: '<i class="icon stone"></i>',
    flash: { combine: 0, special: 0 },
  }
}
