import * as THREE from 'three/webgpu'

/** Many copies of one mesh, rewritten every frame between `begin` and `end`. */
export class Batch {
  readonly mesh: THREE.InstancedMesh
  private n = 0
  private readonly matrices: Float32Array
  private readonly colors: Float32Array

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, capacity: number, shadows = false) {
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity)
    this.mesh.frustumCulled = false
    this.mesh.castShadow = shadows
    this.mesh.receiveShadow = shadows
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3)
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
    this.matrices = this.mesh.instanceMatrix.array as Float32Array
    this.colors = this.mesh.instanceColor.array as Float32Array
    this.end()
  }

  begin(): void { this.n = 0 }

  /** Adds a copy turned by `yaw` around the vertical axis. */
  add(x: number, y: number, z: number, sx: number, sy: number, sz: number, yaw: number, color: THREE.Color): void {
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    this.write(c * sx, 0, -s * sx, 0, sy, 0, s * sz, 0, c * sz, x, y, z, color)
  }

  /** Adds a copy facing the camera: `right` and `up` are its axes on screen. */
  addFacing(x: number, y: number, z: number, sx: number, sy: number, right: THREE.Vector3, up: THREE.Vector3, color: THREE.Color): void {
    this.write(right.x * sx, right.y * sx, right.z * sx, up.x * sy, up.y * sy, up.z * sy, 0, 0, 1, x, y, z, color)
  }

  end(): void {
    this.mesh.count = this.n
    this.mesh.visible = this.n > 0
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.instanceColor!.needsUpdate = true
  }

  private write(
    a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number,
    x: number, y: number, z: number, color: THREE.Color,
  ): void {
    if (this.n * 16 >= this.matrices.length) return
    const m = this.matrices
    const at = this.n * 16
    m[at] = a; m[at + 1] = b; m[at + 2] = c; m[at + 3] = 0
    m[at + 4] = d; m[at + 5] = e; m[at + 6] = f; m[at + 7] = 0
    m[at + 8] = g; m[at + 9] = h; m[at + 10] = i; m[at + 11] = 0
    m[at + 12] = x; m[at + 13] = y; m[at + 14] = z; m[at + 15] = 1
    color.toArray(this.colors, this.n * 3)
    this.n++
  }
}
