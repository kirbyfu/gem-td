// The place: worn slabs over a chasm, low blue-black basalt where nothing can walk, waystones, the gate they come from and the hearth
// they go for. A slab is a tile. The straight walk between the stops is a processional way of paler ones, held together by clamps of
// bronze, and a waystone is a T of bronze let into the floor on just the cells that it blocks. The route is drawn by ribbon.ts.
import * as THREE from 'three'
import { LEGS as LEG_COLORS } from '../../content'
import { walk, worldX, worldZ } from '../../places'
import { CELLS, COLUMNS, LEGS, middle, ROWS, What, whatOf, WIDTH } from '../../sim'
import type { Piece } from '../../view'
import { ENERGY, LIGHT, lin, shader, shared, still, type RGB, type Stage } from './engine'
import { Mote, type Energy } from './energy'
import { Baked, texture, type Batch } from './stock'

const PIXELS = 16
/** Of the picture of the paving, for a tile. */
const FINE = 64
const [HX, HZ] = [COLUMNS / 2, ROWS / 2]
const [p, q, q2, up, right] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)]
const [BONE, NIGHT, DOOMED, STAND_OUT] = [lin(1.0, 0.74, 0.46), lin(0, 0, 0), lin(1.0, 0.16, 0.04), lin(1.0, 0.7, 0.42)]
/** Of each kind of rock how high it is, about as sculpted. */
const HIGH = [0.36, 0.3, 0.4, 0.28, 0.34, 0.31, 0.38, 0.29]
const random = (seed: number) => (): number => {
  seed = Math.imul(seed ^ (seed >>> 15), seed | 1)
  seed ^= seed + Math.imul(seed ^ (seed >>> 7), seed | 61)
  return ((seed ^ (seed >>> 14)) >>> 0) / 4294967296
}
const WORLD =
  'varying vec3 vW; varying vec2 vUv; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }'

const FLOOR = /* glsl */ `${LIGHT} varying vec3 vW; varying vec2 vUv; uniform sampler2D uPaving, uColor, uNormal, uBlock; uniform vec3 uPointer;
void main() {
  vec2 at = vW.xz / vec2(${COLUMNS}.0, ${ROWS}.0) * vec2(1.0, -1.0) + 0.5, e = vec2(1.6) / vec2(${COLUMNS * FINE}.0, ${ROWS * FINE}.0); vec3 s = texture2D(uPaving, at).rgb, b = texture2D(uBlock, at).rgb;
  vec2 slab = floor(vW.xz + vec2(${HX}.0, ${HZ}.0)); float own = fract(sin(dot(slab, vec2(12.9898, 78.233))) * 4375.85), h1 = fract(own * 17.3), h2 = fract(own * 51.7), h3 = fract(own * 7.9);
  float px = fwidth(vW.x), wear = texture2D(uNoise, vW.xz * 0.05).r, fine = texture2D(uNoise, vW.xz * 0.9).b;
  vec2 t = vW.xz * 0.27 + vec2(h1, h2) * 5.0; if (h3 > 0.5) t = t.yx; vec2 tx = dFdx(vW.xz) * 0.27, ty = dFdy(vW.xz) * 0.27; if (h3 > 0.5) { tx = tx.yx; ty = ty.yx; } vec3 stone = mix(textureGrad(uColor, t, tx, ty).rgb, textureGrad(uColor, t, tx * 16.0, ty * 16.0).rgb, 0.72), m = textureGrad(uNormal, t, tx, ty).rgb;
  float way = smoothstep(0.20, 0.55, s.b), bronze = smoothstep(0.25, 0.6, s.g), plate = smoothstep(0.75, 0.9, s.g), joint = clamp(s.r * (0.75 + fine * 0.5), 0.0, 1.0);
  // Where something stands: rubble in the dark. All else is swept, and catches the light.
  float full = smoothstep(0.30, 0.62, b.b + (fine - 0.5) * 0.10), shut = smoothstep(0.3, 0.6, b.g) * (1.0 - plate);
  float sx = texture2D(uPaving, at + vec2(e.x, 0)).r - texture2D(uPaving, at - vec2(e.x, 0)).r, sy = texture2D(uPaving, at + vec2(0, e.y)).r - texture2D(uPaving, at - vec2(0, e.y)).r;
  float polish = 0.35 + 0.45 * h2 * (1.0 - full); vec2 grain = (m.xy * 2.0 - 1.0) * (0.50 - 0.30 * polish) * (1.0 - 0.45 * way) * (1.0 - 0.8 * bronze); if (h3 > 0.5) grain = grain.yx;
  vec3 n = normalize(vec3(grain.x + sx * 0.30 + (h1 - 0.5) * 0.04, 1.0, -grain.y - sy * 0.30 + (h2 - 0.5) * 0.04)), v = normalize(cameraPosition - vW);
  float l = dot(stone, vec3(0.34)); vec3 rough = mix(vec3(l), stone, 0.25) * (0.86 + 0.28 * wear), albedo = rough * (1.0 + 0.24 * h1) * vec3(1.13, 1.0, 0.84) * 1.75;
  albedo = mix(albedo, (rough * 0.75 + 0.022) * vec3(1.10, 1.0, 0.83) * 3.4 * (0.45 + 0.55 * s.b) * (0.96 + 0.08 * h1), way); albedo *= 1.0 - mix(0.42, 0.72, way) * joint;
  albedo = mix(albedo, rough * vec3(0.80, 0.95, 1.20) * 0.17, full);
  bronze *= 1.0 - full; albedo = mix(albedo, mix(vec3(0.26, 0.17, 0.10), vec3(0.50, 0.28, 0.11) * (0.45 + 0.75 * wear + 0.9 * (l - 0.10)) * (1.0 - 0.85 * joint), plate), bronze);
  // Ground that has to stay clear is ruled with fine cuts.
  float rule = smoothstep(0.5 - 0.09 - px * 2.0, 0.5 - 0.09, abs(fract((vW.x + vW.z) * 2.0) - 0.5)) * clamp(1.0 - px * 6.0, 0.25, 1.0); albedo *= 1.0 - shut * (0.12 + 0.55 * rule);
  float gloss = mix(0.16 + 0.30 * polish - (m.z - 0.5) * 0.35, 0.55, bronze); vec3 c = lit(albedo, bronze * mix(0.9, 0.65, plate), clamp(gloss, 0.05, 0.75), n, vW, v, sunAt(vW, vec3(0, 1, 0)));
  // The edge between free and taken: a worn lip that the light catches, then the drop.
  float lip = smoothstep(0.10, 0.30, b.b) * smoothstep(0.52, 0.32, b.b); c += vec3(0.050, 0.046, 0.041) * lip; 
  vec2 rim = vec2(${HX}.0, ${HZ}.0) - abs(vW.xz); c *= 0.70 + 0.30 * smoothstep(0.0, 3.0, min(rim.x, rim.y)); c = back(c, 0.55);
  if (uPointer.z > 0.004) {
    // The grid wakes round the pointer.
    vec2 g = abs(fract(vW.xz) - 0.5), k = abs(fract(vW.xz * 2.0) - 0.5); float wide = max(0.018, px * 0.9), line = smoothstep(wide + px, wide, 0.5 - max(g.x, g.y)) + 0.35 * smoothstep(wide * 2.0 + px, wide * 2.0, 0.5 - max(k.x, k.y));
    c += vec3(1.0, 0.76, 0.50) * line * 0.16 * uPointer.z * (1.0 - full) * smoothstep(7.0, 0.5, length(vW.xz - uPointer.xy));
  }
  gl_FragColor = vec4(c, 1.0);
}`

/** The paving seen from above: joints in red, bronze in green, and in blue the way from stop to stop, by the tone of each slab. */
function paving(stops: readonly number[], terrain: Uint8Array): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = COLUMNS * FINE
  canvas.height = ROWS * FINE
  const pen = canvas.getContext('2d')!
  pen.fillStyle = '#000'
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.scale(FINE, FINE)
  const line = (color: string, wide: number, ...points: number[]): void => {
    pen.strokeStyle = color
    pen.lineWidth = wide
    pen.beginPath()
    for (let i = 0; i < points.length; i += 2) pen.lineTo(points[i]!, points[i + 1]!)
    pen.stroke()
  }
  // Joints between rough slabs, no two alike.
  const r = random(23)
  pen.lineJoin = pen.lineCap = 'round'
  const seam = (x: number, y: number, down: boolean): void => {
    const points: number[] = []
    for (let i = 0; i <= 4; i++) {
      const off = i % 4 === 0 ? 0 : (r() - 0.5) * 0.045
      points.push(x + (down ? off : i / 4), y + (down ? i / 4 : off))
    }
    line(`rgb(${Math.round(90 + r() * 70)} 0 0)`, 0.075, ...points)
    line('#c00000', 0.022 + r() * 0.03, ...points)
  }
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLUMNS; x++) {
      if (x > 0) seam(x, y, true)
      if (y > 0) seam(x, y, false)
    }
  // The frame.
  for (const [inset, wide] of [[0.4, 0.075], [0.56, 0.03]] as const) {
    pen.strokeStyle = '#00a800'
    pen.lineWidth = wide
    pen.strokeRect(inset, inset, COLUMNS - inset * 2, ROWS - inset * 2)
  }
  // The way: slabs cut true, light and dark in turn so that they can be counted, with half tiles as a scratch.
  pen.lineCap = 'butt'
  const way = walk(stops)
  for (const { x, y } of way) {
    pen.fillStyle = (x + y) % 2 ? '#00008c' : '#0000ff'
    pen.fillRect(x, y, 1, 1)
  }
  pen.globalCompositeOperation = 'lighter'
  const seen = new Map<number, boolean>()
  way.forEach(({ x, y, across }, i) => {
    const known = seen.get(y * COLUMNS + x)
    seen.set(y * COLUMNS + x, across)
    if (known === undefined) {
      pen.strokeStyle = '#d00000'
      pen.lineWidth = 0.075
      pen.strokeRect(x, y, 1, 1)
      line('#4a0000', 0.022, x + 0.5, y + 0.04, x + 0.5, y + 0.96)
      line('#4a0000', 0.022, x + 0.04, y + 0.5, x + 0.96, y + 0.5)
    } else if (known !== across && way[i + 1]?.across === across && way[i - 1]?.across === across) {
      // Where two legs cross: a slab in four pieces round a stud.
      line('#a00000', 0.035, x + 0.03, y + 0.03, x + 0.97, y + 0.97)
      line('#a00000', 0.035, x + 0.97, y + 0.03, x + 0.03, y + 0.97)
    }
    // Clamps hold it to the one before.
    const before = way[i - 1]
    if (!before || before.across !== across || (before.x === x && before.y === y)) return
    const [mx, my] = [(x + before.x + 1) / 2, (y + before.y + 1) / 2]
    pen.fillStyle = '#00ff00'
    for (const side of [-0.3, 0.3]) {
      pen.beginPath()
      for (const [a, b] of [[-0.11, -0.055], [0, -0.022], [0.11, -0.055], [0.11, 0.055], [0, 0.022], [-0.11, 0.055]] as const) pen.lineTo(mx + (across ? a : side + b), my + (across ? side + b : a))
      pen.fill()
    }
  })
  // The waystones: bronze on every cell that is blocked, and a groove along the outline.
  pen.globalCompositeOperation = 'source-over'
  const blocked = (x: number, y: number): boolean => terrain[y * 2 * WIDTH + x * 2] === 2
  pen.fillStyle = '#00ff00'
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLUMNS; x++) if (blocked(x, y)) pen.fillRect(x, y, 1, 1)
  pen.globalCompositeOperation = 'lighter'
  pen.lineCap = 'square'
  for (let i = 1; i < LEGS; i++) {
    const [[x, y], [nx, ny]] = [middle(stops[i]!), middle(stops[i + 1]!)]
    const [ax, ay] = [Math.sign(nx - x), Math.sign(ny - y)]
    /** The outline, so far inside, from the end of the stem and round. */
    const outline = (d: number): number[] =>
      [[-0.5 + d, 1.5 - d], [-0.5 + d, 0.5 - d], [-1.5 + d, 0.5 - d], [-1.5 + d, -0.5 + d], [1.5 - d, -0.5 + d], [1.5 - d, 0.5 - d], [0.5 - d, 0.5 - d], [0.5 - d, 1.5 - d], [-0.5 + d, 1.5 - d]]
        .flatMap(([side, on]) => [x + 0.5 + ax * on! - ay * side!, y + 0.5 + ay * on! + ax * side!])
    line('#ff0000', 0.06, ...outline(0.01))
    line('#c00000', 0.035, ...outline(0.13))
    // Rivets at the ends of the bar.
    for (const side of [-1.22, -0.78, 0.78, 1.22]) {
      pen.strokeStyle = '#b00000'
      pen.lineWidth = 0.03
      pen.beginPath()
      pen.arc(x + 0.5 - ay * side, y + 0.5 + ax * side, 0.07, 0, 7)
      pen.stroke()
    }
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.NoColorSpace
  map.anisotropy = 8
  return map
}

export class Board {
  readonly group = new THREE.Group()
  readonly art: Baked
  readonly start: [number, number]
  readonly end: [number, number]
  /** 0 to 2: how far the gate is torn open. */
  open = 0
  /** The light behind it. */
  readonly rift: RGB = { r: 1, g: 0.86, b: 0.66 }
  far = false
  private wasFar = false
  private readonly rocks: Batch[]
  private readonly disc: Batch
  private readonly hoopA: Batch
  private readonly hoopB: Batch
  private readonly claw: Batch
  private readonly hearth: Batch
  private readonly plan = document.createElement('canvas')
  private readonly planMap: THREE.CanvasTexture
  private readonly tear: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  private readonly stops: [number, number][] = []
  private readonly pointer = { value: new THREE.Vector3() }
  private readonly lives = { value: 1 }
  private readonly terrain: Uint8Array
  private rockSpots: { anchor: number; x: number; z: number; which: number; size: number; turn: number }[] = []
  private readonly drops = new Map<number, number>()
  private changed = true
  private tool = -2

  static async load(stops: readonly number[], terrain: Uint8Array): Promise<Board> {
    const maps = await Promise.all([
      Baked.load('world', false, 0.21),
      texture('stone-color.webp', true, true),
      texture('stone-normal.webp', false, true),
    ])
    return new Board(stops, terrain, ...maps)
  }
  private constructor(stops: readonly number[], terrain: Uint8Array, art: Baked, color: THREE.Texture, normal: THREE.Texture) {
    this.art = art
    this.terrain = terrain
    this.plan.width = COLUMNS * PIXELS
    this.plan.height = ROWS * PIXELS
    this.planMap = new THREE.CanvasTexture(this.plan)
    this.planMap.colorSpace = THREE.NoColorSpace
    this.planMap.generateMipmaps = false
    this.planMap.minFilter = THREE.LinearFilter
    shared.uBlock.value = this.planMap
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(COLUMNS, ROWS).rotateX(-Math.PI / 2),
      shader(WORLD, FLOOR, { uPaving: { value: paving(stops, terrain) }, uColor: { value: color }, uNormal: { value: normal }, uPointer: this.pointer }),
    )
    // What lies under other things is drawn after them, so that no pixel is lit twice.
    floor.renderOrder = 1
    this.group.add(floor)

    const place = (i: number): [number, number] => {
      const [x, y] = middle(stops[i]!)
      return [worldX(x), worldZ(y)]
    }
    this.start = place(0)
    this.end = place(LEGS)
    this.rocks = HIGH.map((_, i) => this.add(`rock${i}`, 420))
    this.disc = this.add('waydisc', 8)
    this.hoopA = this.add('hoopA', 8)
    this.hoopB = this.add('hoopB', 8)
    this.claw = this.add('claw', 4)
    this.hearth = this.add('reactor', 1)
    for (let i = 1; i < LEGS; i++) {
      const [x, z] = place(i)
      const [nx, nz] = place(i + 1)
      this.stops.push([x, z])
      this.group.add(this.numeral(i, x, z, Math.atan2(nx - x, nz - z)))
    }
    this.edge()
    this.chasm()
    this.tear = this.gate()
    this.group.add(this.tear, this.gauge())
  }
  private add(name: string, most: number, shadow = true): Batch {
    const batch = this.art.batch(name, most, shadow)
    this.group.add(batch.mesh)
    return batch
  }

  /** The number of a waystone, and on its stem a dart in the colour of the leg that begins there. */
  private numeral(i: number, x: number, z: number, way: number): THREE.Mesh {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 160
    const pen = canvas.getContext('2d')!
    pen.fillStyle = pen.strokeStyle = '#fff'
    pen.font = '118px "Nexus Capitals"'
    pen.textAlign = 'center'
    pen.textBaseline = 'middle'
    pen.lineWidth = 7
    const { actualBoundingBoxAscent: above, actualBoundingBoxDescent: below } = pen.measureText(String(i))
    pen.strokeText(String(i), 80, 80 + (above - below) / 2)
    pen.fillText(String(i), 80, 80 + (above - below) / 2)
    const map = new THREE.CanvasTexture(canvas)
    map.anisotropy = 8
    const leg = new THREE.Color(LEG_COLORS[i])
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(3, 3).rotateX(-Math.PI / 2),
      shader(
        WORLD,
        /* glsl */ `varying vec3 vW; varying vec2 vUv; uniform sampler2D uMap; uniform float uTime, uWay; uniform vec3 uLeg;
      void main() {
        vec2 p = (vUv - 0.5) * vec2(3.0, -3.0); float r = length(p), px = fwidth(p.x), bed = smoothstep(0.50 + px, 0.50, r), rim = smoothstep(px, 0.0, abs(r - 0.49) - 0.020), a = texture2D(uMap, (p * vec2(1.0, -1.0)) / 0.86 + 0.5).a * step(r, 0.42);
        // The dart, which moves off again and again.
        float s = sin(uWay), k = cos(uWay), go = 0.05 * fract(uTime * 0.8); vec2 d = vec2(p.x * k - p.y * s, p.x * s + p.y * k); d.y -= 0.80 + go; float dart = max((abs(d.x) - (0.38 - d.y) * 0.72) * 0.8, 0.15 - abs(d.x) * 0.55 - d.y), on = smoothstep(px, 0.0, dart), dark = smoothstep(px, 0.0, dart - 0.04);
        vec3 c = vec3(1.0, 0.92, 0.78) * a * 1.05 + vec3(0.62, 0.44, 0.28) * rim * (1.0 - a); float cover = max(bed * 0.94, max(a, rim)); c = mix(c, uLeg * 1.05, on); cover = max(cover, dark * 0.85); gl_FragColor = vec4(c, cover);
      }`,
        { uMap: { value: map }, uWay: { value: way }, uLeg: { value: leg } },
        ENERGY,
      ),
    )
    mesh.position.set(x, 0.088, z)
    mesh.renderOrder = 7
    return mesh
  }

  private gate(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
    // A tear between two broken ribs.
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 3.0),
      shader(
        WORLD,
        /* glsl */ `${LIGHT} varying vec3 vW; varying vec2 vUv; uniform vec3 uLight; uniform float uOpen;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0; float n = texture2D(uNoise, vec2(p.y * 0.21 + uTime * 0.03, p.x * 0.10 - uTime * 0.05)).r - 0.5, m = texture2D(uNoise, p * 0.55 + vec2(uTime * 0.11, -uTime * 0.07)).g - 0.5; float w = (0.15 + 0.17 * uOpen) * pow(max(0.0, 1.0 - p.y * p.y), 0.8), d = abs(p.x + n * 0.40) - w - m * 0.13;
        float in_ = smoothstep(0.02, -0.02, d), rim = exp(-abs(d) * 22.0) * 1.3, haze = exp(-max(d, 0.0) * 6.5) * 0.24 * (0.6 + 0.8 * (m + 0.5)); float cut = smoothstep(1.0, 0.72, abs(p.y)) * smoothstep(1.0, 0.7, abs(p.x));
        float star = step(0.93, texture2D(uNoise, p * vec2(0.7, 0.9) + vec2(0.0, uTime * 0.02)).a) * in_; vec3 c = (uLight * (rim + haze) * (0.6 + uOpen * 0.9) + mix(uLight, vec3(1), 0.7) * pow(rim, 3.0) * 0.45 + uLight * in_ * pow(texture2D(uNoise, p * 0.16 + uTime * vec2(0.02, 0.05)).r, 3.0) * 0.55 + star * 0.35 * uLight) * cut; gl_FragColor = vec4(c, clamp(max(in_ * 0.96, max(c.r, max(c.g, c.b)) * 0.4) * cut, 0.0, 0.97));
      }`,
        { uLight: { value: lin(this.rift.r, this.rift.g, this.rift.b) }, uOpen: { value: 0 } },
        ENERGY,
      ),
    )
    mesh.position.set(this.start[0], 1.35, this.start[1] - 0.1)
    mesh.rotation.x = -0.35
    mesh.renderOrder = 9
    return mesh
  }

  /** The lives that are left: a ring of embers round the hearth, one for each twentieth. */
  private gauge(): THREE.Mesh {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2),
      shader(
        'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        /* glsl */ `varying vec2 vP; uniform float uTime, uLives;
      void main() {
        float r = length(vP), px = fwidth(vP.x), at = fract(atan(vP.x, -vP.y) / 6.2831853 + 1.0), i = floor(at * 20.0), t = (fract(at * 20.0) - 0.5) / 20.0 * 6.2831853 * r; if (r < 1.1 || r > 1.65) discard;
        float bed = smoothstep(px, 0.0, abs(r - 1.36) - 0.19), cell = max(abs(r - 1.36) - 0.115, abs(t) - 0.155), on = smoothstep(px, -px * 0.3, cell), left = step(i + 0.5, uLives * 20.0), low = step(uLives, 0.35);
        vec3 lit = mix(vec3(1.0, 0.44, 0.10), vec3(1.0, 0.10, 0.04), low) * (1.0 + 0.25 * sin(uTime * 2.0 + i) + low * 0.35 * sin(uTime * 7.0)); vec3 c = mix(vec3(0.035, 0.030, 0.027), lit, left) * on; gl_FragColor = vec4(c, max(bed * 0.88, on));
      }`,
        { uLives: this.lives },
        ENERGY,
      ),
    )
    mesh.position.set(this.end[0], 0.045, this.end[1])
    mesh.renderOrder = 7
    return mesh
  }

  private edge(): void {
    const wall = this.add('wall', 80, false)
    const corner = this.add('corner', 4)
    wall.far = corner.far = false
    wall.begin()
    corner.begin()
    const put = (x: number, z: number, a: number): void => wall.add(p.set(x, 0, z), 1, q.setFromAxisAngle(up, a), NIGHT)
    for (let x = -HX + 1; x < HX; x += 2) {
      put(x, HZ, 0)
      put(x, -HZ, Math.PI)
    }
    for (let z = -HZ + 1; z < HZ; z += 2) {
      put(HX, z, Math.PI / 2)
      put(-HX, z, -Math.PI / 2)
    }
    for (const x of [-1, 1]) for (const z of [-1, 1]) corner.add(p.set(x * (HX + 0.25), 0, z * (HZ + 0.25)), 1, q.setFromAxisAngle(up, x * z), BONE, 0, 0.8)
    wall.end()
    corner.end()
  }

  /** Below and around: broken pillars, fog in layers, far embers, ash. */
  private chasm(): void {
    const r = random(5)
    const pillars = [this.add('pillar0', 40, false), this.add('pillar1', 40, false)]
    for (const b of pillars) {
      b.far = true
      b.begin()
    }
    for (let i = 0; i < 46; i++) {
      const side = i % 4
      const away = 1.6 + r() * 9
      const x = side < 2 ? (r() - 0.5) * 60 : (side === 2 ? -1 : 1) * (HX + away)
      const z = side < 2 ? (side ? -1 : 1) * (HZ + away) : (r() - 0.5) * 46
      const size = 1.1 + r() * 1.7
      q.setFromAxisAngle(up, r() * 6)
      q2.setFromAxisAngle(right, (r() - 0.5) * 0.22)
      pillars[i % 2]!.add(p.set(x, -5.4 - r() * 3.5 - away * 0.12, z), size, q.multiply(q2), BONE, 0, 0, 1)
    }
    for (const b of pillars) b.end()
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    for (const [i, y] of [-7.5, -3.6].entries()) {
      const fog = new THREE.Mesh(
        g,
        shader(
          WORLD,
          /* glsl */ `varying vec3 vW; varying vec2 vUv; uniform float uTime, uLayer; uniform sampler2D uNoise;
        void main() {
          vec2 q = vW.xz * 0.018 + uLayer * 0.37 + uTime * vec2(0.0035, 0.0012) * (1.0 + uLayer); float n = texture2D(uNoise, q).r * 0.6 + texture2D(uNoise, q * 2.3 - uTime * 0.004).g * 0.4, a = uLayer < 0.5 ? 1.0 : smoothstep(0.26, 0.66, n) * 0.80; vec2 e = abs(vW.xz) - vec2(${HX}.0, ${HZ}.0); float near = exp(-max(0.0, max(e.x, e.y)) * 0.10);
          vec3 c = mix(vec3(0.0070, 0.0066, 0.0063), vec3(0.060, 0.056, 0.052), n * n * (0.5 + 0.3 * uLayer)) * (0.45 + near * 0.9); vec2 o = vW.xz - vec2(24.0, 12.0); c += vec3(0.060, 0.026, 0.010) * exp(-dot(o, o) * 0.006) * n; gl_FragColor = vec4(c, a);
        }`,
          { uLayer: { value: i } },
          { transparent: i > 0, depthWrite: i === 0 },
        ),
      )
      fog.scale.set(130, 1, 110)
      fog.position.y = y
      fog.renderOrder = i ? 0.5 : 3
      this.group.add(fog)
    }
    // Ash that drifts through what is seen, whatever is seen.
    const count = 260
    const at = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) at.set([r() - 0.5, r(), (r() - 0.5) * 0.85], i * 3)
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(at, 3))
    const ash = new THREE.Points(
      geometry,
      shader(
        /* glsl */ `uniform float uTime; varying float vK; varying vec3 vW;
      void main() {
        vec3 s = position; vec2 r = vec2(30.0, 24.0), o = cameraPosition.xz - vec2(0.0, cameraPosition.y * 0.51); vec3 w = vec3((s.x + 0.5) * r.x, s.y * 3.0, (s.z / 0.85 + 0.5) * r.y); w.x += uTime * (0.12 + s.y * 0.2) + sin(uTime * 0.6 + s.x * 50.0) * 0.3; w.y = mod(w.y - uTime * 0.09, 3.0); w.z += uTime * 0.07 + cos(uTime * 0.5 + s.z * 40.0) * 0.25; w.xz = mod(w.xz - o + r * 0.5, r) - r * 0.5 + o;
        vW = w; vK = fract(s.x * 91.7); vec4 e = viewMatrix * vec4(w, 1.0); gl_PointSize = (0.9 + vK * 1.6) * 24.0 / -e.z * 1.3; gl_Position = projectionMatrix * e;
      }`,
        /* glsl */ `varying float vK; varying vec3 vW; uniform sampler2D uLamp; uniform vec4 uLampAt; void main() { float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)) * 0.30; vec3 l = texture2D(uLamp, (vW.xz - uLampAt.xy) / uLampAt.zw * vec2(0.5, -0.5) + 0.5).rgb; gl_FragColor = vec4((vec3(0.17, 0.165, 0.16) + l * 0.20) * a * (0.4 + vK), a * 0.4); }`,
        {},
        ENERGY,
      ),
    )
    ash.frustumCulled = false
    ash.renderOrder = 14
    this.group.add(ash)
  }

  // ---------- What stands on it ----------

  reset(): void {
    this.drops.clear()
    this.open = 0
  }
  /** Lets a rock come up, in `wait` seconds. Until then none is there. */
  drop(anchor: number, wait: number): void {
    if (!still) this.drops.set(anchor, shared.uTime.value + wait)
  }

  /** Takes over what stands on the board. */
  read(cells: Uint32Array, pieces: readonly Piece[]): void {
    const pen = this.plan.getContext('2d')!
    const [wide, high] = [PIXELS * COLUMNS, PIXELS * ROWS]
    const cell = PIXELS / 2
    pen.globalCompositeOperation = 'source-over'
    pen.filter = 'none'
    pen.fillStyle = '#000'
    pen.fillRect(0, 0, wide, high)
    pen.globalCompositeOperation = 'lighter'
    const fill = (color: string, blur: number, which: (i: number) => boolean): void => {
      pen.filter = `blur(${blur}px)`
      pen.fillStyle = color
      pen.beginPath()
      for (let i = 0; i < CELLS; i++) if (which(i)) pen.rect((i % WIDTH) * cell, Math.floor(i / WIDTH) * cell, cell + 0.5, cell + 0.5)
      pen.fill()
    }
    fill('#0000ff', 1.2, (i) => whatOf(cells[i]!) !== What.Empty)
    fill('#00ff00', 0.6, (i) => this.terrain[i] === 1)
    this.rockSpots = []
    pen.filter = 'blur(1.5px)'
    for (const { anchor, x, z, what } of pieces) {
      if (what !== What.Rock) continue
      const mix = (Math.imul(anchor + 1, 2654435761) >>> 0) / 4294967296
      const which = Math.floor(mix * 8)
      this.rockSpots.push({ anchor, x, z, which, size: 0.97 + ((mix * 313) % 1) * 0.05, turn: Math.floor(mix * 977) * 1.5708 + (mix - 0.5) * 0.2 })
      pen.fillStyle = `rgb(${Math.round(HIGH[which]! * 0.8 * 255)} 0 0)`
      pen.fillRect((x + HX - 0.42) * PIXELS, (z + HZ - 0.42) * PIXELS, PIXELS * 0.84, PIXELS * 0.84)
    }
    pen.filter = 'none'
    this.planMap.needsUpdate = true
    this.changed = true
  }
  private layRocks(): void {
    const now = shared.uTime.value
    for (const b of this.rocks) {
      b.far = this.far
      b.begin()
    }
    for (const { anchor, x, z, which, size, turn } of this.rockSpots) {
      const began = this.drops.get(anchor)
      let y = 0
      if (began !== undefined) {
        // It breaks out of the floor.
        const share = (now - began) / 0.22
        if (share < 0) continue
        if (share >= 1) this.drops.delete(anchor)
        else y = -0.42 * (1 - share) ** 2
      }
      const [tint, power] = this.tool === -2 ? [NIGHT, 0] : anchor === this.tool ? [DOOMED, 1.5] : [STAND_OUT, 0.35]
      this.rocks[which]!.add(p.set(x, y, z), size, q.setFromAxisAngle(up, turn), tint, power, 0, 0.7, 0, 1)
    }
    for (const b of this.rocks) b.end()
  }

  /** `tool` is the rock that would be taken, -1 for none, -2 without the tool. */
  draw(dt: number, lives: number, tool: number, building: boolean, target: readonly [number, number] | undefined, e: Energy, stage: Stage): void {
    const now = shared.uTime.value
    this.lives.value += (lives - this.lives.value) * (1 - Math.exp(-dt * 4))
    const pointer = this.pointer.value
    if (target) {
      pointer.x = target[0]
      pointer.y = target[1]
    }
    pointer.z += ((building && target ? 1 : 0) - pointer.z) * (1 - Math.exp(-dt * 9))
    if (this.changed || this.drops.size > 0 || tool !== this.tool || this.far !== this.wasFar) {
      this.tool = tool
      this.wasFar = this.far
      this.changed = false
      this.layRocks()
    }
    this.open *= Math.exp(-dt * 1.1)
    for (const b of [this.disc, this.hoopA, this.hoopB, this.claw, this.hearth]) b.begin()
    const clock = still ? 0 : now
    for (const [i, [x, z]] of this.stops.entries()) {
      const t = clock * 0.35 + i * 1.7
      this.disc.add(p.set(x, 0, z), 0.58, q.identity(), BONE, 0, 0.45)
      // The hoops lie nearly flat round the number, or they'd cover it.
      q.setFromAxisAngle(right, 0.1 * Math.sin(t * 0.8))
      this.hoopA.add(p.set(x, 0.14 + 0.02 * Math.sin(t * 2), z), 0.66, q.multiply(q2.setFromAxisAngle(up, t * 0.5)), BONE, 0, 0.8)
      stage.lamp(x, 0.5, z, 1.9, 0.4, 0.3, 0.19)
      e.shade(x, z, 1.1, 0.6)
    }
    const [sx, sz] = this.start
    const c = this.rift
    const k = 1.3 + this.open * 2.5
    for (const s of [-1, 1]) this.claw.add(p.set(sx + s * 1.02, 0, sz), 0.92, q.setFromAxisAngle(up, s < 0 ? 0 : Math.PI), c, 0, 0.6 + this.open * 1.5)
    this.tear.material.uniforms.uOpen!.value = Math.min(1.2, this.open)
    stage.lamp(sx, 0.9, sz + 0.5, 4.6, c.r * k, c.g * k, c.b * k)
    if (Math.random() < dt * (4 + this.open * 24)) {
      const a = Math.random() * 6.28
      e.mote({
        x: sx + Math.cos(a) * 0.5,
        y: 0.4 + Math.random() * 1.6,
        z: sz + 0.2,
        vx: Math.cos(a) * 0.8,
        vy: 0.3,
        vz: 0.6 + Math.random(),
        look: Mote.Ember,
        life: 1.2,
        size: 0.02,
        c: { r: c.r * 1.6, g: c.g * 1.6, b: c.b * 1.6 },
        flow: 1,
      })
    }
    // The hearth beats, weaker with each life lost.
    const [ex, ez] = this.end
    const beat = (still ? 0.1 : Math.pow(0.5 + 0.5 * Math.sin(now * 2.2), 6) * 0.35) + 0.75
    const live = (0.35 + 0.65 * this.lives.value) * beat
    this.hearth.add(p.set(ex, 0, ez), 1.05, q.setFromAxisAngle(up, 0.3), lin(1.0, 0.36, 0.09), 0, 1.3 * live)
    e.moteNow(ex, 0.5, ez, Mote.Plasma, 0.42, { r: 1.8 * live, g: 0.58 * live, b: 0.12 * live }, 0.4)
    e.moteNow(ex, 0.5, ez, Mote.Glow, 1.4, { r: 0.5 * live, g: 0.15 * live, b: 0.03 })
    stage.lamp(ex, 0.7, ez, 4.6, 3.6 * live, 1.15 * live, 0.27 * live)
    if (Math.random() < dt * 9)
      e.mote({
        x: ex + (Math.random() - 0.5) * 0.5,
        y: 0.5,
        z: ez + (Math.random() - 0.5) * 0.4,
        vy: 0.7,
        look: Mote.Ember,
        life: 1.5,
        size: 0.02,
        c: { r: 2.2, g: 0.75, b: 0.15 },
        fall: -0.3,
        flow: 0.9,
      })
    for (const b of [this.disc, this.hoopA, this.hoopB, this.claw, this.hearth]) b.end()
  }
}
