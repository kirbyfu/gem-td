// The slates: square plates of enamel and brass let into the floor, each with a sign of its own. Creatures and the route go over
// them, and gems and rocks may stand on them. The signs are drawn once into a picture; the shader gives them metal and glass.
import * as THREE from 'three'
import { KIND_LOOKS } from '../../content'
import { worldX, worldZ } from '../../places'
import { FIRST_SLATE, middle } from '../../sim'
import type { View } from '../../view'
import { still } from './fx'
import { shared, SHARED_GLSL } from './light'

const SIZE = 256
const [WIDE, HIGH] = [4, 3]
const RISE = 0.45
/** Slates that overlap lie on each other, all of them over the plate of a waystone and under the route. */
const [LIFT, LAYER] = [0.02, 0.006]

type Pen = CanvasRenderingContext2D
const strokes = (pen: Pen, wide: number, ...lines: number[][]): void => {
  pen.lineWidth = wide
  for (const line of lines) {
    pen.beginPath()
    for (let i = 0; i < line.length; i += 2) pen.lineTo(line[i]!, line[i + 1]!)
    pen.stroke()
  }
}
const shape = (pen: Pen, ...points: number[]): void => { pen.beginPath(); for (let i = 0; i < points.length; i += 2) pen.lineTo(points[i]!, points[i + 1]!); pen.fill() }
const disc = (pen: Pen, x: number, y: number, r: number): void => { pen.beginPath(); pen.arc(x, y, r, 0, 7); pen.fill() }
const ring = (pen: Pen, r: number, wide: number, from = 0, to = 7): void => { pen.lineWidth = wide; pen.beginPath(); pen.arc(0, 0, r, from, to); pen.stroke() }

/** In the order of the slates; the plate reaches from -1 to 1, and y goes down. Broad strokes: on the board a sign is some twenty pixels wide. */
const SIGNS: ((pen: Pen) => void)[] = [
  // Hold: two jaws that close on what stands between them.
  (p) => { strokes(p, 0.17, [-0.2, -0.52, -0.54, -0.52, -0.54, 0.52, -0.2, 0.52], [0.2, -0.52, 0.54, -0.52, 0.54, 0.52, 0.2, 0.52]); disc(p, 0, 0, 0.2) },
  // Air: a pair of wings.
  (p) => { for (const s of [-1, 1]) { shape(p, 0, 0.42, s * 0.12, 0.05, s * 0.66, -0.52, s * 0.6, -0.12, s * 0.44, 0.1, s * 0.4, 0.22, s * 0.2, 0.34) } disc(p, 0, -0.2, 0.12) },
  // Ancient: a star held in a ring.
  (p) => { ring(p, 0.58, 0.13); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, long = i % 2 ? 0.26 : 0.46; shape(p, Math.cos(a) * long, Math.sin(a) * long, Math.cos(a + 1.2) * 0.12, Math.sin(a + 1.2) * 0.12, Math.cos(a - 1.2) * 0.12, Math.sin(a - 1.2) * 0.12) } },
  // Opal Vein: one that branches through the stone.
  (p) => { strokes(p, 0.16, [-0.62, 0.5, -0.2, 0.14, 0.12, -0.08, 0.62, -0.22], [-0.2, 0.14, -0.34, -0.58]); strokes(p, 0.13, [0.12, -0.08, 0.42, 0.52], [0.36, -0.14, 0.44, -0.56]) },
  // Slow: an hourglass.
  (p) => { strokes(p, 0.15, [-0.46, -0.56, 0.46, -0.56], [-0.46, 0.56, 0.46, 0.56]); shape(p, -0.38, -0.46, 0.38, -0.46, 0.05, 0, 0.38, 0.46, -0.38, 0.46, -0.05, 0) },
  // Wraith: the marks of three claws.
  (p) => { for (const x of [-0.38, 0.02, 0.42]) shape(p, x + 0.2, -0.6, x + 0.06, 0, x - 0.24, 0.6, x - 0.14, -0.02) },
  // Spell: a bolt.
  (p) => shape(p, 0.24, -0.66, -0.42, 0.1, -0.04, 0.1, -0.24, 0.66, 0.42, -0.1, 0.04, -0.1),
  // Poison: a drop.
  (p) => { p.beginPath(); p.moveTo(0, -0.66); p.bezierCurveTo(0.16, -0.3, 0.44, -0.06, 0.44, 0.22); p.arc(0, 0.2, 0.44, 0, Math.PI); p.bezierCurveTo(-0.44, -0.06, -0.16, -0.3, 0, -0.66); p.fill() },
  // Elder: four stones round a fifth.
  (p) => { for (const [x, y] of [[0, 0.44], [-0.44, 0], [0, -0.44], [0.44, 0]] as const) shape(p, x, y + 0.23, x - 0.23, y, x, y - 0.23, x + 0.23, y); disc(p, 0, 0, 0.13) },
  // Damage: two crossed blades.
  (p) => { for (const s of [-1, 1]) { shape(p, s * 0.6, -0.6, s * 0.46, -0.24, s * -0.3, 0.46, s * -0.46, 0.3, s * 0.24, -0.46); strokes(p, 0.12, [s * -0.56, 0.14, s * -0.14, 0.56]) } },
  // Range: a target.
  (p) => { ring(p, 0.56, 0.14); disc(p, 0, 0, 0.2); strokes(p, 0.1, [0, -0.7, 0, -0.34], [0, 0.7, 0, 0.34], [-0.7, 0, -0.34, 0], [0.7, 0, 0.34, 0]) },
  // Viper: a snake.
  (p) => { p.lineCap = 'round'; strokes(p, 0.17, [0.52, 0.54, -0.26, 0.54, -0.46, 0.38, -0.36, 0.14, 0.3, 0.02, 0.44, -0.2, 0.28, -0.42, -0.02, -0.44]); shape(p, -0.62, -0.4, -0.14, -0.66, 0.02, -0.44, -0.14, -0.22); p.lineCap = 'butt' },
]

/** Red: brass. Green: enamel. Blue: height. */
function picture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = WIDE * SIZE
  canvas.height = HIGH * SIZE
  const pen = canvas.getContext('2d')!
  pen.lineJoin = 'miter'
  SIGNS.forEach((sign, i) => {
    const combined = i % 3 === 2
    const paint = (color: string): void => { pen.fillStyle = pen.strokeStyle = color }
    const square = (half: number, cut: number): void => { const c = half - cut; pen.beginPath(); for (const [x, y] of [[half, -c], [half, c], [c, half], [-c, half], [-half, c], [-half, -c], [-c, -half], [c, -half]] as const) pen.lineTo(x, y); pen.closePath() }
    pen.save()
    pen.beginPath(); pen.rect((i % WIDE) * SIZE, Math.floor(i / WIDE) * SIZE, SIZE, SIZE); pen.clip()
    pen.translate(((i % WIDE) + 0.5) * SIZE, (Math.floor(i / WIDE) + 0.5) * SIZE)
    pen.scale(SIZE / 2, SIZE / 2)
    paint('#000000'); square(1, 0); pen.fill()
    paint('#ff00c0'); square(0.96, 0.2); pen.fill()
    paint('#000010'); square(0.86, 0.17); pen.fill()
    if (combined) { paint('#ff00d0'); square(0.83, 0.16); pen.fill(); paint('#000010'); square(0.77, 0.14); pen.fill() }
    paint('#00ff60'); square(combined ? 0.74 : 0.82, 0.14); pen.fill()
    // A trench round the sign, then the sign.
    pen.save(); pen.scale(combined ? 0.92 : 1, combined ? 0.92 : 1)
    pen.save(); pen.shadowColor = '#000008'; pen.shadowBlur = 16; paint('#000010'); sign(pen); pen.restore()
    paint('#ff00e8'); sign(pen)
    pen.restore()
    if (combined) for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { paint('#ff00ff'); disc(pen, x * 0.87, y * 0.87, 0.085) }
    pen.restore()
  })
  const map = new THREE.CanvasTexture(canvas)
  map.anisotropy = 8
  return map
}

export class Plates {
  readonly mesh: THREE.InstancedMesh<THREE.InstancedBufferGeometry | THREE.BufferGeometry, THREE.MeshStandardMaterial>
  private readonly tint: THREE.InstancedBufferAttribute
  private readonly view: View
  private readonly most = 256
  private readonly bornAt = new Map<number, number>()
  private readonly firedAt = new Map<number, number>()
  private leaving: { x: number; z: number; kind: number; since: number }[] = []
  private readonly colors = KIND_LOOKS.map(({ color }) => new THREE.Color(color))
  private readonly at = new THREE.Matrix4()
  private count = 0

  constructor(view: View) {
    this.view = view
    const geometry = new THREE.PlaneGeometry(0.98, 0.98).rotateX(-Math.PI / 2)
    /** Colour with how much it glows; its number, how refused it is. */
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(this.most * 4), 4)
    geometry.setAttribute('iTint', this.tint)
    const which = new THREE.InstancedBufferAttribute(new Float32Array(this.most * 2), 2)
    geometry.setAttribute('iWhich', which)
    const material = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: true, metalness: 1, roughness: 1 })
    const uniforms = { ...shared, tSigns: { value: picture() } }
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iTint; attribute vec2 iWhich; varying vec2 vP; varying vec4 vTint; flat varying vec2 vWhich; varying vec3 vWorld;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvP = uv; vTint = iTint; vWhich = iWhich; vWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
          varying vec2 vP; varying vec4 vTint; flat varying vec2 vWhich; varying vec3 vWorld; uniform sampler2D tSigns; ${SHARED_GLSL}
          vec4 ink; vec2 slope;`)
        .replace('#include <color_fragment>', /* glsl */`
          int number = int(vWhich.x + 0.5); vec2 corner = vec2(float(number % ${WIDE}), float(number / ${WIDE}));
          vec2 spot = (corner + vec2(vP.x, 1.0 - vP.y)) / vec2(${WIDE}.0, ${HIGH}.0); spot.y = 1.0 - spot.y;
          ink = texture2D(tSigns, spot); vec2 off = vec2(0.012) / vec2(${WIDE}.0, ${HIGH}.0);
          slope = vec2(texture2D(tSigns, spot + vec2(off.x, 0.0)).b - texture2D(tSigns, spot - vec2(off.x, 0.0)).b, texture2D(tSigns, spot + vec2(0.0, off.y)).b - texture2D(tSigns, spot - vec2(0.0, off.y)).b);
          vec2 e = abs(vP - 0.5) * 2.0; if (e.x > 0.97 || e.y > 0.97 || e.x + e.y > 1.76) discard;
          // Engine-turned silver shines through the enamel.
          vec2 q = vP - 0.5; float far = length(q), wave = sin(atan(q.y, q.x) * 36.0 + sin(far * 60.0)) * clamp(1.0 - fwidth(vP.x) * 40.0, 0.0, 1.0);
          vec3 own = mix(vTint.rgb, vec3(0.9, 0.03, 0.02), vWhich.y);
          diffuseColor.rgb = mix(own * (0.20 + 0.04 * wave) + 0.004, mix(vec3(0.85, 0.62, 0.30), own, 0.12), ink.r);
          diffuseColor.rgb *= mix(0.06, 1.0, clamp(ink.r + ink.g, 0.0, 1.0));`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.22, 0.3, ink.r);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(0.35, 1.0, ink.r);')
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(-slope.x, 0.0, slope.y, 0.0)).xyz * 0.9);')
        .replace('#include <opaque_fragment>', /* glsl */`
          outgoingLight *= lampPool(vWorld);
          outgoingLight += glowLight(vWorld, vec3(0.0, 1.0, 0.0)) * (diffuseColor.rgb + 0.02);
          outgoingLight += own * (ink.r * vTint.a * 0.55 + ink.g * vTint.a * 0.10);
          outgoingLight = stepBack(outgoingLight, 1.0);
          #include <opaque_fragment>`)
    }
    this.mesh = new THREE.InstancedMesh(geometry, material, this.most)
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    this.mesh.renderOrder = 1
  }

  reset(): void {
    this.bornAt.clear()
    this.firedAt.clear()
    this.leaving = []
  }
  /** Lets a new one come out of the floor, in `wait` seconds. */
  lay(anchor: number, wait = 0): void { this.bornAt.set(anchor, shared.uTime.value + wait) }
  /** Lets one sink that is about to be gone. */
  sink(anchor: number, kind: number): void {
    const [x, y] = middle(anchor)
    if (!still) this.leaving.push({ x: worldX(x), z: worldZ(y), kind, since: shared.uTime.value })
  }
  light(anchor: number): void { this.firedAt.set(anchor, shared.uTime.value) }

  private put(x: number, y: number, z: number, kind: number, size: number, glow: number, bad = 0): void {
    if (this.count >= this.most) return
    const at = this.count++
    this.mesh.setMatrixAt(at, this.at.makeScale(size, 1, size).setPosition(x, y, z))
    const c = this.colors[kind]!
    this.tint.setXYZW(at, c.r, c.g, c.b, glow)
    ;(this.mesh.geometry.getAttribute('iWhich') as THREE.InstancedBufferAttribute).setXY(at, kind - FIRST_SLATE, bad)
  }
  draw(): void {
    const now = shared.uTime.value
    this.count = 0
    const quiet = this.view.waving ? 0.35 : 0.6
    for (const { anchor, x, z, kind, layer } of [...this.view.slates.all.values()].sort((a, b) => a.layer - b.layer)) {
      const age = now - (this.bornAt.get(anchor) ?? -10)
      if (age < 0) continue
      const rise = still ? 1 : Math.min(1, age / RISE)
      const kick = Math.exp(-Math.max(0, now - (this.firedAt.get(anchor) ?? -10)) * 7)
      this.put(x, LIFT + layer * LAYER, z, kind, 1 - 0.7 * (1 - rise) ** 3, quiet + kick * 1.3 + (age < 3 ? Math.exp(-age * 3) * 3 : 0))
    }
    this.leaving = this.leaving.filter(({ since }) => now - since < RISE)
    for (const { x, z, kind, since } of this.leaving) { const left = 1 - (now - since) / RISE; this.put(x, LIFT + 4 * LAYER, z, kind, left, 1 + (1 - left) * 2) }
    const { ghost } = this.view
    if (ghost) {
      const [x, y] = middle(ghost.anchor)
      // Over whatever is in its way.
      this.put(worldX(x), ghost.bad ? 0.62 : LIFT + 4 * LAYER, worldZ(y), ghost.kind, 1, 1 + (still ? 0 : Math.sin(now * 6) * 0.25), ghost.bad ? 0.85 : 0)
    }
    this.flush()
  }
  /** One plate by itself, for its icon. */
  one(kind: number, x: number, z: number): void { this.count = 0; this.put(x, 0, z, kind, 1, 0.5); this.flush() }
  private flush(): void {
    this.mesh.count = this.count
    this.mesh.visible = this.count > 0
    this.mesh.instanceMatrix.needsUpdate = this.tint.needsUpdate = (this.mesh.geometry.getAttribute('iWhich') as THREE.InstancedBufferAttribute).needsUpdate = true
  }
}
