// Sparks, beams and rings that live for a moment. They sit in fixed arrays, so that a busy wave leaves no garbage.
import * as THREE from 'three/webgpu'
import { Batch } from './batch'
import { TILE, worldX, worldZ } from './board'

/** Records of `size` numbers in one array. The first number is the seconds left to live. */
class Pool {
  readonly data: Float32Array
  private readonly size: number
  count = 0

  constructor(size: number, capacity: number) {
    this.size = size
    this.data = new Float32Array(size * capacity)
  }

  /** Where a new record starts, or -1 when there is no room. */
  add(): number {
    const at = this.count * this.size
    if (at >= this.data.length) return -1
    this.count++
    return at
  }

  /** Takes `dt` off every life and drops the dead, whose places go to the last ones. */
  age(dt: number): void {
    for (let i = 0; i < this.count;) {
      const at = i * this.size
      this.data[at]! -= dt
      if (this.data[at]! > 0) i++
      else {
        this.count--
        this.data.copyWithin(at, this.count * this.size, (this.count + 1) * this.size)
      }
    }
  }
}

const SPARK = 12
const BEAM = 10
const RING = 9
const MAX_SPARKS = 1500
const MAX_BEAMS = 600
const MAX_RINGS = 300
const BEAM_LIFE = 0.14

export class Effects {
  /** life, full life, x, y, z, speed along each, size, colour */
  private readonly sparks = new Pool(SPARK, MAX_SPARKS)
  /** life, x, z, to x, to z, height, width, colour */
  private readonly beams = new Pool(BEAM, MAX_BEAMS)
  /** life, full life, x, z, from radius, to radius, colour */
  private readonly rings = new Pool(RING, MAX_RINGS)
  private readonly sparkBatch: Batch
  private readonly beamBatch: Batch
  private readonly ringBatch: Batch
  private readonly tint = new THREE.Color()

  constructor(scene: THREE.Scene) {
    this.sparkBatch = new Batch(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), MAX_SPARKS)
    this.beamBatch = new Batch(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false }), MAX_BEAMS)
    // Added to what is behind them, so fading to black fades them out.
    this.ringBatch = new Batch(
      new THREE.RingGeometry(0.91, 1, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true, opacity: 0.6, depthWrite: false }),
      MAX_RINGS,
    )
    scene.add(this.sparkBatch.mesh, this.beamBatch.mesh, this.ringBatch.mesh)
  }

  clear(): void { this.sparks.count = this.beams.count = this.rings.count = 0 }

  burst(column: number, row: number, height: number, color: THREE.Color, count: number, speed: number, size = 0.09): void {
    const d = this.sparks.data
    for (let i = 0; i < count; i++) {
      const at = this.sparks.add()
      if (at < 0) return
      const angle = Math.random() * Math.PI * 2
      const out = speed * (0.4 + Math.random() * 0.6)
      d[at] = d[at + 1] = 0.3 + Math.random() * 0.35
      d[at + 2] = worldX(column)
      d[at + 3] = height
      d[at + 4] = worldZ(row)
      d[at + 5] = Math.cos(angle) * out
      d[at + 6] = speed * (0.5 + Math.random())
      d[at + 7] = Math.sin(angle) * out
      d[at + 8] = size * (0.6 + Math.random() * 0.8)
      d[at + 9] = color.r
      d[at + 10] = color.g
      d[at + 11] = color.b
    }
  }

  ring(column: number, row: number, from: number, to: number, seconds: number, color: THREE.Color): void {
    const at = this.rings.add()
    if (at < 0) return
    const d = this.rings.data
    d[at] = d[at + 1] = seconds
    d[at + 2] = worldX(column)
    d[at + 3] = worldZ(row)
    d[at + 4] = from
    d[at + 5] = to
    d[at + 6] = color.r
    d[at + 7] = color.g
    d[at + 8] = color.b
  }

  beam(x: number, y: number, x2: number, y2: number, height: number, width: number, color: THREE.Color): void {
    const at = this.beams.add()
    if (at < 0) return
    const d = this.beams.data
    d[at] = BEAM_LIFE
    d[at + 1] = worldX(x)
    d[at + 2] = worldZ(y)
    d[at + 3] = worldX(x2)
    d[at + 4] = worldZ(y2)
    d[at + 5] = height
    d[at + 6] = width
    d[at + 7] = color.r
    d[at + 8] = color.g
    d[at + 9] = color.b
  }

  draw(dt: number): void {
    this.sparks.age(dt)
    this.beams.age(dt)
    this.rings.age(dt)

    this.sparkBatch.begin()
    let d = this.sparks.data
    for (let i = 0; i < this.sparks.count; i++) {
      const at = i * SPARK
      d[at + 6]! -= 14 * dt
      d[at + 2]! += d[at + 5]! * dt
      d[at + 3] = Math.max(0.05, d[at + 3]! + d[at + 6]! * dt)
      d[at + 4]! += d[at + 7]! * dt
      const size = d[at + 8]! * (d[at]! / d[at + 1]!)
      this.tint.setRGB(d[at + 9]!, d[at + 10]!, d[at + 11]!)
      this.sparkBatch.add(d[at + 2]!, d[at + 3]!, d[at + 4]!, size, size, size, d[at]! * 9, this.tint)
    }
    this.sparkBatch.end()

    this.beamBatch.begin()
    d = this.beams.data
    for (let i = 0; i < this.beams.count; i++) {
      const at = i * BEAM
      const dx = d[at + 3]! - d[at + 1]!
      const dz = d[at + 4]! - d[at + 2]!
      const thick = d[at + 6]! * (d[at]! / BEAM_LIFE)
      this.tint.setRGB(d[at + 7]!, d[at + 8]!, d[at + 9]!)
      this.beamBatch.add((d[at + 1]! + d[at + 3]!) / 2, d[at + 5]!, (d[at + 2]! + d[at + 4]!) / 2, Math.hypot(dx, dz), thick, thick, -Math.atan2(dz, dx), this.tint)
    }
    this.beamBatch.end()

    this.ringBatch.begin()
    d = this.rings.data
    for (let i = 0; i < this.rings.count; i++) {
      const at = i * RING
      const share = 1 - d[at]! / d[at + 1]!
      const size = d[at + 4]! + (d[at + 5]! - d[at + 4]!) * (1 - (1 - share) ** 3)
      const left = 1 - share
      this.tint.setRGB(d[at + 6]! * left, d[at + 7]! * left, d[at + 8]! * left)
      this.ringBatch.add(d[at + 2]!, TILE + 0.06, d[at + 3]!, size, 1, size, 0, this.tint)
    }
    this.ringBatch.end()
  }
}
