// What is drawn to tell things, not to depict them: lines of light in grooves cut into the floor, and small runes at a creature.
// Each is a quad on the floor or facing the viewer, whose shape the shader works out, so that a line is sharp at any distance.
import * as THREE from 'three'
import { shared } from './engine'

export const Sign = {
  /** Radius, half the width of the line, dashes (0: none), turns a second. */
  Ring: 0,
  /** Radius, strength: the ground within a range. */
  Area: 1,
  /** Half its side, half the width: corners of a square, cut off. */
  Brackets: 2,
  /** Which of its four cells are taken, as bits. */
  Cells: 3,
  /** Half its length, half its width, arrow heads for each tile, speed. */
  Line: 4,
  /** What holds a creature: on the floor under it. */
  Frost: 5,
  Weak: 6,
  Gone: 7,
  /** Facing the viewer. */
  Ready: 10,
  Prey: 11,
  Drops: 12,
  Flame: 13,
  Shock: 14,
  Fuse: 15,
  Up: 16,
} as const

const VERTEX = /* glsl */ `
attribute vec4 a, b, c, d; varying vec2 vP; varying vec4 vC; varying vec4 vD; flat varying int vKind;
void main() {
  vKind = int(b.z + 0.5); vP = position.xy * b.xy; vC = vec4(c.rgb, b.w); vD = d;
  if (vKind >= 10) { vec4 e = viewMatrix * vec4(a.xyz, 1.0); e.xy += vP; gl_Position = projectionMatrix * e; return; }
  float s = sin(a.w), k = cos(a.w);
  gl_Position = projectionMatrix * viewMatrix * vec4(a.x + vP.x * k + vP.y * s, a.y, a.z - vP.x * s + vP.y * k, 1.0);
}`
const FRAGMENT = /* glsl */ `
varying vec2 vP; varying vec4 vC; varying vec4 vD; flat varying int vKind; uniform float uTime;
float px;
float inside(float d) { return 1.0 - smoothstep(-px * 0.6, px * 0.6, d); }
float box(vec2 p, vec2 h) { vec2 q = abs(p) - h; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, w = b - a; return length(q - w * clamp(dot(q, w) / dot(w, w), 0.0, 1.0)); }
/** A groove with light in it: a black channel, wider than its light. */
vec4 cut(float d, float half_) {
  float w = max(half_, px * 0.75), line = inside(d - w), groove = inside(d - w - max(0.030, px * 1.5)), core = 1.0 - smoothstep(0.0, w + px, d);
  return vec4(vC.rgb * (0.85 + core * 0.55) * line, max(line, groove * 0.80));
}
/** Light with a dark border, for what stands before other things. */
vec4 rune(float d) { float on = inside(d), dark = inside(d - max(0.035, px * 1.4)); return vec4(vC.rgb * on, max(on, dark * 0.85)); }
void main() {
  px = (fwidth(vP.x) + fwidth(vP.y)) * 0.55; vec2 p = vP; float r = length(p); vec4 o = vec4(0.0);
  if (vKind == 0) {
    float d = abs(r - vD.x); if (d > 0.4) discard;
    o = cut(d, vD.y);
    if (vD.z > 0.5) { float t = fract(atan(p.y, p.x) / 6.2831853 * vD.z + uTime * vD.w), w = px * vD.z / (6.2831853 * vD.x); o *= smoothstep(0.0, w, t) * smoothstep(0.60 + w, 0.60, t); }
  } else if (vKind == 1) {
    if (r > vD.x) discard;
    // Fine rays from its edge inwards.
    float an = atan(p.y, p.x), n = max(24.0, floor(vD.x * 14.0)), ray = abs(fract(an / 6.2831853 * n) - 0.5) * 6.2831853 / n * r, k = pow(r / vD.x, 6.0);
    o = vec4(vC.rgb * (k * 0.11 + inside(ray - 0.007) * pow(r / vD.x, 14.0) * 0.5 + 0.018) * vD.y, 0.0);
  } else if (vKind == 2) {
    vec2 q = abs(p); float d = abs(max(max(q.x, q.y) - vD.x, (q.x + q.y) * 0.7071 - vD.x * 1.19)); if (min(q.x, q.y) < vD.x * 0.40) d = 9.0;
    o = cut(d, vD.y);
  } else if (vKind == 3) {
    int bits = int(vD.x + 0.5), which = (p.x > 0.0 ? 1 : 0) + (p.y > 0.0 ? 2 : 0); bool taken = (bits >> which & 1) == 1;
    vec2 q = abs(p) - 0.25; float cell = max(box(q, vec2(0.215)), (abs(q.x) + abs(q.y)) * 0.7071 - 0.265), fill = inside(cell), rim = inside(abs(cell + 0.014) - 0.014), cross_ = inside(min(abs(q.x - q.y), abs(q.x + q.y)) * 0.7071 - 0.020) * step(max(abs(q.x), abs(q.y)), 0.13);
    vec3 own = taken ? vec3(1.0, 0.10, 0.04) : vC.rgb;
    o = vec4(own * (fill * (taken ? 0.30 : 0.10) + rim * 0.95 + (taken ? cross_ : 0.0)), max(fill * 0.55, rim));
  } else if (vKind == 4) {
    // Darts of light that run along a groove.
    float across = abs(p.y) / vD.y, t = fract((p.x + vD.x) * vD.z - uTime * vD.w + across * 0.45), w = px * vD.z;
    float dart = smoothstep(0.0, w, t) * smoothstep(0.42 + w, 0.42, t) * inside(abs(p.y) - vD.y), thread = inside(abs(p.y) - max(vD.y * 0.18, px * 0.6)), ends = smoothstep(vD.x, vD.x - 0.1, abs(p.x)), on = max(dart, thread * 0.6);
    o = vec4(vC.rgb * on * 1.15, max(on, inside(abs(p.y) - vD.y - 0.035) * 0.7)) * ends;
  } else if (vKind == 5) {
    // Spikes of ice that point outwards from under what is slow.
    float s8 = 0.7853982, a = atan(p.y, p.x) + 0.2, m = mod(a, s8) - s8 * 0.5; vec2 q = r * vec2(cos(m), abs(sin(m))) / vD.x;
    float reach = 0.80 + 0.20 * step(0.5, fract(a / s8 * 0.5)), d = max(q.y - (reach - q.x) * 0.34, 0.52 - q.x) * vD.x, on = inside(d), side = step(sin(m), 0.0);
    o = vec4(vC.rgb * on * (0.55 + 0.6 * side), max(on * 0.85, inside(d - 0.03) * 0.6));
  } else if (vKind == 6) {
    // A ring that is broken in three places: its guard is down.
    float m = mod(atan(p.y, p.x) + uTime * 0.4, 2.0943951) - 1.0471976, d = abs(r - vD.x * 0.86); float gap = smoothstep(0.80, 0.84, abs(m)); vec2 q = vec2(cos(abs(m) - 1.0471976), sin(abs(m) - 1.0471976)) * r;
    float dart = max(abs(q.y) - (q.x - vD.x * 0.48) * 0.42, q.x - vD.x * 0.78); o = cut(d, 0.030) * (1.0 - gap); vec4 in_ = rune(dart); o = mix(o, in_, in_.a);
  } else if (vKind == 7) {
    // Squares that rise and widen under what is in the air.
    float k = max(abs(p.x), abs(p.y)) * 0.75 + (abs(p.x) + abs(p.y)) * 0.25, t = fract(k / vD.x * 2.0 - uTime * 1.1), on = smoothstep(0.66, 0.78, t) * smoothstep(1.0, 0.92, t) * smoothstep(1.0, 0.75, k / vD.x); o = vec4(vC.rgb * on, on * 0.4);
  } else if (vKind == 10) {
    // Two halves of a crystal, one over the other, that want to join: something can be made.
    vec2 q = p / vD.x; float gap = 0.028 + 0.022 * sin(uTime * 4.0); q.y = abs(q.y) - gap; float d = max(-q.y, abs(q.x) * 0.80 + q.y * 0.62 - 0.125) * vD.x; o = rune(d); o.rgb *= 0.75 + 0.6 * step(p.x, 0.0);
  } else if (vKind == 11) {
    // Four darts that close on it.
    vec2 q = abs(p); float k = vD.x * (1.0 + 0.07 * sin(uTime * 8.0)); vec2 u = vec2((q.x + q.y) * 0.7071, abs(q.x - q.y) * 0.7071); o = rune(max(k - u.x + u.y * 0.9, u.x + u.y * 0.2 - k * 1.0 - 0.21));
  } else if (vKind == 12) {
    // Drops that fall from it.
    for (int i = 0; i < 3; i++) { float t = fract(uTime * 0.9 + float(i) * 0.37); vec2 at = vec2((float(i) - 1.0) * 0.15, 0.22 - t * t * 0.55), q = p - at; float w = 0.075, d = length(vec2(q.x, max(q.y, 0.0) * 0.42 + min(q.y, 0.0))) - w * smoothstep(0.24, 0.0, max(q.y, 0.0)); vec4 one = rune(d) * smoothstep(1.0, 0.8, t); o = mix(o, one, one.a); }
  } else if (vKind == 13) {
    // Three tongues of fire over it.
    for (int i = 0; i < 3; i++) { float s = float(i) - 1.0; vec2 q = p / vD.x - vec2(s * 0.27, -0.42 + abs(s) * 0.05); float tall = 0.85 - abs(s) * 0.30 + 0.10 * sin(uTime * 13.0 + s * 2.0), y = q.y / tall; q.x -= sin(uTime * 9.0 + y * 4.0 + s) * 0.07 * y; float w = 0.15 * sqrt(max(0.0, y * 3.0)) * smoothstep(1.0, 0.25, y), d = (abs(q.x) - w) * vD.x; float on = y > 0.0 ? inside(d) : 0.0, core = y > 0.0 ? inside(d + w * 0.55 * vD.x) * smoothstep(0.8, 0.2, y) : 0.0, dark = y > -0.03 ? inside(d - max(0.03, px)) : 0.0; vec4 one = vec4(mix(vC.rgb, vec3(1.0, 0.86, 0.45), core) * on, max(on, dark * 0.55)); o = mix(o, one, one.a); }
  } else if (vKind == 14) {
    // A jagged crown of current that jumps round its head.
    vec2 q = vec2(p.x, p.y * 2.3); float an = atan(q.y, q.x), step_ = floor(uTime * 11.0), z = abs(fract(an / 6.2831853 * 9.0 + step_ * 0.37) - 0.5) * 2.0, d = abs(length(q) - vD.x * (0.80 + 0.30 * z)) * 0.72 - max(0.026, px * 0.8); o = rune(d);
  } else if (vKind == 15) {
    // An eye that has closed on it.
    vec2 q = vec2(abs(p.x), abs(p.y)); float lid = length(vec2(p.x, q.y + 0.13)) - 0.23, beat = 0.045 + 0.018 * sin(uTime * 9.0); o = rune(min(abs(lid) - max(0.018, px * 0.7), length(p) - beat));
  } else {
    for (int i = 0; i < 2; i++) { vec2 q = vec2(abs(p.x), p.y - (float(i) - 0.5) * 0.16 - fract(uTime * 1.5) * 0.08); vec4 one = rune(seg(q, vec2(0.0, 0.09), vec2(0.17, -0.05)) - max(0.024, px * 0.7)); o = mix(o, one, one.a); }
  }
  gl_FragColor = o * vC.a;
}`

export type Tint = { r: number; g: number; b: number }
class Quads {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry>
  private readonly data: Float32Array
  private readonly buffer: THREE.InstancedInterleavedBuffer
  private count = 0
  private readonly most: number
  constructor(most: number, order: number, deep: boolean) {
    this.most = most
    const geometry = new THREE.InstancedBufferGeometry()
    const quad = new THREE.PlaneGeometry(2, 2)
    geometry.setAttribute('position', quad.getAttribute('position'))
    geometry.setIndex(quad.getIndex())
    this.data = new Float32Array(most * 16)
    this.buffer = new THREE.InstancedInterleavedBuffer(this.data, 16)
    this.buffer.setUsage(THREE.DynamicDrawUsage)
    for (const [i, name] of ['a', 'b', 'c', 'd'].entries()) geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4))
    geometry.instanceCount = 0
    this.mesh = new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: shared,
        transparent: true,
        depthWrite: false,
        depthTest: deep,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = order
  }
  put(
    x: number,
    y: number,
    z: number,
    turn: number,
    wide: number,
    deep: number,
    kind: number,
    power: number,
    { r, g, b }: Tint,
    p: number,
    q: number,
    s: number,
    t: number,
  ): void {
    if (this.count < this.most) this.data.set([x, y, z, turn, wide, deep, kind, power, r, g, b, 0, p, q, s, t], this.count++ * 16)
  }
  flush(): void {
    this.mesh.geometry.instanceCount = this.count
    this.mesh.visible = this.count > 0
    if (this.count > 0) {
      this.buffer.clearUpdateRanges()
      this.buffer.addUpdateRange(0, this.count * 16)
      this.buffer.needsUpdate = true
    }
    this.count = 0
  }
}

/** Height over the floor: slates lie below all of them. */
export const FLOOR = 0.055
export class Signs {
  /** On the floor, hidden by what stands on it, and over everything. */
  readonly low = new Quads(1200, 6, true)
  readonly high = new Quads(1400, 20, false)
  readonly meshes = [this.low.mesh, this.high.mesh]

  ring(x: number, z: number, radius: number, tint: Tint, power = 1, half = 0.03, { dashes = 0, spin = 0, over = false } = {}): void {
    const reach = radius + half + 0.12
    this.low.put(x, FLOOR, z, 0, reach, reach, Sign.Ring, power, tint, radius, half, dashes, spin)
    // What is hidden behind a gem or rocks shows through them faintly, so that the ring is whole but doesn't cross the crystal.
    if (over) this.high.put(x, FLOOR, z, 0, reach, reach, Sign.Ring, power * 0.3, tint, radius, half, dashes, spin)
  }
  area(x: number, z: number, radius: number, tint: Tint, power = 1): void {
    this.low.put(x, FLOOR - 0.004, z, 0, radius, radius, Sign.Area, 1, tint, radius, power, 0, 0)
  }
  brackets(x: number, z: number, side: number, tint: Tint, power = 1, half = 0.035): void {
    this.high.put(x, FLOOR, z, 0, side + 0.15, side + 0.15, Sign.Brackets, power, tint, side, half, 0, 0)
  }
  cells(x: number, z: number, tint: Tint, bits: number, power = 1): void {
    this.high.put(x, FLOOR, z, 0, 0.6, 0.6, Sign.Cells, power, tint, bits, 0, 0, 0)
  }
  line(x: number, z: number, toX: number, toZ: number, tint: Tint, half = 0.12, speed = 2): void {
    const long = Math.hypot(toX - x, toZ - z)
    this.high.put((x + toX) / 2, FLOOR, (z + toZ) / 2, Math.atan2(-(toZ - z), toX - x), long / 2, half + 0.05, Sign.Line, 1, tint, long / 2, half, 2.2, speed)
  }
  /** Something on the floor under a creature. */
  under(kind: number, x: number, z: number, radius: number, tint: Tint, power = 1): void {
    this.low.put(x, FLOOR + 0.004, z, 0, radius * 1.15, radius * 1.15, kind, power, tint, radius, 0, 0, 0)
  }
  /** Something that faces the viewer. */
  up(kind: number, x: number, y: number, z: number, wide: number, tint: Tint, size = 1, power = 1): void {
    this.high.put(x, y, z, 0, wide, wide, kind, power, tint, size, 0, 0, 0)
  }
  flush(): void {
    this.low.flush()
    this.high.flush()
  }
}
