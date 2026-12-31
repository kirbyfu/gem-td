// What is drawn to tell things, not to depict them: engraved rings, brackets round a square, what holds a creature. Each is a
// quad on the floor or facing the viewer, whose shape the shader works out, so that a line is as sharp close up as far away.
import * as THREE from 'three'
import { shared } from './light'

export const Sign = {
  /** Radius, half the width of the line, dashes (0: none), turns a second. */
  Ring: 0,
  /** Radius, strength: the ground within a range, turned on an engine. */
  Area: 1,
  /** Half its side, half the width: corners of a square. */
  Brackets: 2,
  /** Which of its four cells are taken, as bits. */
  Cells: 3,
  /** Half its length, half its width, arrow heads for each tile, speed. */
  Line: 4,
  /** What holds a creature: on the floor under it, or before it. */
  Frost: 5, Weak: 6, Gone: 7,
  Ready: 10, Prey: 11, Bubbles: 12, Flame: 13, Stars: 14, Mark: 15, Wings: 16,
} as const

const VERTEX = /* glsl */`
attribute vec4 a, b, c, d; uniform float uTime; varying vec2 vP; varying vec4 vC; varying vec4 vD; flat varying int vKind;
void main() {
  vKind = int(b.z + 0.5); vP = position.xy * b.xy; vC = vec4(c.rgb, b.w); vD = d;
  if (vKind >= 10) { vec4 e = viewMatrix * vec4(a.xyz, 1.0); e.xy += vP; gl_Position = projectionMatrix * e; return; }
  float s = sin(a.w), k = cos(a.w);
  gl_Position = projectionMatrix * viewMatrix * vec4(a.x + vP.x * k + vP.y * s, a.y, a.z - vP.x * s + vP.y * k, 1.0);
}`
const FRAGMENT = /* glsl */`
varying vec2 vP; varying vec4 vC; varying vec4 vD; flat varying int vKind; uniform float uTime;
float px;
float inside(float d) { return 1.0 - smoothstep(-px * 0.6, px * 0.6, d); }
float box(vec2 p, vec2 h) { vec2 q = abs(p) - h; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, w = b - a; return length(q - w * clamp(dot(q, w) / dot(w, w), 0.0, 1.0)); }
float star4(vec2 p, float r) { p = abs(p); return (pow(p.x / r, 0.55) + pow(p.y / r, 0.55) - 1.0) * r * 0.5; }
/** A line let into the floor: bright in the middle, with a dark groove at both sides, so that it shows on anything. */
vec4 cut(float d, float half_) {
  float line = inside(d - half_), groove = inside(d - half_ - max(0.022, px * 1.3));
  float core = 1.0 - smoothstep(0.0, half_ + px, d);
  vec3 c = mix(vC.rgb, vec3(1.0, 0.95, 0.85), core * 0.35) * (0.8 + core * 0.45);
  return vec4(c * line, max(line, groove * 0.62));
}
void main() {
  px = fwidth(vP.x) + fwidth(vP.y); px *= 0.55; vec2 p = vP; float r = length(p); vec4 o = vec4(0.0);
  if (vKind == 0) {
    float d = abs(r - vD.x); if (d > 0.4) discard;
    o = cut(d, vD.y);
    if (vD.z > 0.5) { float t = fract(atan(p.y, p.x) / 6.2831853 * vD.z + uTime * vD.w); float w = px * vD.z / (6.2831853 * vD.x); o *= smoothstep(0.0, w, t) * smoothstep(0.62 + w, 0.62, t); }
  } else if (vKind == 1) {
    if (r > vD.x) discard;
    // Fine waves from the middle, as on the back of a watch, that fade into the light when they are too fine to see.
    float an = atan(p.y, p.x), wave = 0.5 + 0.5 * sin(r * 9.0 + sin(an * 24.0) * 0.9), sharp = clamp(1.0 - px * 5.0, 0.0, 1.0);
    float k = mix(0.5, wave * wave, sharp * 0.8) * (0.35 + 0.65 * pow(r / vD.x, 3.0));
    o = vec4(vC.rgb * k * 0.16 * vD.y, 0.0);
  } else if (vKind == 2) {
    float d = abs(box(p, vec2(vD.x - 0.05)) - 0.05); float corner = min(abs(p.x), abs(p.y)); if (corner < vD.x * 0.42) d = 9.0;
    o = cut(d, vD.y);
  } else if (vKind == 3) {
    int bits = int(vD.x + 0.5), which = (p.x > 0.0 ? 1 : 0) + (p.y > 0.0 ? 2 : 0); bool taken = (bits >> which & 1) == 1;
    vec2 q = abs(p) - 0.25; float cell = box(q, vec2(0.215));
    float stripes = smoothstep(-0.2, 0.2, sin((p.x + p.y) * 34.0));
    float fill = inside(cell), rim = inside(abs(cell + 0.012) - 0.014);
    vec3 own = taken ? vec3(1.0, 0.12, 0.07) : vC.rgb;
    o = vec4(own * (fill * (taken ? 0.25 + stripes * 0.3 : 0.12) + rim * 0.95), max(fill * (taken ? 0.45 : 0.2), rim));
    vec4 edge = cut(abs(box(p, vec2(0.5))), 0.018); o = mix(o, edge, step(0.4, edge.a));
  } else if (vKind == 4) {
    // Arrow heads that run along a thread.
    float across = abs(p.y) / vD.y, t = fract((p.x + vD.x) * vD.z - uTime * vD.w + across * 0.5), w = px * vD.z;
    float head = smoothstep(0.0, w, t) * smoothstep(0.5 + w, 0.5, t) * inside(abs(p.y) - vD.y), thread = inside(abs(p.y) - vD.y * 0.22);
    float ends = smoothstep(vD.x, vD.x - 0.1, abs(p.x)); float on = max(head, thread * 0.8);
    o = vec4(mix(vC.rgb, vec3(1.0, 0.95, 0.85), head * 0.25) * on, max(on, inside(abs(p.y) - vD.y - 0.03) * 0.5)) * ends;
  } else if (vKind == 5) {
    // A flower of frost under what is slow.
    float s6 = 1.0471976, m = mod(atan(p.y, p.x) + 0.3, s6) - s6 * 0.5; vec2 q = r * vec2(cos(m), abs(sin(m))) / vD.x;
    float d = min(q.y, min(seg(q, vec2(0.45, 0.0), vec2(0.66, 0.2)), seg(q, vec2(0.7, 0.0), vec2(0.88, 0.16)))) * vD.x;
    d = max(d, (q.x - 1.0) * vD.x); float on = inside(d - max(0.022, px * 0.7)); o = vec4(vC.rgb * on, on * 0.75);
  } else if (vKind == 6) {
    // Four wedges that point inwards: more gets through to it.
    float m = mod(atan(p.y, p.x) + 0.785 + uTime * 0.5, 1.5707963) - 0.7853982; vec2 q = r * vec2(cos(m), abs(sin(m)));
    float beat = 0.05 * sin(uTime * 6.0); float d = max(vD.x * (0.72 + beat) + q.y * 1.35 - q.x, q.x - vD.x * (1.0 + beat)); 
    d = max(d, (vD.x * (0.72 + beat) + 0.09 * vD.x) + q.y * 1.35 - q.x > 0.0 ? d : d);
    float on = inside(d), dark = inside(d - 0.03); o = vec4(vC.rgb * on, max(on, dark * 0.6));
  } else if (vKind == 7) {
    // Rings that rise from the floor under what is in the air.
    float t = fract(r / vD.x * 2.0 - uTime * 1.2); float on = smoothstep(0.62, 0.8, t) * smoothstep(1.0, 0.92, t) * smoothstep(1.0, 0.7, r / vD.x); o = vec4(vC.rgb * on, on * 0.3);
  } else if (vKind == 10) {
    // A lozenge with an arrow that points up.
    float d = (abs(p.x) + abs(p.y)) * 0.7071 - 0.2 * vD.x; float on = inside(d), rim = inside(abs(d + 0.015) - max(0.02, px * 0.6)), dark = inside(d - max(0.03, px));
    vec2 q = p / vD.x; float up = min(seg(vec2(abs(q.x), q.y), vec2(0.0, 0.11), vec2(0.09, 0.02)), seg(q, vec2(0.0, 0.1), vec2(0.0, -0.12))) * vD.x;
    float sign_ = inside(up - max(0.024, px * 0.55)); vec3 c = mix(vC.rgb * (0.30 + 0.25 * step(p.x, 0.0)), vec3(1.0, 0.86, 0.55), rim); c = mix(c, vec3(1.0, 0.98, 0.9), sign_);
    o = vec4(c * on, max(on, dark * 0.8));
  } else if (vKind == 11) {
    // Four claws that close on it.
    vec2 q = abs(p); float k = vD.x * (1.0 + 0.06 * sin(uTime * 9.0)); float d = max(abs(q.x + q.y - k) * 0.7071 - 0.035, 0.25 * k - abs(q.x - q.y)); 
    float tip = max((k * 0.98 - max(q.x, q.y)), max(q.x, q.y) - k * 1.02 + min(q.x, q.y) * 1.6); d = min(d, max(tip - 0.05, min(q.x, q.y) - 0.06));
    float on = inside(d), dark = inside(d - max(0.03, px)); o = vec4(vC.rgb * on, max(on, dark * 0.8));
  } else if (vKind == 12) {
    // Bubbles that rise from it, one after another.
    for (int i = 0; i < 4; i++) { float t = fract(uTime * 0.7 + float(i) * 0.25); vec2 at = vec2(sin(float(i) * 2.4 + t * 4.0) * 0.12, -0.3 + t * 0.62); float w = (0.055 + 0.045 * sin(float(i) * 1.7 + 1.0)) * (1.0 - t * 0.3), d = length(p - at) - w;
      float on = inside(d), rim = inside(abs(d) - max(0.012, px * 0.6)), hi = inside(length(p - at - vec2(-0.3, 0.35) * w) - w * 0.28); float fade = smoothstep(1.0, 0.75, t); o = mix(o, vec4(vC.rgb * (0.3 + rim) + hi * 0.8, 1.0), on * fade * 0.9); }
  } else if (vKind == 13) {
    float y = p.y / vD.x + 0.45, lick = sin(uTime * 11.0 + y * 6.0) * 0.10 * y + sin(uTime * 17.0 + 2.0) * 0.03; float x = p.x / vD.x - lick;
    float w = 0.34 * sqrt(max(0.0, y * 2.4)) * smoothstep(1.02, 0.25, y); float d = (abs(x) - w) * vD.x; float on = y > 0.0 ? inside(d) : 0.0, core = y > 0.0 ? inside(d + w * 0.5 * vD.x + y * 0.09) : 0.0;
    o = vec4(mix(vec3(1.0, 0.25, 0.03), vec3(1.0, 0.8, 0.3), core) * on * 1.25, on * 0.85);
  } else if (vKind == 14) {
    // Stars that circle over its head.
    for (int i = 0; i < 3; i++) { float t = uTime * 3.6 + float(i) * 2.0944; vec2 at = vec2(cos(t), sin(t) * 0.36) * vD.x; float k = 0.8 + 0.25 * -sin(t); float d = star4(p - at, 0.17 * k); float on = inside(d), dark = inside(d - max(0.03, px)); o = mix(o, vec4(vC.rgb * on, 1.0), max(on, dark * 0.75)); }
  } else if (vKind == 15) {
    // A fuse: a broken ring that burns down to a spark.
    float t = fract(uTime * 1.3), d = abs(r - 0.15) - max(0.022, px * 0.7); float gap = abs(p.x) < 0.045 || abs(p.y) < 0.045 ? 1.0 : 0.0; float on = max(inside(d) * (1.0 - gap), inside(r - 0.055 * (1.0 + 0.5 * t))); float dark = inside(r - 0.2);
    o = vec4(vC.rgb * on * (1.3 - 0.5 * t), max(on, dark * 0.6));
  } else {
    // Two chevrons that go up.
    for (int i = 0; i < 2; i++) { vec2 q = vec2(abs(p.x), p.y - (float(i) - 0.5) * 0.16 - fract(uTime * 1.5) * 0.08); float d = seg(q, vec2(0.0, 0.07), vec2(0.2, -0.06)) - max(0.024, px * 0.7); float on = inside(d), dark = inside(d - max(0.03, px)); o = mix(o, vec4(vC.rgb * on, 1.0), max(on, dark * 0.7)); }
  }
  gl_FragColor = o * vC.a;
}`

export type Tint = { r: number; g: number; b: number }
class Quads {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry>
  private readonly parts: THREE.InstancedBufferAttribute[]
  private count = 0
  private readonly most: number
  constructor(most: number, order: number, deep: boolean) {
    this.most = most
    const geometry = new THREE.InstancedBufferGeometry()
    const quad = new THREE.PlaneGeometry(2, 2)
    geometry.setAttribute('position', quad.getAttribute('position'))
    geometry.setIndex(quad.getIndex())
    this.parts = ['a', 'b', 'c', 'd'].map((name) => {
      const part = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4)
      part.setUsage(THREE.DynamicDrawUsage)
      geometry.setAttribute(name, part)
      return part
    })
    geometry.instanceCount = 0
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: shared, transparent: true, depthWrite: false, depthTest: deep, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = order
  }
  put(x: number, y: number, z: number, turn: number, wide: number, deep: number, kind: number, power: number, tint: Tint, p: number, q: number, r: number, s: number): void {
    if (this.count >= this.most) return
    const at = this.count++
    this.parts[0]!.setXYZW(at, x, y, z, turn)
    this.parts[1]!.setXYZW(at, wide, deep, kind, power)
    this.parts[2]!.setXYZW(at, tint.r, tint.g, tint.b, 0)
    this.parts[3]!.setXYZW(at, p, q, r, s)
  }
  flush(): void {
    this.mesh.geometry.instanceCount = this.count
    this.mesh.visible = this.count > 0
    if (this.count > 0) for (const part of this.parts) { part.clearUpdateRanges(); part.addUpdateRange(0, this.count * 4); part.needsUpdate = true }
    this.count = 0
  }
}

/** Heights over the floor: slates lie below all of them. */
export const FLOOR = 0.055
export class Signs {
  /** On the floor, hidden by what stands on it, and over everything. */
  readonly low = new Quads(1200, 5, true)
  readonly high = new Quads(1400, 11, false)
  readonly meshes = [this.low.mesh, this.high.mesh]

  ring(x: number, z: number, radius: number, tint: Tint, power = 1, half = 0.03, { dashes = 0, spin = 0, over = false } = {}): void {
    const reach = radius + half + 0.1
    ;(over ? this.high : this.low).put(x, FLOOR, z, 0, reach, reach, Sign.Ring, power, tint, radius, half, dashes, spin)
  }
  area(x: number, z: number, radius: number, tint: Tint, power = 1): void { this.low.put(x, FLOOR - 0.004, z, 0, radius, radius, Sign.Area, 1, tint, radius, power, 0, 0) }
  brackets(x: number, z: number, side: number, tint: Tint, power = 1, half = 0.035): void { this.high.put(x, FLOOR, z, 0, side + 0.15, side + 0.15, Sign.Brackets, power, tint, side, half, 0, 0) }
  cells(x: number, z: number, tint: Tint, bits: number, power = 1): void { this.high.put(x, FLOOR, z, 0, 0.6, 0.6, Sign.Cells, power, tint, bits, 0, 0, 0) }
  line(x: number, z: number, toX: number, toZ: number, tint: Tint, half = 0.12, speed = 2): void {
    const long = Math.hypot(toX - x, toZ - z)
    this.high.put((x + toX) / 2, FLOOR, (z + toZ) / 2, Math.atan2(-(toZ - z), toX - x), long / 2, half + 0.05, Sign.Line, 1, tint, long / 2, half, 2.2, speed)
  }
  /** Something on the floor under a creature. */
  under(kind: number, x: number, z: number, radius: number, tint: Tint, power = 1): void { this.low.put(x, FLOOR + 0.004, z, 0, radius * 1.15, radius * 1.15, kind, power, tint, radius, 0, 0, 0) }
  /** Something that faces the viewer. */
  up(kind: number, x: number, y: number, z: number, wide: number, tint: Tint, size = 1, power = 1): void { this.high.put(x, y, z, 0, wide, wide, kind, power, tint, size, 0, 0, 0) }
  flush(): void { this.low.flush(); this.high.flush() }
}
