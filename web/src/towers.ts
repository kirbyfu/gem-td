// The gems and rocks on the board: how they stand, aim, charge, kick, drop into place and melt together.
import * as THREE from 'three/webgpu'
import { Batch } from './batch'
import { TILT, worldX, worldZ } from './board'
import { KIND_LOOKS } from './content'
import type { Effects } from './effects'
import type { Spill } from './light'
import { STILL } from './marks'
import { aside, clock } from './materials'
import { KIND_MODELS, type Models } from './models'
import { anchorOf, CELLS, COLUMNS, isReady, kindOf, middle, ROWS, TOWER, What, whatOf, type Sim } from './sim'

const color = (hex: string): THREE.Color => new THREE.Color(hex)
const ROCK = [color('#8b8b8e'), color('#7f8288'), color('#928d88'), color('#84868a')]
const ROCK_TOOL = color('#b98a6c')
const DOOMED = color('#ff6a3a')
const SOCKET = color('#4b566f')
const SPECIAL_SOCKET = color('#39405a')

/** Light from within, by quality. Its shape comes from tools/art/gems.py. */
const GLOW = [0.0, 0.0, 0.12, 0.22, 0.36, 0.5]
/** How far the light of a gem reaches over the ground, in tiles, and how strong it is. */
const REACH = [0.95, 1.2, 1.5, 1.8, 2.3, 2.9]
const SPILL = [0.22, 0.28, 0.65, 0.95, 1.4, 1.9]
/** The colour of each kind. */
export const kindColors = KIND_LOOKS.map((look) => color(look.color))

/** Of the time until the flash of a fusion, the share in which its gems come together. The rest is a breath. */
const GATHER = 0.72

export interface Piece { anchor: number; x: number; z: number; what: number; kind: number; ready: boolean }
/** Gems on their way into another. `own` is what stood where the new one will. */
interface Fusion { anchor: number; x: number; z: number; own: number; since: number; until: number; from: { x: number; z: number; kind: number }[] }

export class Towers {
  pieces: Piece[] = []
  /** While the tool for removing rocks is on, and the rock it would remove. */
  tool = false
  doomed = -1
  readonly meshes: THREE.Mesh[]
  readonly gemMeshes: THREE.Mesh[]
  private cells: Uint32Array = new Uint32Array(CELLS)
  private readonly bornAt = new Float32Array(CELLS).fill(-10)
  private readonly firedAt = new Float32Array(CELLS).fill(-10)
  private readonly surgedAt = new Float32Array(CELLS).fill(-10)
  private readonly surging = new Float32Array(CELLS)
  /** Where the tower at an anchor aims, as a way on the board, and how far it is from its next attack. */
  private readonly aimX = new Float32Array(CELLS)
  private readonly aimZ = new Float32Array(CELLS)
  private readonly charge = new Float32Array(CELLS)
  private fusions: Fusion[] = []
  /** Gems that turn to rock at the flash of a fusion they have no part in. */
  private lingering: { x: number; z: number; kind: number; until: number }[] = []
  private readonly gems: Batch[]
  private readonly sockets: Batch[]
  private readonly rocks: Batch[]
  private readonly spill: Spill
  /** By kind, once asked for. */
  private readonly crowns: number[] = []
  /** Rocks are only written again when something about them changes. */
  private stale = true
  private settling = 0

  constructor(models: Models, gem: THREE.Material, special: THREE.Material, stone: THREE.Material, spill: Spill) {
    this.spill = spill
    const all = COLUMNS * ROWS
    // The shadows of basic gems would fall on their own plates, which show none. The shade under them is enough.
    // Slates have batches of their own (slates.ts).
    this.gems = KIND_MODELS.map((name, kind) => (KIND_LOOKS[kind]!.special ? new Batch(models(name), special, 400, true) : new Batch(models(name), gem, 400)))
    this.sockets = ['socket', 'socket_special_0', 'socket_special_1', 'socket_special_2'].map((name) => new Batch(models(name), stone, all, true))
    this.rocks = ROCK.map((_, i) => new Batch(models(`rock_${i}`), stone, all, true))
    this.gemMeshes = this.gems.map(({ mesh }) => mesh)
    this.meshes = [...this.gems, ...this.sockets, ...this.rocks].map(({ mesh }) => mesh)
  }

  reset(): void {
    this.bornAt.fill(-10)
    this.firedAt.fill(-10)
    this.surgedAt.fill(-10)
    this.fusions = []
    this.lingering = []
    this.stale = true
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
    this.stale = true
  }

  /** Starts the fall of a new gem or rock, or lets it fall in `wait` seconds. */
  drop(anchor: number, wait = 0): void {
    this.bornAt[anchor] = clock.value + wait
    this.settling = Math.max(this.settling, clock.value + wait + 0.6)
  }
  /** Goes on showing the gem at an anchor that is a rock already. Call before the board changes. */
  linger(anchor: number, seconds: number): void {
    const [x, y] = middle(anchor)
    this.lingering.push({ x: worldX(x), z: worldZ(y), kind: this.kindAt(anchor), until: clock.value + seconds })
  }
  recoil(anchor: number): void { this.firedAt[anchor] = clock.value }
  /** The gem flares up, for a critical hit of its own. */
  surge(anchor: number, force: number): void {
    if (clock.value - this.surgedAt[anchor]! < 0.12 && force <= this.surging[anchor]!) return
    this.surgedAt[anchor] = clock.value
    this.surging[anchor] = force
  }

  /** How far the gem at an anchor reaches up on the screen from the middle of its tile, in tiles. */
  crown(anchor: number): number {
    const kind = this.kindAt(anchor)
    if (this.crowns[kind] === undefined) {
      const at = this.gemMeshes[kind]!.geometry.getAttribute('position')
      let top = 0
      for (let i = 0; i < at.count; i++) top = Math.max(top, at.getY(i) * Math.cos(TILT) - at.getZ(i) * Math.sin(TILT))
      this.crowns[kind] = top + (KIND_LOOKS[kind]!.special ? 0.5 : 0.4) * Math.cos(TILT)
    }
    return this.crowns[kind]!
  }

  /** Draws gems into the one at `anchor`, which only shows after `seconds`. Until then it is of kind `own`. Call before the board changes. */
  fuse(anchor: number, from: number[], seconds: number, own = kindOf(this.cells[anchor]!)): void {
    const at = (cell: number): [number, number] => {
      const [x, y] = middle(cell)
      return [worldX(x), worldZ(y)]
    }
    const [x, z] = at(anchor)
    this.fusions.push({
      anchor, x, z, own, since: clock.value, until: clock.value + seconds,
      from: from.map((cell) => ({ x: at(cell)[0], z: at(cell)[1], kind: kindOf(this.cells[cell]!) })),
    })
    this.bornAt[anchor] = clock.value + seconds
  }

  /** Whether a gem or rock stood there before the board is read again, and its kind. */
  stands(anchor: number): boolean { return whatOf(this.cells[anchor]!) !== What.Empty }
  kindAt(anchor: number): number { return kindOf(this.cells[anchor]!) }

  /** How dark the board is for a gem that is about to be born, 0 to 1. */
  hush(): number {
    return this.fusions.reduce((most, { since, until }) => Math.max(most, Math.min(1, (clock.value - since) / (until - since) / GATHER)), 0)
  }

  private readTowers(sim: Sim, dt: number): void {
    const t = sim.towers
    const quick = 1 - Math.exp(-dt * 9)
    for (let i = 0; i < sim.towerCount; i++) {
      const at = i * TOWER
      const anchor = t[at]!
      let [x, z] = [0, 0]
      if (t[at + 3]! >= 0) {
        const [column, row] = middle(anchor)
        const [dx, dz] = [t[at + 3]! - column, t[at + 4]! - row]
        const far = Math.hypot(dx, dz) || 1
        ;[x, z] = [dx / far, dz / far]
        this.charge[anchor] = 1 - Math.min(1, t[at + 2]!)
      } else this.charge[anchor]! *= 1 - quick
      this.aimX[anchor]! += (x - this.aimX[anchor]!) * quick
      this.aimZ[anchor]! += (z - this.aimZ[anchor]!) * quick
    }
  }

  /** `told` answers which old gems don't step back behind new ones. */
  draw(sim: Sim, dt: number, effects: Effects, told: (anchor: number, kind: number) => boolean): void {
    const now = clock.value
    this.readTowers(sim, dt)
    for (const batch of this.gems) batch.begin()
    for (const batch of this.sockets) batch.begin()
    if (this.stale || now < this.settling) this.drawRocks()
    for (const { anchor, x, z, what, kind } of this.pieces) {
      if (what === What.Rock) continue
      const look = KIND_LOOKS[kind]!
      const drafted = what === What.Drafted
      const behind = drafted || told(anchor, kind) ? 0 : 1
      const age = now - this.bornAt[anchor]!
      if (!drafted) this.socket(x, z, look.grand ? 3 : look.special ? 1 + look.step : 0, kind, look.special ? SPECIAL_SOCKET : SOCKET, age < 0 ? 0.2 : 1, behind)
      // Not born yet: its fusion shows what goes into it.
      if (age < 0) continue
      // It falls, squashes, and swings back.
      const falling = Math.max(0, 1 - age / 0.12) ** 0.7
      const wobble = age > 0.12 && age < 0.62 ? Math.sin((age - 0.12) * 25) * Math.exp(-(age - 0.12) * 8) : 0
      const since = now - this.firedAt[anchor]!
      const kick = since < 0.3 ? Math.exp(-since * 14) : 0
      const surged = now - this.surgedAt[anchor]!
      const surge = surged < 0.5 ? Math.exp(-surged * 8) * this.surging[anchor]! : 0
      const charge = this.charge[anchor]! ** 3
      const [ax, az] = [this.aimX[anchor]!, this.aimZ[anchor]!]
      const phase = anchor * 1.7
      const lift = (drafted ? 0.48 + (STILL ? 0 : Math.sin(now * 1.5 + phase) * 0.03) : 0.38 + Math.sin(now * 1.5 + phase) * 0.02) + falling * 2.2 - wobble * 0.12 + (look.special ? 0.1 : 0)
      const swell = STILL ? 0 : surge * 0.26
      const wide = 1 + wobble * 0.3 + kick * 0.1 + swell
      const tall = 1 - wobble * 0.3 + kick * 0.06 + swell
      const lean = 0.16 * charge - 0.3 * kick - swell
      const back = kick * -0.13 - swell * 0.6
      // Swaying shows the facets off, but only a little: the outline tells the tier, and has to stay upright.
      const yaw = drafted ? (STILL ? 0 : Math.sin(now * 0.7 + phase) * 0.16) : Math.sin(now * 0.55 + phase) * (look.special ? 0.32 : 0.14)
      const own = kindColors[kind]!
      const step = look.rank
      const born = Math.exp(-Math.max(0, age) * 5)
      const glow = GLOW[step]! + Math.sin(now * 2.1 + phase) * 0.05
      this.gems[kind]!.put(x + ax * back, lift, z + az * back, yaw, wide, tall, ax * lean, az * lean, own.r, own.g, own.b, glow, kick * 0.35 + surge * 0.8 + (age < 3 ? born * 1.3 : 0), charge * 0.3 * (1 + step * 0.2), behind, phase)
      const shine = SPILL[step]! * (look.special ? 0.6 : 1) * (1 - 0.5 * behind * aside.value) * (1 + charge * 0.25 + kick * 0.9 + surge * 2 + (age < 3 ? born * 3 : 0))
      this.spill.add(x, z, REACH[step]! * (1 + (age < 3 ? born * 0.8 : 0)), own.r * shine, own.g * shine, own.b * shine)
      if (drafted) this.spill.shade(x, z, 0.5, 0.35)
    }
    this.drawFusions(effects)
    for (const batch of this.gems) batch.end()
    for (const batch of this.sockets) batch.end()
  }

  private socket(x: number, z: number, which: number, kind: number, body: THREE.Color, power: number, behind: number): void {
    const own = kindColors[kind]!
    this.sockets[which]!.put(x, 0, z, 0, 1, 1, 0, 0, own.r, own.g, own.b, (which ? 0.75 : 0.35 + KIND_LOOKS[kind]!.step * 0.3) * power, body.r, body.g, body.b, behind)
  }

  private drawFusions(effects: Effects): void {
    const now = clock.value
    this.fusions = this.fusions.filter(({ until }) => now < until)
    this.lingering = this.lingering.filter(({ until }) => now < until)
    for (const { x, z, kind } of this.lingering) {
      const c = kindColors[kind]!
      this.gems[kind]!.put(x, 0.66, z, 0, 1, 1, 0, 0, c.r, c.g, c.b, 0, 0, 0, 0, 0)
    }
    for (const { x, z, own, since, until, from } of this.fusions) {
      const share = Math.min(1, (now - since) / (until - since) / GATHER)
      const pull = share * share * share
      const size = 1 - 0.35 * share
      const put = (kind: number, px: number, py: number, pz: number): void => {
        const c = kindColors[kind]!
        this.gems[kind]!.put(px, py, pz, share * 9, size, size, 0, 0, c.r, c.g, c.b, 1 + share * 2, share * share * 0.8, 0, 0, 0)
        this.spill.add(px, pz, 2, c.r * (1 + share * 2), c.g * (1 + share * 2), c.b * (1 + share * 2))
        if (share < 1) effects.particle(px, py, pz, 0, 0.3, 0, c, 1.3, 0.2, 0.3)
      }
      put(own, x, 0.7 + share * 0.5, z)
      for (const gem of from) put(gem.kind, gem.x + (x - gem.x) * pull, 0.7 + Math.sin(share * Math.PI) * 0.9 + share * 0.5, gem.z + (z - gem.z) * pull)
    }
  }

  private drawRocks(): void {
    const now = clock.value
    this.stale = false
    for (const batch of this.rocks) batch.begin()
    this.spill.still.begin()
    for (const { anchor, x, z, what } of this.pieces) {
      this.spill.shade(x, z, 0.86, what === What.Drafted ? 0 : 0.6, this.spill.still)
      if (what !== What.Rock) continue
      const age = now - this.bornAt[anchor]!
      if (age < 0) continue
      const rise = Math.min(1, age / 0.16)
      const wobble = age < 0.6 ? Math.sin(age * 22) * Math.exp(-age * 8) * 0.22 : 0
      const which = (Math.imul(anchor, 2654435761) >>> 13) % ROCK.length
      const body = this.tool ? (anchor === this.doomed ? DOOMED : ROCK_TOOL) : ROCK[which]!
      const dim = 0.85 + ((anchor * 37) % 11) * 0.03
      // Quarter turns keep a rock within its tile. Low and a little small, it hides neither its rim nor the gap behind it.
      this.rocks[which]!.put(x, 0, z, (((anchor * 13) % 4) * Math.PI) / 2, 0.88 + wobble, (0.35 + 0.65 * rise) * (0.6 + ((anchor * 29) % 7) * 0.035) - wobble, 0, 0, 0, 0, 0, 0, body.r * dim, body.g * dim, body.b * dim, this.tool ? 0 : 1)
    }
    this.spill.still.end()
    for (const batch of this.rocks) batch.end()
  }

  /** The rocks look different under the tool. Answers whether anything changed. */
  setTool(tool: boolean, doomed: number): boolean {
    if (this.tool === tool && this.doomed === doomed) return false
    this.tool = tool
    this.doomed = doomed
    this.stale = true
    return true
  }
}
