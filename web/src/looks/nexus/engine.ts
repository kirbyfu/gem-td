// The renderer and what every shader here shares. The key light is faint; what makes the picture are lamps: any number of small
// lights, drawn from above into a map that every surface reads, with the shadows that the columns throw in it.
import * as THREE from 'three'
import { COLUMNS, ROWS } from '../../sim'

export const lin = (r: number, g: number, b: number): THREE.Color => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace)
export const paint = (hex: string): THREE.Color => new THREE.Color(hex)
export type RGB = { r: number; g: number; b: number }
/** For those who asked their system for less motion. */
export const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const u = <T>(value: T): { value: T } => ({ value })

export const SUN = new THREE.Vector3(-0.6, 0.72, -0.34).normalize()
export const shared = {
  uTime: u(0),
  uSun: u(SUN),
  uKey: u(lin(1.26, 1.22, 1.17)),
  uShadow: u<THREE.Texture | null>(null),
  uShadowM: u(new THREE.Matrix4()),
  uShadowPixel: u(1 / 2048),
  uNoise: u<THREE.Texture | null>(null),
  uNoise3: u<THREE.Texture | null>(null),
  uLamp: u<THREE.Texture | null>(null),
  uLampWay: u<THREE.Texture | null>(null),
  uLampAt: u(new THREE.Vector4(0, 0, 14, 10)),
  uBlock: u<THREE.Texture | null>(null),
  /** How far everything but the new gems has stepped back while there are any to choose from, 0 to 1. */
  uAside: u(0),
}

/** Noise that repeats: four different ones in the four channels, soft in r and g, finer in b, cells in a. */
function noises(): void {
  let state = 77
  const random = (): number => {
    state = Math.imul(state ^ (state >>> 15), state | 1)
    state ^= state + Math.imul(state ^ (state >>> 7), state | 61)
    return ((state ^ (state >>> 14)) >>> 0) / 4294967296
  }
  const layer = (size: number, cells: number, deep: number): Float32Array => {
    const grid = Float32Array.from({ length: cells ** (deep ? 3 : 2) }, random),
      out = new Float32Array(deep ? size ** 3 : size * size)
    const at = (x: number, y: number, z: number): number => grid[(x % cells) + (y % cells) * cells + (deep ? (z % cells) * cells * cells : 0)]!
    const s = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10),
      mix = (a: number, b: number, t: number): number => a + (b - a) * t
    for (let i = 0; i < out.length; i++) {
      const [px, py, pz] = [((i % size) / size) * cells, ((Math.floor(i / size) % size) / size) * cells, (Math.floor(i / size / size) / size) * cells]
      const [x, y, z] = [Math.floor(px), Math.floor(py), Math.floor(pz)],
        [fx, fy, fz] = [s(px - x), s(py - y), s(pz - z)]
      const flat = (z: number): number => mix(mix(at(x, y, z), at(x + 1, y, z), fx), mix(at(x, y + 1, z), at(x + 1, y + 1, z), fx), fy)
      out[i] = deep ? mix(flat(z), flat(z + 1), fz) : flat(0)
    }
    return out
  }
  const make = (size: number, deep: boolean): Uint8Array => {
    const sum = (steps: [number, number][]): Float32Array => {
      const parts = steps.map(([c, w]) => [layer(size, c, deep ? 1 : 0), w] as const),
        out = new Float32Array(parts[0]![0].length)
      let [lo, hi] = [9, -9]
      for (let i = 0; i < out.length; i++) {
        out[i] = parts.reduce((t, [p, w]) => t + p[i]! * w, 0)
        lo = Math.min(lo, out[i]!)
        hi = Math.max(hi, out[i]!)
      }
      return out.map((v) => (v - lo) / (hi - lo))
    }
    const four = deep
      ? [
          sum([
            [4, 0.55],
            [8, 0.3],
            [16, 0.15],
          ]),
          sum([
            [4, 0.55],
            [8, 0.3],
            [16, 0.15],
          ]),
          sum([
            [8, 0.6],
            [16, 0.4],
          ]),
          sum([[32, 1]]),
        ]
      : [
          sum([
            [4, 0.5],
            [8, 0.27],
            [16, 0.14],
            [32, 0.09],
          ]),
          sum([
            [8, 0.5],
            [16, 0.3],
            [32, 0.2],
          ]),
          sum([
            [32, 0.5],
            [64, 0.5],
          ]),
          sum([[128, 1]]),
        ]
    const data = new Uint8Array(four[0]!.length * 4)
    four.forEach((one, k) =>
      one.forEach((v, i) => {
        data[i * 4 + k] = v * 255
      }),
    )
    return data
  }
  const flat = new THREE.DataTexture(make(256, false), 256, 256),
    deep = new THREE.Data3DTexture(make(32, true), 32, 32, 32)
  for (const t of [flat, deep]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.magFilter = THREE.LinearFilter
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.generateMipmaps = true
    t.needsUpdate = true
  }
  deep.wrapR = THREE.RepeatWrapping
  shared.uNoise.value = flat
  shared.uNoise3.value = deep
}

export const LIGHT = /* glsl */ `
precision highp sampler3D;
uniform float uTime, uShadowPixel, uAside; uniform vec3 uSun, uKey; uniform sampler2DShadow uShadow; uniform mat4 uShadowM; uniform sampler2D uNoise, uLamp, uLampWay; uniform sampler3D uNoise3; uniform vec4 uLampAt;
float sunAt(vec3 w, vec3 n) {
  vec3 p = (uShadowM * vec4(w + n * 0.045, 1.0)).xyz;
  if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) return 1.0;
  p.z -= 0.0012; float s = 0.0, r = uShadowPixel * 2.2;
  s += texture(uShadow, p) * 2.0; s += texture(uShadow, p + vec3(r, r * 0.4, 0)); s += texture(uShadow, p + vec3(-r, -r * 0.4, 0)); s += texture(uShadow, p + vec3(r * 0.4, -r, 0)); s += texture(uShadow, p + vec3(-r * 0.4, r, 0));
  return s / 6.0;
}
/** Many lights in one place end at a full colour, not at white. */
vec3 calm(vec3 c, float top) { float m = max(c.r, max(c.g, c.b)); return c * (top / (top + m)); }
vec2 lampSpot(vec2 w) { return (w - uLampAt.xy) / uLampAt.zw * vec2(0.5, -0.5) + 0.5; }
/** Light of the lamps round a place, and where most of it comes from. */
vec3 lampAt(vec3 w, vec3 n, out vec3 way) {
  vec2 q = lampSpot(w.xz + n.xz * 0.30); vec3 c = texture(uLamp, q).rgb; vec2 d = texture(uLampWay, q).rg / (dot(c, vec3(0.34)) + 0.004);
  way = normalize(vec3(d.x, 0.62 - w.y * 0.4, d.y)); return calm(c, 1.05) * smoothstep(3.0, 0.4, w.y) * smoothstep(-2.2, 0.0, w.y);
}
/** What shiny things see: night, one cool window up to the left, a thin warm strip to the right, embers low down. */
vec3 room(vec3 d, float soft) {
  float s = 0.03 + soft * 0.5; vec3 c = mix(vec3(0.010, 0.010, 0.010), vec3(0.066, 0.064, 0.062), smoothstep(-0.2, 1.0, d.y));
  vec3 a = normalize(vec3(-0.62, 0.70, -0.36)); vec2 p = vec2(dot(d, normalize(cross(a, vec3(0, 1, 0)))), dot(d, normalize(cross(cross(a, vec3(0, 1, 0)), a))));
  c += vec3(0.96, 0.95, 0.93) * 1.8 * step(0.0, dot(d, a)) * smoothstep(0.34 + s, 0.34 - s, abs(p.x)) * smoothstep(0.20 + s, 0.20 - s, abs(p.y)) / (1.0 + soft * 2.0);
  c += vec3(1.0, 0.80, 0.56) * 1.0 * smoothstep(0.05 + s * 0.8, 0.0, abs(d.x - 0.66 - d.y * 0.1)) * smoothstep(-0.1, 0.5, d.y) / (1.0 + soft * 2.0);
  c += vec3(0.66, 0.64, 0.62) * 0.5 * smoothstep(0.05 + s, 0.0, abs(d.z + 0.80)) * smoothstep(0.1, 0.5, d.y) / (1.0 + soft);
  return c;
}
/** Matte stone, bronze and shell under all of it. */
vec3 lit(vec3 albedo, float metal, float gloss, vec3 n, vec3 w, vec3 v, float sun) {
  vec3 way; vec3 lamp = lampAt(w, n, way); float nv = clamp(dot(n, v), 0.0, 1.0);
  vec3 sky = mix(vec3(0.048, 0.044, 0.040), vec3(0.165, 0.160, 0.152), n.y * 0.5 + 0.5);
  vec3 body = albedo * (1.0 - metal * 0.75);
  vec3 c = body * (uKey * max(dot(n, uSun), 0.0) * sun + sky + vec3(0.46, 0.35, 0.25) * max(dot(n, normalize(vec3(0.75, 0.25, -0.55))), 0.0) * 0.8);
  float nl = dot(n, way); c += (body * 1.7 + 0.010) * lamp * max(nl * 0.85 + 0.15, 0.0) * 1.35;
  // Shine: broad on stone, tight on bronze.
  float power = exp2(2.0 + gloss * 6.0), norm = (power + 6.0) / 26.0; vec3 f0 = mix(vec3(0.045), albedo * 1.35, metal), fr = f0 + (1.0 - f0) * pow(1.0 - nv, 5.0) * (0.15 + 0.6 * gloss);
  c += fr * uKey * sun * pow(max(dot(n, normalize(uSun + v)), 0.0), power) * norm * max(dot(n, uSun), 0.0) * 1.2;
  c += fr * lamp * pow(max(dot(n, normalize(way + v)), 0.0), power) * norm * 1.5;
  c += fr * room(reflect(-v, n), 1.0 - gloss) * (0.35 + 1.3 * metal) * (0.5 + 0.5 * sun);
  // The edge that the far light catches.
  c += (albedo * 0.6 + 0.02) * vec3(0.74, 0.70, 0.66) * pow(1.0 - nv, 3.0) * smoothstep(0.3, -0.7, n.z) * 0.8;
  return c;
}
/** What has stepped back is dim and has little colour. */
vec3 back(vec3 c, float much) { return mix(c, mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))), c, 0.45) * 0.38, much * uAside); }
vec3 spectrum(float h) { return 0.5 + 0.5 * cos(6.28318 * (h + vec3(0.0, 0.33, 0.67))); }`

export const TURN = /* glsl */ `
vec3 turn(vec3 p, vec3 a) {
  vec3 s = sin(a), c = cos(a);
  p.yz = vec2(c.x * p.y - s.x * p.z, s.x * p.y + c.x * p.z); p.xy = vec2(c.z * p.x - s.z * p.y, s.z * p.x + c.z * p.y); p.xz = vec2(c.y * p.x + s.y * p.z, -s.y * p.x + c.y * p.z);
  return p;
}
vec3 spin(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`

const CAST = 1
const casters: { mesh: THREE.Mesh; depth: THREE.Material; own?: THREE.Material | THREE.Material[] }[] = []
export function casts(mesh: THREE.Mesh, depth: THREE.Material): void {
  mesh.layers.enable(CAST)
  casters.push({ mesh, depth })
}
export function shader(vertex: string, fragment: string, uniforms: Record<string, THREE.IUniform> = {}, more: THREE.ShaderMaterialParameters = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: { ...shared, ...uniforms }, ...more })
}
/** Light that covers a little of what is behind it, so that many on one place end at their colour instead of at white. */
export const ENERGY: THREE.ShaderMaterialParameters = {
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
}

const FULL = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`
export const TONE = /* glsl */ `
vec3 tone(vec3 c) {
  c = max(c, 0.0) * 1.22; c *= smoothstep(-0.02, 0.14, dot(c, vec3(0.34))) * 0.80 + 0.20; float peak = max(c.r, max(c.g, c.b)), over = max(0.0, peak - 0.56), to = peak - over + 0.42 * over / (over + 0.50);
  c = mix(c * (to / max(peak, 1e-4)), vec3(to), 1.0 - 1.0 / (0.10 * max(0.0, peak - to) + 1.0));
  float l = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(c, c * vec3(1.03, 1.0, 0.95), smoothstep(0.2, 0.9, l));
  return mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}`

const LAMPS = 700
export class Stage {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  /** Quads that bend the picture: red and green are the shift. */
  readonly bent = new THREE.Scene()
  /** Darker before a great moment, and lit up by it. */
  readonly hush = u(0)
  readonly flash = u(0)
  /** Whether anything bends the picture now. */
  bending = false
  private readonly bends = u(0)
  private readonly sun = new THREE.OrthographicCamera(-20, 20, 20, -20, 1, 120)
  private readonly shadow: THREE.WebGLRenderTarget
  private readonly lamps = new THREE.WebGLRenderTarget(560, 420, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false })
  private readonly lampData = new Float32Array(LAMPS * 8)
  private readonly lampBuffer = new THREE.InstancedInterleavedBuffer(this.lampData, 8)
  private readonly lampMesh: THREE.Mesh<THREE.InstancedBufferGeometry>
  private lampCount = 0
  private hdr!: THREE.WebGLRenderTarget
  private bend!: THREE.WebGLRenderTarget
  private readonly chain: THREE.WebGLRenderTarget[] = []
  private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  private readonly flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly down: THREE.ShaderMaterial
  private readonly up: THREE.ShaderMaterial
  private readonly last: THREE.ShaderMaterial

  constructor(canvas: HTMLCanvasElement) {
    noises()
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false })
    this.renderer.autoClear = false
    this.renderer.info.autoReset = false
    const depth = new THREE.DepthTexture(2048, 2048, THREE.UnsignedIntType)
    depth.compareFunction = THREE.LessEqualCompare
    depth.minFilter = depth.magFilter = THREE.LinearFilter
    this.shadow = new THREE.WebGLRenderTarget(2048, 2048, { depthTexture: depth, generateMipmaps: false })
    shared.uShadow.value = depth
    shared.uLamp.value = this.lamps.textures[0]!
    shared.uLampWay.value = this.lamps.textures[1]!
    this.sun.layers.set(CAST)

    const g = new THREE.InstancedBufferGeometry(),
      plane = new THREE.PlaneGeometry(2, 2)
    g.setAttribute('position', plane.getAttribute('position'))
    g.setIndex(plane.getIndex())
    this.lampBuffer.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('a', new THREE.InterleavedBufferAttribute(this.lampBuffer, 4, 0))
    g.setAttribute('b', new THREE.InterleavedBufferAttribute(this.lampBuffer, 4, 4))
    g.instanceCount = 0
    this.lampMesh = new THREE.Mesh(
      g,
      shader(
        /* glsl */ `in vec4 a, b; uniform vec4 uLampAt; out vec2 vW; flat out vec4 vA, vB;
      void main() { vW = a.xz + position.xy * a.w; vA = a; vB = b; vec2 q = (vW - uLampAt.xy) / uLampAt.zw; gl_Position = vec4(q.x, -q.y, 0.0, 1.0); }`,
        /* glsl */ `precision highp float; in vec2 vW; flat in vec4 vA, vB; uniform sampler2D uBlock; layout(location = 0) out vec4 light; layout(location = 1) out vec4 way;
      float high(vec2 w) { return texture(uBlock, w / vec2(${COLUMNS}.0, ${ROWS}.0) * vec2(1.0, -1.0) + 0.5).r; }
      void main() {
        vec2 to = vA.xz - vW; float d2 = dot(to, to), r = vA.w; if (d2 > r * r) discard;
        float own = high(vW), open = 1.0, len = sqrt(d2);
        // On the way to the light: is there a column higher than the ray?
        if (vB.w < 0.5) for (int i = 1; i < 8; i++) { float t = float(i) / 8.0; float h = high(vW + to * t) - mix(own + 0.05, vA.y, t); open = min(open, 1.0 - smoothstep(0.0, 0.28, h) * smoothstep(0.10, 0.35, len * (1.0 - t))); }
        float fall = 1.0 - d2 / (r * r); fall *= fall; float k = fall * 1.35 / (0.35 + d2 + vA.y * vA.y * 0.5) * open;
        light = vec4(vB.rgb * k, 1.0); float l = dot(vB.rgb, vec3(0.34)) * k; way = vec4(to / (len + 0.12) * l, 0.0, 1.0);
      }`,
        {},
        {
          glslVersion: THREE.GLSL3,
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneFactor,
          depthTest: false,
          depthWrite: false,
          transparent: true,
          side: THREE.DoubleSide,
        },
      ),
    )
    this.lampMesh.frustumCulled = false

    const pass = { depthTest: false, depthWrite: false }
    this.down = shader(
      FULL,
      /* glsl */ `varying vec2 vUv; uniform sampler2D uFrom; uniform vec2 uPixel; uniform float uCut;
      void main() { vec3 c = vec3(0); for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i & 1) - 0.5, float(i >> 1) - 0.5) * 2.0; vec3 s = min(texture2D(uFrom, vUv + o * uPixel).rgb, vec3(7.0)); float l = max(s.r, max(s.g, s.b)); c += uCut > 0.0 ? s * smoothstep(uCut, uCut + 1.0, l) : s; } gl_FragColor = vec4(c * 0.25, 1.0); }`,
      { uFrom: u(null), uPixel: u(new THREE.Vector2()), uCut: u(0) },
      pass,
    )
    this.up = shader(
      FULL,
      /* glsl */ `varying vec2 vUv; uniform sampler2D uFrom; uniform vec2 uPixel;
      void main() { vec3 c = texture2D(uFrom, vUv).rgb * 4.0; for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i & 1) - 0.5, float(i >> 1) - 0.5) * 2.0; c += texture2D(uFrom, vUv + o * uPixel).rgb * 2.0; c += texture2D(uFrom, vUv + vec2(i < 2 ? o.x * 1.6 : 0.0, i < 2 ? 0.0 : o.y * 1.6) * uPixel).rgb; } gl_FragColor = vec4(c / 16.0 * 0.92, 1.0); }`,
      { uFrom: u(null), uPixel: u(new THREE.Vector2()) },
      { ...pass, blending: THREE.AdditiveBlending, transparent: true },
    )
    this.last = shader(
      FULL,
      /* glsl */ `varying vec2 vUv; uniform sampler2D uFrom, uBloom, uBend, uNoise; uniform float uTime, uFlash, uHush, uBends; ${TONE}
      void main() {
        vec2 b = vec2(0.0); if (uBends > 0.5) { b = texture2D(uBend, vUv).rg * 0.55; b *= 0.010 / (0.010 + length(b)); } vec2 q = vUv + b; vec3 c;
        if (dot(b, b) > 1e-8) c = vec3(texture2D(uFrom, vUv + b * 0.86).r, texture2D(uFrom, q).g, texture2D(uFrom, vUv + b * 1.16).b) * (1.0 + length(b) * 9.0); else c = texture2D(uFrom, vUv).rgb;
        c += texture2D(uBloom, q).rgb * 0.18;
        vec2 e = (vUv - 0.5) * vec2(1.0, 0.92); c *= 1.0 - 0.62 * smoothstep(0.10, 0.52, dot(e, e) * 1.5);
        // A flash is more light on all there is, not a veil before it.
        c *= (1.0 - uHush) * (1.0 + vec3(1.0, 0.95, 0.88) * uFlash * 6.0);
        c = tone(c); gl_FragColor = vec4(c + (texture2D(uNoise, vUv * vec2(6.3, 3.5) + fract(uTime * 7.3)).a - 0.5) * 0.018, 1.0);
      }`,
      { uFrom: u(null), uBloom: u(null), uBend: u(null), uPixel: u(new THREE.Vector2()), uFlash: this.flash, uHush: this.hush, uBends: this.bends },
      pass,
    )
    this.quad.frustumCulled = false
  }

  resize(width: number, height: number, ratio: number): void {
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(width, height, false)
    const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)]
    for (const one of [this.hdr, this.bend, ...this.chain]) one?.dispose()
    // No alpha is needed, and half the bytes make the samples cheap.
    const thin = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, generateMipmaps: false } as const
    this.hdr = new THREE.WebGLRenderTarget(w, h, { ...thin, samples: 4 })
    this.bend = new THREE.WebGLRenderTarget(w >> 2, h >> 2, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false })
    this.chain.length = 0
    for (let i = 1; i < 7; i++) this.chain.push(new THREE.WebGLRenderTarget(Math.max(2, w >> i), Math.max(2, h >> i), { ...thin, depthBuffer: false }))
  }

  /** A light for this frame only. `free` ones are not blocked by columns. */
  lamp(x: number, y: number, z: number, reach: number, r: number, g: number, b: number, free = 0): void {
    if (this.lampCount >= LAMPS || r + g + b < 0.004) return
    this.lampData.set([x, y, z, reach, r, g, b, free], this.lampCount++ * 8)
  }

  aim(x: number, z: number, wide: number): void {
    const reach = Math.max(9, wide * 0.62),
      step = (reach * 2) / 2048,
      s = this.sun
    s.left = -reach
    s.right = reach
    s.top = reach * 0.95
    s.bottom = -reach * 0.95
    s.position.set(x, 0, z).addScaledVector(SUN, 60)
    s.lookAt(x, 0, z)
    s.updateMatrixWorld()
    const p = new THREE.Vector3(x, 0, z).applyMatrix4(s.matrixWorldInverse)
    s.translateX(-(p.x % step))
    s.translateY(-(p.y % step))
    s.updateProjectionMatrix()
    s.updateMatrixWorld()
    s.matrixWorldInverse.copy(s.matrixWorld).invert()
    shared.uShadowM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(s.projectionMatrix).multiply(s.matrixWorldInverse)
    const half = Math.max(8, wide * 0.68),
      pixel = (half * 2) / 560
    shared.uLampAt.value.set(Math.round(x / pixel) * pixel, Math.round((z - wide * 0.02) / pixel) * pixel, half, half * 0.75)
  }

  render(camera: THREE.Camera): void {
    const { renderer: r } = this
    r.info.reset()
    for (const c of casters) {
      c.own = c.mesh.material
      c.mesh.material = c.depth
    }
    r.setRenderTarget(this.shadow)
    r.clear(true, true)
    r.render(this.scene, this.sun)
    for (const c of casters) c.mesh.material = c.own!
    this.lampMesh.geometry.instanceCount = this.lampCount
    this.lampBuffer.clearUpdateRanges()
    this.lampBuffer.addUpdateRange(0, this.lampCount * 8)
    this.lampBuffer.needsUpdate = true
    this.lampCount = 0
    r.setClearColor(0x000000, 1)
    r.setRenderTarget(this.lamps)
    r.clear(true, false)
    r.render(this.lampMesh, this.flat)
    r.setRenderTarget(this.hdr)
    r.setClearColor(0x010102, 1)
    r.clear(true, true)
    r.render(this.scene, camera)
    this.bends.value = this.bending ? 1 : 0
    if (this.bending) {
      r.setRenderTarget(this.bend)
      r.setClearColor(0x000000, 1)
      r.clear(true, false)
      r.render(this.bent, camera)
    }
    this.pass(this.down, this.hdr, this.chain[0]!, 0.85)
    for (let i = 1; i < this.chain.length; i++) this.pass(this.down, this.chain[i - 1]!, this.chain[i]!, 0)
    for (let i = this.chain.length - 1; i > 0; i--) this.pass(this.up, this.chain[i]!, this.chain[i - 1]!)
    this.last.uniforms.uBloom!.value = this.chain[0]!.texture
    this.last.uniforms.uBend!.value = this.bend.texture
    this.pass(this.last, this.hdr, null)
  }
  pass(material: THREE.ShaderMaterial, from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget | null, cut?: number): void {
    material.uniforms.uFrom!.value = from.texture
    ;(material.uniforms.uPixel!.value as THREE.Vector2).set(1 / from.width, 1 / from.height)
    if (cut !== undefined) material.uniforms.uCut!.value = cut
    this.quad.material = material
    this.renderer.setRenderTarget(to)
    this.renderer.render(this.quad, this.flat)
  }
}
