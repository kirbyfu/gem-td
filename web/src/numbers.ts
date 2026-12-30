// The damage of critical hits, as numbers over the gem that dealt it. Digits come from one small picture drawn at the
// start and are copies of one quad, so that a number costs neither layout nor memory. Gold uses them too (coins.ts).
import * as THREE from 'three/webgpu'
import { cameraProjectionMatrix, cameraViewMatrix, cos, mix, positionGeometry, sin, texture, uv, varying, vec2, vec3, vec4, select } from 'three/tsl'
import { Batch, copy } from './batch'
import { TILT } from './board'
import { STILL } from './marks'
import { clock } from './materials'

/** How big a critical hit is, from its force. */
export const Size = { Small: 0, Middle: 1, Huge: 2 } as const
export const sizeOf = (force: number): number => (force >= 0.55 ? Size.Huge : force >= 0.2 ? Size.Middle : Size.Small)

const linear = (hex: string, power = 1): THREE.Color => new THREE.Color(hex).multiplyScalar(power)
/** By size: seconds it lasts, how far beyond its size it jumps in, its slant, and its colour at the top and the bottom. */
const STYLES = [
  { life: 0.62, punch: 0.55, tilt: 0, top: linear('#ffffff', 0.95), bottom: linear('#ffdf9e', 0.95) },
  { life: 0.95, punch: 0.6, tilt: 0.03, top: linear('#fff2b0', 1.15), bottom: linear('#ff9d1c', 1.15) },
  { life: 1.35, punch: 0.6, tilt: 0.06, top: linear('#fff3a8', 1.6), bottom: linear('#ff4a12', 1.6) },
] as const
/** The last blow is hotter than any other. */
const KILL_TOP = linear('#fffbe6', 1.3)
/** Height of a digit in tiles, for the smallest and what the greatest adds. */
const [HEIGHT, MORE] = [0.54, 0.46]

const MOST = 9
/** When everything is huge nothing is: only so many at once, and others are shown as the size below. */
const MOST_HUGE = 2
/** Small ones leave room for those that matter. */
const MOST_SMALL = 4
/** Critical hits of one gem within so many seconds count together, for no longer than `RUN`. */
const [MERGE, RUN] = [0.5, 1.6]

/** Tiles between a gem and its number. */
const GAP = 0.08
/** Where a number may stand: how far aside in its own widths, so that it still begins over its gem, and how many tiles further away. */
const SPOTS = [[0, 0], [-0.3, 0], [0.3, 0], [0, 0.55], [-0.3, 0.55], [0.3, 0.55], [0, 1.1]] as const

const GLYPHS = '0123456789.kM!+'
const [POINT, THOUSAND, MILLION, BANG] = [10, 11, 12, 13]
export const PLUS = 14
/** After the glyphs: the jagged star behind the greatest, and a coin. */
const STAR = GLYPHS.length
export const COIN = STAR + 1
const CELLS = COIN + 1
const [CELL_WIDE, CELL_HIGH] = [160, 192]
const FONT = 138

interface Sheet { map: THREE.Texture; advances: number[]; high: number }
let drawn: Sheet | undefined
/** The picture, and what each glyph is wide in heights of a digit, which is `high` pixels. */
export const sheet = (): Sheet => (drawn ??= atlas())

/** Fill in the red channel, fill and outline in the green. */
function atlas(): Sheet {
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = [CELLS * CELL_WIDE, CELL_HIGH]
  const pen = canvas.getContext('2d')!
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.globalCompositeOperation = 'lighter'
  pen.font = `900 ${FONT}px "Arial Black", "Archivo Black", Inter, ui-sans-serif, system-ui, sans-serif`
  pen.textAlign = 'center'
  pen.lineJoin = 'round'
  const high = pen.measureText('0').actualBoundingBoxAscent
  const advances = [...GLYPHS].map((glyph) => pen.measureText(glyph).width)
  const base = (CELL_HIGH + high) / 2
  ;[...GLYPHS].forEach((glyph, i) => {
    pen.setTransform(1, 0, -0.14, 1, (i + 0.5) * CELL_WIDE + 0.14 * (CELL_HIGH / 2), 0)
    pen.fillStyle = '#ff0000'
    pen.fillText(glyph, 0, base)
    pen.fillStyle = pen.strokeStyle = '#00ff00'
    pen.fillText(glyph, 0, base)
    pen.lineWidth = 26
    pen.strokeText(glyph, 0, base)
  })
  pen.setTransform(1, 0, 0, 1, (STAR + 0.5) * CELL_WIDE, CELL_HIGH / 2)
  pen.fillStyle = '#ffff00'
  pen.beginPath()
  const points = 26
  for (let i = 0; i < points; i++) {
    const angle = (i / points) * Math.PI * 2
    const far = i % 2 ? 0.44 : [1, 0.72, 0.86][(i / 2) % 3]!
    pen.lineTo(Math.cos(angle) * far * (CELL_WIDE / 2 - 4), Math.sin(angle) * far * (CELL_HIGH / 2 - 4))
  }
  pen.fill()
  pen.setTransform(1, 0, 0, 1, (COIN + 0.5) * CELL_WIDE, CELL_HIGH / 2)
  const disc = (color: string, radius: number): void => {
    pen.fillStyle = color
    pen.beginPath()
    pen.arc(0, 0, radius, 0, Math.PI * 2)
    pen.fill()
  }
  disc('#00ff00', high * 0.45 + 13)
  disc('#ff0000', high * 0.45)
  // A groove inside its edge.
  pen.globalCompositeOperation = 'source-over'
  pen.strokeStyle = '#38ff00'
  pen.lineWidth = high * 0.07
  pen.beginPath()
  pen.arc(0, 0, high * 0.29, 0, Math.PI * 2)
  pen.stroke()
  advances[COIN] = high * 1.04
  const map = new THREE.CanvasTexture(canvas)
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.anisotropy = 4
  return { map, advances: Array.from(advances, (wide = 0) => (wide - 4) / high), high }
}

/** Copy: place, size; its middle beside that of the number in sizes, height above the place on the screen, glyph, 1 for the fill; colour at the top, opacity; at the bottom, slant. */
export function numberMaterial(map: THREE.Texture, high: number): THREE.Material {
  const [a, b, c, d] = copy
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false })
  const seen = cameraViewMatrix.mul(vec4(a.xyz, 1)).xyz
  const at = positionGeometry.xy.mul(vec2(CELL_WIDE / high, CELL_HIGH / high)).add(vec2(b.x, 0)).mul(a.w)
  const [x, y] = [cos(d.w), sin(d.w)]
  const turned = vec2(at.x.mul(x).sub(at.y.mul(y)), at.x.mul(y).add(at.y.mul(x)))
  material.vertexNode = cameraProjectionMatrix.mul(vec4(seen.add(vec3(turned.x, turned.y.add(b.y), 0)), 1))
  const ink = texture(map, varying(vec2(uv().x.add(b.z).div(CELLS), uv().y)))
  // The digits reach over the middle third of their picture.
  material.colorNode = mix(varying(d.rgb), varying(c.rgb), varying(uv().y).sub(0.3).mul(2.5).clamp(0, 1))
  material.opacityNode = select(varying(b.w).greaterThan(0.5), ink.r, ink.g).mul(varying(c.a))
  return material
}

class Shown {
  /** The anchor of the gem or slate that dealt it. */
  gem = 0
  x = 0; z = 0
  /** How far that reaches up on the screen from there. */
  crown = 0
  /** Where its middle is on the screen beside and above its place, in tiles. */
  aside = 0
  lift = 0
  /** 1 over the gem; -1 under it, where the header leaves no room above. */
  side = 1
  value = 0
  force = 0
  kill = false
  since = 0
  /** When it last grew. */
  struck = -100
  until = -100
  readonly tint = new THREE.Color()
  readonly glyphs = new Uint8Array(8)
  length = 0
  /** In heights of a digit. */
  wide = 0
}

export class Numbers {
  readonly mesh: THREE.Mesh
  on = true
  /** Tiles that a digit shrinks or grows with, as the view is zoomed: set by the view. */
  scale = 1
  /** How long each lasts, as a share of the usual: less at high speed, when the next is not far. */
  pace = 1
  private readonly batch: Batch
  private readonly shown = Array.from({ length: MOST }, () => new Shown())
  private readonly advances: number[]
  private readonly top = new THREE.Color()
  private readonly bottom = new THREE.Color()

  private readonly camera: THREE.PerspectiveCamera
  private readonly header: number

  /** `header` is how many pixels at the top of the picture are taken. */
  constructor(camera: THREE.PerspectiveCamera, header: number) {
    this.camera = camera
    this.header = header
    const { map, advances, high } = sheet()
    this.advances = advances
    this.batch = new Batch(new THREE.PlaneGeometry(1, 1), numberMaterial(map, high), MOST * 18)
    this.mesh = this.batch.mesh
    this.mesh.renderOrder = 14
  }

  // For the scripts that check it.
  readonly clock = clock
  readonly sizeOf = sizeOf

  clear(): void { for (const one of this.shown) one.until = -100 }
  /** How many are to be seen, for checks. */
  get count(): number { return this.shown.reduce((sum, one) => sum + Number(one.until > clock.value), 0) }

  /** A gem that is somewhere else now takes its number along. */
  follow(from: number, to: number, x: number, z: number): void {
    for (const one of this.shown) if (one.gem === from) [one.gem, one.x, one.z] = [to, x, z]
  }

  /** Shows `value` over a gem that reaches up by `crown`, or adds it to what the same gem has just dealt. */
  add(gem: number, x: number, z: number, crown: number, value: number, force: number, kill: boolean, tint: THREE.Color): void {
    if (!this.on) return
    const now = clock.value
    let huge = 0
    for (const other of this.shown) if (other.gem !== gem && other.until > now + 0.15 && sizeOf(other.force) === Size.Huge) huge++
    const most = huge < MOST_HUGE ? 1 : 0.45
    let one = this.shown.find((other) => other.gem === gem && other.until > now && now - other.struck < MERGE && now - other.since < RUN)
    if (one) {
      one.value += value
      one.force = Math.min(most, Math.max(one.force, force) + 0.04)
      one.kill ||= kill
    } else {
      force = Math.min(most, force)
      // Never two over one gem: the old one makes way.
      one = this.shown.find((other) => other.gem === gem && other.until > now) ?? this.room(force, now)
      if (!one) return
      one.gem = gem
      one.value = value
      one.force = force
      one.kill = kill
      one.since = now
    }
    one.x = x; one.z = z; one.crown = crown
    one.tint.copy(tint)
    this.write(one)
    if (!this.place(one, now)) {
      one.until = -100
      return
    }
    one.struck = now
    one.until = now + (STYLES[sizeOf(one.force)]!.life + (one.kill ? 0.2 : 0)) * this.pace
  }

  /** A place in the list: a free one, or that of the weakest if this is stronger. */
  private room(force: number, now: number): Shown | undefined {
    let small = 0
    let best: Shown | undefined
    for (const one of this.shown) {
      const live = one.until > now
      if (live && sizeOf(one.force) === Size.Small) small++
      if (!best || (best.until > now && (!live || one.force < best.force))) best = one
    }
    if (sizeOf(force) === Size.Small && small >= MOST_SMALL) return undefined
    return best!.until > now && best!.force >= force ? undefined : best
  }

  private high(one: Shown): number { return (HEIGHT + MORE * one.force) * this.scale }

  /** Whether a number this high fits between the top of its gem and the header. */
  private fits(one: Shown, high: number): boolean {
    const e = this.camera.matrixWorldInverse.elements
    const up = e[1]! * one.x + e[9]! * one.z + e[13]!
    const away = -(e[2]! * one.x + e[10]! * one.z + e[14]!)
    const top = (1 - (2 * this.header) / innerHeight) * away * Math.tan((this.camera.fov * Math.PI) / 360)
    return up + one.crown + GAP + high <= top
  }

  /** Finds a free spot over the gem. False if there is none and this one isn't worth another's. */
  private place(one: Shown, now: number): boolean {
    const high = this.high(one)
    one.side = this.fits(one, high) ? 1 : -1
    // Under it the plate comes first.
    const base = (one.side > 0 ? one.crown : 0.5) + GAP + high * 0.5
    const wide = one.wide * high
    for (const [side, further] of SPOTS) {
      one.aside = side * wide
      one.lift = one.side * (base + further)
      if (!this.shown.some((other) => this.covers(one, other, now))) return true
    }
    one.aside = 0
    one.lift = one.side * base
    if (this.shown.some((other) => other.force >= one.force && this.covers(one, other, now))) return false
    // The greater drives out what it covers.
    for (const other of this.shown) if (other.force < one.force && this.covers(one, other, now)) other.until = Math.min(other.until, now + 0.08)
    return true
  }

  private covers(one: Shown, other: Shown, now: number): boolean {
    if (other === one || other.until <= now + 0.1) return false
    const [high, others] = [this.high(one), this.high(other)]
    const across = Math.abs(one.x + one.aside - other.x - other.aside)
    const up = Math.abs(one.lift - other.lift - (one.z - other.z) * Math.sin(TILT))
    return across < (one.wide * high + other.wide * others) * 0.5 && up < (high + others) * 0.55
  }

  /** Its glyphs: 940, 6120, 12.4k, 310k, 1.2M, with a mark if it is huge. */
  private write(one: Shown): void {
    let n = Math.max(1, Math.round(one.value))
    let unit = -1
    let tenth = -1
    if (n >= 10000) {
      const by = n >= 999500 ? 1e6 : 1e3
      unit = by === 1e6 ? MILLION : THOUSAND
      const tenths = Math.round(n / by * 10)
      n = tenths < 1000 ? Math.floor(tenths / 10) : Math.round(tenths / 10)
      if (tenths < 1000) tenth = tenths % 10
    }
    let digits = 1
    for (let rest = n; rest >= 10; rest = Math.floor(rest / 10)) digits++
    one.length = 0
    for (let i = digits - 1; i >= 0; i--) one.glyphs[one.length++] = Math.floor(n / 10 ** i) % 10
    if (tenth > 0) {
      one.glyphs[one.length++] = POINT
      one.glyphs[one.length++] = tenth
    }
    if (unit >= 0) one.glyphs[one.length++] = unit
    if (sizeOf(one.force) === Size.Huge && one.length < 8) one.glyphs[one.length++] = BANG
    one.wide = 0
    for (let i = 0; i < one.length; i++) one.wide += this.advances[one.glyphs[i]!]!
  }

  draw(): void {
    const now = clock.value
    this.batch.begin()
    // The greatest last, over the others.
    for (let size = 0; size <= Size.Huge; size++) for (const one of this.shown) if (one.until > now && sizeOf(one.force) === size) this.put(one, size, now)
    this.batch.end()
  }

  private put(one: Shown, size: number, now: number): void {
    const { life, punch, tilt, top, bottom } = STYLES[size]!
    const age = now - one.struck
    const left = one.until - now
    // It hangs, then goes up as it fades.
    const going = Math.max(0, 1 - left / (life * this.pace * 0.36))
    const alpha = 1 - going * going
    const blow = STILL ? 0 : Math.exp(-age * 20) * Math.cos(age * 26)
    const high = this.high(one) * (1 + punch * blow)
    const slant = STILL ? 0 : tilt + tilt * blow
    // It jumps away from the gem, its lower corner too, so as not to cover it.
    const lift = one.lift + one.side * (STILL ? 0 : (high - this.high(one)) / 2 + slant * one.wide * high * 0.4 + 0.06 * (1 - Math.exp(-age * 9)) + going * going * 0.35)
    // White at the blow.
    const white = STILL ? 0 : Math.max(0, 1 - age / 0.09)
    this.top.copy(one.kill ? KILL_TOP : top)
    this.bottom.copy(bottom)
    if (white > 0) {
      this.top.lerp(KILL_TOP, white)
      this.bottom.lerp(KILL_TOP, white)
    }
    const { batch } = this
    const t = one.tint
    const x = one.x + one.aside
    if (size === Size.Huge && !STILL) {
      const share = Math.min(1, age / 0.34)
      const flare = (1 - share) * (1 - share) * 0.7
      if (flare > 0) batch.put(x, 0, one.z, high * (1.15 + share * 0.7), 0, lift, STAR, 1, t.r * 1.5 + 0.25, t.g * 1.5 + 0.25, t.b * 1.5 + 0.25, flare, t.r, t.g, t.b, 0.3 - share * 0.3)
    }
    // All outlines first, or each would cover the digit before it.
    for (let fill = 0; fill < 2; fill++) {
      let along = -one.wide / 2
      for (let i = 0; i < one.length; i++) {
        const glyph = one.glyphs[i]!
        const wide = this.advances[glyph]!
        if (fill) batch.put(x, 0, one.z, high, along + wide / 2, lift, glyph, 1, this.top.r, this.top.g, this.top.b, alpha, this.bottom.r, this.bottom.g, this.bottom.b, slant)
        else batch.put(x, 0, one.z, high, along + wide / 2, lift, glyph, 0, 0.02, 0.008, 0.012, alpha * 0.94, 0.02, 0.008, 0.012, slant)
        along += wide
      }
    }
  }
}
