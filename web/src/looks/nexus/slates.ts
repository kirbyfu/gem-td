// The slates: plates of basalt set in the floor, each with a glyph cut into it that light runs through. Creatures and the route go
// over them, and gems and rocks may stand on them. The glyphs are drawn once into a picture; the shader cuts them into the stone.
import * as THREE from 'three'
import { KIND_LOOKS } from '../../content'
import { worldX, worldZ } from '../../places'
import { FIRST_SLATE, middle } from '../../sim'
import type { View } from '../../view'
import { LIGHT, lin, shader, shared, still } from './engine'
import { Batch } from './stock'

const SIZE = 256
const [WIDE, HIGH] = [4, 3]
const RISE = 0.45
/** Slates that overlap lie on each other, all of them under the route. */
const [LIFT, LAYER] = [0.014, 0.006]

type Pen = CanvasRenderingContext2D
const lines = (pen: Pen, wide: number, ...all: number[][]): void => {
  pen.lineWidth = wide
  for (const line of all) {
    pen.beginPath()
    for (let i = 0; i < line.length; i += 2) pen.lineTo(line[i]!, line[i + 1]!)
    pen.stroke()
  }
}
const shape = (pen: Pen, ...points: number[]): void => {
  pen.beginPath()
  for (let i = 0; i < points.length; i += 2) pen.lineTo(points[i]!, points[i + 1]!)
  pen.fill()
}
const gem = (pen: Pen, x: number, y: number, r: number): void => shape(pen, x, y - r, x + r * 0.7, y, x, y + r, x - r * 0.7, y)
const arc = (pen: Pen, wide: number, r: number, from = 0, to = 7, x = 0, y = 0): void => {
  pen.lineWidth = wide
  pen.beginPath()
  pen.arc(x, y, r, from, to)
  pen.stroke()
}
const around = (n: number, off: number, act: (cos: number, sin: number) => void): void => {
  for (let i = 0; i < n; i++) act(Math.cos(off + (i / n) * Math.PI * 2), Math.sin(off + (i / n) * Math.PI * 2))
}

/** In the order of the slates; the plate reaches from -1 to 1, and y goes down. Broad cuts: on the board a glyph is some twenty pixels wide. */
const GLYPHS: ((pen: Pen) => void)[] = [
  // Hold: four hooks that close on a stone.
  (p) => {
    for (const s of [-1, 1]) for (const t of [-1, 1]) lines(p, 0.15, [s * 0.6, t * 0.14, s * 0.6, t * 0.6, s * 0.14, t * 0.6])
    gem(p, 0, 0, 0.28)
  },
  // Air: three rising strokes, as of a wing.
  (p) => {
    lines(p, 0.15, [-0.62, 0.1, 0, -0.5, 0.62, 0.1], [-0.44, 0.4, 0, -0.04, 0.44, 0.4])
    gem(p, 0, 0.5, 0.16)
  },
  // Ancient: an eye within a triangle.
  (p) => {
    lines(p, 0.14, [0, -0.62, 0.64, 0.5, -0.64, 0.5, 0, -0.62, 0.1, -0.44])
    arc(p, 0.11, 0.21, 0, 7, 0, 0.12)
  },
  // Opal Vein: one that forks and forks again.
  (p) => {
    lines(p, 0.16, [0, 0.66, 0, 0.16, -0.32, -0.16, -0.32, -0.62], [0, 0.16, 0.34, -0.18, 0.34, -0.62])
    lines(p, 0.12, [-0.32, -0.16, -0.64, -0.3], [0.34, -0.18, 0.64, -0.06])
  },
  // Slow: two cones that run into each other.
  (p) => {
    shape(p, -0.5, -0.6, 0.5, -0.6, 0, -0.02)
    lines(p, 0.13, [-0.44, 0.56, 0, 0.08, 0.44, 0.56, -0.44, 0.56, -0.3, 0.4])
  },
  // Wraith: three claws.
  (p) => {
    for (const x of [-0.42, 0, 0.42]) shape(p, x + 0.18, -0.62, x + 0.08, 0.08, x - 0.22, 0.62, x - 0.12, -0.04)
  },
  // Spell: a broken stroke of lightning between two points.
  (p) => {
    lines(p, 0.17, [0.24, -0.62, -0.26, 0.02, 0.26, -0.02, -0.24, 0.62])
    gem(p, -0.5, -0.38, 0.14)
    gem(p, 0.5, 0.38, 0.14)
  },
  // Poison: a drop with a drop in it.
  (p) => {
    p.lineWidth = 0.14
    p.beginPath()
    p.moveTo(0, -0.64)
    p.lineTo(0.4, 0.06)
    p.arc(0, 0.16, 0.42, -0.2, Math.PI + 0.2)
    p.closePath()
    p.stroke()
    gem(p, 0, 0.2, 0.17)
  },
  // Elder: four stones round a fifth, bound by lines.
  (p) => {
    lines(p, 0.09, [0, -0.5, 0.5, 0, 0, 0.5, -0.5, 0, 0, -0.5, 0.1, -0.4])
    around(4, 0, (c, s) => gem(p, c * 0.5, s * 0.5, 0.22))
    gem(p, 0, 0, 0.18)
  },
  // Damage: a blade.
  (p) => {
    shape(p, 0, -0.7, 0.17, -0.4, 0.13, 0.22, -0.13, 0.22, -0.17, -0.4)
    lines(p, 0.13, [-0.42, 0.26, 0.42, 0.26], [0, 0.26, 0, 0.64])
  },
  // Range: rings that are cut by four strokes.
  (p) => {
    for (let i = 0; i < 4; i++) arc(p, 0.13, 0.5, i * 1.5708 + 0.28, i * 1.5708 + 1.29)
    around(4, 0, (c, s) => lines(p, 0.12, [c * 0.36, s * 0.36, c * 0.68, s * 0.68]))
    gem(p, 0, 0, 0.17)
  },
  // Viper: a snake in corners.
  (p) => {
    lines(p, 0.16, [0.52, 0.58, -0.44, 0.58, -0.44, 0.18, 0.4, 0.18, 0.4, -0.24, -0.06, -0.24])
    shape(p, -0.6, -0.3, -0.1, -0.62, 0.1, -0.26, -0.16, -0.04)
  },
]

/** Red: the glyph and what is bright. Green: a soft glow round it. Blue: how deep it is. */
function picture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = WIDE * SIZE
  canvas.height = HIGH * SIZE
  const pen = canvas.getContext('2d')!
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.lineJoin = 'miter'
  for (const [i, glyph] of GLYPHS.entries()) {
    const great = i % 3 === 2
    const draw = (color: string, blur: number, mode: GlobalCompositeOperation): void => {
      pen.globalCompositeOperation = mode
      pen.filter = blur ? `blur(${blur}px)` : 'none'
      pen.fillStyle = pen.strokeStyle = color
      pen.save()
      pen.scale(great ? 0.8 : 0.92, great ? 0.8 : 0.92)
      glyph(pen)
      pen.restore()
      // Combined ones have a second frame, with a stone at each side.
      if (!great) return
      lines(pen, 0.055, [-0.56, -0.78, 0.56, -0.78], [-0.56, 0.78, 0.56, 0.78], [-0.78, -0.56, -0.78, 0.56], [0.78, -0.56, 0.78, 0.56])
      around(4, 0, (c, s) => gem(pen, c * 0.78, s * 0.78, 0.13))
    }
    pen.save()
    pen.beginPath()
    pen.rect((i % WIDE) * SIZE, Math.floor(i / WIDE) * SIZE, SIZE, SIZE)
    pen.clip()
    pen.translate(((i % WIDE) + 0.5) * SIZE, (Math.floor(i / WIDE) + 0.5) * SIZE)
    pen.scale(SIZE / 2, SIZE / 2)
    draw('#00ff00', 14, 'lighter')
    draw('#0000ff', 5, 'lighter')
    draw('#ff0000', 0, 'lighter')
    pen.restore()
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.NoColorSpace
  map.anisotropy = 8
  return map
}

const VERTEX =
  'attribute vec4 aPos, aTint, aAnim; varying vec2 vP; varying vec3 vW; varying vec4 vTint, vAnim; void main() { vP = uv; vTint = aTint; vAnim = aAnim; vW = aPos.xyz + position * aPos.w; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }'
const FRAGMENT = /* glsl */ `${LIGHT} varying vec2 vP; varying vec3 vW; varying vec4 vTint, vAnim; uniform sampler2D uGlyphs;
void main() {
  vec2 q = (vP - 0.5) * 2.0, e = abs(q); float edge = max(max(e.x, e.y) - 0.97, (e.x + e.y - 1.72) * 0.7071), px = fwidth(vP.x) * 2.0; if (edge > 0.0) discard;
  int number = int(vAnim.x + 0.5); vec2 grid = vec2(${WIDE}.0, ${HIGH}.0), spot = (vec2(float(number % ${WIDE}), float(number / ${WIDE})) + vec2(vP.x, 1.0 - vP.y)) / grid; spot.y = 1.0 - spot.y; vec2 off = vec2(0.014) / grid;
  vec3 ink = texture2D(uGlyphs, spot).rgb; vec2 slope = vec2(texture2D(uGlyphs, spot + vec2(off.x, 0.0)).b - texture2D(uGlyphs, spot - vec2(off.x, 0.0)).b, texture2D(uGlyphs, spot + vec2(0.0, off.y)).b - texture2D(uGlyphs, spot - vec2(0.0, off.y)).b);
  // A rim of light in the plate's own colour, a dark gap outside it.
  float rim = smoothstep(px, 0.0, abs(edge + 0.105) - max(0.028, px * 0.5)), gap = smoothstep(-0.05 - px, -0.05, edge);
  vec3 own = mix(vTint.rgb, vec3(1.0, 0.05, 0.02), vAnim.z); float n = texture2D(uNoise, vW.xz * 0.5).b, run = 0.75 + 0.5 * texture2D(uNoise, vW.xz * 0.22 + uTime * vec2(0.03, 0.05)).r;
  vec3 v = normalize(cameraPosition - vW), up_ = normalize(vec3(-slope.x * 0.8 + (n - 0.5) * 0.2, 1.0, slope.y * 0.8 + (texture2D(uNoise, vW.zx * 0.5).b - 0.5) * 0.2));
  vec3 stone = vec3(0.040, 0.037, 0.034) * (0.7 + 0.6 * n) * (1.0 - 0.8 * gap); stone = mix(stone, stone * 0.25, ink.b);
  vec3 c = lit(stone, 0.0, 0.42, up_, vW, v, sunAt(vW, vec3(0.0, 1.0, 0.0)));
  c += own * (ink.r * run * (0.55 + vAnim.y) + rim * (0.42 + vAnim.y * 0.55) + ink.g * (0.05 + vAnim.y * 0.14));
  gl_FragColor = vec4(back(c, 1.0), 1.0);
}`
const [spot, flat] = [new THREE.Vector3(), new THREE.Quaternion()]

export class Plates {
  readonly batch: Batch
  private readonly view: View
  private readonly bornAt = new Map<number, number>()
  private readonly firedAt = new Map<number, number>()
  private leaving: { x: number; z: number; kind: number; since: number }[] = []
  private readonly colors = KIND_LOOKS.map(({ color }) => {
    const c = new THREE.Color(color)
    const most = Math.max(c.r, c.g, c.b)
    return lin(c.r / most, c.g / most, c.b / most)
  })

  constructor(view: View) {
    this.view = view
    this.batch = new Batch(new THREE.PlaneGeometry(0.98, 0.98).rotateX(-Math.PI / 2), shader(VERTEX, FRAGMENT, { uGlyphs: { value: picture() } }), 256)
  }
  get mesh(): THREE.Mesh {
    return this.batch.mesh
  }

  reset(): void {
    this.bornAt.clear()
    this.firedAt.clear()
    this.leaving = []
  }
  /** Lets a new one come out of the floor, in `wait` seconds. */
  lay(anchor: number, wait = 0): void {
    this.bornAt.set(anchor, shared.uTime.value + wait)
  }
  /** Lets one sink that is about to be gone. */
  sink(anchor: number, kind: number): void {
    const [x, y] = middle(anchor)
    if (!still) this.leaving.push({ x: worldX(x), z: worldZ(y), kind, since: shared.uTime.value })
  }
  light(anchor: number): void {
    this.firedAt.set(anchor, shared.uTime.value)
  }

  private put(x: number, y: number, z: number, kind: number, size: number, glow: number, bad = 0): void {
    this.batch.add(spot.set(x, y, z), size, flat, this.colors[kind]!, 0, kind - FIRST_SLATE, glow, bad)
  }
  draw(): void {
    const now = shared.uTime.value
    this.batch.begin()
    const quiet = this.view.waving ? 0.1 : 0.25
    for (const { anchor, x, z, kind, layer } of this.view.slates.all.values()) {
      const age = now - (this.bornAt.get(anchor) ?? -10)
      if (age < 0) continue
      const rise = still ? 1 : Math.min(1, age / RISE)
      const kick = Math.exp(-Math.max(0, now - (this.firedAt.get(anchor) ?? -10)) * 7)
      this.put(x, LIFT + layer * LAYER, z, kind, 1 - 0.7 * (1 - rise) ** 3, quiet + kick * 1.2 + (age < 3 ? Math.exp(-age * 3) * 2.5 : 0))
    }
    this.leaving = this.leaving.filter(({ since }) => now - since < RISE)
    for (const { x, z, kind, since } of this.leaving) {
      const left = 1 - (now - since) / RISE
      this.put(x, LIFT + 4 * LAYER, z, kind, left, 1 + (1 - left) * 2)
    }
    const { ghost } = this.view
    if (ghost) {
      const [x, y] = middle(ghost.anchor)
      // Over whatever is in its way.
      this.put(worldX(x), ghost.bad ? 0.62 : LIFT + 4 * LAYER, worldZ(y), ghost.kind, 1, 0.7 + (still ? 0 : Math.sin(now * 6) * 0.25), ghost.bad ? 0.9 : 0)
    }
    this.batch.end()
  }
  /** One plate by itself, for its icon. */
  one(kind: number, x: number, z: number): void {
    this.batch.begin()
    this.put(x, 0, z, kind, 1, 0.35)
    this.batch.end()
  }
}
