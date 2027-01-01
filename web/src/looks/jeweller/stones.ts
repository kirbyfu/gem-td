// Cut stones. Each is convex, so the shader follows light inside it exactly: in through one facet, on from plane to plane, out
// again wherever it isn't held by total reflection, a little further for red than for blue, and into the room's lights.
import * as THREE from 'three'
import cutsFile from '../../../../build/art/jeweller/cuts.json?url'
import { shared, SHARED_GLSL } from './light'
import { MASKED, maskOf, type Marked } from './outline'

type Plane = [number, number, number, number]
interface Cuts { planes: Record<string, Plane[]>; domes: Record<string, [number, number, number, number]>; size: number[]; seat: number[] }
export let cuts!: Cuts
export async function loadCuts(): Promise<void> {
  cuts = await fetch(cutsFile).then((r) => r.json() as Promise<Cuts>)
}

/** What a stone is made of. Clear ones are traced, the others have a look of their own on their dome. */
export const Body = { Clear: 0, Rough: 1, Opal: 2, Star: 3, Malachite: 4, Jade: 5, Blood: 6, Noir: 7, Glow: 8 } as const

/** The solid inside a list of planes: each facet is a big square cut down by all the others. */
function solid(planes: Plane[]): THREE.BufferGeometry {
  const [places, normals]: [number[], number[]] = [[], []]
  const [n, u, v, a, b] = Array.from({ length: 5 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]
  planes.forEach((plane, k) => {
    n.set(plane[0], plane[1], plane[2])
    u.set(Math.abs(n.z) < 0.9 ? 0 : 1, 0, Math.abs(n.z) < 0.9 ? 1 : 0).cross(n).normalize()
    v.crossVectors(n, u)
    let loop = [[-3, -3], [3, -3], [3, 3], [-3, 3]].map(([x, y]) => n.clone().multiplyScalar(plane[3]).addScaledVector(u, x!).addScaledVector(v, y!))
    planes.forEach((other, j) => {
      if (j === k || loop.length === 0) return
      const next: THREE.Vector3[] = []
      const far = (p: THREE.Vector3): number => p.x * other[0] + p.y * other[1] + p.z * other[2] - other[3]
      for (let i = 0; i < loop.length; i++) {
        const [p, q] = [loop[i]!, loop[(i + 1) % loop.length]!]
        const [f, g] = [far(p), far(q)]
        if (f <= 1e-6) next.push(p)
        if ((f <= 1e-6) !== (g <= 1e-6)) next.push(p.clone().lerp(q, f / (f - g)))
      }
      loop = next
    })
    for (let i = 1; i + 1 < loop.length; i++) {
      a.subVectors(loop[i]!, loop[0]!)
      b.subVectors(loop[i + 1]!, loop[0]!)
      if (a.cross(b).length() < 1e-7) continue
      for (const p of [loop[0]!, loop[i]!, loop[i + 1]!]) {
        places.push(p.x, p.y, p.z)
        normals.push(n.x, n.y, n.z)
      }
    }
  })
  return build(places, normals)
}

function dome([x, y, z, low]: [number, number, number, number]): THREE.BufferGeometry {
  const ball = new THREE.SphereGeometry(1, 40, 28)
  const p = ball.getAttribute('position')
  const [places, normals]: [number[], number[]] = [[], []]
  const index = ball.getIndex()!
  for (let i = 0; i < index.count; i++) {
    const k = index.getX(i)
    const at = [p.getX(k) * x, p.getZ(k) * -y, Math.max(low, p.getY(k) * z)] as const
    places.push(...at)
    normals.push(0, 0, 1)
  }
  return build(places, normals)
}

function build(places: number[], normals: number[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(places, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  return geometry
}

const VERTEX = /* glsl */`
attribute vec4 iBody; attribute vec4 iLight;
varying vec3 vP; flat varying vec3 vN; flat varying vec3 vEye; flat varying mat3 vTurn; flat varying vec4 vBody; flat varying vec4 vLight; varying vec3 vWorld;
void main() {
  mat4 m = modelMatrix * instanceMatrix;
  float s = length(m[0].xyz);
  vTurn = mat3(m) / s;
  vP = position; vN = normal; vBody = iBody; vLight = iLight;
  vEye = (cameraPosition - m[3].xyz) * vTurn / s;
  vec4 w = m * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`

/** The most facets that a cut has. */
const FACETS = 90
/** How far light is followed, and how many rays a pixel has: less when the stones are small on the screen. */
export const effort = { uBounces: { value: 4 }, uSamples: { value: 4 } }

const FRAGMENT = /* glsl */`
precision highp float;
varying vec3 vP; flat varying vec3 vN; flat varying vec3 vEye; flat varying mat3 vTurn; flat varying vec4 vBody; flat varying vec4 vLight; varying vec3 vWorld;
uniform samplerCube room; uniform int uBounces; uniform int uSamples;
${SHARED_GLSL}
#ifdef FACETS
uniform vec4 uPlanes[FACETS]; uniform int uFacets;
#else
uniform vec4 uAxes;
#define AXES uAxes.xyz
#define LOW uAxes.w
#endif
float hash(vec3 p) { p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
vec3 hash3(vec3 p) { return vec3(hash(p), hash(p + 17.3), hash(p + 41.7)); }
float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
/** How far it is from inside to the surface, and which way that looks. */
float leave(vec3 p, vec3 d, out vec3 n) {
#ifdef FACETS
  float best = 9.0; n = vec3(0.0, 0.0, 1.0);
  for (int i = 0; i < uFacets; i++) {
    vec4 f = uPlanes[i]; float c = dot(f.xyz, d);
    if (c > 1e-4) { float t = (f.w - dot(f.xyz, p)) / c; if (t < best) { best = t; n = f.xyz; } }
  }
  return max(best, 0.0);
#else
  vec3 q = p / AXES, e = d / AXES;
  float a = dot(e, e), b = dot(q, e), c = dot(q, q) - 1.0;
  float t = (-b + sqrt(max(b * b - a * c, 0.0))) / a;
  vec3 at = p + d * t; n = normalize(at / (AXES * AXES));
  if (d.z < 0.0) { float s = (LOW - p.z) / d.z; if (s < t) { t = max(s, 0.0); n = vec3(0.0, 0.0, -1.0); } }
  return t;
#endif
}
vec3 look(vec3 d, float blur) { return textureLod(room, vTurn * d, blur).rgb; }
vec3 spectrum(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }

vec3 clear(vec3 p, vec3 n, vec3 eye, float rough, float blur) {
  vec3 d = normalize(p - eye);
  float ior = vLight.z, spread = vLight.w;
  if (rough > 0.0) { vec3 q = p * 9.0 + vLight.y; n = normalize(n + rough * (vec3(noise(q), noise(q + 7.0), noise(q + 13.0)) - 0.5)); }
  float c = clamp(-dot(d, n), 0.0, 1.0), r0 = pow((ior - 1.0) / (ior + 1.0), 2.0);
  float f = r0 + (1.0 - r0) * pow(1.0 - c, 5.0);
  // A lamp in the flat face on top is a gleam, not a white sheet that hides the stone.
  vec3 sum = min(look(reflect(d, n), blur + rough * 5.0), vec3(1.7)) * f;
  vec3 t = refract(d, n, 1.0 / ior);
  vec3 deep = -log(max(vBody.rgb, vec3(0.002)));
  vec3 through = vec3(1.0 - f);
  float way = 0.0;
  for (int i = 0; i < uBounces; i++) {
    vec3 m; float s = leave(p, t, m);
    way += s; p += t * s;
    through *= exp(-deep * s);
    float ct = dot(t, m), k = 1.0 - ior * ior * (1.0 - ct * ct);
    if (k > 0.0) {
      float co = sqrt(k), rs = (ior * ct - co) / (ior * ct + co), rp = (ior * co - ct) / (ior * co + ct), fr = clamp(0.5 * (rs * rs + rp * rp), 0.0, 1.0);
      vec3 g = refract(t, -m, ior);
      vec3 out_;
      if (spread > 0.0) {
        // Red bends least. Where blue is held back altogether it goes the way of green.
        vec3 r = refract(t, -m, ior - spread), b = refract(t, -m, ior + spread);
        if (dot(b, b) < 0.5) b = g;
        out_ = vec3(look(r, blur).r, look(g, blur).g, look(b, blur).b);
      } else out_ = look(g, blur + rough * 6.0);
      sum += through * (1.0 - fr) * out_;
      through *= fr;
    }
    t = reflect(t, m);
    if (max(through.r, max(through.g, through.b)) < 0.02) break;
  }
  // What is still inside comes out somewhere: never let it go black.
  sum += through * look(t, 5.0) * 0.8;
  sum += vBody.rgb * 0.02;
  // Charge: light from within, strongest where the way through the stone was long.
  sum = sum * (1.0 + vLight.x * 1.15) + (normalize(vBody.rgb + 0.02) * 0.7 + 0.06) * vLight.x * way * 0.32;
  return sum;
}

vec3 domed(vec3 p, vec3 n, vec3 eye, int body) {
  vec3 d = normalize(p - eye), base = vBody.rgb;
  float c = clamp(-dot(d, n), 0.0, 1.0), f = 0.045 + 0.955 * pow(1.0 - c, 5.0);
  vec3 lamp = normalize(vec3(-0.62, 0.72, -0.3)) * vTurn, up = vec3(0.0, 1.0, 0.0) * vTurn;
  float soft = 0.5 + 0.5 * dot(n, lamp), sky = 0.5 + 0.5 * dot(n, up);
  vec3 col;
  float t = uTime * 0.12 + vLight.y;
  if (body == 2 || body == 7) {
    // Opal: layers of tiny grids, each cell sends one colour back, which one depends on the angle.
    vec3 e = refract(d, n, 0.69); float pale = body == 2 ? 1.0 : 0.0;
    vec3 milk = mix(base * 0.05, mix(base, vec3(0.92, 0.88, 0.9), 0.35) * 0.62, pale);
    col = milk * (0.35 + 0.75 * soft * soft + 0.25 * sky);
    for (int k = 0; k < 3; k++) {
      vec3 q = (p + e * (0.05 + 0.1 * float(k))) * (7.5 - float(k) * 1.4) + vLight.y * 7.0 + float(k) * 11.0, cell = floor(q), fq = fract(q);
      float near = 9.0, next = 9.0; vec3 own = vec3(0.0);
      for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
        vec3 o = vec3(x, y, z), h = hash3(cell + o); float l = length(o + h - fq);
        if (l < near) { next = near; near = l; own = h; } else if (l < next) next = l;
      }
      vec3 axis = normalize(own - 0.5);
      float a = abs(dot(axis, normalize(lamp - d))) + 0.08 * sin(uTime * 0.5 + own.x * 40.0);
      float on = smoothstep(0.35, 0.95, fract(a * 2.3 + own.y)) * smoothstep(0.0, 0.12, next - near);
      vec3 hue = spectrum(fract(0.02 + a * 0.9 + own.z * 0.55));
      col = col * (1.0 - on * (body == 2 ? 0.25 : 0.0)) + hue * hue * on * (body == 2 ? 0.62 : 0.85) * (0.4 + 0.8 * soft);
    }
  } else if (body == 3) {
    // Asterism: three sets of needles inside, each throws a line of light across the dome.
    col = base * (0.10 + 0.5 * soft * soft) + base * 0.35 * pow(1.0 - c, 1.5);
    vec3 h = normalize(lamp - d); vec3 off = n - h; float star = 0.0;
    float turn = 0.2;
    for (int k = 0; k < 3; k++) { float a = turn + float(k) * 1.0471976; float l = dot(off, vec3(cos(a), sin(a), 0.0)); star += exp(-l * l * 320.0) * exp(-dot(off, off) * 2.4); }
    col += (mix(base, vec3(1.0), 0.55)) * star * 1.35;
  } else if (body == 4) {
    vec2 a = p.xy - vec2(-0.28, 0.2), b = p.xy - vec2(0.33, -0.25); float wob = noise(p * 6.0) * 0.07;
    float r = min(length(a) + wob, length(b) + wob * 0.6 + 0.06), band = 0.5 + 0.5 * sin(r * 74.0 + 5.0 * noise(vec3(r * 14.0)));
    band = smoothstep(0.15, 0.85, band);
    col = mix(vec3(0.004, 0.075, 0.045), vec3(0.09, 0.52, 0.3), band * band) * (0.35 + 0.95 * soft);
  } else if (body == 5) {
    float cloud = noise(p * 7.0 + 3.0) * 0.6 + noise(p * 17.0) * 0.3;
    col = mix(base * 0.6, base * 1.1 + 0.05, cloud) * (0.3 + 0.65 * soft + 0.25 * pow(1.0 - c, 2.0) * soft);
  } else {
    float spots = smoothstep(0.66, 0.74, noise(p * 13.0 + 5.0)) + smoothstep(0.72, 0.8, noise(p * 27.0));
    col = mix(vec3(0.012, 0.05, 0.03) * (0.7 + noise(p * 9.0)), vec3(0.42, 0.012, 0.015), clamp(spots, 0.0, 1.0)) * (0.35 + 1.1 * soft);
  }
  vec3 back = reflect(d, n); col += (look(back, 3.2) * 0.8 + vec3(1.0, 0.9, 0.75) * 9.0 * smoothstep(0.955, 0.975, dot(back, lamp))) * f;
  col = col * (1.0 + vLight.x * 1.1) + base * 0.12 * vLight.x * c;
  return col;
}

void main() {
  int body = int(floor(vBody.a + 0.001));
  vec3 px = dFdx(vP), py = dFdy(vP), sum = vec3(0.0);
  float blur = 0.6;
#ifdef FACETS
  float rough = body == 1 ? 0.35 : 0.0;
  for (int i = 0; i < uSamples; i++) {
    vec2 o = uSamples == 1 ? vec2(0.0) : i == 0 ? vec2(-0.125, -0.375) : i == 1 ? vec2(0.375, -0.125) : i == 2 ? vec2(0.125, 0.375) : vec2(-0.375, 0.125);
    vec3 one = clear(vP + px * o.x + py * o.y, vN, vEye, rough, blur);
    sum += one / (1.0 + max(one.r, max(one.g, one.b)) * 0.12);
  }
  sum /= float(uSamples);
  sum /= 1.0 - min(0.9, max(sum.r, max(sum.g, sum.b)) * 0.12);
  if (body == 8) sum += vBody.rgb * (0.5 + 0.3 * sin(uTime * 2.6 + vLight.y));
#else
  vec3 n = normalize(vP / (AXES * AXES));
  if (vP.z <= LOW + 0.001) n = vec3(0.0, 0.0, -1.0);
  sum = body < 2 ? clear(vP, n, vEye, 0.42, 1.8) : domed(vP, n, vEye, body);
#endif
  sum *= mix(0.55, 1.0, lampPool(vWorld));
  sum += glowLight(vWorld, vTurn * vN) * (vBody.rgb * 0.3 + 0.03);
  gl_FragColor = vec4(sum, 1.0);
}`

/** Small diamonds are many: a finest gem has twelve. */
const mostOf = (name: string): number => (name === 'round1' ? 3000 : 220)
const MASK = maskOf('void main() { gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', 'instanceMatrix[3].xz', {})
class Cut implements Marked {
  readonly mesh: THREE.InstancedMesh
  readonly body: THREE.InstancedBufferAttribute
  readonly light: THREE.InstancedBufferAttribute
  readonly most: number
  count = 0
  marked = 0
  private readonly material: THREE.Material
  constructor(name: string, room: THREE.CubeTexture) {
    const most = this.most = mostOf(name)
    this.body = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4)
    this.light = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4)
    const planes = cuts.planes[name] ?? null
    const axes = cuts.domes[name] ?? [0, 0, 0, 0]
    const geometry = planes ? solid(planes) : dome(axes as [number, number, number, number])
    geometry.setAttribute('iBody', this.body)
    geometry.setAttribute('iLight', this.light)
    const four = Array.from({ length: FACETS }, (_, i) => new THREE.Vector4(...(planes?.[i] ?? [0, 0, 1, 9])))
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, defines: planes ? { FACETS } : {},
      uniforms: { ...shared, ...effort, room: { value: room }, ...(planes ? { uPlanes: { value: four }, uFacets: { value: planes.length } } : { uAxes: { value: new THREE.Vector4(...axes) } }) },
    })
    this.material = material
    this.mesh = new THREE.InstancedMesh(geometry, material, most)
    this.mesh.frustumCulled = false
    this.mesh.layers.enable(MASKED)
    this.mesh.castShadow = true
    this.mesh.count = 0
  }
  /** As `Batch` in kit.ts has it. */
  masking(on: boolean): void {
    const { mesh } = this
    mesh.material = on ? MASK : this.material
    mesh.count = on ? this.marked : this.count
    mesh.visible = mesh.count > 0
  }
}

export class Stones {
  readonly group = new THREE.Group()
  private readonly byName = new Map<string, Cut>()
  private readonly room: THREE.CubeTexture
  constructor(room: THREE.CubeTexture) { this.room = room }

  get meshes(): THREE.Mesh[] { return [...this.byName.values()].map(({ mesh }) => mesh) }
  begin(): void { for (const cut of this.byName.values()) cut.count = cut.marked = 0 }
  get cuts(): Iterable<Marked> { return this.byName.values() }
  /** All that was put so far is of new gems. */
  mark(): void { for (const cut of this.byName.values()) cut.marked = cut.count }
  put(name: string, matrix: THREE.Matrix4, color: THREE.Color, body: number, charge: number, own: number, ior: number, spread: number): void {
    let cut = this.byName.get(name)
    if (!cut) {
      this.byName.set(name, cut = new Cut(name, this.room))
      this.group.add(cut.mesh)
    }
    if (cut.count >= cut.most) return
    const at = cut.count++
    matrix.toArray(cut.mesh.instanceMatrix.array, at * 16)
    cut.body.setXYZW(at, color.r, color.g, color.b, body)
    cut.light.setXYZW(at, charge, own, ior, spread)
  }
  end(): void {
    for (const cut of this.byName.values()) {
      cut.mesh.count = cut.count
      cut.mesh.visible = cut.count > 0
      if (cut.count > 0) for (const one of [cut.mesh.instanceMatrix, cut.body, cut.light]) { one.clearUpdateRanges(); one.addUpdateRange(0, cut.count * one.itemSize); one.needsUpdate = true }
    }
  }
}
