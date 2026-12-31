// Light that has no lamps: a sky for reflections, and a map of the coloured light that gems, shots and bursts spill on
// the board. The map is a small picture of the board from above, drawn anew each frame. Ground, rocks and creatures
// all read it, so any number of lights costs the same. Its alpha is the shade under things.
import * as THREE from 'three/webgpu'
import { abs, float, positionGeometry, select, texture, uv, varying, vec2, vec3, vec4 } from 'three/tsl'
import type { Node } from 'three/webgpu'
import { Batch, copy } from './batch'
import { COLUMNS, ROWS } from '../../sim'

export type Vec3 = Node<'vec3'>
export type Float = Node<'float'>

// ---------- Sky ----------

/** Where the moon stands. The shadows come from it too. */
export const MOON = new THREE.Vector3(-14, 26, -10)

const SKY_SIZE = 256
const FACETS_SIZE = 256

/** A direction for a texel of an octahedral map, which holds all directions in a square. */
function direction(x: number, y: number, size: number, out: THREE.Vector3): THREE.Vector3 {
  const u = ((x + 0.5) / size) * 2 - 1
  const v = ((y + 0.5) / size) * 2 - 1
  const up = 1 - Math.abs(u) - Math.abs(v)
  if (up >= 0) out.set(u, up, v)
  else out.set((1 - Math.abs(v)) * (u < 0 ? -1 : 1), up, (1 - Math.abs(u)) * (v < 0 ? -1 : 1))
  return out.normalize()
}

/** Where a direction is in an octahedral map. */
export function octahedral(way: Vec3): Node<'vec2'> {
  const n = way.div(abs(way.x).add(abs(way.y)).add(abs(way.z)))
  const flat = vec2(n.x, n.z)
  const folded = vec2(float(1).sub(abs(n.z)).mul(select(n.x.lessThan(0), -1, 1)), float(1).sub(abs(n.x)).mul(select(n.z.lessThan(0), -1, 1)))
  return select(n.y.lessThan(0), folded, flat).mul(0.5).add(0.5) as Node<'vec2'>
}

function dataTexture(size: number, fill: (way: THREE.Vector3, out: number[]) => void, half: boolean): THREE.DataTexture {
  const data = half ? new Uint16Array(size * size * 4) : new Uint8Array(size * size * 4)
  const way = new THREE.Vector3()
  const out = [0, 0, 0, 1]
  for (let i = 0; i < size * size; i++) {
    fill(direction(i % size, Math.floor(i / size), size, way), out)
    for (let j = 0; j < 4; j++) data[i * 4 + j] = half ? THREE.DataUtils.toHalfFloat(out[j]!) : Math.round(out[j]! * 255)
  }
  const map = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, half ? THREE.HalfFloatType : THREE.UnsignedByteType)
  map.needsUpdate = true
  return map
}

/** Numbers that look random but are the same each time. */
function sequence(seed: number): () => number {
  let s = seed
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x297a2d39) | 0
    return ((s ^ (s >>> 13)) >>> 0) / 4294967296
  }
}

function spread(count: number, seed: number): THREE.Vector3[] {
  const random = sequence(seed)
  return Array.from({ length: count }, () => {
    const y = random() * 2 - 1
    const angle = random() * Math.PI * 2
    const out = Math.sqrt(1 - y * y)
    return new THREE.Vector3(Math.cos(angle) * out, y, Math.sin(angle) * out)
  })
}

/** A cave with a few large soft lights and many small ones: the small ones are what makes a stone sparkle. */
function makeSky(): THREE.DataTexture {
  const boxes = [
    { at: MOON.clone().normalize(), wide: 0.9, color: [5.5, 6.2, 7.6] },
    { at: new THREE.Vector3(0.75, 0.55, 0.5).normalize(), wide: 0.955, color: [5.2, 3.7, 2.2] },
    { at: new THREE.Vector3(-0.35, 0.35, 0.85).normalize(), wide: 0.965, color: [2.2, 3, 4.4] },
    { at: new THREE.Vector3(0.1, 0.95, 0.35).normalize(), wide: 0.97, color: [4.2, 4.4, 5] },
  ] as const
  const pins = spread(54, 11).map((at, i) => ({ at, wide: 0.985 + (i % 5) * 0.002, power: 2 + (i % 4) * 1.6 }))
  return dataTexture(SKY_SIZE, (way, out) => {
    const up = way.y
    const low = Math.max(0, -up)
    const high = Math.max(0, up)
    let [r, g, b] = [0.045 + high * 0.2 + low * 0.03, 0.06 + high * 0.27 + low * 0.03, 0.1 + high * 0.42 + low * 0.04]
    for (const { at, wide, color } of boxes) {
      const near = Math.min(1, Math.max(0, (way.dot(at) - wide) / (1 - wide) * 2.2))
      r += near * color[0]; g += near * color[1]; b += near * color[2]
    }
    for (const { at, wide, power } of pins) {
      const near = Math.max(0, (way.dot(at) - wide) / (1 - wide))
      r += near * power; g += near * power; b += near * power
    }
    out[0] = r; out[1] = g; out[2] = b
  }, true)
}

/** For each direction, which way the facet lies that is seen there on the far side of a stone; alpha is its number. */
function makeFacets(): THREE.DataTexture {
  const golden = Math.PI * (3 - Math.sqrt(5))
  const count = 30
  const facets = Array.from({ length: count }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / count
    const out = Math.sqrt(1 - y * y)
    return new THREE.Vector3(Math.cos(i * golden) * out, y, Math.sin(i * golden) * out)
  })
  const map = dataTexture(FACETS_SIZE, (way, out) => {
    let best = 0
    let near = -2
    facets.forEach((facet, i) => {
      const dot = way.dot(facet)
      if (dot > near) [best, near] = [i, dot]
    })
    const facet = facets[best]!
    out[0] = facet.x * 0.5 + 0.5
    out[1] = facet.y * 0.5 + 0.5
    out[2] = facet.z * 0.5 + 0.5
    out[3] = ((best * 7) % count) / count
  }, false)
  map.minFilter = map.magFilter = THREE.LinearFilter
  return map
}

const sky = makeSky()
sky.minFilter = sky.magFilter = THREE.LinearFilter
const facetMap = makeFacets()
export const skyAt = (way: Vec3): Vec3 => texture(sky, octahedral(way), 0).rgb as Vec3
export const facetAt = (way: Vec3): Node<'vec4'> => texture(facetMap, octahedral(way), 0) as unknown as Node<'vec4'>

// ---------- Spill ----------

/** The part of the world that the map covers, in tiles, with a border for lights at the edge. */
const WIDE = COLUMNS + 8
const DEEP = ROWS + 8
const PER_TILE = 8

export class Spill {
  private readonly target = new THREE.RenderTarget(WIDE * PER_TILE, DEEP * PER_TILE, { type: THREE.HalfFloatType, depthBuffer: false })
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.OrthographicCamera()
  private readonly lights: Batch
  /** Shade of what doesn't move. */
  readonly still: Batch

  constructor() {
    const material = new THREE.MeshBasicNodeMaterial({ depthTest: false, depthWrite: false, transparent: true, fog: false })
    material.blending = THREE.CustomBlending
    material.blendSrc = material.blendDst = material.blendSrcAlpha = material.blendDstAlpha = THREE.OneFactor
    const [place, , light] = copy
    const at = place.xy.add(positionGeometry.xy.mul(place.z))
    material.vertexNode = vec4(at.x.div(WIDE / 2), at.y.div(-DEEP / 2), 0, 1)
    const off = uv().sub(0.5).length().mul(2)
    const near = off.oneMinus().max(0)
    // A bright heart and a long tail for light, an even blot for shade.
    material.colorNode = varying(light.rgb).mul(near.mul(near).mul(0.55).add(near.pow(6).mul(0.9)))
    material.opacityNode = varying(light.a).mul(near.mul(1.9).min(1).pow(1.5))
    this.lights = new Batch(new THREE.PlaneGeometry(2, 2), material, 4096)
    this.still = new Batch(new THREE.PlaneGeometry(2, 2), material, COLUMNS * ROWS * 2)
    this.scene.add(this.still.mesh, this.lights.mesh)
  }

  begin(): void { this.lights.begin() }
  add(x: number, z: number, radius: number, r: number, g: number, b: number): void {
    this.lights.put(x, z, radius, 0, 0, 0, 0, 0, r, g, b, 0, 0, 0, 0, 0)
  }
  /** Darkens the ground under something. */
  shade(x: number, z: number, radius: number, amount: number, batch = this.lights): void {
    batch.put(x, z, radius, 0, 0, 0, 0, 0, 0, 0, 0, amount, 0, 0, 0, 0)
  }

  draw(renderer: THREE.WebGPURenderer): void {
    this.lights.end()
    renderer.setRenderTarget(this.target)
    renderer.setClearColor(0, 0)
    renderer.render(this.scene, this.camera)
    renderer.setRenderTarget(null)
  }

  /** Light in rgb and shade in alpha at a place in the world. */
  at(place: Vec3): Node<'vec4'> {
    return texture(this.target.texture, vec2(place.x.div(WIDE).add(0.5), place.z.div(DEEP).add(0.5)), 0) as unknown as Node<'vec4'>
  }
}

const moonWay = MOON.clone().normalize()
/** The moon and the sky on something rough. */
export const daylight = (normal: Vec3): Vec3 =>
  vec3(0.09, 0.11, 0.17).add(vec3(0.16, 0.21, 0.34).mul(normal.y.mul(0.5).add(0.5))).add(vec3(1.0, 1.08, 1.3).mul(normal.dot(vec3(moonWay)).max(0))) as Vec3
