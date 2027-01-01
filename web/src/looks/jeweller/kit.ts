// The models from tools/art/jeweller, and the one material that all metal, enamel and rock is made of.
import * as THREE from 'three'
import { shared, SHARED_GLSL } from './light'
import { MASKED, maskOf, type Marked } from './outline'

import settingsPack from '../../../../build/art/jeweller/settings.pack?url'
import settingsList from '../../../../build/art/jeweller/settings.json?url'
import specialsPack from '../../../../build/art/jeweller/specials.pack?url'
import specialsList from '../../../../build/art/jeweller/specials.json?url'
import creaturesPack from '../../../../build/art/jeweller/creatures.pack?url'
import creaturesList from '../../../../build/art/jeweller/creatures.json?url'
import rocksPack from '../../../../build/art/jeweller/rocks.pack?url'
import rocksList from '../../../../build/art/jeweller/rocks.json?url'
import piecesPack from '../../../../build/art/jeweller/pieces.pack?url'
import piecesList from '../../../../build/art/jeweller/pieces.json?url'
import toolsPack from '../../../../build/art/jeweller/tools.pack?url'
import toolsList from '../../../../build/art/jeweller/tools.json?url'
import detail from '../../../../build/art/jeweller/detail.webp?url'
import rock from '../../../../build/art/jeweller/rock.webp?url'
import rockN from '../../../../build/art/jeweller/rock-n.webp?url'
import marble from '../../../../build/art/jeweller/marble.webp?url'
import marbleR from '../../../../build/art/jeweller/marble-r.webp?url'
import walnut from '../../../../build/art/jeweller/walnut.webp?url'
import leather from '../../../../build/art/jeweller/leather.webp?url'
import leatherN from '../../../../build/art/jeweller/leather-n.webp?url'

const FILES = [[settingsPack, settingsList], [specialsPack, specialsList], [creaturesPack, creaturesList], [rocksPack, rocksList], [piecesPack, piecesList], [toolsPack, toolsList]] as const
const IMAGES = { detail, rock, 'rock-n': rockN, marble, 'marble-r': marbleR, walnut, leather, 'leather-n': leatherN }

interface Part { type: number; pivot: number[]; axis: number[]; phase: number; amp: number; parent: number }
export interface Stone { at: [number, number, number]; size: number; tilt: [number, number]; tint?: number }
interface Info { name: string; size: number; verts: number; tris: number; parts: Part[]; stones: Stone[]; at: number; index: number }
export interface Model { geometry: THREE.BufferGeometry; parts: Part[]; stones: Stone[]; size: number }

export const models = new Map<string, Model>()

export async function loadModels(): Promise<void> {
  await Promise.all(FILES.map(async ([pack, list]) => {
    const [infos, bytes] = await Promise.all([
      fetch(list).then((r) => r.json() as Promise<Info[]>),
      fetch(pack).then((r) => new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),
    ])
    for (const info of infos) {
      // Twelve bytes a vertex, as they come: the shader makes the places larger again.
      const at = (kind: typeof Int16Array | typeof Int8Array | typeof Uint8Array): THREE.InterleavedBuffer => new THREE.InterleavedBuffer(new kind(bytes, info.at, (info.verts * 12) / kind.BYTES_PER_ELEMENT), 12 / kind.BYTES_PER_ELEMENT)
      const geometry = new THREE.BufferGeometry()
      const [places, signs, plain] = [at(Int16Array), at(Int8Array), at(Uint8Array)]
      geometry.setAttribute('position', new THREE.InterleavedBufferAttribute(places, 3, 0, true))
      geometry.setAttribute('normal', new THREE.InterleavedBufferAttribute(signs, 3, 8, true))
      geometry.setAttribute('aMeta', new THREE.InterleavedBufferAttribute(plain, 2, 6))
      geometry.setAttribute('aOpen', new THREE.InterleavedBufferAttribute(plain, 1, 11, true))
      geometry.setIndex(new THREE.BufferAttribute(info.verts > 65535 ? new Uint32Array(bytes, info.index, info.tris * 3) : new Uint16Array(bytes, info.index, info.tris * 3), 1))
      models.set(info.name, { geometry, parts: info.parts, stones: info.stones, size: info.size })
    }
  }))
}

const loader = new THREE.TextureLoader()
const loading: Promise<unknown>[] = []
export const imagesLoaded = (): Promise<unknown> => Promise.all(loading)
const images = new Map<string, THREE.Texture>()
export function image(name: keyof typeof IMAGES, color = false): THREE.Texture {
  const known = images.get(name)
  if (known) return known
  let map!: THREE.Texture
  loading.push(new Promise((done, failed) => { map = loader.load(IMAGES[name], done, undefined, failed) }))
  images.set(name, map)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  if (color) map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return map
}

const PARTS = 32
const VERTEX_HEAD = /* glsl */`
attribute vec2 aMeta; attribute float aOpen; attribute vec4 iColor; attribute vec4 iMotion; uniform float uSize;
uniform vec4 uPartA[${PARTS}]; uniform vec4 uPartB[${PARTS}]; uniform vec4 uPartC[${PARTS}]; uniform float uClock;
varying vec3 vLocal; varying vec3 vLocalN; varying vec3 vWorld; flat varying float vMat; varying float vAo; flat varying vec4 vPaint;
mat3 about(vec3 u, float a) { float c = cos(a), s = sin(a), t = 1.0 - c; return mat3(t*u.x*u.x+c, t*u.x*u.y+s*u.z, t*u.x*u.z-s*u.y, t*u.x*u.y-s*u.z, t*u.y*u.y+c, t*u.y*u.z+s*u.x, t*u.x*u.z+s*u.y, t*u.y*u.z-s*u.x, t*u.z*u.z+c); }
// iMotion: stride (or beat of the wings), time of its own, where it aims, how far it is open (below 0: by itself).
void moveParts(inout vec3 p, inout vec3 n) {
  int i = int(aMeta.y + 0.5);
  for (int k = 0; k < 3; k++) {
    if (i == 0) break;
    int type = int(uPartA[i].w + 0.5); float amp = uPartC[i].x, turn = 6.2831853 * (iMotion.x + uPartB[i].w), a = 0.0;
    if (type == 1) a = amp * (uClock + iMotion.y);
    else if (type == 2) a = amp * sin(turn);
    else if (type == 3) a = amp * max(0.0, -cos(turn));
    else if (type == 4) a = -amp * 0.7 * max(0.0, -cos(turn));
    else if (type == 5) a = amp * (sin(turn) + 0.25);
    else if (type == 6) a = iMotion.w >= 0.0 ? amp * iMotion.w : amp * sin(6.2831853 * (uClock * 0.6 + uPartB[i].w + iMotion.y * 0.37));
    else if (type == 7) a = iMotion.z;
    mat3 r = about(uPartB[i].xyz, a);
    p = r * (p - uPartA[i].xyz) + uPartA[i].xyz; n = r * n;
    i = int(uPartC[i].y + 0.5);
  }
}`

/** By material: colour, how metallic, how rough. The order of kit.py. */
const TABLE: [string, number, number][] = [
  ['#c7a163', 1, 0.3], ['#f7ce86', 1, 0.2], ['#eceae6', 1, 0.2], ['#3b3c42', 1, 0.42], ['#ffffff', 1, 0.3], ['#0b0b0e', 0, 0.22], ['#6f4f40', 1, 0.36],
  ['#efe6d2', 0, 0.25], ['#d9dcee', 0, 0.1], ['#ffffff', 0, 0.9], ['#27408c', 1, 0.24], ['#b3121f', 0, 0.06], ['#d9a88e', 1, 0.24], ['#a8c4d0', 0.5, 0.08],
]
const list = (of: (one: [string, number, number]) => string): string => TABLE.map(of).join(', ')
const vec = (hex: string): string => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})` }

const FRAGMENT_HEAD = /* glsl */`
varying vec3 vLocal; varying vec3 vLocalN; varying vec3 vWorld; flat varying float vMat; varying float vAo; flat varying vec4 vPaint;
uniform sampler2D tDetail; uniform sampler2D tRock; uniform sampler2D tRockN;
${SHARED_GLSL}
const vec3 KIT[14] = vec3[14](${list(([c]) => vec(c))});
const float KIT_METAL[14] = float[14](${list(([, m]) => m.toFixed(3))});
const float KIT_ROUGH[14] = float[14](${list(([, , r]) => r.toFixed(3))});
vec3 tri(sampler2D t, vec3 p, vec3 n) { vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z; return texture2D(t, p.zy).rgb * w.x + texture2D(t, p.xz).rgb * w.y + texture2D(t, p.xy).rgb * w.z; }
vec3 triN(sampler2D t, vec3 p, vec3 n) {
  vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
  vec2 x = texture2D(t, p.zy).xy * 2.0 - 1.0, y = texture2D(t, p.xz).xy * 2.0 - 1.0, z = texture2D(t, p.xy).xy * 2.0 - 1.0;
  return vec3(0.0, x.y, x.x) * w.x + vec3(y.x, 0.0, y.y) * w.y + vec3(z.x, z.y, 0.0) * w.z;
}
float gMask;
`

const LUXURY = { tDetail: { value: null as THREE.Texture | null }, tRock: { value: null as THREE.Texture | null }, tRockN: { value: null as THREE.Texture | null } }
export function loadTextures(): void {
  LUXURY.tDetail.value = image('detail')
  LUXURY.tRock.value = image('rock', true)
  LUXURY.tRockN.value = image('rock-n')
}

function partUniforms(parts: Part[]): Record<string, THREE.IUniform> {
  const [a, b, c] = [0, 1, 2].map(() => Array.from({ length: PARTS }, () => new THREE.Vector4())) as [THREE.Vector4[], THREE.Vector4[], THREE.Vector4[]]
  parts.slice(0, PARTS).forEach((part, i) => {
    a[i]!.set(part.pivot[0]!, part.pivot[1]!, part.pivot[2]!, part.type)
    b[i]!.set(part.axis[0]!, part.axis[1]!, part.axis[2]!, part.phase)
    c[i]!.set(part.amp, part.parent, 0, 0)
  })
  if (parts.length > PARTS) throw new Error('too many moving parts')
  return { uPartA: { value: a }, uPartB: { value: b }, uPartC: { value: c } }
}

/** `rock` leaves out what only metal needs, and the other way round. */
function material({ parts, size }: Model, rock: boolean): [THREE.MeshPhysicalMaterial, THREE.MeshDepthMaterial, THREE.ShaderMaterial] {
  const own = { ...partUniforms(parts), uClock: shared.uTime, uSize: { value: size } }
  const vertex = (shader: { vertexShader: string; uniforms: Record<string, THREE.IUniform> }, depth: boolean): void => {
    Object.assign(shader.uniforms, own)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 movedP = position * uSize; moveParts(movedP, objectNormal);')
      .replace('#include <begin_vertex>', depth ? 'vec3 transformed = position * uSize; { vec3 unused = vec3(0.0); moveParts(transformed, unused); }' : /* glsl */`vec3 transformed = movedP;
        vLocal = position * uSize; vLocalN = normal; vMat = aMeta.x; vAo = aOpen; vPaint = iColor;`)
      .replace('#include <project_vertex>', depth ? '#include <project_vertex>' : '#include <project_vertex>\nvWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;')
  }
  const main = new THREE.MeshPhysicalMaterial({ clearcoat: rock ? 0 : 1, clearcoatRoughness: 0.08, metalness: 1, roughness: 1 })
  main.onBeforeCompile = (shader) => {
    vertex(shader, false)
    Object.assign(shader.uniforms, shared, LUXURY)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`)
      .replace('#include <color_fragment>', /* glsl */`
        int kind = int(vMat + 0.5);
        diffuseColor.rgb = KIT[kind];
        float flash = mod(vPaint.a, 4.0); int state = int(floor(vPaint.a / 4.0) + 0.5);
        float kitMetal = KIT_METAL[kind], kitRough = KIT_ROUGH[kind], coat = 0.0;
        vec3 bump = vec3(0.0);
        ${rock ? /* glsl */`
        if (kind == 9) {
          vec3 q = vWorld * 0.42;
          vec3 stone = tri(tRock, q, vLocalN);
          float grey = dot(stone, vec3(0.4, 0.45, 0.15));
          // Dark basalt: a rock fills a square and then keeps quiet beside gems and creatures. The tool warms the ones it would clear.
          vec3 body = mix(vec3(grey), stone, 0.12) * vec3(0.86, 0.95, 1.1);
          float vein = abs(sin(vWorld.x * 1.9 + vWorld.y * 3.0 + sin(vWorld.z * 1.6 + vWorld.x * 0.5) * 1.2));
          float quartz = (1.0 - smoothstep(0.0, 0.10, vein)) * smoothstep(0.3, 0.6, stone.g + 0.2) * 0.5;
          diffuseColor.rgb = mix(body * 0.095, vec3(0.12, 0.125, 0.14), quartz) * vPaint.rgb;
          kitRough = mix(0.8, 0.28, quartz);
          bump = triN(tRockN, q, vLocalN) * 1.25 * (1.0 - quartz * 0.6);
        } else { float g = clamp(vLocal.y * 2.2 - 0.25, 0.0, 1.0); diffuseColor.rgb = mix(vec3(0.10, 0.09, 0.13), vec3(0.34, 0.33, 0.4), g); }`
        : /* glsl */`
        vec3 worn = tri(tDetail, vLocal * 0.9, vLocalN);
        if (kind == 4) {
          // Enamel over engine-turned silver: the ground glitters in waves under coloured glass.
          float far = length(vLocal.xz), round = atan(vLocal.x, vLocal.z + 0.35);
          float fine = clamp(1.0 - fwidth(round * 46.0) * 0.7, 0.0, 1.0);
          float wave = sin(round * 46.0 + sin(far * 60.0) * 0.9);
          vec3 around = normalize(cross(vLocalN, vec3(0.0, 1.0, 0.2)) + 0.0001);
          bump = around * wave * 0.32 * fine;
          diffuseColor.rgb = vPaint.rgb * (0.86 + 0.14 * wave * fine);
          kitRough = 0.34; coat = 1.0;
        } else {
          kitRough = clamp(kitRough + (worn.r - 0.35) * 0.22 + worn.g * 0.22, 0.05, 1.0);
          diffuseColor.rgb *= 1.0 - worn.b * 0.12;
          // Tarnish keeps to the corners.
          if (kitMetal > 0.5) { float deep = 1.0 - smoothstep(0.25, 0.8, vAo); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.34, 0.27, 0.22), deep * 0.8); kitRough = mix(kitRough, 0.6, deep * 0.6); }
          if (kind == 13) { diffuseColor.rgb = mix(vec3(0.03, 0.045, 0.06), vPaint.rgb, 0.3) * (0.7 + 0.6 * worn.b); kitMetal = 0.6; coat = 1.0; }
          if (kind == 5 || kind == 11) coat = 0.6;
        }
        vec3 heat = vec3(0.0);
        if (state > 0) {
          vec3 spots = tri(tDetail, vLocal * 1.7 + 0.3, vLocalN); float patchy = spots.r * 0.7 + spots.b * 0.5;
          if ((state & 1) != 0) { float rime = smoothstep(0.35, 0.8, patchy + vLocalN.y * 0.3 - 0.1); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.26, 0.42, 0.62), rime * (kind == 4 ? 0.22 : 0.7)); kitMetal *= 1.0 - rime * 0.45; kitRough = mix(kitRough, 0.55, rime); coat *= 1.0 - rime * 0.7; }
          if ((state & 2) != 0) { float rust = smoothstep(0.65, 0.9, patchy + (1.0 - vAo) * 0.7); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.42, 0.33), rust * 0.7); kitMetal *= 1.0 - rust; kitRough = mix(kitRough, 0.9, rust); coat *= 1.0 - rust; }
          if ((state & 4) != 0) heat = vec3(1.3, 0.26, 0.03) * smoothstep(0.75, 1.05, patchy + (1.0 - vAo) * 0.7) * (0.7 + 0.3 * sin(uTime * 9.0 + vLocal.x * 20.0));
        }`}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = kitRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = kitMetal;')
      .replace('#include <normal_fragment_maps>', /* glsl */`
        normal = normalize(normal + (viewMatrix * vec4(bump, 0.0)).xyz);`)
      .replace('#include <clearcoat_normal_fragment_begin>', rock ? '' : 'vec3 clearcoatNormal = nonPerturbedNormal;')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${rock ? '' : 'material.clearcoat = coat;'}`)
      .replace('#include <aomap_fragment>', /* glsl */`
        float open = vAo * vAo;
        reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= mix(open, 1.0, 0.15);
        reflectedLight.directDiffuse *= mix(0.45, 1.0, vAo); reflectedLight.directSpecular *= mix(0.3, 1.0, vAo);
        `)
      .replace('#include <opaque_fragment>', /* glsl */`
        outgoingLight *= lampPool(vWorld);
        vec3 worldN = inverseTransformDirection(normal, viewMatrix);
        outgoingLight += glowLight(vWorld, worldN) * (diffuseColor.rgb * 0.62 + 0.012) * vAo;
        ${rock ? '' : 'if (kind == 4) outgoingLight += vPaint.rgb * 0.05 + (vPaint.rgb * 0.7 + 0.3) * flash * 1.2; else outgoingLight += vec3(1.0, 0.9, 0.8) * flash * 0.5; if (kind == 11) outgoingLight += vec3(0.35, 0.02, 0.02) * (0.4 + flash); outgoingLight += heat;'}
        #include <opaque_fragment>`)
  }
  main.customProgramCacheKey = () => `kit-${rock}`
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking })
  depth.onBeforeCompile = (shader) => vertex(shader, true)
  depth.customProgramCacheKey = () => 'kit-depth'
  const mask = maskOf(/* glsl */`${VERTEX_HEAD}
    void main() { vec3 p = position * uSize, unused = vec3(0.0); moveParts(p, unused); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0); }`, 'instanceMatrix[3].xz', own)
  return [main, depth, mask]
}

/** All copies of one model. */
export class Batch implements Marked {
  readonly mesh: THREE.InstancedMesh
  readonly model: Model
  private readonly color: THREE.InstancedBufferAttribute
  private readonly motion: THREE.InstancedBufferAttribute
  count = 0
  /** How many of them, from the first on, belong to new gems and are outlined. */
  marked = 0
  private readonly main: THREE.Material
  private readonly mask: THREE.Material

  constructor(name: string, most: number, { rock = false, shadows = true } = {}) {
    this.model = models.get(name)!
    if (!this.model) throw new Error(`no model ${name}`)
    const geometry = new THREE.BufferGeometry()
    for (const [key, value] of Object.entries(this.model.geometry.attributes)) geometry.setAttribute(key, value)
    geometry.setIndex(this.model.geometry.index)
    this.color = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4)
    this.motion = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4)
    geometry.setAttribute('iColor', this.color)
    geometry.setAttribute('iMotion', this.motion)
    const [main, depth, mask] = material(this.model, rock)
    this.main = main
    this.mask = mask
    this.mesh = new THREE.InstancedMesh(geometry, main, most)
    this.mesh.customDepthMaterial = depth
    this.mesh.frustumCulled = false
    this.mesh.layers.enable(MASKED)
    this.mesh.castShadow = this.mesh.receiveShadow = shadows
    this.mesh.count = 0
    for (const one of [this.mesh.instanceMatrix, this.color, this.motion]) one.setUsage(THREE.DynamicDrawUsage)
  }

  begin(): void { this.count = this.marked = 0 }
  /** Shows only the marked ones, flat, or all of them as they are. */
  masking(on: boolean): void {
    const { mesh } = this
    mesh.material = on ? this.mask : this.main
    mesh.count = on ? this.marked : this.count
    mesh.visible = mesh.count > 0
  }
  put(matrix: THREE.Matrix4, r = 1, g = 1, b = 1, flash = 0, gait = 0, own = 0, aim = 0, open = -1): void {
    if (this.count >= this.mesh.instanceMatrix.count) return
    const at = this.count++
    matrix.toArray(this.mesh.instanceMatrix.array, at * 16)
    this.color.setXYZW(at, r, g, b, flash)
    this.motion.setXYZW(at, gait, own, aim, open)
  }
  end(): void {
    this.mesh.count = this.count
    this.mesh.visible = this.count > 0
    if (this.count === 0) return
    for (const one of [this.mesh.instanceMatrix, this.color, this.motion]) {
      one.clearUpdateRanges()
      one.addUpdateRange(0, this.count * one.itemSize)
      one.needsUpdate = true
    }
  }
}
