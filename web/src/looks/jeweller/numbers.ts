// The damage of critical hits over the gem that dealt it, and gold where it comes in: engraved figures, gilt or in red enamel.
// One small picture holds all glyphs. Each number has a place on the screen of its own, so that none covers another.
import * as THREE from 'three'
import { Size, sizeOf } from '../../look'
import { still } from './fx'
import { shared } from './light'

const GLYPHS = '0123456789.kM!+'
const COIN = GLYPHS.length
const CELL = [120, 150] as const
const FONT = 118
/** Pixels at the top of the window that the page covers. */
const HEADER = 74
/** At once: of damage, of these huge ones and small ones; and of gold. */
const [MOST, MOST_HUGE, MOST_SMALL, MOST_COINS] = [9, 2, 4, 12]
/** Hits of one gem within so many seconds count together, for no longer than `RUN`. */
const [MERGE, RUN] = [0.5, 1.6]
/** By size: seconds, pixels of a figure at the usual distance, colour above and below. */
const STYLES = [
  { life: 0.7, high: 17, top: [1.0, 0.96, 0.86], low: [0.95, 0.74, 0.40] },
  { life: 1.05, high: 25, top: [1.0, 0.93, 0.66], low: [1.0, 0.58, 0.14] },
  { life: 1.5, high: 38, top: [1.0, 0.94, 0.74], low: [1.0, 0.16, 0.10] },
] as const
const GILT = { top: [1.0, 0.92, 0.62], low: [0.95, 0.66, 0.2] } as const

interface Sheet { map: THREE.Texture; advances: number[] }
/** Red: the figure. Green: the figure with a broad edge. */
function sheet(): Sheet {
  const canvas = document.createElement('canvas')
  canvas.width = (COIN + 1) * CELL[0]
  canvas.height = CELL[1]
  const pen = canvas.getContext('2d')!
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.globalCompositeOperation = 'lighter'
  pen.textAlign = 'center'
  pen.lineJoin = 'round'
  const advances: number[] = []
  ;[...GLYPHS].forEach((glyph, i) => {
    pen.font = `700 ${FONT}px "Jeweller Serif", serif`
    const [x, y] = [(i + 0.5) * CELL[0], CELL[1] * 0.76]
    advances.push((pen.measureText(glyph).width + 4) / FONT)
    // The face is fine: a little of its own colour round it makes it hold against stone.
    pen.strokeStyle = pen.fillStyle = '#ff0000'
    pen.lineWidth = 5
    pen.fillText(glyph, x, y)
    pen.strokeText(glyph, x, y)
    pen.strokeStyle = pen.fillStyle = '#00ff00'
    pen.lineWidth = 24
    pen.fillText(glyph, x, y)
    pen.strokeText(glyph, x, y)
  })
  const [x, y] = [(COIN + 0.5) * CELL[0], CELL[1] * 0.5]
  const disc = (color: string, r: number): void => { pen.fillStyle = color; pen.beginPath(); pen.arc(x, y, r, 0, 7); pen.fill() }
  disc('#00ff00', 50)
  disc('#ff0000', 38)
  pen.globalCompositeOperation = 'source-over'
  pen.strokeStyle = '#50ff00'
  pen.lineWidth = 5
  pen.beginPath(); pen.arc(x, y, 28, 0, 7); pen.stroke()
  // A lozenge struck into it.
  pen.fillStyle = '#50ff00'
  pen.beginPath(); pen.moveTo(x, y - 17); pen.lineTo(x + 12, y); pen.lineTo(x, y + 17); pen.lineTo(x - 12, y); pen.fill()
  advances.push(0.78)
  const map = new THREE.CanvasTexture(canvas)
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.anisotropy = 4
  return { map, advances }
}

interface Shown {
  /** Whose it is: the anchor of a gem, or -1 for gold on the board. */
  gem: number; gold: boolean
  x: number; y: number; z: number
  /** Pixels beside and above that place. */
  aside: number; lift: number
  value: number; force: number; kill: boolean
  since: number; struck: number; until: number
  text: string; wide: number; high: number
}

/** 940, 6120, 12.4k, 310k, 1.2M. */
function written(value: number): string {
  const n = Math.max(1, Math.round(value))
  if (n < 10000) return String(n)
  const [by, unit] = n >= 999500 ? [1e6, 'M'] : [1e3, 'k']
  const tenths = Math.round((n / by) * 10)
  return (tenths < 1000 ? String(tenths / 10) : String(Math.round(tenths / 10))) + unit
}

export class Numbers {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry>
  on = true
  coins = true
  /** How long each lasts, as a share of the usual: less at high speed, when the next is not far. */
  pace = 1
  /** By how much figures are larger or smaller than at the usual distance. */
  scale = 1
  private shown: Shown[] = []
  private readonly camera: THREE.PerspectiveCamera
  private readonly parts: THREE.InstancedBufferAttribute[]
  private readonly advances: number[]
  private readonly window = { value: new THREE.Vector2(1, 1) }
  private count = 0

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera
    const { map, advances } = sheet()
    this.advances = advances
    const geometry = new THREE.InstancedBufferGeometry()
    const quad = new THREE.PlaneGeometry(1, 1)
    geometry.setAttribute('position', quad.getAttribute('position'))
    geometry.setAttribute('uv', quad.getAttribute('uv'))
    geometry.setIndex(quad.getIndex())
    this.parts = ['a', 'b', 'c', 'd'].map((name) => {
      const part = new THREE.InstancedBufferAttribute(new Float32Array(400 * 4), 4)
      geometry.setAttribute(name, part)
      return part
    })
    geometry.instanceCount = 0
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { map: { value: map }, window_: this.window },
      vertexShader: /* glsl */`attribute vec4 a, b, c, d; uniform vec2 window_; varying vec2 vUv; varying vec3 vC; varying vec2 vA; varying float vY;
        void main() { vec4 p = projectionMatrix * viewMatrix * vec4(a.xyz, 1.0); vec2 q = position.xy * vec2(${(CELL[0] / FONT).toFixed(4)}, ${(CELL[1] / FONT).toFixed(4)}) * a.w + b.xy;
          p.xy += q / window_ * 2.0 * p.w; gl_Position = p; vUv = vec2((b.z + uv.x) / ${(COIN + 1).toFixed(1)}, uv.y); vC = mix(d.rgb, c.rgb, clamp((uv.y - 0.25) * 2.2, 0.0, 1.0)); vA = vec2(c.a, b.w); vY = uv.y; }`,
      fragmentShader: /* glsl */`uniform sampler2D map; varying vec2 vUv; varying vec3 vC; varying vec2 vA; varying float vY;
        void main() { vec4 ink = texture2D(map, vUv); float fill = smoothstep(0.35, 0.65, ink.r), all = smoothstep(0.3, 0.6, ink.g);
          float on = vA.y > 0.5 ? fill : 0.0, bed = vA.y > 0.5 ? 0.0 : all * 0.88;
          // A light runs across the face half way up, as on polished metal.
          vec3 c = vC * (0.95 + 0.6 * smoothstep(0.08, 0.0, abs(vY - 0.53)));
          gl_FragColor = vec4(c * on * vA.x, max(on, bed) * vA.x); }`,
    }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 20
  }
  // For the scripts that check it.
  readonly clock = shared.uTime
  readonly sizeOf = sizeOf
  /** How many there are of damage. */
  get many(): number { return this.shown.filter(({ gold }) => !gold).length }
  clear(): void { this.shown = [] }
  /** A gem that is somewhere else now takes its number along. */
  follow(from: number, to: number, x: number, z: number): void { for (const one of this.shown) if (one.gem === from) Object.assign(one, { gem: to, x, z }) }

  /** What a gem deals, `crown` being the height up to which it covers the board. */
  hit(gem: number, x: number, z: number, crown: number, value: number, force: number, kill: boolean): void {
    if (!this.on) return
    const now = shared.uTime.value
    const others = this.shown.filter((one) => !one.gold && one.gem !== gem)
    if (others.filter((one) => sizeOf(one.force) === Size.Huge).length >= MOST_HUGE) force = Math.min(force, 0.45)
    let one = this.shown.find((other) => !other.gold && other.gem === gem)
    if (one && now - one.struck < MERGE && now - one.since < RUN) {
      one.value += value
      one.force = Math.max(one.force, force)
      one.kill ||= kill
    } else {
      this.shown = this.shown.filter((other) => other !== one)
      if (sizeOf(force) === Size.Small && others.filter((other) => sizeOf(other.force) === Size.Small).length >= MOST_SMALL) return
      if (others.length >= MOST) {
        const weakest = others.reduce((a, b) => (a.force < b.force ? a : b))
        if (weakest.force >= force) return
        this.shown = this.shown.filter((other) => other !== weakest)
      }
      one = { gem, gold: false, x, y: crown, z, aside: 0, lift: 0, value, force, kill, since: now, struck: now, until: 0, text: '', wide: 0, high: 0 }
      this.shown.push(one)
    }
    const size = sizeOf(one.force)
    const { life, high } = STYLES[size]!
    one.high = high * this.scale * (one.kill ? 1.1 : 1)
    this.write(one, written(one.value) + (size === Size.Huge ? '!' : ''))
    one.struck = now
    one.until = now + (life + (one.kill ? 0.2 : 0)) * this.pace
    if (!this.place(one)) this.shown = this.shown.filter((other) => other !== one)
  }

  /** Gold at a place. Close to other gold of just now it is added to that, so that none is lost. */
  gold(x: number, y: number, z: number, value: number, great: boolean): void {
    if (!this.coins || value <= 0) return
    const now = shared.uTime.value
    const near = this.shown.filter((one) => one.gold && now - one.since < 0.8)
    const far = (one: Shown): number => Math.hypot(one.x - x, one.z - z)
    const all = this.shown.filter((one) => one.gold)
    let one = near.filter((other) => far(other) < 1.6).sort((a, b) => far(a) - far(b))[0]
    if (!one && all.length >= MOST_COINS) one = all.sort((a, b) => far(a) - far(b))[0]
    if (one) one.value += value
    else this.shown.push(one = { gem: -1, gold: true, x, y: y + 0.3, z, aside: 0, lift: 0, value, force: 0, kill: great, since: now, struck: now, until: 0, text: '', wide: 0, high: 0 })
    one.high = (great ? 21 : 15) * this.scale
    this.write(one, `+${Math.round(one.value)}`)
    one.until = now + (great ? 1.5 : 1.0) * this.pace
    // Better a little over another than not at all.
    this.place(one)
  }

  private write(one: Shown, text: string): void {
    one.text = text
    one.wide = [...text].reduce((sum, glyph) => sum + this.advances[GLYPHS.indexOf(glyph)]!, one.gold ? this.advances[COIN]! : 0) * one.high * 1.35
  }
  private readonly spot = new THREE.Vector3()
  /** Finds a free place over its gem, or under it where the header leaves no room. */
  private place(one: Shown): boolean {
    const on = (other: Shown): [number, number] => {
      this.spot.set(other.x, other.y, other.z).project(this.camera)
      return [(this.spot.x * 0.5 + 0.5) * innerWidth + other.aside, (0.5 - this.spot.y * 0.5) * innerHeight - other.lift]
    }
    const hits = (): Shown[] => {
      const [x, y] = on(one)
      return this.shown.filter((other) => {
        if (other === one) return false
        const [a, b] = on(other)
        return Math.abs(a - x) < (one.wide + other.wide) / 2 + 3 && Math.abs(b - y) < (one.high + other.high) * 0.55
      })
    }
    const up = one.high * 0.75
    one.aside = 0
    one.lift = up
    const side = on(one)[1] - one.high < HEADER ? -1 : 1
    for (const [across, higher] of [[0, 0], [-0.4, 0], [0.4, 0], [0, 1.15], [-0.4, 1.15], [0.4, 1.15], [0, 2.3]] as const) {
      one.aside = across * one.wide
      one.lift = side > 0 ? up + higher * one.high : -(up + one.high * 1.6 + higher * one.high)
      if (hits().length === 0) return true
    }
    one.aside = 0
    one.lift = side > 0 ? up : -(up + one.high * 1.6)
    const over = hits()
    if (over.some((other) => other.gold !== one.gold ? !one.gold && other.force > 9 : other.force >= one.force)) return one.gold
    this.shown = this.shown.filter((other) => !over.includes(other) || other.gold)
    return true
  }

  draw(): void {
    const now = shared.uTime.value
    this.window.value.set(innerWidth, innerHeight)
    this.count = 0
    this.shown = this.shown.filter(({ until, struck }) => until > now && struck <= now + 1)
    this.shown.sort((a, b) => a.force - b.force)
    for (const one of this.shown) {
      const size = one.gold ? 0 : sizeOf(one.force)
      const age = now - one.struck
      const fade = Math.min(1, (one.until - now) / 0.25)
      const blow = still || one.gold ? 0 : Math.exp(-age * 18) * Math.cos(age * 24)
      const high = one.high * 1.35 * (1 + blow * (0.25 + size * 0.18))
      const rise = still ? 0 : one.gold ? (now - one.since) * 16 : (1 - fade) * 10
      const { top, low } = one.gold ? GILT : STYLES[size]!
      const white = still || one.gold ? 0 : Math.max(0, 1 - age / 0.1)
      const glyphs = [...(one.gold ? [COIN] : []), ...[...one.text].map((glyph) => GLYPHS.indexOf(glyph))]
      const whole = glyphs.reduce((sum, glyph) => sum + this.advances[glyph]!, 0) * high
      for (const fill of [0, 1]) {
        let x = one.aside - whole / 2
        for (const glyph of glyphs) {
          const wide = this.advances[glyph]! * high
          if (this.count < 400) {
            const at = this.count++
            this.parts[0]!.setXYZW(at, one.x, one.y, one.z, high)
            this.parts[1]!.setXYZW(at, x + wide / 2, one.lift + rise, glyph, fill)
            this.parts[2]!.setXYZW(at, top[0] + white, top[1] + white, top[2] + white, fade)
            this.parts[3]!.setXYZW(at, low[0] + white, low[1] + white, low[2] + white, 0)
          }
          x += wide
        }
      }
    }
    this.mesh.geometry.instanceCount = this.count
    this.mesh.visible = this.count > 0
    if (this.count > 0) for (const part of this.parts) { part.clearUpdateRanges(); part.addUpdateRange(0, this.count * 4); part.needsUpdate = true }
  }
}
