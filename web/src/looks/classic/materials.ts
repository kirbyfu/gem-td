// What things are made of. Gems, stone and metal, and creatures: one material each, drawn without the engine's lights.
import * as THREE from 'three/webgpu'
import {
  abs, attribute, cameraPosition, cos, cross, dot, Fn, float, floor, fract, max, min, mix, mod, normalGeometry, normalize, positionGeometry, reflect, refract, select, sin,
  smoothstep, uniform, uv, varying, vec2, vec3, vec4,
} from 'three/tsl'
import { copy } from './batch'
import { TYPES } from '../../content'
import { daylight, facetAt, skyAt, type Float, type Spill, type Vec3 } from './light'

/** Whether the viewer asked for less motion. */
export const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches

/** Seconds of play, which stand still while the picture does. */
export const clock = uniform(0)

/** How far everything steps back behind the new gems, 0 to 1. Copies say by themselves whether they take part. */
export const aside = uniform(0)

/** A colour that is darker and duller, but still the same. */
export const steppedBack = (seen: Vec3, share: Float): Vec3 => {
  const dull = dot(seen, vec3(0.3, 0.59, 0.11))
  return seen.add(mix(vec3(dull), seen, 0.6).mul(0.56).sub(seen).mul(share)) as unknown as Vec3
}

const paint = attribute<'vec4'>('color', 'vec4')
const [place, form, tint, extra] = copy

/** Turns a vector round the vertical axis. */
const yawed = (v: Vec3, angle: Float): Vec3 => {
  const [s, c] = [sin(angle), cos(angle)]
  return vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s))) as unknown as Vec3
}

/** Where a vertex of a copy is: scaled, turned, leant, and put in its place. */
const placed = (local: Vec3): Vec3 => {
  const p = yawed(local.mul(vec3(form.x, form.y, form.x)) as unknown as Vec3, place.w as unknown as Float)
  return vec3(p.x.add(form.z.mul(p.y)), p.y, p.z.add(form.w.mul(p.y))).add(place.xyz) as unknown as Vec3
}

/** What a halo in a special faces: the camera, as the outlines of the gems do (`FACING` in tools/art/gems.py). */
const AHEAD = new THREE.Vector3(0, 1, 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(27))
/** Turns a vector round that. */
const circling = (v: Vec3, angle: Float): Vec3 => {
  const ahead = vec3(AHEAD.x, AHEAD.y, AHEAD.z)
  const [s, c] = [sin(angle), cos(angle)]
  return v.mul(c).add(cross(ahead, v).mul(s)).add(ahead.mul(dot(ahead, v)).mul(c.oneMinus())) as unknown as Vec3
}
/** The colour of a gem type by its number. */
const typeColor = (type: Float): Vec3 => TYPES.reduce((other, { color }, i) => {
  const { r, g, b } = new THREE.Color(color)
  return select(type.greaterThan(i - 0.5), vec3(r, g, b), other) as unknown as Vec3
}, vec3(1) as unknown as Vec3)

const METALS = { silver: vec3(0.72, 0.8, 0.92), gold: vec3(1.0, 0.63, 0.2) }

/** Silver or gold, by what the vertices say, reflecting the sky and the light around. */
const metal = (normal: Vec3, view: Vec3, which: Float, shade: Float, light: Vec3): Vec3 => {
  const own = mix(METALS.silver, METALS.gold, smoothstep(0.6, 0.9, which))
  const shine = skyAt(reflect(view.negate(), normal) as unknown as Vec3)
  return own.mul(shine.mul(0.42).add(daylight(normal).mul(0.3)).add(light.mul(0.35))).mul(shade.mul(shade)) as unknown as Vec3
}

/**
 * Gems. A real stone shows its back facets through its front ones. Here the ray that enters is taken to the far side of
 * a ball, a map says which way the facet there lies, and the ray leaves from it into the sky, for red, green and blue
 * apart. That costs six reads of small textures instead of another pass over the scene.
 *
 * Only specials have metal parts. Without `metals` it is cheaper, as below.
 * Copy: place and yaw; width, height and lean; colour and light from within; flash, charge, steps back, seed.
 */
export function gemMaterial(spill: Spill, metals: boolean): THREE.Material {
  // Solid, but drawn among what is transparent, after the circles that close in on new gems (closing.ts).
  const material = new THREE.MeshBasicNodeMaterial({ fog: false, transparent: true, blending: THREE.NoBlending })
  // Loose shards bob by themselves. They have a clarity above 1.
  const loose = uv().x.greaterThan(1.5).and(uv().x.lessThan(2.5))
  const bob = select(loose, sin(clock.mul(2.2).add(positionGeometry.x.mul(7)).add(extra.w)).mul(0.045), 0)
  // The jewels of the Stone of God (stone_of_god in specials.py) have one above 2. They travel round the halo, which costs
  // nothing for a pixel.
  const jewel = uv().x.greaterThan(2.5)
  const travelled = (v: Vec3): Vec3 => (metals && !STILL ? select(jewel, circling(v, clock.mul(0.3) as unknown as Float), v) as unknown as Vec3 : v)
  const local = travelled(positionGeometry as unknown as Vec3)
  const at = placed(local.add(vec3(0, bob, 0)) as unknown as Vec3)
  const world = varying(at)
  material.positionNode = at
  const facing = varying(yawed(travelled(normalGeometry as unknown as Vec3), place.w as unknown as Float))
  // From the middle of the stone, in its own size.
  const inside = varying(yawed(local, place.w as unknown as Float))
  const own = varying(metals ? select(jewel, vec4(typeColor(uv().y.mul(8) as unknown as Float), tint.w), tint) : tint)
  const more = varying(extra)
  const about = varying(paint)
  const stone = varying(metals ? vec2(uv().x, select(jewel, 0, uv().y)) : uv())
  const yaw = varying(place.w)

  material.colorNode = Fn(() => {
    const normal = normalize(facing).toVar()
    const view = normalize(cameraPosition.sub(world)).toVar()
    const front = max(dot(normal, view), 0.03).toVar()
    const color = own.rgb
    const clear = stone.x.min(1)
    const light = spill.at(world as unknown as Vec3).rgb

    const into = refract(view.negate(), normal, float(0.62)).toVar()
    const back = facetAt(yawed(normalize(inside.mul(1.7).add(into.mul(0.85))) as unknown as Vec3, yaw.negate() as unknown as Float)).toVar()
    const wall = yawed(back.rgb.mul(2).sub(1) as unknown as Vec3, yaw as unknown as Float)
    const out = reflect(into, normalize(wall).negate()).toVar()
    const spreadOut = vec3(0.055, 0.02, -0.05).mul(clear)
    const fire = vec3(
      skyAt(normalize(out.add(spreadOut)) as unknown as Vec3).r,
      skyAt(out as unknown as Vec3).g,
      skyAt(normalize(out.sub(spreadOut)) as unknown as Vec3).b,
    )
    // The longer the way through the stone, the deeper its colour.
    const deep = color.mul(color).mul(0.6).add(color.mul(0.4))
    const body = mix(deep, color, back.a)
    // A clear stone shows its far side; a poor one is milky.
    const seen = body.mul(fire.mul(0.62).add(back.a.mul(0.5)).add(0.12)).mul(about.a.mul(0.5).add(0.5))
    const milky = color.mul(daylight(normal as unknown as Vec3)).mul(about.a).mul(0.85)
    const heart = color.mul(color.mul(0.5).add(0.5)).mul(front.pow(1.6)).mul(own.a).mul(back.a.mul(0.7).add(0.5))
    const mixed = mix(milky, seen, clear.mul(0.75).add(0.25)).add(heart).toVar()

    // Opals: patches of colour that change with the angle.
    const patch = back.a.mul(2.1).add(front.mul(1.3)).add(yaw.mul(0.4)).add(more.w)
    const rainbow = cos(vec3(0, 2.09, 4.19).add(patch.mul(6.28))).mul(0.5).add(0.5)
    const flecks = smoothstep(0.25, 0.75, fract(back.a.mul(5.3).add(front.mul(0.8))))
    mixed.assign(mix(mixed, mixed.mul(0.45).add(rainbow.mul(rainbow).mul(flecks).mul(clear.mul(0.9).add(0.35))).add(color.mul(0.12)), smoothstep(0.5, 0.9, stone.y)))

    const mirror = skyAt(reflect(view.negate(), normal) as unknown as Vec3)
    const fresnel = float(1).sub(front).pow(5).mul(0.9).add(0.07)
    const crystal = mixed.add(mirror.mul(fresnel).mul(clear.mul(0.7).add(0.45))).add(color.mul(about.b).mul(own.a.mul(1.6).add(0.55))).add(light.mul(color).mul(0.25))
    const all = metals ? select(about.g.greaterThan(0.25), metal(normal as unknown as Vec3, view as unknown as Vec3, about.g as unknown as Float, about.a as unknown as Float, light as unknown as Vec3), crystal) : crystal
    const bright = all.add(mix(color, vec3(1), 0.55).mul(more.x)).add(color.mul(more.y).mul(front)).toVar()
    return vec4(steppedBack(bright as unknown as Vec3, more.z.mul(aside) as unknown as Float), 1)
  })()
  return material
}

/**
 * Stone and metal that stand on the board.
 * Without `metals` it is cheaper, since both sides of a `select` are always worked out.
 * Copy: place and yaw; width, height and lean; colour of the parts that glow, and how much; colour of the stone, steps back.
 */
export function stoneMaterial(spill: Spill, metals = true): THREE.Material {
  const material = new THREE.MeshBasicNodeMaterial()
  const world = varying(placed(positionGeometry as unknown as Vec3))
  material.positionNode = placed(positionGeometry as unknown as Vec3)
  const facing = varying(yawed(normalGeometry as unknown as Vec3, place.w as unknown as Float))
  const own = varying(tint)
  const stone = varying(extra)
  const about = varying(paint)
  material.colorNode = Fn(() => {
    const normal = normalize(facing).toVar()
    const view = normalize(cameraPosition.sub(world))
    const under = spill.at(world as unknown as Vec3)
    const light = under.rgb.mul(normal.y.mul(0.35).add(0.75))
    const base = mix(stone.rgb, own.rgb, about.r)
    const rough = base.mul(daylight(normal as unknown as Vec3).add(light)).mul(about.a.mul(about.a))
    const solid = metals ? select(about.g.greaterThan(0.25), metal(normal as unknown as Vec3, view as unknown as Vec3, about.g as unknown as Float, about.a as unknown as Float, light as unknown as Vec3), rough) : rough
    const bright = solid.add(own.rgb.mul(about.b).mul(own.a)).toVar()
    return vec4(steppedBack(bright as unknown as Vec3, stone.w.mul(aside) as unknown as Float), 1)
  })()
  return material
}

/** Beats a second of what is about to explode. */
export const beat = 2.1

/** Turns in a stride of a leg, or beats of a wing. */
const TURN = Math.PI * 2

/**
 * Creatures. Legs and wings move by what the texture coordinates say (docs/ASSETS.md).
 * Copy: place and yaw; width, height and lean; colour of its plates and flash (above 1 it falls to dust); stride, tip over,
 * effects as bits, seed.
 */
export function creatureMaterial(spill: Spill): THREE.Material {
  const material = new THREE.MeshBasicNodeMaterial()
  const motion = uv()
  const swing = motion.y
  const angle = extra.x.add(motion.x).mul(TURN)
  const isRing = swing.greaterThan(1.5)
  const leg = select(isRing, float(0), max(swing, 0))
  const wing = max(swing.negate(), 0)
  const spun = select(isRing, clock.mul(0.9).mul(select(motion.x.greaterThan(0.25), -1.4, 1)), float(0))

  const moved = (point: Vec3): Vec3 => {
    const p = vec3(point.x, point.y.add(max(cos(angle), 0).mul(leg).mul(0.7)).add(sin(angle).mul(wing)), point.z.sub(sin(angle).mul(leg)))
    return tipped(yawed(p as unknown as Vec3, spun as unknown as Float))
  }
  /** Over on its side, for the dead. */
  const tipped = (p: Vec3): Vec3 => {
    const [s, c] = [sin(extra.y), cos(extra.y)]
    return vec3(p.x.mul(c).sub(p.y.mul(s)), p.y.mul(c).add(abs(p.x.mul(s))), p.z) as unknown as Vec3
  }
  const at = placed(moved(positionGeometry as unknown as Vec3))
  const world = varying(at)
  material.positionNode = at
  const beat = normalize(vec3(normalGeometry.x.sub(cos(angle).mul(0).add(sin(angle).mul(wing).mul(1.2)).mul(select(positionGeometry.x.lessThan(0), -1, 1))), normalGeometry.y, normalGeometry.z))
  const facing = varying(yawed(yawed(beat as unknown as Vec3, spun as unknown as Float), place.w as unknown as Float))
  const own = varying(tint)
  const about = varying(paint)
  const local = varying(positionGeometry)
  const bit = (n: number): Float => floor(mod(extra.z.div(n), 2)) as unknown as Float
  const slow = varying(bit(1))
  const burn = varying(bit(4))
  const stun = varying(bit(8))
  const torn = varying(bit(16))
  const marked = varying(bit(32))
  const seed = varying(extra.w)

  material.colorNode = Fn(() => {
    // Dust: a dead creature goes in flecks.
    const grain = fract(sin(dot(floor(local.mul(13)), vec3(12.9, 78.2, 37.7))).mul(43758.5))
    grain.lessThan(own.a.sub(1)).discard()

    const normal = normalize(facing).toVar()
    const view = normalize(cameraPosition.sub(world))
    const front = max(dot(normal, view), 0)
    const under = min(spill.at(world as unknown as Vec3).rgb.mul(0.4), 0.45)
    const flesh = vec3(0.07, 0.065, 0.085)
    // Violet light comes through the cracks of armour that has burst.
    const crack = torn.mul(smoothstep(0.09, 0.03, abs(fract(local.z.mul(2.6).add(local.x.mul(1.4)).add(sin(local.x.mul(11).add(local.y.mul(7))).mul(0.12))).sub(0.5))))
    const base = mix(flesh, own.rgb.mul(crack.mul(-0.9).add(1)), about.r).toVar()
    // Frost takes the parts that aren't plates, whose colour has to stay readable, and lies on those in patches.
    const rime = smoothstep(0.1, 0.5, sin(local.x.mul(9).add(seed)).mul(sin(local.z.mul(8).sub(seed))).add(normal.y.mul(0.35)))
    base.assign(mix(base, mix(vec3(0.16, 0.42, 0.85), vec3(0.5, 0.78, 1.0), rime), slow.mul(mix(float(0.85), rime.mul(0.2), about.r))))
    // Fire lights it from below.
    const lick = burn.mul(normal.y.mul(-0.6).add(0.75)).mul(STILL ? 0.8 : sin(clock.mul(21).add(seed)).mul(0.2).add(0.8)).mul(mix(float(0.7), 0.04, about.r))
    // Kept below white, where all plates would look the same.
    const lit = base.mul(daylight(normal as unknown as Vec3).mul(0.68).add(under.mul(burn.mul(-0.85).add(1))).add(0.06)).mul(about.a.mul(0.75).add(0.25))
    const inner = own.rgb.mul(about.r).mul(0.1)
    const edge = float(1).sub(front).pow(3)
    const rim = mix(mix(own.rgb, vec3(0.8, 0.9, 1.0), 0.35).mul(0.5), vec3(0.45, 0.8, 1.2), slow).mul(edge)
    // What will explode glows from inside, in beats.
    const pulse = marked.mul(STILL ? float(0.5) : fract(clock.mul(beat)).mul(-4).exp().mul(0.85).add(0.15))
    const ache = vec3(1.0, 0.16, 0.03).mul(lick).add(vec3(0.62, 0.16, 1.3).mul(crack)).add(vec3(1.5, 0.05, 0.08).mul(pulse).mul(mix(float(0.9), 0.4, about.r)))
    const solid = select(about.g.greaterThan(0.25), metal(normal as unknown as Vec3, view as unknown as Vec3, about.g as unknown as Float, about.a as unknown as Float, under as unknown as Vec3), lit.add(inner))
    const eye = mix(vec3(1.0, 0.86, 0.6), own.rgb, 0.25).mul(about.b).mul(select(stun.greaterThan(0.5), 0.3, 2.6))
    const flash = smoothstep(0, 1, own.a.min(1))
    const ember = select(own.a.greaterThan(1), smoothstep(0.16, 0, grain.sub(own.a.sub(1))), 0)
    return vec4(mix(solid.add(rim).add(eye).add(ache), mix(own.rgb, vec3(1), 0.4).mul(1.35), flash.mul(0.8)).add(own.rgb.mul(ember).mul(3)), 1)
  })()
  return material
}
