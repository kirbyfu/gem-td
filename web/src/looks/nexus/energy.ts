// Everything that is only light, smoke or a mark. A thing is written once and then moves and fades by itself on the GPU, or it is
// written for a single frame (`...Now`). All of it covers a little of what is behind (see ENERGY), so crowds don't turn white.
import * as THREE from 'three'
import { ENERGY, LIGHT, shader, shared, still, type RGB, type Stage } from './engine'

export const Mote = { Glow: 0, Ember: 1, Smoke: 2, Flash: 3, Drop: 4, Flake: 5, Flame: 6, Plasma: 7, Well: 8, Star: 9 } as const
export const Decal = { Scorch: 0, Frost: 1, Acid: 2, Ring: 3, Well: 4, Shade: 5, Cut: 6, Fern: 7, Haze: 8, Wet: 10, Seal: 12 } as const
export const Beam = { Lance: 0, Jet: 1, Prism: 2, Bolt: 3, Whip: 4, Cold: 5, Comet: 6, Column: 7 } as const
type Point = readonly [number, number, number]

const NOISE = /* glsl */ `
float n1(vec2 p) { return texture2D(uNoise, p).r; } float n2(vec2 p) { return texture2D(uNoise, p).g; }
vec4 give(vec3 c, float cover) { float m = max(c.r, max(c.g, c.b)); return vec4(c, clamp(max(m * 0.30, cover), 0.0, 0.94)); }`

const MOTE_VERTEX = /* glsl */ `
attribute vec4 a, b, c, d; uniform float uTime; uniform sampler2D uNoise; varying vec2 vUv; varying vec4 vC, vD; varying vec3 vW;
vec3 flow(vec3 p) { vec2 q = p.xz * 0.13 + uTime * 0.03; return vec3(texture2D(uNoise, q + p.y * 0.2).r, texture2D(uNoise, q.yx + 0.4).g * 0.7, texture2D(uNoise, q * 1.1 + 0.7 - p.y * 0.17).r) - vec3(0.5, 0.35, 0.5); }
void main() {
  float look = floor(d.z + 0.5), s = uTime - a.w, age = s / b.w; if (age < 0.0 || age >= 1.0) { gl_Position = vec4(0, 0, -9, 1); return; }
  float drag = max(d.y, 0.001); vec3 p = a.xyz + b.xyz * (1.0 - exp(-drag * s)) / drag, v = b.xyz * exp(-drag * s); p.y -= 0.5 * d.x * s * s; v.y -= d.x * s;
  vec3 f = flow(p) * d.w; p += f * s * 2.4; v += f * 2.0;
  if (d.x > 0.5 && p.y < 0.03) { p.y = 0.03; v *= 0.1; }
  vec4 e = viewMatrix * vec4(p, 1.0); vec2 w = (viewMatrix * vec4(v, 0.0)).xy; float turn = fract(a.w * 71.3 + a.x * 13.7) * 6.283 + (look == 2.0 ? s * 0.5 : look == 5.0 ? s * 5.0 : 0.0);
  bool streak = look == 1.0 || look == 4.0; vec2 x = streak && length(w) > 0.02 ? normalize(w) : look == 6.0 ? vec2(0, 1) : look == 3.0 || look >= 8.0 ? vec2(1, 0) : vec2(cos(turn), sin(turn));
  float size = c.w * (look == 2.0 ? 0.55 + 1.7 * sqrt(age) : look == 3.0 ? 0.55 + 0.45 * sqrt(age) : look == 6.0 ? 0.6 + 0.8 * age : look == 8.0 ? sin(min(1.0, age * 1.15) * 3.14159) : 1.0 - age * 0.55), long_ = streak ? 1.0 + min(9.0, length(w) * (look == 1.0 ? 1.6 : 0.7)) : 1.0;
  e.xy += x * position.x * size * long_ + vec2(-x.y, x.x) * position.y * size; vUv = position.xy; vC = vec4(c.rgb, age); vD = vec4(look, long_, fract(a.w * 37.7 + a.z * 5.1), s); vW = p + vec3(0.0, position.y * size * 0.5, 0.0); gl_Position = projectionMatrix * e;
}`
const MOTE_FRAGMENT = /* glsl */ `${LIGHT} varying vec2 vUv; varying vec4 vC, vD; varying vec3 vW; ${NOISE}
void main() {
  float r = length(vUv), age = vC.w, seed = vD.z, near = max(0.0, 1.0 - r); int look = int(vD.x + 0.5); vec3 c = vC.rgb; float cover = 0.0, top = max(c.r, max(c.g, c.b));
  if (look == 0) c *= near * near * near * (1.0 - age);
  else if (look == 1) { float w = max(0.0, 1.0 - abs(vUv.y)), l = smoothstep(1.0, 0.3, vUv.x) * smoothstep(-1.0, 0.8, vUv.x); float h = w * w * l; c = mix(c, vec3(top), pow(h, 5.0) * 0.8 * (1.0 - age)) * h * (1.0 - age * age) * (0.7 + 0.3 * sin(vD.w * 40.0 + seed * 9.0)); }
  else if (look == 2) {
    float n = n1(vUv * 0.16 + seed + vD.w * 0.02) * 0.65 + n2(vUv * 0.30 - vD.w * 0.03 + seed * 3.0) * 0.35, body = smoothstep(0.95, 0.15, r + (n - 0.5) * 1.25); cover = body * smoothstep(0.0, 0.08, age) * pow(1.0 - age, 1.4) * 0.62 * smoothstep(0.0, 0.12, vW.y);
    // Smoke is lit by what burns under it.
    vec3 lamp = calm(texture2D(uLamp, lampSpot(vW.xz)).rgb, 1.6); c = (c * (0.8 + 1.2 * n) + lamp * 0.075 * (0.4 + n) + vec3(0.012, 0.013, 0.016) * (0.5 + n) * smoothstep(-0.6, 0.8, vUv.y)) * cover; gl_FragColor = vec4(c, cover); return;
  }
  else if (look == 3) { float star = exp(-abs(vUv.y) * 26.0) * pow(max(0.0, 1.0 - abs(vUv.x)), 2.0) * 0.8, core = pow(near, 6.0) * 2.2, t = (1.0 - age) * (1.0 - age); c = (c * (pow(near, 2.6) * 0.5 + star) + mix(c, vec3(top), 0.7) * core) * t; }
  else if (look == 4) { float w = 1.0 - smoothstep(0.55, 1.0, r); c = (c * w + vec3(1) * smoothstep(0.45, 0.1, length(vUv - vec2(0.2, 0.3))) * 0.6) * (1.0 - age); cover = w * 0.5; }
  else if (look == 5) { float k = max(abs(vUv.x) * 2.6 + abs(vUv.y) * 0.5, abs(vUv.y)), f = 1.0 - smoothstep(0.75, 0.85, k); c *= f * (0.45 + 0.9 * step(vUv.x, vUv.y * 0.3)) * (1.0 - age); }
  else if (look == 6) { vec2 q = vec2(vUv.y, vUv.x); float n = n1(vec2(q.x * 0.22 + seed, q.y * 0.20 - vD.w * 0.5 + seed)); float f = smoothstep(0.62, 0.0, length(q * vec2(1.35 + q.y * 0.6, 0.85)) + (n - 0.45) * 1.3 + age * 0.45); c = mix(c * 0.6, vec3(top) * vec3(1.0, 0.75, 0.45), f * f * f) * f * (1.0 - age); }
  else if (look == 7) { float n = n1(vUv * 0.17 + vD.w * 0.25 + seed) , z = sqrt(max(0.0, 1.0 - r * r)); float ball = smoothstep(1.0, 0.8, r), veins = smoothstep(0.09, 0.0, abs(n - 0.5)); c = (c * (0.25 + pow(1.0 - z, 1.6) * 1.1 + veins * 1.4) + mix(c, vec3(top), 0.75) * pow(near, 2.2) * 1.5) * ball * (1.0 - age); cover = ball * 0.4; }
  else if (look == 9) { // A glint on a facet: four thin rays and a hard point.
    vec2 q = abs(vUv); float rays = exp(-q.y * 30.0) * pow(max(0.0, 1.0 - q.x), 3.0) + exp(-q.x * 30.0) * pow(max(0.0, 1.0 - q.y), 3.0), core = exp(-r * r * 110.0); c = c * (rays * 0.9 + pow(near, 6.0) * 0.35) + vec3(top) * core * 1.6; }
  else { // A well: black in the middle, with a bright rim that is drawn in.
    float a = atan(vUv.y, vUv.x), k = 0.40; float rim = exp(-abs(r - k) * 22.0) * (0.7 + 0.6 * n1(vec2(a * 0.32 + uTime * 0.7, 0.3))), arms = pow(max(0.0, sin(a * 3.0 + log(r + 0.02) * 6.0 + vD.w * 22.0)), 4.0) * smoothstep(1.0, 0.45, r) * smoothstep(k, k + 0.1, r); cover = smoothstep(k + 0.03, k - 0.05, r) * 0.95; c = c * (rim * 1.5 + arms * 0.7) * (1.0 - cover * 0.9) * smoothstep(1.0, 0.7, r); }
  gl_FragColor = give(c, cover * (1.0 - age));
}`

const DECAL_VERTEX = /* glsl */ `
attribute vec4 a, b, c, d; uniform float uTime; varying vec2 vUv, vG; varying vec4 vC, vD; varying float vS;
void main() {
  float s = uTime - a.w, age = s / b.y; if (age < 0.0 || age >= 1.0) { gl_Position = vec4(0, 0, -9, 1); return; }
  float size = b.x * mix(d.x, 1.0, 1.0 - pow(1.0 - min(1.0, s / max(d.y, 0.001)), 3.0)); vec2 r = vec2(cos(b.w), sin(b.w)), p = position.xy * vec2(1.0, d.w); vec3 w = a.xyz + vec3(p.x * r.x + p.y * r.y, 0.0, -p.x * r.y + p.y * r.x) * size;
  vUv = position.xy; vC = c; vD = vec4(b.z, age, d.z, size); vS = s; vG = w.xz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`
const DECAL_FRAGMENT = /* glsl */ `${LIGHT} varying vec2 vUv, vG; varying vec4 vC, vD; varying float vS; ${NOISE}
void main() {
  vec2 p = vUv; float r = length(p); if (r > 1.0 && vD.x > 0.5 && abs(vD.x - 6.0) > 0.5) discard; int look = int(vD.x + 0.5); float age = vD.y, seed = vD.z, size = vD.w, cover = 0.0; vec3 c = vC.rgb * vC.w; float fall = 1.0 - smoothstep(0.3, 1.0, r);
  if (look == 0) {
    // Molten cracks that cool from white through the colour to nothing, in burnt stone.
    vec2 q = vG * 0.42 + (vec2(n1(vG * 0.10), n2(vG * 0.10)) - 0.5) * 0.12; float n = n2(p * 0.21 + seed), edge = smoothstep(0.88, 0.25, r + (n - 0.5) * 0.9);
    float l1 = abs(n1(q) - 0.5), l2 = abs(n2(q * 1.3 + 0.31) - 0.5), wide = 0.030 * (1.0 - age * 0.6) * (1.15 - r); float line = max(smoothstep(wide, wide * 0.15, l1), smoothstep(wide * 0.8, wide * 0.1, l2) * 0.8) * edge;
    float heat = exp(-vS * 1.1) * 0.9 + 0.25 * (1.0 - age), flash = exp(-vS * 7.0); vec3 hot = mix(vC.rgb * 0.8, vec3(1.0, 0.86, 0.62) * max(vC.r, max(vC.g, vC.b)), heat * heat * 0.75);
    cover = edge * (0.62 + 0.3 * n) * smoothstep(1.0, 0.6, age); c = (hot * line * heat * 1.9 + vC.rgb * edge * flash * 0.8) * vC.w * smoothstep(1.0, 0.75, age); gl_FragColor = vec4(c, cover); return;
  } else if (look == 1) {
    // Frost creeps outwards in feathers, then goes back.
    float an = atan(p.y, p.x), open_ = min(1.0, vS * 3.5) * smoothstep(1.0, 0.7, age), n = n2(p * 0.3 + seed); float m = mod(an + seed * 6.0 + (n - 0.5) * 0.5, 0.8976) - 0.4488; vec2 q = r * vec2(cos(m), sin(m)); float twig = abs(fract(q.x * 6.0 - abs(q.y) * 6.5) - 0.5) * 2.0;
    float f = max(smoothstep(0.045, 0.005, abs(q.y)), smoothstep(0.30, 0.05, twig) * step(abs(q.y), 0.33 * (1.0 - q.x))) * 0.8 + smoothstep(0.35, 0.75, n) * 0.4; f *= smoothstep(open_, open_ * 0.55, r + (n - 0.5) * 0.3); vec3 sheen = vec3(0.55, 0.75, 1.0) * 0.20 + vC.rgb * 0.16; c = sheen * f * (1.0 + 2.0 * exp(-vS * 4.0)) * vC.w; cover = f * 0.38; gl_FragColor = vec4(c, cover); return;
  } else if (look == 2) {
    // Acid: a thick pool that eats the floor, bright at its edge, with bubbles.
    float n = n1(p * 0.17 + seed) * 0.7 + n2(p * 0.4 + seed) * 0.3, reach = 0.80 * (1.0 - exp(-vS * 5.0)) * smoothstep(1.0, 0.55, age), v = r + (n - 0.5) * 0.85, body = smoothstep(reach, reach - 0.05, v), rim = body * smoothstep(reach - 0.22, reach - 0.03, v);
    vec2 g = p * 6.0 * size + seed * 9.0, id = floor(g), o = fract(g) - 0.5; float h = fract(sin(dot(id, vec2(12.9, 78.2))) * 43758.5), t = fract(uTime * (0.5 + h) + h * 7.0), bub = smoothstep(0.06, 0.0, abs(length(o + (h - 0.5) * 0.4) - t * 0.30)) * (1.0 - t) * step(0.45, h);
    float sheen = pow(max(0.0, n2(vG * 0.25 + uTime * 0.02) - 0.45) * 2.0, 3.0); c = (vC.rgb * (0.10 + rim * 0.85 + bub * 0.6) + vec3(0.6, 0.8, 0.6) * sheen * 0.6) * body * vC.w * (0.7 + 0.8 * exp(-vS * 3.0)); cover = body * 0.55; gl_FragColor = vec4(c, cover); return;
  } else if (look == 3) { float at = 1.0 - pow(1.0 - age, 2.6), wide = 0.10 * (1.0 - age) / max(1.0, size * 0.75) + 0.008; float n = n1(vec2(atan(p.y, p.x) * 0.48, seed)); float l = exp(-pow((r - at * 0.93) / wide, 2.0)) * (0.35 + 0.9 * n), in_ = smoothstep(at * 0.35, at * 0.95, r) * step(r, at * 0.95) * 0.05; c *= (l + in_) * (1.0 - age) * (1.0 - age); }
  else if (look == 4) { float a = atan(p.y, p.x), s = sin(a * 2.0 + log(r + 0.03) * 5.5 + vS * 13.0) * 0.5 + 0.5; c *= pow(s, 3.0) * smoothstep(1.0, 0.3, r) * smoothstep(0.05, 0.3, r) * sin(age * 3.14159); cover = smoothstep(0.35, 0.0, r) * 0.8 * sin(age * 3.14159); }
  else if (look == 5) { gl_FragColor = vec4(0.0, 0.0, 0.0, pow(1.0 - smoothstep(0.05, 1.0, r), 1.4) * vC.w); return; }
  else if (look == 6) { // A cut through the floor, white-hot, that closes again.
    float x = p.x * 0.5 + 0.5, w = (1.0 - abs(p.x)) * 0.34 * (0.4 + 0.6 * exp(-vS * 3.0)), y = p.y + (n2(vec2(x * 0.6 + seed, 0.2)) - 0.5) * 0.35, l = smoothstep(w, w * 0.2, abs(y)), h = exp(-vS * 3.4); vec3 hot = mix(vec3(1.0, 0.30, 0.10), vec3(1.0, 0.95, 0.9), h); c = hot * l * (h * 2.4 + 0.10 * (1.0 - age)) * vC.w + vC.rgb * exp(-abs(y) * 5.0) * (1.0 - abs(p.x)) * h * h * 0.5; cover = smoothstep(w * 2.2, w, abs(y)) * (1.0 - age) * 0.7; }
  else if (look == 7) { // Current that branches through the floor.
    float a = atan(p.y, p.x) + (n1(vec2(r * 0.42 + seed, seed)) - 0.5) * 1.5, l = 0.0; for (int i = 0; i < 3; i++) { float k = float(5 + i * 7), f = float(i) * 0.3 + floor(a * k / 6.28318) * 0.17, o = (n2(vec2(r * (0.7 + float(i) * 0.6) + seed * 3.0, f)) - 0.5) * 0.6 + (texture2D(uNoise, vec2(r * 0.55 + seed, f)).b - 0.5) * 0.7, m = (fract(a * k / 6.28318 + o) - 0.5) / k * 6.28318 * r; l = max(l, (smoothstep(0.016, 0.0, abs(m)) + 0.35 * smoothstep(0.07, 0.0, abs(m))) * smoothstep(0.10 + float(i) * 0.20, 0.22 + float(i) * 0.24, r) * (1.0 - float(i) * 0.2)); }
    float front = 1.0 - pow(1.0 - min(1.0, age * 2.2), 3.0); c = mix(c, vec3(max(c.r, max(c.g, c.b))), l * 0.35 * (1.0 - age)) * l * smoothstep(1.0, 0.5, r) * smoothstep(front, front - 0.12, r) * pow(1.0 - age, 1.6) * (0.6 + 0.6 * n1(vec2(uTime * 2.0, seed))); }
  else if (look == 8) { // Ground that something works on: a slow swirl of light, without a border, so that many can lie on each other.
    float n = n1(p * 0.12 * size + uTime * vec2(0.012, -0.009) + seed), m = n2(p * 0.24 * size - uTime * vec2(0.017, 0.011)); c *= smoothstep(1.0, 0.1, r) * smoothstep(0.35, 0.75, n * 0.6 + m * 0.4); }
  else if (look == 10) { float n = n1(p * 0.25 + seed), w = smoothstep(0.8, 0.2, r + (n - 0.5) * 0.8) * (1.0 - age); float at = fract(vS * 1.4), rip = exp(-pow((r - at * 0.8) * 16.0, 2.0)) * (1.0 - at) * step(vS, 0.72); c = vC.rgb * (rip * 0.8 + w * 0.10 * smoothstep(0.45, 0.7, n2(vG * 0.4 + uTime * 0.04))) * vC.w; cover = w * 0.34; }
  else { // A seal that closes: for placing and joining.
    float a = atan(p.y, p.x), t = 1.0 - pow(1.0 - min(1.0, age * 2.0), 3.0), arcs = step(fract(a * 3.0 / 6.28318 + vS * 0.4), t) * smoothstep(0.018, 0.0, abs(r - 0.90)) + step(fract(-a * 6.0 / 6.28318 + vS * 0.7), t) * smoothstep(0.014, 0.0, abs(r - 0.72)) * 0.7, rays = smoothstep(0.02, 0.0, abs(fract(a * 12.0 / 6.28318) - 0.5) * r * 0.5) * step(0.74, r) * step(r, 0.88) * 0.5; c *= (arcs + rays) * smoothstep(1.0, 0.5, age); }
  gl_FragColor = give(c, cover);
}`

const BEAM_VERTEX = /* glsl */ `
attribute vec4 a, b, c, d; uniform float uTime; uniform sampler2D uNoise; varying vec2 vUv; varying vec4 vC, vD;
void main() {
  float s = uTime - a.w, age = s / b.w, look = floor(d.x + 0.5); if (age < 0.0 || age >= 1.0) { gl_Position = vec4(0, 0, -9, 1); return; }
  float x = position.x + 0.5; vec3 way = b.xyz - a.xyz; float len = length(way); vec3 p = mix(a.xyz, b.xyz, x), side = normalize(cross(way, cameraPosition - p)), up = normalize(cross(side, way)); float ends = min(1.0, min(x, 1.0 - x) * len * 3.0 / max(0.4, len * 0.5));
  if (look == 3.0) { // Lightning: a new path eight times in its life, jagged at three sizes.
    float t = floor(s * 26.0) * 0.37 + d.y * 7.0, u = x * len; float j = (textureLod(uNoise, vec2(u * 0.045 + t, t * 0.7), 0.0).r - 0.5) * 1.5 + (textureLod(uNoise, vec2(u * 0.16 - t, t), 0.0).g - 0.5) * 0.75 + (textureLod(uNoise, vec2(u * 0.6 + t, 0.5), 0.0).b - 0.5) * 0.22, k = (textureLod(uNoise, vec2(u * 0.07 - t, 0.8 + t), 0.0).g - 0.5) * 0.7; float amp = d.w * ends * min(1.0, 0.35 + len * 0.18); p += side * j * amp + up * k * amp; }
  else if (look == 4.0) { float u = x * len; p += side * (sin(u * 3.1 - uTime * 15.0 + d.y * 6.0) * 0.11 + sin(u * 6.7 - uTime * 23.0) * 0.045) * ends * d.w; p.y += 4.0 * x * (1.0 - x) * len * 0.09 * d.w; }
  float wide = c.w * (look == 6.0 ? mix(0.25, 1.0, x) : 1.0) * (look == 3.0 ? 1.0 - age * 0.5 : 1.0); p += side * position.y * 2.0 * wide; vUv = vec2(x, position.y * 2.0); vC = vec4(c.rgb, age); vD = vec4(look, len, d.y, d.z); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`
const BEAM_FRAGMENT = /* glsl */ `${LIGHT} varying vec2 vUv; varying vec4 vC, vD; ${NOISE}
void main() {
  float x = vUv.x * vD.y, y = vUv.y, age = vC.w, w = max(0.0, 1.0 - abs(y)), fade = (1.0 - age) * (1.0 - age), tail = mix(1.0, smoothstep(0.0, 0.85, vUv.x), vD.w), ends = smoothstep(0.0, 0.05, vUv.x) * smoothstep(0.0, 0.03, 1.0 - vUv.x); int look = int(vD.x + 0.5); vec3 c = vC.rgb; float top = max(c.r, max(c.g, c.b)), seed = vD.z, cover = 0.0;
  if (look == 0) { // Two threads wound round a dark core that carries the light.
    float t = x * 6.5 - uTime * 26.0, h1 = exp(-abs(y - sin(t) * 0.55) * 9.0) * (0.6 + 0.4 * cos(t)), h2 = exp(-abs(y + sin(t) * 0.55) * 9.0) * (0.6 - 0.4 * cos(t)), core = exp(-abs(y) * 15.0), n = n1(vec2(x * 0.20 - uTime * 1.5, y * 0.10 + seed)); c = c * (w * w * 0.40 * (0.3 + n) + (h1 + h2) * 0.9) + mix(c, vec3(top), 0.7) * core * 1.7; }
  else if (look == 1) { float n = n2(vec2(x * 0.55 - uTime * 5.0, y * 0.12 + seed)), cut = smoothstep(0.40, 0.62, n); c = c * w * w * 0.7 * cut + mix(c, vec3(top), 0.55) * exp(-abs(y) * 9.0) * (0.35 + cut) * 1.1; }
  else if (look == 2) { // Split light: the colours part from the white on the way.
    float open_ = 0.10 + 0.55 * vUv.x * vUv.x; vec3 s = vec3(exp(-pow((y - open_ * 0.62) * 6.0, 2.0)), exp(-pow(y * 6.0, 2.0)), exp(-pow((y + open_ * 0.62) * 6.0, 2.0))); c = s * 0.65 * (0.3 + 0.7 * vUv.x) + vec3(1.0, 1.02, 1.08) * exp(-abs(y) * 20.0) * 2.6 + vec3(0.6, 0.75, 1.0) * w * w * 0.10; }
  else if (look == 3) { float core = exp(-abs(y) * 13.0), n = 0.6 + 0.6 * n2(vec2(uTime * 3.7 + seed, x * 0.1)); c = (c * (w * w * w * 0.55 + exp(-abs(y) * 5.0) * 0.5) + mix(c, vec3(top), 0.8) * core * 2.2) * n; fade = 1.0 - age * age; ends = 1.0; }
  else if (look == 4) { float n = n1(vec2(x * 0.17 - uTime * 0.9, y * 0.09 + seed)), body = smoothstep(0.75, 0.35, abs(y) + (n - 0.5) * 0.9); c = c * (body * 0.75 + w * w * 0.15) + mix(c, vec3(top), 0.45) * smoothstep(0.35, 0.05, abs(y + 0.12) + (n - 0.5) * 0.4) * 0.9; cover = body * 0.5 * fade; }
  else if (look == 5) { float n = n2(vec2(x * 0.45 - uTime * 2.6, y * 0.25 + seed)), dust = step(0.80, texture2D(uNoise, vec2(x * 0.11 - uTime * 0.35, y * 0.05)).a) * w; c = c * w * w * (0.25 + 0.8 * n) + mix(c, vec3(top), 0.75) * (exp(-abs(y) * 14.0) * 1.3 + dust * 0.8); }
  else if (look == 6) { float n = n1(vec2(x * 0.22 - uTime * 1.6, y * 0.13 + seed)) * 0.55 + n2(vec2(x * 0.5 - uTime * 2.6, y * 0.3 + seed)) * 0.45, f = smoothstep(0.05, 0.85, w * (0.25 + 0.75 * vUv.x) + (n - 0.55) * 1.7 * (1.05 - vUv.x * 0.6)); c = mix(c * 0.75, vec3(1.0, 0.72, 0.38) * top, f * f * f * vUv.x) * f * 1.2; tail = smoothstep(0.0, 0.9, vUv.x); cover = f * 0.35 * tail; }
  else { float n = n1(vec2(y * 0.10 + seed, x * 0.10 - uTime * 0.16)), m = n2(vec2(y * 0.3 + seed, x * 0.05 - uTime * 0.25)); c = c * (pow(w, 2.2) * 0.5 * (0.35 + n) + exp(-abs(y) * 9.0) * 0.45 * (0.4 + m)) ; tail = pow(max(0.0, 1.0 - vUv.x), 1.5); fade = 1.0 - age; }
  c *= fade * tail * ends; gl_FragColor = give(c, cover * tail * ends);
}`

const BEND_VERTEX = /* glsl */ `attribute vec4 a, b, c, d; uniform float uTime; varying vec2 vUv; varying vec3 vC;
void main() { float s = uTime - a.w, age = s / b.w; if (age < 0.0 || age >= 1.0) { gl_Position = vec4(0, 0, -9, 1); return; } vUv = position.xy; vC = vec3(age, c.x, c.y);
  vec4 e = viewMatrix * vec4(a.xyz, 1.0); if (c.y < 0.5) { e = viewMatrix * vec4(a.xyz + vec3(position.x, 0.0, -position.y) * b.x, 1.0); } else e.xy += position.xy * b.x; gl_Position = projectionMatrix * e; }`
const BEND_FRAGMENT = /* glsl */ `varying vec2 vUv; varying vec3 vC;
void main() { float r = length(vUv); if (r > 1.0) discard; vec2 d = vUv / max(r, 0.01); float k; if (vC.z < 1.5) { float at = 1.0 - pow(1.0 - vC.x, 2.2); k = (exp(-pow((r - at * 0.86) * 9.0, 2.0)) - 0.6 * exp(-pow((r - at * 0.86 + 0.13) * 8.0, 2.0))) * (1.0 - vC.x) * (1.0 - vC.x); } else k = -sin(vC.x * 3.14159) * smoothstep(1.0, 0.0, r) * r * 3.0; gl_FragColor = vec4(-d * k * vC.y * vec2(1.0, 1.7), 0.0, 1.0); }`

class Stream {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry>
  private readonly buffer: THREE.InstancedInterleavedBuffer
  private readonly data: Float32Array
  private next = 0
  private from = 0
  private wrote = 0
  private readonly most: number
  private readonly fresh: boolean
  /** When the last of it is over. */
  private until = -1
  constructor(most: number, vertex: string, fragment: string, fresh: boolean, order: number, { ground = false, segments = 1, add = false } = {}) {
    this.most = most
    this.fresh = fresh
    const g = new THREE.InstancedBufferGeometry(),
      quad = segments > 1 ? new THREE.PlaneGeometry(1, 1, segments, 1) : new THREE.PlaneGeometry(2, 2)
    g.setAttribute('position', quad.getAttribute('position'))
    g.setIndex(quad.getIndex())
    this.data = new Float32Array(most * 16)
    for (let i = 0; i < most; i++) {
      this.data[i * 16 + 3] = -1e4
      this.data[i * 16 + 7] = 0.001
    }
    this.buffer = new THREE.InstancedInterleavedBuffer(this.data, 16)
    this.buffer.setUsage(THREE.DynamicDrawUsage)
    ;['a', 'b', 'c', 'd'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4)))
    g.instanceCount = fresh ? 0 : most
    this.mesh = new THREE.Mesh(
      g,
      shader(
        vertex,
        fragment,
        {},
        {
          ...ENERGY,
          ...(add ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false } : {}),
          polygonOffset: ground,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -3,
        },
      ),
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = order
  }
  /** Which number says how long it lasts. */
  life = 7
  get alive(): boolean {
    return this.fresh ? this.next > 0 : this.until > shared.uTime.value
  }
  put(...v: number[]): void {
    if (this.fresh && this.next >= this.most) return
    const at = this.next
    this.next = this.fresh ? at + 1 : (at + 1) % this.most
    this.wrote++
    this.data.set(v, at * 16)
    this.until = Math.max(this.until, v[3]! + v[this.life]!)
  }
  clear(): void {
    for (let i = 0; i < this.most; i++) this.data[i * 16 + 3] = -1e4
    this.until = -1
    this.wrote = this.from = this.next = 0
    this.buffer.clearUpdateRanges()
    this.buffer.needsUpdate = true
  }
  flush(): void {
    this.mesh.visible = this.alive
    if (this.fresh) this.mesh.geometry.instanceCount = this.next
    if (this.wrote) {
      this.buffer.clearUpdateRanges()
      if (this.fresh) this.buffer.addUpdateRange(0, this.next * 16)
      else if (this.from + this.wrote <= this.most) this.buffer.addUpdateRange(this.from * 16, this.wrote * 16)
      this.buffer.needsUpdate = true
    }
    this.wrote = 0
    if (this.fresh) this.next = 0
    this.from = this.next
  }
}
export interface MoteOptions {
  x: number
  y: number
  z: number
  vx?: number
  vy?: number
  vz?: number
  look: number
  life: number
  size: number
  c: RGB
  fall?: number
  drag?: number
  flow?: number
}
interface DecalOptions {
  turn?: number
  from?: number
  grow?: number
  flat?: number
  y?: number
}
interface SprayOptions {
  look?: number
  fall?: number
  lift?: number
  flow?: number
  way?: readonly [number, number]
}
const EVER = 1e8

export class Energy {
  readonly group = new THREE.Group()
  /** From the settings, 1 or less, and how much of the small things there may be while much happens at once. */
  detail = 1
  thin = 1
  private wait = 0
  private readonly motes = new Stream(3600, MOTE_VERTEX, MOTE_FRAGMENT, false, 12)
  private readonly motesNow = new Stream(900, MOTE_VERTEX, MOTE_FRAGMENT, true, 13)
  private readonly decals = new Stream(420, DECAL_VERTEX, DECAL_FRAGMENT, false, 4, { ground: true })
  private readonly decalsNow = new Stream(900, DECAL_VERTEX, DECAL_FRAGMENT, true, 3, { ground: true })
  private readonly beams = new Stream(320, BEAM_VERTEX, BEAM_FRAGMENT, false, 10, { segments: 28 })
  private readonly beamsNow = new Stream(420, BEAM_VERTEX, BEAM_FRAGMENT, true, 11, { segments: 16 })
  private readonly bends = new Stream(60, BEND_VERTEX, BEND_FRAGMENT, false, 1, { add: true })
  private lamps: { x: number; y: number; z: number; reach: number; c: RGB; at: number; life: number }[] = []
  private readonly stage: Stage

  constructor(stage: Stage) {
    this.stage = stage
    // It has its size where the others have their life.
    this.decals.life = 5
    this.group.add(this.decalsNow.mesh, this.decals.mesh, this.beams.mesh, this.beamsNow.mesh, this.motes.mesh, this.motesNow.mesh)
    stage.bent.add(this.bends.mesh)
  }
  private get now(): number {
    return shared.uTime.value + this.wait
  }
  /** Lets all that `act` makes begin only after so many seconds. */
  after(seconds: number, act: () => void): void {
    this.wait = still ? 0 : seconds
    act()
    this.wait = 0
  }

  mote({ x, y, z, vx = 0, vy = 0, vz = 0, look, life, size, c, fall = 0, drag = 1, flow = 0 }: MoteOptions): void {
    this.motes.put(x, y, z, this.now, vx, vy, vz, life, c.r, c.g, c.b, size, fall, drag, look, flow)
  }
  moteNow(x: number, y: number, z: number, look: number, size: number, c: RGB, seed = 0): void {
    this.motesNow.put(x, y, z, this.now - 0.01 - (seed % 1) * 60, 0, 0, 0, EVER, c.r, c.g, c.b, size, 0, 1, look, 0)
  }
  /** Bits to all sides, fewer of them in a crowd. */
  spray(
    count: number,
    x: number,
    y: number,
    z: number,
    speed: number,
    life: number,
    c: RGB,
    size: number,
    { look = Mote.Ember, fall = 6, lift = 0.7, flow = 0.5, way = [0, 0] }: SprayOptions = {},
  ): void {
    const n = Math.ceil(count * this.thin * this.detail * (still ? 0.3 : 1))
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28318
      const v = speed * (0.3 + Math.random() * 0.9)
      this.mote({
        x,
        y,
        z,
        vx: Math.cos(a) * v + way[0],
        vy: v * lift * (0.3 + Math.random()),
        vz: Math.sin(a) * v + way[1],
        look,
        life: life * (0.5 + Math.random() * 0.8),
        size: size * (0.6 + Math.random() * 0.8),
        c,
        fall,
        drag: 2.2,
        flow,
      })
    }
  }
  decal(
    x: number,
    z: number,
    look: number,
    size: number,
    life: number,
    c: RGB,
    power = 1,
    { turn = Math.random() * 6.28318, from = 1, grow = 0.15, flat = 1, y = 0.012 }: DecalOptions = {},
  ): void {
    this.decals.put(x, y + Math.random() * 0.005, z, this.now, size, life, look, turn, c.r, c.g, c.b, power, from, grow, Math.random(), flat)
  }
  decalNow(x: number, z: number, look: number, size: number, c: RGB, power = 1, seed = 0, y = 0.012): void {
    this.decalsNow.put(x, y, z, this.now - 5, size, EVER, look, 0, c.r, c.g, c.b, power, 1, 0.01, seed, 1)
  }
  shade(x: number, z: number, size: number, k: number): void {
    this.decalsNow.put(x, 0.008, z, this.now - 5, size, EVER, Decal.Shade, 0, 0, 0, 0, k, 1, 0.01, 0, 1)
  }
  beam(a: Point, b: Point, look: number, wide: number, life: number, c: RGB, tail = 0, amp = 1): void {
    this.beams.put(...a, this.now, ...b, life, c.r, c.g, c.b, wide, look, Math.random(), tail, amp)
  }
  beamNow(a: Point, b: Point, look: number, wide: number, c: RGB, tail = 0, seed = 0.5, amp = 1): void {
    this.beamsNow.put(...a, this.now, ...b, EVER, c.r, c.g, c.b, wide, look, seed, tail, amp)
  }
  /** Lightning with branches. */
  bolt(a: Point, b: Point, wide: number, life: number, c: RGB, amp = 1, forks = 0): void {
    this.beam(a, b, Beam.Bolt, wide, life, c, 0, amp)
    for (let i = 0; i < forks; i++) {
      const t = 0.25 + Math.random() * 0.6
      const l = Math.hypot(b[0] - a[0], b[2] - a[2]) * (0.16 + Math.random() * 0.22)
      const w = Math.random() * 6.28
      const m: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
      this.beam(
        m,
        [m[0] + Math.cos(w) * l, Math.max(0.03, m[1] - 0.35), m[2] + Math.sin(w) * l],
        Beam.Bolt,
        wide * 0.5,
        life * 0.7,
        { r: c.r * 0.7, g: c.g * 0.7, b: c.b * 0.7 },
        0,
        amp * 0.8,
      )
    }
  }
  /** A wave that bends the picture: along the ground, or in the air. */
  ring(x: number, y: number, z: number, size: number, life: number, k: number, air = false): void {
    if (!still) this.bends.put(x, y, z, this.now, size, 0, 0, life, k, air ? 1 : 0, 0, 0, 0, 0, 0, 0)
  }
  lens(x: number, y: number, z: number, size: number, life: number, k: number): void {
    if (!still) this.bends.put(x, y, z, this.now, size, 0, 0, life, k, 2, 0, 0, 0, 0, 0, 0)
  }
  lamp(x: number, y: number, z: number, reach: number, c: RGB, life: number): void {
    if (this.lamps.length < 160) this.lamps.push({ x, y, z, reach, c, at: this.now, life })
  }
  clear(): void {
    for (const s of [this.motes, this.decals, this.beams, this.bends]) s.clear()
    this.lamps = []
  }
  flush(): void {
    const now = shared.uTime.value
    this.lamps = this.lamps.filter(({ at, life }) => now - at < life)
    for (const l of this.lamps) {
      if (l.at > now) continue
      const k = (1 - (now - l.at) / l.life) ** 2
      this.stage.lamp(l.x, l.y, l.z, l.reach, l.c.r * k, l.c.g * k, l.c.b * k)
    }
    this.stage.bending = this.bends.alive
    for (const s of [this.motes, this.motesNow, this.decals, this.decalsNow, this.beams, this.beamsNow, this.bends]) s.flush()
  }
}
