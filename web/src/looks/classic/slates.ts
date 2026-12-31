// The slates in the floor: how they lie, light up and are laid. Which there are is in `view.slates`.
import * as THREE from 'three/webgpu'
import { Batch } from './batch'
import { worldX, worldZ } from '../../places'
import type { Spill } from './light'
import { clock, stoneMaterial } from './materials'
import { SLATE_MODELS, type Models } from './models'
import { FIRST_SLATE, middle } from '../../sim'
import type { View } from '../../view'
import { kindColors } from './towers'

const STONE = new THREE.Color('#8c8a90')
const STONE_COMBINED = new THREE.Color('#6f6a78')
const REFUSED = new THREE.Color('#ff4a40')
/** Models have their full relief, which gives them their shading, and are pressed flat here: creatures and the route go over them. */
const FLAT = 0.03
/** Above the plates of the gems. Slates that overlap lie on each other, all of them under the route. */
const LIFT = 0.013
const LAYER = 0.0045
const LAYERS = 4
/** Seconds one takes to come out of the floor or to sink into it. */
const RISE = 0.45
const MOST = 256

export class Slates {
  readonly meshes: THREE.Mesh[]
  /** 1 while building, less in a wave, when creatures matter more. */
  strength = 1
  private readonly batches: Batch[]
  private readonly spill: Spill
  private readonly view: View
  private readonly bornAt = new Map<number, number>()
  private readonly firedAt = new Map<number, number>()
  private leaving: { x: number; z: number; kind: number; since: number }[] = []

  constructor(models: Models, spill: Spill, view: View) {
    this.spill = spill
    this.view = view
    const material = stoneMaterial(spill)
    this.batches = SLATE_MODELS.map((name) => new Batch(models(name), material, MOST))
    this.meshes = this.batches.map(({ mesh }) => mesh)
  }

  reset(): void {
    this.bornAt.clear()
    this.firedAt.clear()
    this.leaving = []
  }

  /** Lets a new one come out of the floor, in `wait` seconds. */
  lay(anchor: number, wait = 0): void { this.bornAt.set(anchor, clock.value + wait) }
  /** Lets one sink that is about to be gone. */
  sink(anchor: number, kind: number): void {
    const [x, y] = middle(anchor)
    this.leaving.push({ x: worldX(x), z: worldZ(y), kind, since: clock.value })
  }
  light(anchor: number): void { this.firedAt.set(anchor, clock.value) }

  draw(dt: number, waving: boolean): void {
    const now = clock.value
    this.strength += ((waving ? 0.6 : 1) - this.strength) * Math.min(1, dt * 5)
    for (const batch of this.batches) batch.begin()
    for (const { anchor, x, z, kind, layer } of this.view.slates.all.values()) {
      const age = now - (this.bornAt.get(anchor) ?? -10)
      if (age < 0) continue
      const rise = Math.min(1, age / RISE)
      const size = 1 - 0.7 * (1 - rise) ** 3
      const born = age < 3 ? Math.exp(-age * 3) : 0
      const kick = Math.exp(-Math.max(0, now - (this.firedAt.get(anchor) ?? -10)) * 7)
      const glow = (0.34 + Math.sin(now * 1.4 + anchor) * 0.05) * this.strength + kick * 0.6 + born * 2
      this.put(x, LIFT + layer * LAYER, z, kind, size, glow, kindColors[kind]!, 1)
      const c = kindColors[kind]!
      const shine = 0.16 * this.strength + kick * 0.3 + born * 1.5
      this.spill.add(x, z, 1 + born, c.r * shine, c.g * shine, c.b * shine)
    }
    this.leaving = this.leaving.filter(({ since }) => now - since < RISE)
    for (const { x, z, kind, since } of this.leaving) {
      const left = 1 - (now - since) / RISE
      this.put(x, LIFT + LAYERS * LAYER, z, kind, left, 1 + (1 - left) * 2, kindColors[kind]!)
    }
    const { ghost } = this.view
    if (ghost) {
      const { anchor, kind, bad } = ghost
      const [x, y] = middle(anchor)
      // Over whatever is in its way.
      this.put(worldX(x), bad ? 0.62 : LIFT + LAYERS * LAYER, worldZ(y), kind, 1, 1 + Math.sin(now * 6) * 0.25, bad ? REFUSED : kindColors[kind]!)
    }
    for (const batch of this.batches) batch.end()
  }

  private put(x: number, y: number, z: number, kind: number, size: number, glow: number, own: THREE.Color, behind = 0): void {
    const which = kind - FIRST_SLATE
    const stone = which % 3 === 2 ? STONE_COMBINED : STONE
    this.batches[which]!.put(x, y, z, 0, size, size * FLAT, 0, 0, own.r, own.g, own.b, glow, stone.r, stone.g, stone.b, behind)
  }
}
