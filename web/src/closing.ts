// The circles that close in on the new gems, again and again until one is kept. They lie on the ground, over floor and
// rocks, and gems are drawn after them: so they never hide one.
import * as THREE from 'three/webgpu'
import { cameraProjectionMatrix, cameraViewMatrix, Fn, fwidth, max, mix, positionGeometry, smoothstep, varying, vec3, vec4 } from 'three/tsl'
import { Batch, copy } from './batch'
import { STILL } from './marks'
import { clock } from './materials'

/** Seconds that a circle takes to close in, and how many are on their way to a gem at a time. */
const CLOSING = 0.42
const AT_ONCE = 1
/** Where one starts and ends, in tiles from the middle of the gem: a poor gem is smaller than a perfect one. */
const START = 1.4
const END = [0.44, 0.48, 0.52, 0.57, 0.62, 0.68]
/** Half the width of the line, and of the dark edge at both sides of it. */
const HALF = 0.03
const EDGE = 0.014
/** For the gem that is pointed out, and for the others meanwhile. */
const PICKED = { start: 1.6, half: 0.035, power: 0.75 }
/** How much of a circle is seen: a hint, not a sign that hides the maze. */
const POWER = 0.55
const OTHERS = 0.18
/** Where circles end that would run through the rings of a selection or an action. */
const OUTSIDE = 1.1
/** Where the circle stands still for who asked for less motion: outside those of the selection and of what is ready. */
const RESTING = 0.92

const GOLDEN = 0.618
const GROUND = 0.03

export interface NewGem { x: number; z: number; step: number; color: THREE.Color }

/** Copy: x, z, radius, half the width; colour, opacity. */
function material(): THREE.Material {
  const [a, b] = copy
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false, side: THREE.DoubleSide })
  const reach = a.z.add(a.w).add(EDGE * 2)
  const at = positionGeometry.xy.mul(reach)
  material.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(a.x.add(at.x), GROUND, a.y.add(at.y), 1))
  const p = varying(at)
  const radius = varying(a.z)
  const half = varying(a.w)
  const own = varying(b)
  material.fragmentNode = Fn(() => {
    const away = p.length()
    const soft = max(fwidth(away), 0.001)
    const off = away.sub(radius).abs().toVar()
    const within = (wide: THREE.Node<'float'>): THREE.Node<'float'> => smoothstep(wide.add(soft.mul(0.6)), wide.sub(soft.mul(0.6)), off)
    const line = within(half)
    // Light in the middle and dark at the sides, so that it shows on the floor, on rocks and among bright gems.
    const core = smoothstep(half.mul(0.75), 0, off)
    const tone = mix(own.rgb, vec3(1), core.mul(0.3)).mul(0.95)
    const cover = max(line, within(half.add(EDGE)).mul(0.75))
    return vec4(mix(vec3(0.005, 0.006, 0.012), tone, line), cover.mul(own.a))
  })()
  return material
}

export class Closing {
  readonly mesh: THREE.Mesh
  private readonly batch = new Batch(new THREE.PlaneGeometry(2, 2), material(), 32)

  constructor() { this.mesh = this.batch.mesh }

  /** Draws the circles of the new gems. `picked` is the one that is pointed out, and `calm` whether something else counts now. */
  draw(gems: readonly NewGem[], picked: NewGem | undefined, calm: boolean): void {
    this.batch.begin()
    gems.forEach((gem, i) => {
      const chosen = gem === picked
      const power = chosen ? PICKED.power : calm || picked ? OTHERS : POWER
      const half = chosen ? PICKED.half : HALF
      if (STILL) return this.put(gem, RESTING, half, Math.min(1, power * 1.5))
      const start = chosen ? PICKED.start : START
      const end = chosen && calm ? OUTSIDE : END[gem.step]!
      for (let one = 0; one < AT_ONCE; one++) {
        // Not all in step, or the board would beat.
        const way = (clock.value / CLOSING + one / AT_ONCE + i * GOLDEN) % 1
        // Slowly at first, then faster and faster.
        const radius = start - (start - end) * way ** 1.8
        this.put(gem, radius, half, power * Math.min(1, way * 5))
      }
    })
    this.batch.end()
  }

  private put({ x, z, color }: NewGem, radius: number, half: number, opacity: number): void {
    this.batch.put(x, z, radius, half, color.r, color.g, color.b, opacity, 0, 0, 0, 0, 0, 0, 0, 0)
  }
}
