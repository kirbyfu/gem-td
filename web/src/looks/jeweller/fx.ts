// Light, sparks and marks. Everything is a quad that is written once and then moves by itself on the GPU, or one that is
// written again for each frame (`now`): shots in flight, contact shade, light that falls through the stones.
import * as THREE from 'three'
import { GLOWS, shared } from './light'

const NOISE = /* glsl */`
float hash1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash1(i), hash1(i + vec2(1, 0)), f.x), mix(hash1(i + vec2(0, 1)), hash1(i + vec2(1, 1)), f.x), f.y); }
float cloud(vec2 p) { return noise2(p) * 0.55 + noise2(p * 2.1 + 5.0) * 0.28 + noise2(p * 4.3 + 9.0) * 0.17; }
vec3 spectrum(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
float caustic(vec2 p, float t) {
  p -= 250.0; vec2 i = p; float c = 1.0;
  for (int n = 0; n < 4; n++) { float s = t * (1.0 - 3.5 / float(n + 1)); i = p + vec2(cos(s - i.x) + sin(s + i.y), sin(s - i.y) + cos(s + i.x)); c += 1.0 / length(vec2(p.x / (sin(i.x + s) / 0.005), p.y / (cos(i.y + s) / 0.005))); }
  c /= 4.0; c = 1.17 - pow(c, 1.4); return clamp(pow(abs(c), 8.0), 0.0, 1.6);
}`

export const Spark = { Glow: 0, Streak: 1, Smoke: 2, Star: 3, Drop: 4, Flake: 5, Bead: 6 } as const
export const Mark = { Caustic: 0, Scorch: 1, Frost: 2, Verdigris: 3, Ring: 4, Fan: 5, Glow: 6, Shade: 7, Ripple: 8, Field: 9, Line: 10, Haze: 11 } as const
export const Ray = { Lance: 0, Cold: 1, Prism: 2, Thread: 3, Green: 4 } as const

const SPARK_VERTEX = /* glsl */`
attribute vec4 a, b, c, d; uniform float uTime; varying vec2 vUv; varying vec4 vC; varying vec3 vD;
void main() {
  float s = uTime - a.w, age = s / b.w;
  if (age < 0.0 || age >= 1.0) { gl_Position = vec4(0.0, 0.0, -9.0, 1.0); return; }
  float drag = max(d.y, 0.001);
  vec3 p = a.xyz + b.xyz * (1.0 - exp(-drag * s)) / drag; p.y -= 0.5 * d.x * s * s;
  vec3 v = b.xyz * exp(-drag * s); v.y -= d.x * s;
  if (d.x > 0.5 && p.y < 0.03) { p.y = 0.03 + 0.08 * abs(sin(s * 14.0)) * (1.0 - age); v.y = 0.0; }
  vec4 e = viewMatrix * vec4(p, 1.0); vec2 w = (viewMatrix * vec4(v, 0.0)).xy;
  bool streak = d.z > 0.5 && d.z < 1.5; bool smoke = d.z > 1.5 && d.z < 2.5;
  vec2 x = streak && length(w) > 0.01 ? normalize(w) : vec2(cos(a.w * 77.0), sin(a.w * 77.0));
  float size = c.w * (smoke ? 0.6 + 1.6 * age : d.z > 2.5 && d.z < 3.5 ? 1.0 - age * age : 1.0 - age * 0.7);
  float long_ = streak ? 1.0 + d.w * length(w) : 1.0;
  e.xy += x * position.x * size * long_ + vec2(-x.y, x.x) * position.y * size;
  vUv = position.xy; vC = vec4(c.rgb, age); vD = vec3(d.z, long_, a.w);
  gl_Position = projectionMatrix * e;
}`
const SPARK_FRAGMENT = /* glsl */`
varying vec2 vUv; varying vec4 vC; varying vec3 vD; uniform float uTime; ${NOISE}
void main() {
  float r = length(vUv), age = vC.w; int kind = int(vD.x + 0.5); vec3 c = vC.rgb; float a = 0.0;
  float near = max(0.0, 1.0 - r);
  if (kind == 0) c *= near * near * near * 1.2 * (1.0 - age);
  else if (kind == 1) { float w = max(0.0, 1.0 - abs(vUv.y)), l = 1.0 - smoothstep(0.2, 1.0, abs(vUv.x)); float hot = w * w * w * l; c = mix(c, vec3(1.0, 0.95, 0.85) * max(c.r, max(c.g, c.b)), pow(hot, 3.0) * (1.0 - age)) * hot * (1.0 - age * age); }
  else if (kind == 2) { float n = cloud(vUv * 1.6 + vD.z * 13.0); a = smoothstep(1.0, 0.1, r + n * 0.5) * n * (1.0 - age) * 0.55; c *= a; }
  else if (kind == 3) { float cr = 1.0 / (1.0 + 420.0 * vUv.x * vUv.x * vUv.y * vUv.y * 40.0) * near; float x2 = pow(near, 5.0) * 1.4 + cr * 0.8 * near; c = mix(c, vec3(1.0) * max(c.r, max(c.g, c.b)), pow(near, 4.0)) * x2 * (1.0 - age); }
  else if (kind == 4) { float body = 1.0 - smoothstep(0.72, 0.8, r); float rim = smoothstep(0.35, 0.78, r) * body; float dot_ = 1.0 - smoothstep(0.1, 0.24, length(vUv - vec2(-0.25, 0.3))); a = body * 0.35 * (1.0 - age); c = (c * (0.25 + rim * 1.1) * body + dot_ * 1.6) * (1.0 - age * age); }
  else if (kind == 6) { float z = sqrt(max(0.0, 1.0 - r * r)); float skin = cloud(vUv * 2.2 + uTime * 1.7 + vD.z); a = 1.0 - smoothstep(0.9, 1.0, r); c = mix(vec3(0.9, 0.07, 0.01), vec3(4.2, 2.1, 0.7), pow(z, 1.6) * (0.35 + skin * 1.1)) * a * (1.0 - age); }
  else { float h = max(abs(vUv.x), max(abs(dot(vUv, vec2(0.5, 0.866))), abs(dot(vUv, vec2(0.5, -0.866))))); float body = 1.0 - smoothstep(0.55, 0.65, h); c *= body * (0.6 + 0.8 * step(0.3, h)) * (1.0 - age); }
  gl_FragColor = vec4(c, a);
}`

const MARK_VERTEX = /* glsl */`
attribute vec4 a, b, c, d; uniform float uTime; varying vec2 vUv; varying vec4 vC; varying vec4 vD; varying float vS;
void main() {
  float s = uTime - a.w, age = s / b.y;
  if (age < 0.0 || age >= 1.0) { gl_Position = vec4(0.0, 0.0, -9.0, 1.0); return; }
  float size = b.x * mix(d.x, 1.0, 1.0 - pow(1.0 - min(1.0, s / max(d.y, 0.001)), 3.0));
  vec2 r = vec2(cos(b.w), sin(b.w)); vec2 p = position.xy;
  vec3 w = a.xyz + vec3(p.x * r.x + p.y * r.y, 0.0, -p.x * r.y + p.y * r.x) * size * vec3(d.w > 0.0 ? 1.0 : 1.0);
  vUv = position.xy; vC = c; vD = vec4(b.z, age, d.z, size); vS = s;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`
const MARK_FRAGMENT = /* glsl */`
varying vec2 vUv; varying vec4 vC; varying vec4 vD; varying float vS; uniform float uTime; ${NOISE}
void main() {
  vec2 p = vUv; float r = length(p); if (r > 1.0) discard;
  int kind = int(vD.x + 0.5); float age = vD.y, seed = vD.z; vec3 c = vC.rgb * vC.w; float a = 0.0; float fall = 1.0 - smoothstep(0.35, 1.0, r);
  if (kind == 0) {
    vec2 q = p * 2.9 + seed * 3.0;
    float k = caustic(q, uTime * 0.35 + seed * 9.0);
    vec3 split = vec3(caustic(q + 0.05, uTime * 0.35 + seed * 9.0), k, caustic(q - 0.05, uTime * 0.35 + seed * 9.0));
    c = c * (split * 1.0 + 0.10) * fall * fall * (1.0 - age);
  } else if (kind == 1) {
    float n = cloud(p * 5.0 + seed * 20.0), edge = 1.0 - smoothstep(0.25, 0.9, r + (n - 0.5) * 0.7);
    float cracks = 1.0 - smoothstep(0.0, 0.09, abs(cloud(p * 7.0 + seed * 9.0) - 0.5));
    float heat = exp(-vS * 2.2) * edge;
    vec3 glow = mix(vec3(1.0, 0.12, 0.01), vec3(1.0, 0.62, 0.2), heat) * (heat * heat * 1.7 + cracks * edge * exp(-vS * 0.9) * 1.6);
    a = edge * 0.78 * (1.0 - smoothstep(0.55, 1.0, age)); c = glow * vC.w;
  } else if (kind == 2) {
    float an = atan(p.y, p.x) + seed * 6.0; float s6 = 1.0471976; float m = mod(an, s6) - s6 * 0.5; vec2 q = r * vec2(cos(m), sin(m));
    float open_ = min(1.0, vS * 5.0); float stem = 1.0 - smoothstep(0.012, 0.035, abs(q.y));
    float twig = abs(fract(q.x * 7.0 - abs(q.y) * 7.0) - 0.5) * 2.0; float leaf = (1.0 - smoothstep(0.1, 0.35, twig)) * step(abs(q.y), 0.30 * (1.0 - q.x) + 0.03);
    float f = max(stem, leaf * 0.85) * (1.0 - smoothstep(open_ * 0.8, open_, r));
    float rime = cloud(p * 9.0 + seed) * (1.0 - smoothstep(0.1, 0.85, r));
    a = (f * 0.42 + rime * 0.22) * (1.0 - smoothstep(0.5, 1.0, age)); c = mix(vC.rgb, vec3(0.85, 0.94, 1.0), 0.6) * a * (0.5 + 0.7 * exp(-vS * 3.0));
  } else if (kind == 3) {
    float n = cloud(p * 4.0 + seed * 30.0), reach = 0.95 * (1.0 - exp(-vS * 1.6)); float v = r + (n - 0.45) * 0.9;
    float body = 1.0 - smoothstep(reach - 0.08, reach, v), rim = body * smoothstep(reach - 0.3, reach - 0.05, v);
    float grain = noise2(p * 34.0 + seed);
    a = body * (0.45 + 0.35 * rim) * (1.0 - smoothstep(0.55, 1.0, age)); c = mix(vec3(0.03, 0.16, 0.09), vec3(0.12, 0.5, 0.4), rim * 0.7 + grain * 0.35) * a + vC.rgb * rim * exp(-vS * 1.8) * 0.8;
  } else if (kind == 4) {
    float at = 1.0 - smoothstep(0.0, min(0.16, 0.34 / vD.w), abs(r - (0.12 + 0.86 * (1.0 - pow(1.0 - age, 2.5))))); float an = atan(p.y, p.x) + seed;
    float facets = 0.35 + 0.65 * pow(abs(cos(an * 4.0)), 6.0); float rays = pow(abs(cos(an * 8.0)), 60.0) * (1.0 - r) * (1.0 - age) * 1.2 * (1.0 - smoothstep(1.4, 3.4, vD.w));
    float k = caustic(p * 5.0, uTime + seed); c *= (at * at * (facets + k * 0.8) + rays) * (1.0 - age);
  } else if (kind == 5) {
    float an = atan(p.y, p.x); float w = 0.42; float h = (an + w) / (2.0 * w); float in_ = smoothstep(0.0, 0.12, h) * smoothstep(1.0, 0.88, h);
    c = spectrum(mix(0.0, 0.78, h)) * in_ * smoothstep(0.05, 0.3, r) * (1.0 - smoothstep(0.55, 1.0, r)) * vC.w * (1.0 - age) * (1.0 - age);
  } else if (kind == 6) c *= pow(1.0 - r, 2.2) * (1.0 - age);
  else if (kind == 7) { a = pow(1.0 - smoothstep(0.1, 1.0, r), 1.5) * vC.w; c = vec3(0.0); }
  else if (kind == 8) { float w = sin((r - age * 1.0) * 26.0) * exp(-abs(r - age * 0.9) * 7.0); float wet = (1.0 - smoothstep(0.2, 0.75, r + noise2(p * 5.0 + seed) * 0.4)) * (1.0 - age); a = wet * 0.3; c = c * max(w, 0.0) * (1.0 - age) * 0.8 + vC.rgb * wet * 0.05; }
  else if (kind == 9) {
    float line = max(fwidth(r) * 1.3, 0.004), ring = 1.0 - smoothstep(0.0, line, abs(r - 0.975)), inner = 1.0 - smoothstep(0.0, line, abs(r - 0.94));
    vec2 g = p * 7.0 * max(1.0, vD.w * 0.6) + seed; float n = noise2(g * 0.35 + uTime * 0.1);
    vec3 hue = spectrum(fract(n * 1.3 + atan(p.y, p.x) * 0.3183 + uTime * 0.04));
    float fleck = caustic(p * vD.w * 1.5 + seed, uTime * 0.25 + seed) * smoothstep(0.3, 0.7, n);
    c = (mix(vC.rgb, hue, 0.8) * fleck * smoothstep(0.98, 0.6, r) * 0.13 + mix(vC.rgb, hue, 0.6) * (ring + inner * 0.4) * 0.5 + hue * pow(r, 9.0) * step(r, 0.975) * 0.10) * vC.w;
  } else if (kind == 11) {
    // Air that shimmers over ground which burns or is blessed, without an edge: a circle of its own is for a gem that is looked at.
    float n = noise2(p * vD.w * 1.1 + vec2(seed * 40.0, uTime * 0.7)), m = noise2(p * vD.w * 2.7 - vec2(uTime * 0.5, seed * 11.0)); c *= pow(n * m, 1.6) * 2.4 * smoothstep(1.0, 0.45, r);
  } else { float w = fwidth(r) * 1.2; float l = 1.0 - smoothstep(0.0, w, abs(r - 0.985)); float an = atan(p.y, p.x); float tick = step(0.985 - 0.09 / vD.w, r) * step(r, 0.985) * (1.0 - smoothstep(0.012, 0.03, abs(fract(an * 72.0 / 6.2831853 + 0.5) - 0.5) * 0.0873 * vD.w)); a = 0.0; c *= max(l, tick * 0.7); }
  gl_FragColor = vec4(c, a);
}`

const RAY_VERTEX = /* glsl */`
attribute vec4 a, b, c, d; uniform float uTime; varying vec2 vUv; varying vec4 vC; varying vec4 vD;
void main() {
  float s = uTime - a.w, age = s / b.w;
  if (age < 0.0 || age >= 1.0) { gl_Position = vec4(0.0, 0.0, -9.0, 1.0); return; }
  vec3 p = mix(a.xyz, b.xyz, position.x * 0.5 + 0.5), way = b.xyz - a.xyz;
  vec3 side = normalize(cross(way, cameraPosition - p));
  float wide = c.w * (d.x > 1.5 && d.x < 2.5 ? 1.0 : mix(0.55, 1.0, position.x * 0.5 + 0.5));
  p += side * position.y * wide;
  vUv = vec2(position.x * 0.5 + 0.5, position.y); vC = vec4(c.rgb, age); vD = vec4(d.x, length(way), d.y, d.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`
const RAY_FRAGMENT = /* glsl */`
varying vec2 vUv; varying vec4 vC; varying vec4 vD; uniform float uTime; ${NOISE}
void main() {
  float x = vUv.x * vD.y, y = vUv.y, age = vC.w, fade = (1.0 - age) * (1.0 - age); int kind = int(vD.x + 0.5); vec3 c = vC.rgb;
  float w = max(0.0, 1.0 - abs(y)); float tail = mix(1.0, smoothstep(0.0, 0.7, vUv.x), vD.w);
  float ends = smoothstep(0.0, 0.03, vUv.x) * smoothstep(0.0, 0.04, 1.0 - vUv.x);
  if (kind == 0) { float core = pow(w, 14.0) * 1.8, halo = w * w * 0.34; float twist = 0.6 + 0.4 * sin(x * 9.0 - uTime * 40.0); c = c * halo * twist * 1.6 + mix(c, vec3(1.0), 0.55) * core; }
  else if (kind == 1) { float fl = noise2(vec2(x * 6.0 - uTime * 22.0, y * 2.0)); float core = pow(w, 10.0) * 1.1; float dust = step(0.80, hash1(floor(vec2(x * 22.0 - uTime * 30.0, y * 7.0)))) * w; c = c * (w * w * 0.42 * (0.5 + fl)) + mix(c, vec3(1.0), 0.7) * (core + dust * 0.7); }
  else if (kind == 2) { vec3 s; for (int i = 0; i < 3; i++) { float o = (float(i) - 1.0) * 0.5 * vUv.x * vUv.x; s[i] = pow(max(0.0, 1.0 - abs(y - o)), 7.0); } c = s * (0.25 + 0.75 * vUv.x) * 0.9 + vec3(pow(w, 26.0)) * 3.4 + vec3(0.8, 0.9, 1.0) * w * w * 0.12; }
  else if (kind == 3) { c = c * pow(w, 5.0) * 1.3 + vec3(pow(w, 20.0)) * 0.7; }
  else { float bend = sin(x * 7.0 - uTime * 16.0) * 0.22 + sin(x * 15.0 + uTime * 11.0) * 0.1; float q = max(0.0, 1.0 - abs(y - bend)); c = c * (pow(q, 9.0) * 1.7 + w * w * 0.18) + vec3(0.5, 1.0, 0.7) * pow(q, 30.0); }
  gl_FragColor = vec4(c * fade * tail * ends, 0.0);
}`

class Stream {
  readonly mesh: THREE.InstancedMesh | THREE.Mesh
  private readonly parts: THREE.InstancedBufferAttribute[]
  private readonly geometry = new THREE.InstancedBufferGeometry()
  private next = 0
  private from = 0
  private wrote = 0
  private whole = false
  private readonly most: number
  private readonly fresh: boolean
  constructor(most: number, vertex: string, fragment: string, fresh: boolean, order: number, ground = false) {
    this.most = most
    this.fresh = fresh
    const quad = new THREE.PlaneGeometry(2, 2)
    this.geometry.setAttribute('position', quad.getAttribute('position'))
    this.geometry.setIndex(quad.getIndex())
    this.parts = ['a', 'b', 'c', 'd'].map((name) => {
      const attribute = new THREE.InstancedBufferAttribute(new Float32Array(most * 4).fill(name === 'a' ? -1000 : name === 'b' ? 0.001 : 0), 4)
      attribute.setUsage(THREE.DynamicDrawUsage)
      this.geometry.setAttribute(name, attribute)
      return attribute
    })
    this.geometry.instanceCount = fresh ? 0 : most
    const material = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: shared, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, polygonOffset: ground, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })
    this.mesh = new THREE.Mesh(this.geometry, material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = order
  }
  put(...v: [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number]): void {
    if (this.fresh && this.next >= this.most) return
    const at = this.next
    this.next = this.fresh ? at + 1 : (at + 1) % this.most
    this.wrote++
    for (let k = 0; k < 4; k++) this.parts[k]!.setXYZW(at, v[k * 4]!, v[k * 4 + 1]!, v[k * 4 + 2]!, v[k * 4 + 3]!)
  }
  /** Lets all of it be over. */
  clear(): void {
    if (this.fresh) return
    this.parts[0]!.array.fill(-1000)
    this.whole = true
    this.wrote = 1
  }
  flush(): void {
    if (this.fresh) this.geometry.instanceCount = this.next
    if (this.wrote > 0) for (const part of this.parts) {
      part.clearUpdateRanges()
      if (this.fresh) part.addUpdateRange(0, this.next * 4)
      else if (!this.whole && this.from + this.wrote <= this.most) part.addUpdateRange(this.from * 4, this.wrote * 4)
      part.needsUpdate = true
    }
    this.wrote = 0
    this.whole = false
    if (this.fresh) this.next = 0
    this.from = this.next
  }
}

export type RGB = { r: number; g: number; b: number }
/** For who asked for less motion: nothing flies, shakes or jumps. */
export const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const ALWAYS = 1e9

export class Effects {
  readonly group = new THREE.Group()
  /** Share of the sparks there are: by the setting, and less when a lot happens. */
  detail = 1
  thin = 1
  private readonly sparks = new Stream(6000, SPARK_VERTEX, SPARK_FRAGMENT, false, 8)
  private readonly sparksNow = new Stream(2400, SPARK_VERTEX, SPARK_FRAGMENT, true, 9)
  private readonly marks = new Stream(500, MARK_VERTEX, MARK_FRAGMENT, false, 3, true)
  private readonly marksNow = new Stream(1400, MARK_VERTEX, MARK_FRAGMENT, true, 2, true)
  private readonly rays = new Stream(400, RAY_VERTEX, RAY_FRAGMENT, false, 7)
  private readonly raysNow = new Stream(400, RAY_VERTEX, RAY_FRAGMENT, true, 7)
  private readonly glows = Array.from({ length: GLOWS }, () => ({ power: 0, fade: 1, r: 0, g: 0, b: 0 }))
  constructor() { this.group.add(...[this.marksNow, this.marks, this.rays, this.raysNow, this.sparks, this.sparksNow].map((one) => one.mesh)) }

  spark(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, color: RGB, size: number, look: number, fall = 0, drag = 1, stretch = 0.12, wait = 0): void {
    this.sparks.put(x, y, z, shared.uTime.value + wait, vx, vy, vz, life, color.r, color.g, color.b, size, fall, drag, look, stretch)
  }
  sparkNow(x: number, y: number, z: number, color: RGB, size: number, look: number, spin = 0): void {
    this.sparksNow.put(x, y, z, shared.uTime.value - 0.0001 - spin * 0, 0, 0, 0, ALWAYS, color.r, color.g, color.b, size, 0, 1, look, 0)
  }
  /** Sparks to all sides. `push` leans them. */
  burst(count: number, x: number, y: number, z: number, speed: number, life: number, color: RGB, size: number, look: number = Spark.Streak, fall = 7, lift = 0.6, drag = 2.2, push: [number, number] = [0, 0], wait = 0): void {
    const many = Math.max(1, Math.round(count * this.detail * this.thin * (still ? 0.3 : 1)))
    for (let i = 0; i < many; i++) {
      const a = Math.random() * Math.PI * 2
      const v = speed * (0.35 + Math.random() * 0.9)
      this.spark(x, y, z, Math.cos(a) * v + push[0], v * lift * (0.3 + Math.random() * 1.2), Math.sin(a) * v + push[1], life * (0.5 + Math.random() * 0.8), color, size * (0.6 + Math.random() * 0.8), look, fall, drag, 0.12, wait)
    }
  }
  mark(x: number, z: number, look: number, size: number, life: number, color: RGB, power = 1, { turn = Math.random() * 6.28, from = 1, grow = 0.2, y = 0.05, wait = 0 } = {}): void {
    this.marks.put(x, y + Math.random() * 0.004, z, shared.uTime.value + wait, size, life, look, turn, color.r, color.g, color.b, power, from, grow, Math.random(), 0)
  }
  markNow(x: number, z: number, look: number, size: number, color: RGB, power: number, seed: number, y = 0.01): void {
    this.marksNow.put(x, y, z, shared.uTime.value - 5, size, ALWAYS, look, 0, color.r, color.g, color.b, power, 1, 0.01, seed, 0)
  }
  ray(from: readonly [number, number, number], to: readonly [number, number, number], look: number, wide: number, life: number, color: RGB, tail = 0, wait = 0): void {
    this.rays.put(...from, shared.uTime.value + wait, ...to, life, color.r, color.g, color.b, wide, look, Math.random(), tail, 0)
  }
  rayNow(from: readonly [number, number, number], to: readonly [number, number, number], look: number, wide: number, color: RGB, tail = 0): void {
    this.raysNow.put(...from, shared.uTime.value, ...to, ALWAYS, color.r, color.g, color.b, wide, look, 0.5, tail, 0)
  }
  /** Light on what is around, for a moment. Takes the place of the weakest. */
  glow(x: number, y: number, z: number, reach: number, color: RGB, power: number, fade = 9): void {
    let weakest = 0
    for (const [i, one] of this.glows.entries()) if (one.power < this.glows[weakest]!.power) weakest = i
    if (this.glows[weakest]!.power > power) return
    shared.uGlowAt.value[weakest]!.set(x, y, z, reach)
    Object.assign(this.glows[weakest]!, { power, fade, r: color.r, g: color.g, b: color.b })
  }
  clear(): void {
    for (const stream of [this.sparks, this.marks, this.rays]) stream.clear()
    for (const one of this.glows) one.power = 0
  }
  flush(dt: number): void {
    for (const [i, one] of this.glows.entries()) {
      one.power *= Math.exp(-dt * one.fade)
      if (one.power < 0.01) one.power = 0
      shared.uGlowColor.value[i]!.set(one.r * one.power, one.g * one.power, one.b * one.power)
    }
    for (const stream of [this.sparks, this.sparksNow, this.marks, this.marksNow, this.rays, this.raysNow]) stream.flush()
  }
}
