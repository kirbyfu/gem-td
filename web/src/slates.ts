// The slates in the floor: which there are. They are towers of the simulation that take no room, so they stand in no cell
// and are looked up here.
import { worldX, worldZ } from './places'
import { FIRST_SLATE, middle, TOWER, type Sim } from './sim'

const LAYERS = 4

/** `layer`: slates that overlap lie on each other, from 0 at the bottom to 3. */
export interface Slate { anchor: number; x: number; z: number; kind: number; ready: boolean; moves: number; layer: number }

export class Slates {
  /** By anchor. */
  readonly all = new Map<number, Slate>()

  /** Call when `sim.towers` may have others than before. */
  read(sim: Sim): void {
    this.all.clear()
    for (let i = 0; i < sim.towerCount; i++) {
      const at = i * TOWER
      const kind = sim.towers[at + 1]!
      if (kind < FIRST_SLATE) continue
      const anchor = sim.towers[at]!
      const [x, y] = middle(anchor)
      const [wx, wz] = [worldX(x), worldZ(y)]
      const under = [...this.all.values()].filter((other) => Math.abs(other.x - wx) < 1 && Math.abs(other.z - wz) < 1).map(({ layer }) => layer)
      let layer = 0
      while (under.includes(layer) && layer < LAYERS - 1) layer++
      this.all.set(anchor, { anchor, x: wx, z: wz, kind, ready: sim.towers[at + 11] === 1, moves: sim.towers[at + 10]!, layer })
    }
  }

  /** The slate on a place given in tiles, of several the one whose middle is nearest, or -1. */
  find(x: number, y: number): number {
    let best = -1
    let nearest = 0.5
    for (const { anchor } of this.all.values()) {
      const [column, row] = middle(anchor)
      const off = Math.max(Math.abs(column - x), Math.abs(row - y))
      if (off < nearest) [best, nearest] = [anchor, off]
    }
    return best
  }
}
