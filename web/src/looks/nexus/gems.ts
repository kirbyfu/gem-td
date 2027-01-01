// Gems that are carved sculptures: tools/art/nexus/gems makes them. Every corner knows how much sky it sees, how far the window's light
// has come through the stone to get there, how much stone the eye looks through and how much there is to the light inside. Colour is what
// such a length of stone lets through: pale and hot where it is thin, deep and dark where it is thick. Cut stones are followed facet by facet.
import * as THREE from 'three'
import { LIGHT, shader, TURN } from './engine'
import { framing } from './framing'
import { Batch, depthOf } from './stock'

const files = import.meta.glob<string>('../../../../build/art/nexus-gems/gems.{pack,json}', { eager: true, query: '?url', import: 'default' })
const url = (end: string): string => files[`../../../../build/art/nexus-gems/gems.${end}`]!
/** How one stands, as `Gem` in kit.py says, and a part of it that moves. */
interface Stand { lean: number; front: number; high: number; base?: string }
interface Moving { at: Three; pace?: number; bob?: number }
/** All of that, with the place of its light and of its glints, and how much of the board behind it it covers: as much as a post of that height in the middle of its tile. */
export interface Form extends Stand { parts: Moving[]; heart: THREE.Vector3; glints: THREE.Vector3[]; covers: number }
type Three = [number, number, number]
/** `hearts`: place, reach and strength of the lights inside. `glints`: where it may sparkle. `stones`: how many planes each cut stone has, and how wide it is from its middle, the long way left out. */
interface Model { vertices: number; index: number; low: Three; size: number; form?: Stand; part?: Moving; hearts: [number, number, number, number, number][]; glints?: Three[]; stones: [number, number][] }
/** What a length of stone holds back of red, green and blue, by type. */
const HOLD: Three[] = [[0.75, 2.2, 0.30], [2.6, 0.38, 0.32], [0.20, 0.13, 0.10], [2.7, 0.46, 2.9], [0.55, 1.05, 0.36], [0.36, 4.5, 8.2], [4.8, 1.85, 0.28], [0.12, 0.48, 3.0]]
/** Texels of a row in what the shader knows: the planes of one stone, or the lights of a model and what it holds back. */
const ROW = 97
/** Pixels of a tile from which on the bevels are drawn. */
const FINE = 130
/** Of a tile, in the shape for the whole board: about a pixel there. What is finer would only be drawn over and over. */
const GRAIN = 1 / 27

const PLACE = /* glsl */ `
in vec2 facing; in vec4 baked, stuff; in vec4 aPos, aTurn, aTint, aAnim; uniform float uTime; ${TURN}
vec3 place(vec3 p) { return spin(aTurn, p * aPos.w) + aPos.xyz; }`
const VERTEX = `${PLACE} uniform highp sampler2D uKnown;
flat out vec4 vTurn, vTint, vAnim, vHeart, vSecond; flat out float vWide; flat out vec3 vEye, vHold; flat out vec2 vStuff; flat out int vStone, vFine; out vec3 vP, vW, vN; centroid out vec4 vBaked;
void main() {
  vec3 p = place(position), n = vec3(facing, 1.0 - abs(facing.x) - abs(facing.y)); if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x < 0.0 ? -1.0 : 1.0, n.y < 0.0 ? -1.0 : 1.0);
  int model = int(stuff.w * 255.0 + 0.5), stone = int(stuff.z * 255.0 + 0.5); vec4 hold = texelFetch(uKnown, ivec2(0, model), 0); vHold = hold.rgb; vHeart = texelFetch(uKnown, ivec2(1, model), 0); vSecond = texelFetch(uKnown, ivec2(2, model), 0); float reach = max(0.1, fract(vHeart.w)); vWide = reach * reach * 0.030; vHeart.w = floor(vHeart.w) * 0.01; vSecond.w = floor(vSecond.w) * 0.01; vStone = stone > 0 ? int(hold.w) + stone - 1 : -1;
  vP = position; vW = p; vN = n; vTurn = aTurn; vTint = aTint; vAnim = aAnim; vStuff = stuff.xy; vBaked = baked * baked;
  vEye = spin(vec4(-aTurn.xyz, aTurn.w), cameraPosition - aPos.xyz) / aPos.w; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
#ifdef FAR
  vStone = -1; vFine = 2;
#else
  // A stone is only followed where it is large enough on the screen to show it.
  float away = length(cameraPosition - aPos.xyz) / aPos.w; if (vStone >= 0 && texelFetch(uKnown, ivec2(${ROW - 1}, vStone), 0).w < away * (away < 12.0 ? 0.0035 : 0.0072)) vStone = -1; vFine = away < 12.0 ? 5 : 2;
#endif
}`

// vAnim: power, seed, how far it steps back. vBaked: sky, the window's way through the stone, the eye's, and the way to the light inside.
const FRAGMENT = /* glsl */ `
${LIGHT} ${TURN}
flat in vec4 vTurn, vTint, vAnim, vHeart, vSecond; flat in float vWide; flat in vec3 vEye, vHold; flat in vec2 vStuff; flat in int vStone, vFine; in vec3 vP, vW, vN; centroid in vec4 vBaked; uniform highp sampler2D uKnown;
/** The window as the gems have it: a little more from the side and the front than the sun. */
const vec3 WINDOW = vec3(-0.7681, 0.6266, 0.1314);
/** How much a tile of stone holds back: carved ones are thin, and as dense as they have to be to show it. */
const float DENSE = 19.0, CLEAR = 2.8;
/** The hall about it: the window with its bars, lamps along the walls, a dark floor. */
vec3 hall(vec3 d, float soft) {
  vec3 c = room(d, soft) * 0.9; float s = 0.02 + soft * 0.4;
  vec3 x = normalize(cross(WINDOW, vec3(0, 1, 0))), y = cross(x, WINDOW); vec2 p = vec2(dot(d, x), dot(d, y));
  float bars = smoothstep(0.0, s + 0.02, abs(p.x)) * smoothstep(0.0, s + 0.02, abs(p.y - 0.03));
  c += vec3(1.0, 0.97, 0.92) * 5.5 * step(0.0, dot(d, WINDOW)) * smoothstep(0.22 + s, 0.22 - s, abs(p.x)) * smoothstep(0.26 + s, 0.26 - s, abs(p.y)) * mix(bars, 1.0, min(1.0, soft * 4.0)) / (1.0 + soft * 7.0);
#ifndef FAR
  // Small lamps all round, for glints.
  vec2 a = vec2(atan(d.x, d.z) * 1.9099, d.y * 3.2), q = fract(a) - 0.5; float one = fract(sin(dot(floor(a), vec2(12.99, 78.23))) * 43758.55);
  c += mix(vec3(1.0, 0.72, 0.42), vec3(0.75, 0.85, 1.0), step(0.8, one)) * step(0.55, one) * 3.0 * smoothstep(0.26 + s, 0.05, length(q)) * smoothstep(-0.9, -0.1, d.y) / (1.0 + soft * 6.0);
#endif
  return c;
}
/** What cut stones throw to the eye: the same, and the tall pale walls between, which one facet shows and the next does not. */
vec3 walls(vec3 d) { vec3 c = hall(d, 0.02); float a = atan(d.x, d.z); c += vec3(0.80, 0.90, 1.0) * 1.9 * smoothstep(0.45, 0.52, sin(a * 5.0 + 0.8 + floor(d.y * 4.0) * 2.1)) * smoothstep(-0.55, -0.45, d.y) * smoothstep(0.75, 0.65, d.y); return c; }
/** Light of a heart that is scattered towards the eye along a length of its line, and where on it most of that is. */
float along(vec4 heart, float wide, vec3 p, vec3 d, float far, out float at) {
  vec3 w = heart.xyz - p; float s = dot(w, d), near = sqrt(max(dot(w, w) - s * s, 0.0) + wide); at = clamp(s, 0.0, far); return (atan((far - s) / near) + atan(s / near)) / (near * near) * 0.05 * heart.w;
}
// What is left of the darks, and how strong the light inside is: more of both from far, where they are a few pixels.
#ifdef FAR
const float DARK = 0.24, LIT = 2.2;
#else
const float DARK = 0.07, LIT = 1.0;
#endif
/** Darker darks, so that what is bright stands out. */
vec3 deepen(vec3 c) { float m = max(c.r, max(c.g, c.b)); return c * (DARK + 1.55 * m * m / (m * m + 0.20)); }
/** Light in a ruby is a fire's: gold, where the stone alone would make it pink. */
vec3 flame(vec3 hold) { return hold * vec3(1.0, 1.0 - 0.72 * smoothstep(4.0, 7.0, hold.b), 1.0 + smoothstep(4.0, 7.0, hold.b)); }
/** The light itself: the colour of the stone round it, white where it is strongest. */
vec3 lamp_(float much, vec3 hold) { hold = flame(hold); vec3 gold = vec3(1.0, 1.0, 1.0 - 0.75 * smoothstep(1.0, 3.0, hold.b)); return (exp(-hold * 0.24) * much + exp(-hold * 0.06) * much * much * much / (much * much + 4.0)) * gold; }
vec3 backWard(vec3 v) { return spin(vTurn, v); }
/** Flecks of pure colour, soft and at three depths, another one from every side. */
vec3 fires(vec3 c, vec3 through_, vec3 eye, float much, float seed, float cover) {
#ifdef FAR
    const int LAYERS = 1;
#else
    const int LAYERS = 3;
#endif
    for (int k = 0; k < LAYERS; k++) {
      float low = float(k); vec3 q = vP + through_ * (0.02 + 0.05 * low); vec4 a = texture(uNoise3, q * (0.8 + 0.4 * low) + seed + low * 0.31), e = texture(uNoise3, q * (1.5 + 0.8 * low) + 0.5 - seed);
      float turn_ = dot(normalize(a.rgb - 0.5), eye), on = smoothstep(0.44, 0.68, e.b + (a.g - 0.5) * 0.45) * smoothstep(-0.25, 0.6, turn_); vec3 hue = spectrum(a.r * 2.6 + turn_ * 0.55 + low * 0.3); hue = hue * hue * 1.15;
      c = mix(c, c * 0.45 + hue * much, on * cover * (0.95 - 0.2 * low));
    }
    return c;
}
#ifndef FAR
/** Follows the eye's line in a cut stone: from facet to facet, out where it is not thrown back, and past the light inside. */
vec3 followed(vec3 p, vec3 d, vec3 hold, float power, float open_, out float first) {
  first = 0.0;
  vec3 sum = vec3(0.0), left = exp(-hold * 0.45);
  for (int k = 0; k < vFine; k++) {
    float far = 9.0; vec3 m = -d;
    for (int i = 0; i < ${ROW - 1}; i++) { vec4 f = texelFetch(uKnown, ivec2(i, vStone), 0); if (dot(f.xyz, f.xyz) < 0.1) break; float c = dot(f.xyz, d); if (c > 1e-4) { float t = (f.w - dot(f.xyz, p)) / c; if (t < far) { far = t; m = f.xyz; } } }
    far = clamp(far, 0.0, 2.0); if (k == 0) first = far; float at, core = along(vHeart, vWide * 0.28, p, d, far, at); vec3 way = exp(-hold * at * CLEAR);
    sum += left * way * lamp_(core * (k == 0 ? 0.030 : 0.007) * power, hold); left *= exp(-hold * far * CLEAR); p += d * far;
    // Out into the hall, red and blue a little apart.
    vec3 o = refract(d, -m, 1.62); bool held = dot(o, o) < 0.1; float c = dot(d, m), f = held ? 1.0 : 0.06 + 0.94 * pow(1.0 - clamp(sqrt(max(0.0, 1.0 - 2.62 * (1.0 - c * c))), 0.0, 1.0), 5.0);
    if (!held) {
      vec3 r = refract(d, -m, 1.57), b = refract(d, -m, 1.67); vec3 e = walls(backWard(o)); if (k < 2 && vFine > 2) { e.r = dot(r, r) < 0.1 ? e.r : walls(backWard(r)).r; e.b = dot(b, b) < 0.1 ? e.b : walls(backWard(b)).b; }
      // The floor below is dim, and all that is open gives a little.
      sum += left * (1.0 - f) * (e + vec3(0.05, 0.053, 0.06) * (0.4 + 0.6 * clamp(backWard(o).y + 0.5, 0.0, 1.0))) * open_ * 1.9;
    }
    left *= f; if (max(left.r, max(left.g, left.b)) < 0.03) break; d = reflect(d, m);
  }
  return sum + exp(-hold * (0.45 + first * CLEAR)) * 0.11 * open_ + left * vec3(0.10, 0.10, 0.11) * open_;
}
#endif
void main() {
  vec3 d = normalize(vP - vEye), n = normalize(vN), wd = spin(vTurn, d); vec4 b = clamp(vBaked, 0.0, 1.0); float sky = b.x, way = b.y, deep = b.z * 0.5, inward = b.w * 0.5, seed = vAnim.y; int stuff = int(vStuff.x * 255.0 + 0.5) & 15; float own = vStuff.y;
  // Where the surface bends within a pixel, as on a bevel, its gleam is as wide as that.
  vec3 bx = dFdx(vN), by = dFdy(vN); float bent = min(0.5, dot(bx, bx) + dot(by, by));
  vec3 flat_ = cross(dFdx(vP), dFdy(vP)); flat_ *= sign(dot(flat_, n)) / max(length(flat_), 1e-9);
  // Carved stone keeps the small planes of the tool.
  if (stuff != 6 && stuff != 1) n = normalize(mix(n, flat_, (stuff == 7 ? 0.2 : 0.75) * smoothstep(0.06, 0.004, bent)));
  if (dot(n, d) > -0.02) n = normalize(n - d * (dot(n, d) + 0.02));
  float nv = clamp(-dot(n, d), 0.02, 1.0), f0 = vStone >= 0 ? 0.085 : 0.05, f = min(0.55, f0 + (1.0 - f0) * pow(1.0 - nv, 5.0)); vec3 wn = spin(vTurn, n), v = -wd, mirror = reflect(wd, wn);
  // A neighbour's shade: asked for where the light comes from, out of its own.
  
#ifdef FAR
  float sun = 0.25 + 0.75 * texture(uShadow, (uShadowM * vec4(vW + uSun * 0.9 + wn * 0.045, 1.0)).xyz - vec3(0.0, 0.0, 0.0012));
#else
  float sun = 0.25 + 0.75 * sunAt(vW + uSun * 0.9, wn);
#endif
  vec3 from, lamp = lampAt(vW, wn, from); float nl = dot(wn, WINDOW), lit_ = exp(-way * 26.0), fall = max(nl, 0.0), sunny = sun * 0.85 + 0.15;
  vec3 tint = vTint.rgb, hold = vHold, half_ = normalize(WINDOW + v), c; float power = vAnim.x, flash = vTint.a, beat = 1.0 + still_ * 0.10 * sin(uTime * 2.1 + seed * 30.0);
  float hard = 1.0 / (1.0 / 900.0 + bent * 0.7), shine = pow(max(dot(wn, half_), 0.0), hard) * (0.6 + 16.0 * hard / 900.0), soft = 0.015 + min(0.4, sqrt(bent) * 0.5);
  if (stuff == 7) hold = vec3(0.75, 1.9, 0.14); if (stuff == 5) hold *= vStone >= 0 ? 0.8 : 1.25; if (stuff == 3) hold *= 0.30; if (stuff == 4) hold *= vec3(1.0, 0.55, 1.0);
  // The light inside, as it reaches this place: white beside it, then the colour of the stone, then none.
  vec3 to = vHeart.xyz - vP; float far = length(to), wrap = 0.30 + 0.70 * max(0.0, dot(n, to / max(far, 1e-4))), heat = (0.10 + power * 0.95) * beat * (1.0 + flash * 0.4) * LIT;
  vec3 gold = vec3(1.0, 0.95, 0.9 - 0.65 * smoothstep(1.0, 3.0, hold.b)), warm = flame(hold), ember = gold * exp(-warm * (0.20 + inward * DENSE * 0.5 + far * 3.0)) * vHeart.w * 0.030 / (far * far + 0.022) * exp(-far * far * 7.0);
  if (vSecond.w > 0.0) { vec3 t2 = vSecond.xyz - vP; float f2 = length(t2); ember += gold * exp(-warm * (0.3 + f2 * 3.0)) * vSecond.w * 0.018 / (f2 * f2 + 0.022) * exp(-f2 * f2 * 7.0); }
  if (stuff == 1 || stuff == 2) {
    vec3 albedo = stuff == 1 ? vec3(0.80, 0.50, 0.17) : vec3(0.075, 0.073, 0.078), h = texture(uNoise3, vP * (stuff == 1 ? 9.0 : 5.0) + seed).rgb - 0.5; vec3 k = normalize(wn + h * (stuff == 1 ? 0.22 : 0.5)); float shade = sky * sky;
    if (stuff == 1) { // Old bronze: dark in the hollows, bright where hands have been.
      vec3 m = reflect(wd, k); float d_ = max(dot(k, WINDOW), 0.0); c = albedo * (uKey * d_ * d_ * lit_ * sun * 0.24 + 0.02 * shade) + albedo * hall(m, 0.05) * 1.5 * mix(0.06, 1.0, shade) * (0.3 + 0.7 * lit_) + albedo * vec3(1.0, 0.8, 0.5) * smoothstep(-0.2, 1.0, m.y) * smoothstep(-0.2, 1.0, m.y) * 0.18 * shade; c += albedo * shine * uKey * lit_ * sun * 0.8;
    } else c = albedo * (uKey * max(dot(k, WINDOW), 0.0) * lit_ * sun * 1.25 + 0.16 * shade + lamp * 0.4 * shade);
    c *= mix(0.35, 1.0, sky); c += ember * heat * albedo * 1.3 * wrap; gl_FragColor = vec4(back(c, vAnim.z), 1.0); return;
  }
  vec3 through_ = refract(d, n, 1.0 / 1.6), rim = vec3(0.50, 0.66, 1.0) * pow(1.0 - nv, 2.5) * max(0.0, dot(wn, vec3(0.53, 0.30, -0.79)) + 0.25) * (0.15 + 0.85 * sky);
  if (stuff == 6) { 
    // Opal: milk that light goes soft in. Blue where it scatters, warm where it comes through, a cloud of light that moves under the face, and flecks of fire far below it.
    vec3 eye = spin(vec4(-vTurn.xyz, vTurn.w), half_); float soft_ = smoothstep(-0.45, 1.0, nl), milk = exp(-way * 5.0), hollow = mix(0.10, 1.0, sky * sky);
    vec3 pale = vec3(1.0, 0.46, 0.72), dusk = vec3(0.13, 0.03, 0.14); float veil = exp(-deep * 7.0);
    c = uKey * sunny * (pale * soft_ * soft_ * milk * 0.42 + dusk * (1.0 - soft_ * 0.8)) + pale * (0.008 + veil * 0.16) * (0.25 + 0.75 * milk);
    // The cloud: it stands where the light's mirror is, but deeper, so that it slides against the face.
    vec3 w = texture(uNoise3, vP * 0.9 + through_ * 0.12 + seed).rgb; float cloud = pow(max(0.0, dot(normalize(n + (w - 0.5) * 0.7), normalize(eye + vec3(0.35, -0.25, 0.25)))), 5.0); c += vec3(0.62, 0.62, 1.0) * cloud * 0.42 * (0.4 + 0.6 * milk);
    c = fires(c, through_, eye, 0.10 + 0.62 * soft_ * milk, seed, 1.0);
#ifdef FAR
    c *= vec3(0.98, 0.56, 0.80);
#endif
    c *= hollow; float at, core = along(vHeart, vWide, vP, through_, 0.5, at); c += (vec3(0.55, 0.72, 1.0) * core * 0.010 + vec3(0.75, 0.70, 1.0) * ember * 0.35) * heat * nv;
    c += hall(mirror, soft) * f * mix(0.06, 1.0, sky) * 0.9 + uKey * shine / (1.0 + 0.3 * shine) * lit_ * sun * 0.5 + rim * 0.7; c = deepen(c); c *= 1.0 + flash * 1.6; gl_FragColor = vec4(back(c, vAnim.z), 1.0); return;
   }
  float open_ = (1.0 - f) * mix(0.25, 1.0, sky), thin;
#ifndef FAR
  if (vStone >= 0) { c = followed(vP, through_, hold, heat, open_ * (0.35 + 0.65 * sunny) * 0.9, deep); thin = 0.0; c += exp(-hold * (0.5 + deep * CLEAR * 1.6)) * (1.0 - f) * (vec3(0.10, 0.11, 0.13) * sky + uKey * sunny * exp(-way * 5.0) * smoothstep(0.75, -0.5, nl) * 0.8) * exp(-deep * 11.0);
    c += uKey * sunny * lit_ * fall * exp(-hold * 1.2) * 0.06; } else
#endif
  {
    vec3 let_ = exp(-hold * (0.55 + deep * DENSE)); thin = exp(-deep * 30.0); float gather = mix(0.10, 1.0, smoothstep(0.70, -0.55, nl));
    // Light from behind, which has to come through all that is there, and the window's that is on its way out on the far side.
    vec3 behind = vec3(0.15, 0.16, 0.20) * (0.25 + 0.75 * sky) + uKey * vec3(1.15, 1.0, 0.72) * sunny * exp(-hold * way * 7.0 - way * 5.0) * gather * 1.05; c = let_ * behind * (1.0 - f);
    // What the face itself sends back, which gives the form.
    c += uKey * sunny * lit_ * fall * exp(-hold * 1.25) * 0.13 * mix(0.4, 1.0, sky);
#ifndef FAR
    // What its own far side throws back to the eye: another piece of the hall from every facet, which slides as it sways.
    vec3 thrown = reflect(through_, normalize(n + vec3(own - 0.5, fract(own * 7.3) - 0.5, 0.0) * 0.5)); c += walls(spin(vTurn, thrown)) * mix(tint * 1.1, vec3(1.0), 0.5) * exp(-hold * (0.45 + deep * DENSE * 0.5)) * open_ * sunny * 0.30;
#endif
    // The light inside, seen through the body.
    float at, core = along(vHeart, vWide, vP, through_, deep * 1.6, at); c += exp(-hold * at * DENSE * 0.16) * lamp_(core * 0.062 * heat, hold) * (1.0 - f);
  }
  if (stuff == 5) c += exp(-hold * (hold.b > 6.0 || hold.r < 0.13 ? 0.20 : 0.75) * (1.6 - nv)) * (0.35 + 1.3 * heat);
  c += ember * heat * mix(wrap, 1.0, thin) * (0.25 + 0.75 * sky) * (vStone >= 0 ? 0.12 : 1.0);
  // Edges hold the light like a wick.
  c += exp(-hold * 0.7) * smoothstep(0.01, 0.15, bent) * uKey * sunny * (0.03 + 0.15 * lit_) * sky;
  // The surface: the hall in it, and the window as a small hard light.
  float free = mix(0.05, 1.0, sky * sky); vec3 sheen = hall(mirror, soft) * f * free * (0.35 + 0.65 * sun); float glossy = vStone >= 0 ? 1.0 : 0.42; float most = max(sheen.r, max(sheen.g, sheen.b)); sheen *= mix(tint * 0.85 + 0.10, vec3(1.0), smoothstep(0.12, 0.6, most) * (vStone >= 0 ? 1.0 : 0.5)) / (1.0 + 0.8 * most); c += sheen * glossy + uKey * shine / (1.0 + 0.30 * shine) * lit_ * sun * 0.45 * glossy + rim * (vStone >= 0 ? 0.2 : 0.5) + lamp * (pow(max(dot(wn, normalize(from + v)), 0.0), 60.0) * 0.5 + 0.10 * exp(-hold)) * free;
#ifdef FAR
  // Small on the screen, its colour has to tell it apart before all else.
  c = c * 1.25 * mix(vec3(1.0), tint * 1.1 + 0.04, 0.8) + tint * (0.03 + 0.13 * sky * (0.4 + 0.6 * fall));
#endif
  c *= mix(0.25, 1.0, smoothstep(0.0, 0.45, sky));
  if (stuff == 7) c = fires(c, through_, spin(vec4(-vTurn.xyz, vTurn.w), half_), 0.15 + 0.6 * sunny * exp(-way * 5.0), seed, 0.75);
  c = deepen(c);
  // What has no colour lives by contrast: facets are either dark or bright.
  if (vStone >= 0 && hold.b < 0.15) { float m = max(c.r, max(c.g, c.b)); c *= mix(0.30, 1.12, smoothstep(0.10, 0.60, m)); }
  c *= 1.0 + flash * 0.7; gl_FragColor = vec4(back(c, vAnim.z), 1.0);
}`

function covers({ lean, front, high }: Stand, g: THREE.BufferGeometry): number {
  const at = g.getAttribute('position')
  let most = 0
  for (let i = 0; i < at.count; i++) {
    const [y, z] = [at.getY(i), at.getZ(i)]
    most = Math.max(most, high + y * Math.cos(lean) - z * Math.sin(lean) - (front + y * Math.sin(lean) + z * Math.cos(lean)) * Math.tan(framing.tilt))
  }
  return most
}
/** Puts the triangles nearest to the eye first, which always looks from about the same side: what is behind them is then not drawn in vain. */
function nearest(g: THREE.BufferGeometry, lean: number): THREE.BufferGeometry {
  const [at, index] = [g.getAttribute('position').array, g.index!.array]
  const [up, front] = [Math.sin(framing.tilt + lean), Math.cos(framing.tilt + lean)]
  const near = new Float32Array(index.length / 3)
  for (let i = 0; i < index.length; i++) near[Math.floor(i / 3)]! += at[index[i]! * 3 + 1]! * up + at[index[i]! * 3 + 2]! * front
  const order = Uint32Array.from(near.keys()).sort((a, b) => near[b]! - near[a]!)
  g.setIndex(new THREE.BufferAttribute(Uint16Array.from({ length: index.length }, (_, i) => index[order[Math.floor(i / 3)]! * 3 + (i % 3)]!), 1))
  return g
}
/** The same corners with the triangles that are left when all in a cube of `GRAIN` with one material become one. */
function coarser(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const [at, stuff, index] = [g.getAttribute('position'), g.getAttribute('stuff').array, g.index!.array]
  const first = new Map<number, number>()
  const to = Uint16Array.from({ length: at.count }, (_, i) => {
    const key = [at.getX(i), at.getY(i), at.getZ(i)].reduce((sum, x) => sum * 128 + Math.round(x / GRAIN) + 64, stuff[i * 4]! & 15)
    if (!first.has(key)) first.set(key, i)
    return first.get(key)!
  })
  const seen = new Set<number>()
  const left: number[] = []
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [to[index[i]!]!, to[index[i + 1]!]!, to[index[i + 2]!]!]
    if (a === b || b === c || a === c) continue
    // By the lowest corner first, so that one that faces the other way counts as another.
    const key = a < b && a < c ? (a * 65536 + b) * 65536 + c : b < c ? (b * 65536 + c) * 65536 + a : (c * 65536 + a) * 65536 + b
    if (seen.has(key)) continue
    seen.add(key)
    left.push(a, b, c)
  }
  const made = new THREE.BufferGeometry()
  for (const [name, one] of Object.entries(g.attributes)) made.setAttribute(name, one)
  made.setIndex(new THREE.BufferAttribute(Uint16Array.from(left), 1))
  return made
}
/** The sculptures, named by type and tier, as '5-4'. Used like `Crystals`. */
export class Gems {
  private readonly shapes = new Map<string, THREE.BufferGeometry[]>()
  private readonly batches: Batch[] = []
  private readonly near: THREE.ShaderMaterial
  private readonly small: THREE.ShaderMaterial
  private readonly depth: THREE.ShaderMaterial
  readonly forms = new Map<string, Form>()

  static async load(): Promise<Gems> {
    const [info, bytes] = await Promise.all([
      fetch(url('json')).then((r) => r.json() as Promise<Record<string, Model>>),
      fetch(url('pack')).then((r) => new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),
    ])
    return new Gems(info, new Uint8Array(bytes))
  }
  private constructor(info: Record<string, Model>, bytes: Uint8Array) {
    const made = new Map<string, THREE.BufferGeometry>()
    let at = 0
    const models = Object.entries(info)
    let rows = models.length
    const known = new Float32Array((rows + models.reduce((sum, [, { stones }]) => sum + stones.length, 0)) * ROW * 4)
    for (const [i, [name, model]] of models.entries()) {
      known.set([...HOLD[Number(name[0])]!, rows], i * ROW * 4)
      // The reach goes behind the point of the strength.
      model.hearts.forEach(([x, y, z, reach, power], k) => known.set([x, y, z, Math.round(power * 100) + Math.min(reach, 0.95)], (i * ROW + 1 + k) * 4))
      const [g, end] = unpack(model, bytes, at, i, known.subarray(rows * ROW * 4))
      rows += model.stones.length
      at = end
      made.set(name, g)
      // The parts come after what they belong to.
      if (model.part) this.forms.get(name.split('+')[0]!)!.parts.push(model.part)
      if (model.form) {
        const [x, y, z] = model.hearts[0]!
        this.forms.set(name, { ...model.form, parts: [], heart: new THREE.Vector3(x, y, z), glints: model.glints!.map((one) => new THREE.Vector3(...one)), covers: covers(model.form, g) })
      }
    }
    for (const [name, g] of made) {
      const simple = made.get(`${name}~`)
      if (simple) this.shapes.set(name, [g, simple, coarser(simple)])
    }
    const table = new THREE.DataTexture(known, ROW, known.length / ROW / 4, THREE.RGBAFormat, THREE.FloatType)
    table.needsUpdate = true
    const uniforms = { uKnown: { value: table } }
    const fragment = FRAGMENT.replaceAll('still_', matchMedia('(prefers-reduced-motion: reduce)').matches ? '0.0' : '1.0')
    this.near = shader(VERTEX, fragment, uniforms)
    this.small = shader(VERTEX, fragment, uniforms, { defines: { FAR: '' } })
    this.depth = depthOf(`${PLACE} void main() { gl_Position = projectionMatrix * viewMatrix * vec4(place(position), 1.0); }`)
  }
  batch(name: string, most: number): Batch {
    const { lean } = this.forms.get(name.split('+')[0]!)!
    const [shape, ...simpler] = this.shapes.get(name)!.map((one) => nearest(one, lean))
    const batch = new Batch(shape!, this.near, most, this.depth, ...simpler)
    // First of all, as they hide much of the board.
    batch.mesh.renderOrder = -1
    this.batches.push(batch)
    return batch
  }
  /** How many pixels a tile has, and whether the board is seen from far. In between, the simple shapes do under the full material: the bevels would be thinner than a pixel. */
  size(tile: number, far: boolean): void {
    for (const one of this.batches) {
      one.step = far ? 2 : tile < FINE ? 1 : 0
      one.mesh.material = far ? this.small : this.near
    }
  }
}

/** Every number is stored as the step from the one before it, and a corner of a triangle by how many are newer, low and high bytes apart: see `pack` in kit.py. */
function unpack({ vertices, index, low, size, stones }: Model, bytes: Uint8Array, at: number, model: number, known: Float32Array): [THREE.BufferGeometry, number] {
  const wide = <T extends Uint16Array | Int16Array>(to: T, offset: number, step: number, count: number): T => {
    let sum = 0
    for (let i = 0; i < count; i++) {
      const d = bytes[at + i]! | bytes[at + count + i]! << 8
      sum += (d >> 1) ^ -(d & 1)
      to[offset + i * step] = sum
    }
    at += count * 2
    return to
  }
  const narrow = (to: Uint8Array, offset: number, step: number): void => {
    let sum = 0
    for (let i = 0; i < vertices; i++) to[offset + i * step] = sum += bytes[at + i]!
    at += vertices
  }
  const whole = new Uint16Array(vertices)
  const position = new Float32Array(vertices * 3)
  for (let k = 0; k < 3; k++) {
    wide(whole, 0, 1, vertices)
    for (let i = 0; i < vertices; i++) position[i * 3 + k] = low[k]! + (whole[i]! / 8191) * size
  }
  const facing = new Int16Array(vertices * 2)
  wide(facing, 0, 2, vertices)
  wide(facing, 1, 2, vertices)
  for (let i = 0; i < facing.length; i++) facing[i] = (facing[i]! / 255) * 32767
  const [baked, stuff] = [new Uint8Array(vertices * 4), new Uint8Array(vertices * 4)]
  for (let k = 0; k < 4; k++) narrow(baked, k, 4)
  narrow(stuff, 0, 4)
  narrow(stuff, 1, 4)
  narrow(stuff, 2, 4)
  for (let i = 0; i < vertices; i++) stuff[i * 4 + 3] = model
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(position, 3))
  g.setAttribute('facing', new THREE.BufferAttribute(facing, 2, true))
  g.setAttribute('baked', new THREE.BufferAttribute(baked, 4, true))
  g.setAttribute('stuff', new THREE.BufferAttribute(stuff, 4, true))
  const corners = new Uint16Array(index)
  for (let i = 0, next = 0; i < index; i++) {
    corners[i] = next - (bytes[at + i]! | bytes[at + index + i]! << 8)
    if (corners[i] === next) next++
  }
  at += index * 2
  g.setIndex(new THREE.BufferAttribute(corners, 1))
  const planes = stones.reduce((sum, [count]) => sum + count, 0)
  const cut = new Int16Array(planes * 4)
  for (let k = 0; k < 4; k++) wide(cut, k, 4, planes)
  let from = 0
  stones.forEach(([count, wide], row) => {
    known[(row * ROW + ROW - 1) * 4 + 3] = wide
    for (let i = 0; i < count * 4; i++) known[row * ROW * 4 + i] = cut[from + i]! / 16384
    from += count * 4
  })
  return [g, at]
}
