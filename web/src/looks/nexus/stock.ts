// Loads what art/ sculpted and baked, and draws many copies of one model with one call.
import * as THREE from 'three'
import { casts, LIGHT, shader, TURN } from './engine'
import { MASKED, maskOf, type Marked } from './outline'

const files = import.meta.glob<string>('../../../../build/art/nexus/*.{webp,bin,json}', { eager: true, query: '?url', import: 'default' })
const url = (name: string): string => files[`../../../../build/art/nexus/${name}`]!
export async function texture(name: string, color = false, repeat = false): Promise<THREE.Texture> {
  const t = await new THREE.TextureLoader().loadAsync(url(name))
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.anisotropy = 8
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}
interface Model {
  data: Uint16Array
  vertices: number
  index: Uint32Array
}
async function models(name: string): Promise<Record<string, Model>> {
  const [info, bytes] = await Promise.all([
    fetch(url(`${name}.json`)).then((r) => r.json() as Promise<Record<string, { at: number; vertices: number; index: number }>>),
    fetch(url(`${name}.bin`)).then((r) => r.arrayBuffer()),
  ])
  return Object.fromEntries(
    Object.entries(info).map(([id, { at, vertices, index }]) => [
      id,
      { data: new Uint16Array(bytes, at, vertices * 12), vertices, index: new Uint32Array(bytes, at + vertices * 24, index) },
    ]),
  )
}

/** Places everything as the shadow's material does. One for each of those. */
const flats = new WeakMap<THREE.Material, THREE.Material>()
function flat(depth: THREE.Material): THREE.Material | undefined {
  if (!(depth instanceof THREE.ShaderMaterial)) return undefined
  if (!flats.has(depth)) flats.set(depth, maskOf(depth.vertexShader, 'aPos.xz', depth.uniforms, depth.defines))
  return flats.get(depth)
}

/** Copies, each four times four numbers: place and size, turn as a quaternion, colour and flash, and four of the material's own. */
export class Batch implements Marked {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material>
  readonly data: Float32Array
  count = 0
  /** How many of them, from the first on, belong to new gems and are outlined. */
  marked = 0
  private readonly mask: THREE.Material | undefined
  private own: THREE.Material | undefined
  private readonly buffer: THREE.InstancedInterleavedBuffer
  private readonly shapes: THREE.InstancedBufferGeometry[]
  /** `simpler` are shapes for when it is small, and smaller. */
  constructor(source: THREE.BufferGeometry, material: THREE.Material, most: number, depth?: THREE.Material, ...simpler: (THREE.BufferGeometry | undefined)[]) {
    this.data = new Float32Array(most * 16)
    this.buffer = new THREE.InstancedInterleavedBuffer(this.data, 16)
    this.buffer.setUsage(THREE.DynamicDrawUsage)
    this.shapes = [source, ...simpler.filter((one) => one !== undefined)].map((from) => {
      const g = new THREE.InstancedBufferGeometry()
      g.index = from.index
      for (const [name, a] of Object.entries(from.attributes)) g.setAttribute(name, a)
      ;['aPos', 'aTurn', 'aTint', 'aAnim'].forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4)))
      g.instanceCount = 0
      return g
    })
    this.mesh = new THREE.Mesh(this.shapes[0]!, material)
    this.mesh.frustumCulled = false
    if (!depth) return
    casts(this.mesh, depth)
    this.mask = flat(depth)
    this.mesh.layers.enable(MASKED)
  }
  /** Whether it throws a shadow, if it can. */
  set shadow(on: boolean) {
    if (on) this.mesh.layers.enable(1)
    else this.mesh.layers.disable(1)
  }
  set far(on: boolean) { this.step = on ? 1 : 0 }
  /** Which of its shapes it has, from 0 on. */
  set step(to: number) { this.mesh.geometry = this.shapes[Math.min(to, this.shapes.length - 1)]! }
  begin(): void {
    this.count = this.marked = 0
  }
  /** Shows only the marked ones, flat, or all of them as they are. */
  masking(on: boolean): void {
    const { mesh, mask } = this
    if (!mask) return
    if (on) this.own = mesh.material
    mesh.material = on ? mask : this.own!
    mesh.geometry.instanceCount = on ? this.marked : this.count
    mesh.visible = mesh.geometry.instanceCount > 0
  }
  add(p: THREE.Vector3, size: number, q: THREE.Quaternion, c: { r: number; g: number; b: number }, flash = 0, a0 = 0, a1 = 0, a2 = 0, a3 = 0): void {
    const at = this.count * 16,
      d = this.data
    if (at >= d.length) return
    this.count++
    d[at] = p.x
    d[at + 1] = p.y
    d[at + 2] = p.z
    d[at + 3] = size
    d[at + 4] = q.x
    d[at + 5] = q.y
    d[at + 6] = q.z
    d[at + 7] = q.w
    d[at + 8] = c.r
    d[at + 9] = c.g
    d[at + 10] = c.b
    d[at + 11] = flash
    d[at + 12] = a0
    d[at + 13] = a1
    d[at + 14] = a2
    d[at + 15] = a3
  }
  end(): void {
    this.mesh.geometry.instanceCount = this.count
    this.mesh.visible = this.count > 0
    this.buffer.clearUpdateRanges()
    this.buffer.addUpdateRange(0, this.count * 16)
    this.buffer.needsUpdate = true
  }
}

// Stone and bronze: aTint is the colour of its light, aAnim.x how bright that is, .z that it lies in the chasm,
// .w how much it is the blue-black basalt of the rocks.
// Beasts (RIG): aAnim is stride, how strongly, hurt (cracks), how far it has dissolved.
const COPY = /* glsl */ `
attribute vec3 pivot; attribute vec4 rig; attribute vec4 aPos, aTurn, aTint, aAnim; uniform float uTime;
varying vec3 vW, vRot, vL; varying vec2 vUv; varying vec4 vTint, vAnim; varying vec4 vTurn; ${TURN}
const float TAU = 6.2831853;
void place(out vec3 p) {
  p = position; vRot = vec3(0); vL = position;
#ifdef RIG
  float g = aAnim.x * TAU, k = aAnim.y, w = rig.z; vec3 a = vec3(0); float up = 0.0;
  if (rig.x > 0.5 && rig.x < 1.5) {
    // On the ground a leg goes back evenly, then it is lifted and thrown forwards.
    float s = fract(aAnim.x + rig.y), side = sign(pivot.x + 1e-5), stance = 0.62; float sweep = s < stance ? mix(1.0, -1.0, s / stance) : mix(-1.0, 1.0, smoothstep(stance, 1.0, s)); float high = s < stance ? 0.0 : sin((s - stance) / (1.0 - stance) * 3.14159);
    a.y = side * sweep * 0.34 * k; a.z = side * high * 0.42 * k; up = high * 0.03;
  } else if (rig.x < 2.5 && rig.x > 1.5) { float far = abs(p.x - pivot.x); a.z = rig.y * (0.05 + sin(g - far * WAVE) * 0.55 * k * min(1.0, 0.25 + far)); a.x = cos(g - far * WAVE) * 0.10 * k; }
  else if (rig.x > 2.5 && rig.x < 3.5) { a.x = sin(g * 2.0 + 0.6) * 0.05 * k; a.y = sin(uTime * 1.1 + aPos.x) * 0.09; }
  else if (rig.x > 3.5 && rig.x < 4.5) { a.y = sin(g + 1.0) * 0.16 * k + sin(uTime * 2.1 + aPos.z) * 0.07; a.x = sin(uTime * 1.6 + aPos.x) * 0.05; }
  else if (rig.x > 4.5) { a.y = rig.y * (sin(uTime * 3.3 + aPos.x * 3.0) * 0.12 + 0.06); a.x = sin(uTime * 2.3 + rig.y) * 0.06; }
  if (rig.x > 0.5) { a *= w; p = turn(p - pivot, a) + pivot; p.y += up * w; vRot = a; }
#endif
  vTurn = aTurn; p = spin(aTurn, p * aPos.w) + aPos.xyz;
}`
const VERTEX = `${COPY} void main() { vec3 p; place(p); vW = p; vUv = uv; vTint = aTint; vAnim = aAnim; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`
const FRAGMENT = /* glsl */ `
${LIGHT} ${TURN}
uniform sampler2D uColor, uNormal, uMask; uniform float uDark;
varying vec3 vW, vRot, vL; varying vec2 vUv; varying vec4 vTint, vAnim, vTurn;
#ifdef RIG
/** How far it is to the border between two plates of a broken shell. */
float cracks(vec3 x) { vec3 i = floor(x), f = x - i; float a = 9.0, b = 9.0; for (int k = 0; k < 27; k++) { vec3 g = vec3(float(k % 3), float((k / 3) % 3), float(k / 9)) - 1.0, c = i + g; vec3 h = fract(sin(vec3(dot(c, vec3(127.1, 311.7, 74.7)), dot(c, vec3(269.5, 183.3, 246.1)), dot(c, vec3(113.5, 271.9, 124.6)))) * 43758.55); vec3 r = g + h - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return sqrt(b) - sqrt(a); }
#endif
void main() {
  vec3 albedo = texture2D(uColor, vUv).rgb, mask = texture2D(uMask, vUv).rgb; vec3 n = normalize(texture2D(uNormal, vUv).rgb * 2.0 - 1.0), v = normalize(cameraPosition - vW), heat = vec3(0);
#ifdef RIG
  n = normalize(spin(vTurn, turn(n, vRot)));
  if (vAnim.w > 0.0) {
    // Shell burns away to embers from many places at once.
    float e = texture(uNoise3, vL * 1.7).r * 0.7 + texture(uNoise3, vL * 5.0).b * 0.3 + 0.02; float at = vAnim.w * 1.05; if (e < at) discard; float rim = smoothstep(0.10, 0.0, e - at); heat += mix(vTint.rgb, vec3(1.0, 0.75, 0.45), 0.5) * rim * rim * 5.0; albedo *= 1.0 - rim * 0.8;
  }
  // The wave's colour stains the plates, deeper where they are thick; worn ridges stay bone.
  float l = dot(albedo, vec3(0.34)); vec3 stain = vTint.rgb * vTint.rgb * (0.03 + l * 0.75) + vTint.rgb * l * 0.10; albedo = mix(albedo * 0.55, stain, mask.r * 0.88);
  float sun = sunAt(vW, n); vec3 c = lit(albedo * 0.72, 0.0, mask.b, n, vW, v, sun);
  // A wet sheen in a second colour along the edges, and light that comes through where the shell is thin.
  float nv = clamp(dot(n, v), 0.0, 1.0), rim = pow(1.0 - nv, 2.4); c += (vTint.rgb * vTint.rgb * 0.55 + vec3(0.07, 0.08, 0.10)) * rim * (0.35 + 0.5 * smoothstep(0.4, -0.6, n.z + n.x * 0.5)) * 0.85;
  c += vTint.rgb * mask.r * pow(max(dot(-uSun, v) * 0.4 + 0.6, 0.0), 2.0) * rim * 0.18;
  float beat = 0.80 + 0.20 * sin(uTime * 3.2 + vW.x * 2.0 - vL.z * 7.0); vec3 organ = (vTint.rgb * vTint.rgb * 0.5 + vTint.rgb * 0.75) * mix(1.15, 0.48, dot(vTint.rgb, vec3(0.25, 0.6, 0.15))); float deep = 0.55 + 0.45 * nv; heat += (organ * 1.9 + 0.05) * mask.g * beat * deep * (1.0 + vTint.a * 2.0);
  // Hurt: cracks through which the inside shows.
  if (vAnim.z > 0.01) { vec3 q = vL * 3.6 + (texture(uNoise3, vL * 1.3).rgb - 0.5) * 1.1; float r = cracks(q), wide = 0.03 + 0.055 * vAnim.z; float where_ = smoothstep(0.66 - vAnim.z * 0.36, 0.80 - vAnim.z * 0.34, texture(uNoise3, vL * 0.9 + 0.2).b); float line = smoothstep(wide, wide * 0.25, r) * where_; c *= 1.0 - smoothstep(wide * 3.0, wide, r) * where_ * 0.7; heat += mix(organ, vec3(1.2, 1.0, 0.8), 0.10) * line * (1.5 + vTint.a * 4.0); }
  c += vTint.rgb * vTint.a * (0.03 + rim * 0.8);
#else
  n = normalize(spin(vTurn, n));
  float sun = sunAt(vW, n); albedo *= mix(uDark, 1.0, mask.r); albedo = mix(albedo, dot(albedo, vec3(0.34)) * vec3(0.62, 0.86, 1.35), vAnim.w); vec3 c = lit(albedo, mask.r, mask.b, n, vW, v, sun);
  heat = vTint.rgb * mask.g * vAnim.x + mask.g * mask.g * vAnim.x * vAnim.x * 0.05 + vTint.rgb * vTint.a * (0.05 + 0.9 * albedo + 0.25 * pow(1.0 - max(dot(n, v), 0.0), 2.0)) * HEATED;
#endif
  #ifdef RIG
  gl_FragColor = vec4(c + heat, 1.0);
#else
  c += heat; c *= mix(1.0, smoothstep(-9.0, -1.0, vW.y) * 0.21, step(0.5, vAnim.z)); gl_FragColor = vec4(c, 1.0);
#endif
}`
export const depthOf = (vertex: string, defines: Record<string, unknown> = {}, uniforms = {}): THREE.ShaderMaterial =>
  shader(vertex, 'void main() {}', uniforms, { defines, colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 })

export class Baked {
  private readonly models: Record<string, Model>
  readonly material: THREE.ShaderMaterial
  readonly depth: THREE.ShaderMaterial
  private constructor(list: Record<string, Model>, material: THREE.ShaderMaterial, depth: THREE.ShaderMaterial) {
    this.models = list
    this.material = material
    this.depth = depth
  }
  static async load(name: string, rig = false, dark = 1): Promise<Baked> {
    const [list, ...maps] = await Promise.all([models(name), texture(`${name}-color.webp`, true), texture(`${name}-normal.webp`), texture(`${name}-mask.webp`)])
    const defines: Record<string, unknown> = rig ? { RIG: '', WAVE: '1.6' } : { HEATED: '1.0' }
    return new Baked(
      list,
      shader(VERTEX, FRAGMENT, { uColor: { value: maps[0] }, uNormal: { value: maps[1] }, uMask: { value: maps[2] }, uDark: { value: dark } }, { defines }),
      depthOf(VERTEX, defines),
    )
  }
  private readonly shapes = new Map<string, THREE.BufferGeometry>()
  batch(name: string, most: number, shadow = true): Batch {
    return new Batch(this.shape(name), this.material, most, shadow ? this.depth : undefined, this.shape(`${name}~`))
  }
  shape(name: string): THREE.BufferGeometry {
    const made = this.shapes.get(name)
    if (made) return made
    const { data, vertices, index } = this.models[name]!,
      half = THREE.DataUtils.fromHalfFloat
    const [position, uv, pivot, rig] = [new Float32Array(vertices * 3), new Uint16Array(vertices * 2), new Float32Array(vertices * 3), new Float32Array(vertices * 4)]
    for (let i = 0; i < vertices; i++) {
      const d = i * 12,
        h = (k: number): number => half(data[d + k]!)
      position.set([h(0), h(1), h(2)], i * 3)
      uv.set([data[d + 3]!, data[d + 4]!], i * 2)
      pivot.set([h(5), h(6), h(7)], i * 3)
      rig.set([h(8), h(9), h(10), 0], i * 4)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(position, 3))
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true))
    g.setAttribute('pivot', new THREE.BufferAttribute(pivot, 3))
    g.setAttribute('rig', new THREE.BufferAttribute(rig, 4))
    g.setIndex(new THREE.BufferAttribute(index, 1))
    this.shapes.set(name, g)
    return g
  }
}
