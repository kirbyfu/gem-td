// Many copies of one mesh in one draw call. A copy is 16 numbers, four vectors that a material reads with `copy`.
import * as THREE from 'three/webgpu'
import { attribute } from 'three/tsl'

const SIZE = 16
const NAMES = ['copyA', 'copyB', 'copyC', 'copyD'] as const
/** The four vectors of a copy, for materials. What they hold is up to the material. */
export const copy = NAMES.map((name) => attribute<'vec4'>(name, 'vec4')) as [ReturnType<typeof attribute<'vec4'>>, ReturnType<typeof attribute<'vec4'>>, ReturnType<typeof attribute<'vec4'>>, ReturnType<typeof attribute<'vec4'>>]

/** What both sorts of batch share: the mesh, and room for its copies. */
class Copies {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry>
  protected readonly data: Float32Array
  protected readonly buffer: THREE.InstancedInterleavedBuffer
  protected readonly capacity: number

  constructor(shape: THREE.BufferGeometry, material: THREE.Material, capacity: number) {
    this.capacity = capacity
    this.data = new Float32Array(capacity * SIZE)
    this.buffer = new THREE.InstancedInterleavedBuffer(this.data, SIZE)
    this.buffer.setUsage(THREE.DynamicDrawUsage)
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.setIndex(shape.index)
    for (const [name, one] of Object.entries(shape.attributes)) geometry.setAttribute(name, one)
    NAMES.forEach((name, i) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4)))
    this.mesh = new THREE.Mesh(geometry, material)
    // Copies are all over the board.
    this.mesh.frustumCulled = false
  }

  protected upload(from: number, count: number): void {
    this.buffer.addUpdateRange(from * SIZE, count * SIZE)
    this.buffer.needsUpdate = true
  }
}

/** Copies that are written anew each time they change, between `begin` and `end`. */
export class Batch extends Copies {
  private n = 0

  constructor(shape: THREE.BufferGeometry, material: THREE.Material, capacity: number, shadows = false) {
    super(shape, material, capacity)
    this.mesh.castShadow = shadows
    this.end()
  }

  begin(): void { this.n = 0 }

  put(
    a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number,
    i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number,
  ): void {
    if (this.n >= this.capacity) return
    const at = this.n++ * SIZE
    const to = this.data
    to[at] = a; to[at + 1] = b; to[at + 2] = c; to[at + 3] = d
    to[at + 4] = e; to[at + 5] = f; to[at + 6] = g; to[at + 7] = h
    to[at + 8] = i; to[at + 9] = j; to[at + 10] = k; to[at + 11] = l
    to[at + 12] = m; to[at + 13] = n; to[at + 14] = o; to[at + 15] = p
  }

  end(): void {
    this.mesh.geometry.instanceCount = this.n
    this.mesh.visible = this.n > 0
    if (this.n === 0) return
    this.buffer.clearUpdateRanges()
    this.upload(0, this.n)
  }
}

/**
 * Copies that are written once and then move by themselves: the material works out where they are from the time they
 * were born. A burst costs nothing after its first frame. The newest take the places of the oldest.
 */
export class Stream extends Copies {
  private next = 0
  private from = 0
  private fresh = 0

  constructor(shape: THREE.BufferGeometry, material: THREE.Material, capacity: number) {
    super(shape, material, capacity)
    this.mesh.geometry.instanceCount = capacity
    this.clear()
  }

  /** Where the next copy starts in `data`; write all 16 numbers there. */
  add(): number {
    const at = this.next
    this.next = (this.next + 1) % this.capacity
    this.fresh++
    return at * SIZE
  }
  get values(): Float32Array { return this.data }

  /** Sends what was added since the last time. */
  flush(): void {
    if (this.fresh === 0) return
    this.buffer.clearUpdateRanges()
    const count = Math.min(this.fresh, this.capacity)
    const start = count === this.capacity ? 0 : this.from
    const first = Math.min(count, this.capacity - start)
    this.upload(start, first)
    if (count > first) this.upload(0, count - first)
    this.from = this.next
    this.fresh = 0
  }

  clear(): void {
    // Born long ago: over.
    for (let i = 0; i < this.data.length; i += SIZE) this.data[i + 3] = -1e4
    this.next = this.from = 0
    this.fresh = this.capacity
    this.flush()
  }
}
