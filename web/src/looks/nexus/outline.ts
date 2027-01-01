// The one mark of the gems of a draft: a line of warm light round each, as it stands there, that fades outwards. The new gems alone are
// drawn once more, flat, into a mask; before the board's picture each then has a quad that looks up how far it is to its shape.
import * as THREE from 'three'
import { still } from './engine'

/** What a mask is made from: many copies of one model, the first `marked` of which belong to new gems. */
export interface Marked { masking(on: boolean): void }
/** Only what goes into the mask is on this layer as well. */
export const MASKED = 2
const MOST = 5
/** Seconds that it takes to come up once the gem has landed. */
const FADE = 0.3
/** The same for all types, so that it isn't taken for the colour of a gem. */
const WARM = new THREE.Color('#ffdc98')
/** How bright the line is, and the glow. */
const WARMTH = new THREE.Vector2(1.9, 1.15)

/** Place, strength and channel of the mask of each. Gems that stand side by side must not run into one. */
const uMarks = { value: Array.from({ length: MOST }, () => new THREE.Vector4(1e4, 1e4, 0, 0)) }
const HEAD = /* glsl */ `uniform vec4 uMarks[${MOST}]; flat varying vec4 vMark;
void markAt(vec2 at) { float best = 1e9; int own = 0; for (int i = 0; i < ${MOST}; i++) { vec2 to = uMarks[i].xy - at; float d = dot(to, to); if (d < best) { best = d; own = int(uMarks[i].w); } } vMark = vec4(own == 0, own == 1, own == 2, own == 3); }`
/** The flat material for a vertex shader with a plain `void main() {`; `origin` is where the copy stands. */
export const maskOf = (vertex: string, origin: string, uniforms: Record<string, THREE.IUniform>, defines: Record<string, unknown> = {}): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    vertexShader: vertex.replace('void main() {', `${HEAD}\nvoid main() { markAt(${origin});`), fragmentShader: 'flat varying vec4 vMark; void main() { gl_FragColor = vMark; }', uniforms: { ...uniforms, uMarks }, defines,
    side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  })

const VERTEX = /* glsl */ `uniform vec4 uMarks[${MOST}]; varying vec2 vUv; flat varying vec4 vPick; flat varying float vPower;
void main() {
  vec4 own = uMarks[int(position.z)], c = viewMatrix * vec4(own.x, 0.45, own.y, 1.0); c.xy += position.xy * vec2(1.0, 1.2); gl_Position = projectionMatrix * c;
  // As deep as the gem, a little nearer for the floor before it: what stands before the gem hides its outline too.
  vec4 near = projectionMatrix * (c + vec4(0.0, 0.0, 0.25, 0.0)); gl_Position.z = near.z / near.w * gl_Position.w;
  vUv = gl_Position.xy / gl_Position.w * 0.5 + 0.5; int k = int(own.w); vPick = vec4(k == 0, k == 1, k == 2, k == 3); vPower = own.z;
}`
const FRAGMENT = /* glsl */ `uniform sampler2D uMask; uniform vec2 uPixel; uniform float uLine, uReach; uniform vec3 uWarm; uniform vec2 uWarmth; varying vec2 vUv; flat varying vec4 vPick; flat varying float vPower;
float at(vec2 o, float blur) { return dot(textureLod(uMask, vUv + o * uPixel, blur), vPick); }
/** Whether this is a gap inside the gem, such as between rubble: a disc as wide that touches nothing of it doesn't fit there. Only the outside is lit. */
float gap() {
  float least = 1.0, wide = uReach * 0.3, blur = max(0.0, log2(wide * 0.4));
  for (int i = 0; i < 12; i++) { float a = float(i) * 0.5235988, most = 0.0; vec2 to = vec2(cos(a), sin(a)) * wide; for (int k = 0; k < 12; k++) { float b = float(k) * 0.5235988 + 0.26; most = max(most, at(to + vec2(cos(b), sin(b)) * wide * (k % 2 == 0 ? 0.95 : 0.5), blur)); } least = min(least, most); }
  return smoothstep(0.35, 0.65, least);
}
void main() {
  float in_ = at(vec2(0.0), 0.0), line = in_, near = 0.0, blur = max(0.0, log2(uReach / 3.0)); if (in_ > 0.995) discard;
  for (int i = 0; i < 16; i++) { float a = float(i) * 0.3926991; vec2 o = vec2(cos(a), sin(a)) * uLine; line = max(line, max(at(o, 0.0), at(o * 0.5, 0.0))); }
  for (int i = 0; i < 20; i++) { float a = float(i) * 2.3999632; vec2 o = vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / 20.0) * uReach; near += at(o, blur); }
  float open = line > 0.01 ? 1.0 - gap() : 1.0; line *= open;
  near = min(1.0, near / 20.0 * 2.0); float glow = near * sqrt(near) * open;
  gl_FragColor = vec4(uWarm * (line * uWarmth.x + glow * (1.0 - line) * uWarmth.y), max(line, glow * 0.5)) * (1.0 - in_) * vPower;
}`

export class Outline {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  /** How strong that of each new gem is, 0 to 1, by its anchor. */
  readonly strength = new Map<number, number>()
  /** One channel a gem, with soft edges. The smaller ones of it make the glow cheap. */
  readonly mask = new THREE.WebGLRenderTarget(4, 4, { samples: 4, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })

  constructor() {
    const quads = new THREE.BufferGeometry()
    quads.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: MOST }, (_, i) => [-1, -1, i, 1, -1, i, 1, 1, i, -1, 1, i]).flat(), 3))
    quads.setIndex(Array.from({ length: MOST }, (_, i) => [0, 1, 2, 0, 2, 3].map((corner) => i * 4 + corner)).flat())
    this.mesh = new THREE.Mesh(quads, new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { uMarks, uMask: { value: this.mask.texture }, uPixel: { value: new THREE.Vector2() }, uLine: { value: 1 }, uReach: { value: 1 }, uWarm: { value: WARM }, uWarmth: { value: WARMTH } },
      depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    }))
    this.mesh.frustumCulled = this.mesh.visible = false
    // After the gems and what lies on the floor, under the signs before them.
    this.mesh.renderOrder = 10
  }

  /** Takes the new gems of this frame. One that is still coming down has none yet. */
  show(gems: readonly { anchor: number; x: number; z: number; falling: boolean }[], dt: number): void {
    for (const anchor of this.strength.keys()) if (!gems.some((gem) => gem.anchor === anchor)) this.strength.delete(anchor)
    const marks = uMarks.value
    const channels = channelsOf(gems)
    for (let i = 0; i < MOST; i++) {
      const gem = gems[i]
      if (!gem) { marks[i]!.set(1e4, 1e4, 0, 0); continue }
      const strength = gem.falling ? 0 : still ? 1 : Math.min(1, (this.strength.get(gem.anchor) ?? 0) + dt / FADE)
      this.strength.set(gem.anchor, strength)
      marks[i]!.set(gem.x, gem.z, strength, channels[i]!)
    }
    this.mesh.geometry.setDrawRange(0, gems.length * 6)
    this.mesh.visible = gems.length > 0
  }

  /**
   * Draws the mask, as large as the picture that it is for, in which a tile has `tile` pixels and the page's own
   * pixel `own` of them. */
  paint(renderer: THREE.WebGLRenderer, models: THREE.Object3D, batches: Iterable<Marked>, camera: THREE.Camera, width: number, height: number, tile: number, own: number): void {
    if (!this.mesh.visible) return
    const { mask } = this
    // Also after the window or the share of pixels drawn has changed.
    mask.setSize(width, height)
    const { uPixel, uLine, uReach } = this.mesh.material.uniforms
    ;(uPixel!.value as THREE.Vector2).set(1 / width, 1 / height)
    uLine!.value = Math.max(2 * own, Math.min(3.5 * own, tile * 0.036))
    uReach!.value = Math.max(10 * own, tile * 0.2)
    const all = [...batches]
    for (const one of all) one.masking(true)
    const clear = renderer.getClearAlpha()
    const { layers } = camera
    const seen = layers.mask
    layers.set(MASKED)
    renderer.setClearAlpha(0)
    renderer.setRenderTarget(mask)
    renderer.clear(true, false, false)
    renderer.render(models, camera)
    renderer.setRenderTarget(null)
    renderer.setClearAlpha(clear)
    layers.mask = seen
    for (const one of all) one.masking(false)
  }
}

/** A channel for each: of five, the two that are farthest from each other share one. */
function channelsOf(gems: readonly { x: number; z: number }[]): number[] {
  const own = gems.map((_, i) => i)
  if (gems.length < MOST) return own
  let [far, a, b] = [0, 0, 1]
  for (let i = 0; i < MOST; i++) for (let j = i + 1; j < MOST; j++) {
    const d = Math.hypot(gems[i]!.x - gems[j]!.x, gems[i]!.z - gems[j]!.z)
    if (d > far) [far, a, b] = [d, i, j]
  }
  // All after the second move up.
  return own.map((i) => (i === b ? a : i > b ? i - 1 : i))
}
