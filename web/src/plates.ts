// The square that each gem and rock blocks, as a plate on the ground: lighter than the floor, with a bright rim where
// it borders free cells and a thin seam where it borders another, so that a wall reads as one shape. A new gem has a
// dark plate with a pale frame instead, all within its square.
import * as THREE from 'three/webgpu'
import { abs, distance, Fn, float, floor, fwidth, If, max, min, mix, mod, positionGeometry, select, smoothstep, uniform, varying, vec2, vec3, vec4 } from 'three/tsl'
import { Batch, copy } from './batch'
import { worldX, worldZ } from './board'
import type { Float, Spill, Vec3 } from './light'
import { aside, steppedBack } from './materials'
import { anchorOf, CELLS, HEIGHT, middle, What, whatOf, WIDTH } from './sim'

const STONE = new THREE.Color('#8d857a')
/** Just above the ground, so that it hides it. */
const LIFT = 0.012

/** Between the frame of a new gem and the edge of its plate, in tiles. */
const GAP = 0.015
/** Off the board. */
export const NOWHERE = 1e4

/** The cells beside a tile, two for each quarter of it: across its left or right side, then its upper or lower one. */
const BESIDE = [[-1, 0], [0, -1], [2, 0], [1, -1], [-1, 1], [0, 2], [2, 1], [1, 2]] as const

export class Plates {
  readonly mesh: THREE.Mesh
  /** 1 while building, less in a wave, when creatures matter more. */
  readonly strength = uniform(1)
  /** Where the new gem lies that is pointed out, on the ground. */
  readonly picked = uniform(new THREE.Vector2(NOWHERE, NOWHERE))
  private readonly batch: Batch

  /** Copy: x, z, what it is, sides that border free cells as bits; colour, unused. */
  constructor(spill: Spill) {
    const [place, tint] = copy
    const material = new THREE.MeshBasicNodeMaterial()
    material.positionNode = vec3(positionGeometry.x.add(place.x), LIFT, positionGeometry.z.add(place.y))
    const p = varying(positionGeometry.xz)
    const what = varying(place.z)
    const bits = varying(place.w)
    const own = varying(tint.rgb)
    const chosen = varying(select(distance(place.xy, this.picked).lessThan(0.1), 1, 0))
    const world = varying(vec3(positionGeometry.x.add(place.x), 0, positionGeometry.z.add(place.y)))
    material.colorNode = Fn(() => {
      const quarter = select(p.x.greaterThan(0), 1, 0).add(select(p.y.greaterThan(0), 2, 0))
      const pair = floor(bits.add(0.5).div(float(4).pow(quarter)))
      const free = vec2(mod(pair, 2), mod(floor(pair.div(2)), 2))
      const near = float(0.5).sub(abs(p)).toVar()
      const soft = max(fwidth(p.x), fwidth(p.y)).toVar()
      /** 1 within `wide` of a side. */
      const along = (side: THREE.Node<'float'>, wide: number): THREE.Node<'float'> => smoothstep(float(wide).add(soft.mul(0.5)), float(wide).sub(soft.mul(0.5)), side)
      const seen = vec3(0).toVar()
      If(abs(what.sub(What.Drafted)).lessThan(0.5), () => {
        // The frame is heavier at its corners, which a gem seldom hides. All frames are nearly the same pale tone: one
        // look to search for finds all of them, where five colours among the colours of a maze find none.
        const side = min(near.x, near.y)
        const wide = select(max(near.x, near.y).lessThan(0.25), 0.12, 0.06).add(chosen.mul(0.035)).add(GAP)
        const half = soft.mul(0.5)
        const frame = smoothstep(half.negate(), half, side.sub(GAP)).mul(smoothstep(half, half.negate(), side.sub(wide)))
        const tone = mix(own, vec3(1, 0.88, 0.66), chosen.mul(0.15).add(0.7)).mul(chosen.mul(0.16).add(0.72))
        seen.assign(mix(own.mul(chosen.mul(0.2).add(0.06)), tone, frame))
      }).Else(() => {
        const rim = max(along(near.x, 0.07).mul(free.x), along(near.y, 0.07).mul(free.y))
        const seam = max(along(near.x, 0.025).mul(free.x.oneMinus()), along(near.y, 0.025).mul(free.y.oneMinus()))
        const quiet = this.strength
        const plate = own.mul(0.36).mul(mix(float(0.55), float(1), quiet)).mul(seam.mul(-0.6).add(1))
        const edge = mix(own, vec3(1, 0.93, 0.8), 0.45).mul(mix(float(0.3), float(0.8), quiet))
        const light = spill.at(world as unknown as Vec3).rgb.min(1).mul(0.12)
        seen.assign(steppedBack(mix(plate.add(light), edge, rim) as unknown as Vec3, aside as unknown as Float))
      })
      return vec4(seen, 1)
    })()
    this.batch = new Batch(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, CELLS / 4)
    this.mesh = this.batch.mesh
    // Before the floor, which then needs no shading where a plate hides it.
    this.mesh.renderOrder = -1
  }

  /** Lays the plates for a board. `tint` answers the colour of what stands on an anchor. */
  set(cells: Uint32Array, tint: (anchor: number, out: THREE.Color) => THREE.Color | undefined): void {
    const own = new THREE.Color()
    this.batch.begin()
    for (let at = 0; at < CELLS; at++) {
      const what = whatOf(cells[at]!)
      if (what === What.Empty || anchorOf(cells, at) !== at) continue
      const [column, row] = [at % WIDTH, Math.floor(at / WIDTH)]
      let bits = 0
      BESIDE.forEach(([dx, dy], i) => {
        const [x, y] = [column + dx, row + dy]
        if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT || whatOf(cells[y * WIDTH + x]!) === What.Empty) bits |= 1 << i
      })
      own.copy(STONE)
      const c = tint(at, own) ?? own
      const [x, y] = middle(at)
      this.batch.put(worldX(x), worldZ(y), what, bits, c.r, c.g, c.b, 0, 0, 0, 0, 0, 0, 0, 0, 0)
    }
    this.batch.end()
  }
}
