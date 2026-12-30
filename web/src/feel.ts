// How events look: what flies, flashes and shakes for each. Sound is next to the calls, in events.ts.
import * as THREE from 'three/webgpu'
import { COMBINE_FLASH, SPECIAL_FLASH } from './audio'
import { worldX, worldZ } from './board'
import { Pay } from './coins'
import { ATTACKS, CREATURES, KIND_LOOKS } from './content'
import { plateColors } from './creatures'
import { $, retrigger } from './dom'
import { Band, Look } from './effects'
import { game, sim, view } from './game'
import { clock, STILL } from './materials'
import { CELLS, Event, EVENT, FIRST_SLATE, middle, QUALITIES, Shape } from './sim'
import { kindColors } from './towers'

const color = (hex: string): THREE.Color => new THREE.Color(hex)
const DUST = color('#6d7488')
const ROCK = color('#6a7183')
const HURT = color('#ff3a30')
const GOLD = color('#ffc84a')
const STUN = color('#ffe14d')
const CRIT = color('#fff3cf')
const EMBER = color('#ff7a26')
const SMOKE = color('#1b1a22')
const ICE = color('#bfe6ff')
const PORTAL = color('#a066ff')
const BOSS = 6

/** Fewer sparks when a lot happens. */
let thin = 1
/** Seconds that rocks wait with falling, when they are left over from a fusion. */
let wait = 0
/** Anchors of the gems that go into that fusion. */
let parts: number[] = []
/** The colour of the creatures on the board. */
let plate = 7
/** When a tower that hits all in range last showed it: some do four times a second. */
const pulsedAt = new Float32Array(CELLS).fill(-10)

export function begin(all: Float32Array, count: number, share: number): void {
  thin = share
  wait = 0
  parts = []
  for (let i = 0; i < count; i++) {
    const at = i * EVENT
    const made = all[at]
    if (made === Event.SlateMade) beginSlate(all, count, all[at + 1]!, all[at + 6]!)
    if (made !== Event.Combined && made !== Event.SpecialMade) continue
    const special = made === Event.SpecialMade
    wait = special || KIND_LOOKS[all[at + 1]!]!.grand ? SPECIAL_FLASH : COMBINE_FLASH
    const own = view.towers.kindAt(all[at + 7]!)
    const recipe = special ? sim.recipes[all[at + 6]!]! : undefined
    if (recipe?.types) {
      // Any gems of a quality. Those it takes turn to rock before the rest of the draft.
      for (let j = 0; j < count && parts.length < recipe.types - 1; j++) if (all[j * EVENT] === Event.Rocked && all[j * EVENT + 1]! % QUALITIES === recipe.quality) parts.push(all[j * EVENT + 7]!)
      continue
    }
    const kinds = special ? [...sim.recipes[all[at + 6]!]!.from] : Array<number>(all[at + 1]! - own > 1 ? 4 : 2).fill(own)
    // The gem that becomes the new one stays where it is.
    kinds.splice(Math.max(0, kinds.indexOf(own)), 1)
    // The others are among those that turned to rock.
    for (let j = 0; j < count; j++) {
      const which = all[j * EVENT] === Event.Rocked ? kinds.indexOf(all[j * EVENT + 1]!) : -1
      if (which < 0) continue
      kinds.splice(which, 1)
      parts.push(all[j * EVENT + 7]!)
    }
  }
}

/** The same for a slate, whose recipe leaves a choice. One made of slates that lie on the board has no gems to draw in. */
function beginSlate(all: Float32Array, count: number, kind: number, from: number): void {
  if (!view.towers.stands(from)) return
  const slotsOf = (slate: number): number[][] => {
    const { gem, beside, parts: two } = sim.slates[slate - FIRST_SLATE]!
    return two.length > 0 ? two.flatMap(slotsOf) : [[gem], beside]
  }
  const slots = slotsOf(kind)
  wait = KIND_LOOKS[kind]!.step === 1 ? SPECIAL_FLASH : COMBINE_FLASH
  const fill = (gem: number): boolean => {
    const slot = slots.findIndex((able) => able.includes(gem))
    if (slot >= 0) slots.splice(slot, 1)
    return slot >= 0
  }
  fill(view.towers.kindAt(from))
  for (let j = 0; j < count; j++) if (all[j * EVENT] === Event.Rocked && fill(all[j * EVENT + 1]!)) parts.push(all[j * EVENT + 7]!)
}

/** So many a second of a sort may start, and a few at once. A crowd under fire has to stay readable. */
class Allowance {
  private left = 0
  private at = 0
  private readonly rate: number
  constructor(rate: number) { this.rate = rate }
  take(): boolean {
    this.left = Math.min(this.rate / 5, this.left + Math.max(0, clock.value - this.at) * this.rate)
    this.at = clock.value
    if (this.left < 1) return false
    this.left--
    return true
  }
}
const waves = new Allowance(16)
const flashes = new Allowance(60)
const sparks = new Allowance(70)
const bolts = new Allowance(90)
const pulses = new Allowance(8)

const air = (): number => (view.airborne ? 1.5 : 0.45)
const some = (n: number): number => Math.max(1, Math.round(n * thin))

// ---------- Building ----------

export function placed(kind: number, x: number, y: number, anchor: number): void {
  const own = kindColors[kind]!
  const { step } = KIND_LOOKS[kind]!
  const { effects } = view
  view.towers.drop(anchor)
  // It lands after a tenth of a second; what the landing raises waits for it.
  effects.burst(x, y, 0.1, DUST, 9, 2.6, 0.34, Look.Smoke, 1, 0.1)
  effects.burst(x, y, 0.15, own, 6 + step * 4, 2.6 + step * 0.3, 0.07, Look.Streak, 2, 0.1)
}

/** The dealt gem lifts off, spins, and flashes up as the one wished for. */
export function lucky(kind: number, dealt: number, x: number, y: number, anchor: number): void {
  const own = kindColors[kind]!
  const { effects } = view
  const [wx, wz] = [worldX(x), worldZ(y)]
  const flash = STILL ? 0 : SPECIAL_FLASH
  if (STILL) view.towers.drop(anchor)
  else view.towers.fuse(anchor, [], flash, dealt)
  effects.ring(x, y, 2.2, 0.2, flash || 0.4, own, Band.Soft, 0.5, 0.8)
  effects.particle(wx, 0.8, wz, 0, 0, 0, own, 2.4, 3.2, 0.5, Look.Glow, 0, 0, 1, flash)
  effects.ring(x, y, 0.3, 4.6, 0.8, own, Band.Shock, 0.8, 1.2, flash)
  effects.ring(x, y, 0.2, 2.6, 1.1, GOLD, Band.Rune, 0.8, 1.1, flash + 0.06)
  if (STILL) return
  effects.particle(wx, 0.8, wz, 0, 0, 0, CRIT, 2.2, 2.4, 0.35, Look.Star, 0, 0, 1, flash)
  effects.burst(x, y, 0.8, own, 40, 5.5, 0.12, Look.Streak, 2.4, flash)
  effects.burst(x, y, 0.8, GOLD, 26, 4.4, 0.15, Look.Star, 1.9, flash + 0.05)
  // Sparks go on rising from it for a while.
  for (let i = 0; i < 34; i++) effects.particle(wx + (Math.random() - 0.5) * 0.9, 0.3, wz + (Math.random() - 0.5) * 0.9, 0, 2.5 + Math.random() * 4.5, 0, i % 3 ? own : GOLD, 1.7, 0.11, 1, Look.Streak, 0, 1, 0.6, flash + Math.random() * 0.9)
  setTimeout(() => {
    view.jolt(0.16)
    view.post.flash.value = 0.2
  }, flash * 1000)
}

export function kept(kind: number, x: number, y: number, anchor: number): void {
  const own = kindColors[kind]!
  const { step } = KIND_LOOKS[kind]!
  view.towers.drop(anchor)
  view.effects.ring(x, y, 0.3, 2 + step * 0.3, 0.6, own, Band.Rune, 0.7, 1.1)
  view.effects.ring(x, y, 0.2, 1.3, 0.35, CRIT, Band.Shock, 0.3, 0.7, 0.1)
  view.effects.burst(x, y, 0.5, own, 16 + step * 4, 3.6, 0.09, Look.Streak, 2, 0.1)
}

/** Gems melt into one: they come together, the light goes, and the new one flashes up. */
function fusion(kind: number, x: number, y: number, anchor: number, size: number, flash: number): void {
  const own = kindColors[kind]!
  const { effects } = view
  view.towers.fuse(anchor, parts, flash)
  effects.ring(x, y, 1.6 * size, 0.2, flash, own, Band.Soft, 0.5, 0.7)
  for (const cell of parts) {
    const [column, row] = middle(cell)
    effects.ring(column, row, 0.2, 0.9, 0.35, own, Band.Shock, 0.3, 0.7)
  }
  // Everything below waits for the flash.
  effects.particle(worldX(x), 0.8, worldZ(y), 0, 0, 0, own, 2.4, 2.2 * size, 0.35, Look.Glow, 0, 0, 1, flash)
  effects.particle(worldX(x), 0.8, worldZ(y), 0, 0, 0, CRIT, 2.2, 1.7 * size, 0.3, Look.Star, 0, 0, 1, flash)
  effects.ring(x, y, 0.3, 3.2 * size, 0.65, own, Band.Shock, 0.8, 1.2, flash)
  effects.ring(x, y, 0.2, 2.2 * size, 0.8, own, Band.Rune, 0.8, 1, flash + 0.05)
  effects.burst(x, y, 0.7, own, 34 * size, 4.6 * size, 0.1, Look.Streak, 2.4, flash)
  setTimeout(() => {
    view.jolt(0.09 * size)
    view.post.flash.value = 0.12 * size
  }, flash * 1000)
}

export const combined = (kind: number, x: number, y: number, anchor: number): void =>
  fusion(kind, x, y, anchor, 0.9 + KIND_LOOKS[kind]!.step * 0.08, COMBINE_FLASH)

export function specialMade(kind: number, x: number, y: number, anchor: number): void {
  fusion(kind, x, y, anchor, 1.5, SPECIAL_FLASH)
  view.effects.ring(x, y, 0.3, 5.5, 1.0, GOLD, Band.Shock, 0.8, 0.8, SPECIAL_FLASH + 0.08)
  view.effects.burst(x, y, 0.8, GOLD, 40, 6, 0.11, Look.Streak, 2, SPECIAL_FLASH)
  // A shaft of sparks.
  for (let i = 0; i < 26; i++) view.effects.particle(worldX(x) + (Math.random() - 0.5) * 0.7, 0.3, worldZ(y) + (Math.random() - 0.5) * 0.7, 0, 2.5 + Math.random() * 5, 0, GOLD, 1.6, 0.1, 0.9, Look.Streak, 0, 1, 0.6, SPECIAL_FLASH + Math.random() * 0.35)
}

/** The Stone of God: a special's fusion a step larger, then rays in the colours of its gems and a wave across the board. */
export function stoneMade(kind: number, x: number, y: number, anchor: number): void {
  const { effects } = view
  const [wx, wz] = [worldX(x), worldZ(y)]
  const colors = parts.map((cell) => kindColors[view.towers.kindAt(cell)]!)
  specialMade(kind, x, y, anchor)
  const own = kindColors[kind]!
  effects.particle(wx, 1, wz, 0, 0, 0, own, 2.6, 6, 0.8, Look.Glow, 0, 0, 1, SPECIAL_FLASH)
  effects.ring(x, y, 0.5, 14, 1.8, own, Band.Shock, 1.2, 0.7, SPECIAL_FLASH + 0.1)
  effects.ring(x, y, 0.4, 7.5, 1.6, GOLD, Band.Rune, 0.9, 1, SPECIAL_FLASH + 0.2)
  colors.forEach((color, i) => {
    effects.ring(x, y, 0.3, 3 + i * 1.1, 0.9, color, Band.Soft, 0.6, 1, SPECIAL_FLASH + 0.12 + i * 0.12)
    effects.burst(x, y, 1, color, 26, 7, 0.13, Look.Star, 2, SPECIAL_FLASH + i * 0.12)
  })
  // A column of light that stands a while.
  for (let i = 0; i < 60; i++) effects.particle(wx + (Math.random() - 0.5) * 0.9, 0.3, wz + (Math.random() - 0.5) * 0.9, 0, 4 + Math.random() * 7, 0, own, 1.8, 0.13, 1.2, Look.Streak, 0, 1, 0.6, SPECIAL_FLASH + Math.random() * 1.1)
  setTimeout(() => {
    view.jolt(0.35)
    view.post.flash.value = 0.32
  }, SPECIAL_FLASH * 1000)
}

export function upgraded(kind: number, x: number, y: number, anchor: number): void {
  const own = kindColors[kind]!
  const { step } = KIND_LOOKS[kind]!
  const { effects } = view
  view.towers.drop(anchor)
  view.jolt(0.1 + step * 0.05)
  view.post.flash.value = 0.06 + step * 0.05
  view.hold(0.05)
  effects.particle(worldX(x), 0.8, worldZ(y), 0, 0, 0, GOLD, 2.2, 1.9 + step * 0.4, 0.4, Look.Star)
  effects.ring(x, y, 0.3, 2.8 + step * 0.7, 0.7, GOLD, Band.Shock, 0.7, 1.1)
  effects.ring(x, y, 0.2, 2 + step * 0.6, 0.9, own, Band.Rune, 0.8, 1.2, 0.08)
  effects.burst(x, y, 0.8, GOLD, 24 + step * 12, 4.5, 0.1, Look.Streak, 2.2)
  for (let i = 0; i < 16 + step * 8; i++) {
    const angle = (i / (16 + step * 8)) * Math.PI * 2
    effects.particle(worldX(x) + Math.cos(angle) * 0.6, 0.2, worldZ(y) + Math.sin(angle) * 0.6, 0, 2.6 + Math.random() * 2, 0, own, 1.8, 0.11, 0.8, Look.Streak, 0, 1, 0.6, i * 0.012)
  }
}

/** A slate comes out of the floor: at `anchor`, made of what was at `from`. */
export function slateMade(kind: number, x: number, y: number, from: number, anchor: number): void {
  const own = kindColors[kind]!
  const big = KIND_LOOKS[kind]!.step === 1
  const { effects, slates, towers } = view
  const gems = towers.stands(from)
  const old = slates.all.get(from)
  const flash = gems ? (big ? SPECIAL_FLASH : COMBINE_FLASH) : 0
  if (gems) towers.fuse(from, parts, flash)
  if (old) slates.sink(from, old.kind)
  slates.lay(anchor, flash)
  effects.ring(x, y, 0.2, big ? 3 : 1.9, 0.7, own, Band.Shock, 0.6, 1.1, flash)
  effects.ring(x, y, 0.3, big ? 2.2 : 1.5, 0.9, own, Band.Rune, 0.7, 1.1, flash + 0.05)
  effects.burst(x, y, 0.1, DUST, 12, 2.6, 0.4, Look.Smoke, 1, flash)
  effects.burst(x, y, 0.15, big ? GOLD : own, big ? 34 : 18, big ? 5 : 3.4, 0.09, Look.Streak, 2, flash)
  setTimeout(() => view.jolt(big ? 0.13 : 0.07), flash * 1000)
}
export const slateTaken = (kind: number, anchor: number): void => view.slates.sink(anchor, kind)

export function slateMoved(kind: number, x: number, y: number, from: number, anchor: number): void {
  const own = kindColors[kind]!
  view.slates.sink(from, kind)
  view.slates.lay(anchor)
  view.effects.ring(x, y, 1.8, 0.4, 0.35, own, Band.Shock, 0.4, 1.4)
  view.effects.burst(x, y, 0.1, DUST, 9, 2.4, 0.36, Look.Smoke, 1, 0.1)
  view.effects.ring(x, y, 0.3, 1.5, 0.5, own, Band.Rune, 0.5, 1, 0.15)
}

export function rocked(x: number, y: number, anchor: number): void {
  view.towers.drop(anchor, wait)
  // One that goes into the fusion is drawn on its way there.
  if (wait > 0 && !parts.includes(anchor)) view.towers.linger(anchor, wait)
  view.effects.burst(x, y, 0.15, DUST, 5, 1.7, 0.36, Look.Smoke, 1, wait)
  if (wait === 0) view.effects.shatter(x, y, 0.3, ROCK, 3, 1.6, 0.07)
}

export function cleared(x: number, y: number): void {
  view.effects.shatter(x, y, 0.45, ROCK, 13, 3, 0.15)
  view.effects.burst(x, y, 0.2, DUST, 8, 2.4, 0.5, Look.Smoke, 1)
}

// ---------- A wave ----------

export function waveStarted(wave: number): void {
  const { colour, look } = sim.wave(wave)
  plate = colour
  const [x, y] = middle(sim.stops[0]!)
  view.effects.ring(x, y, 0.8, 2.6, 0.9, PORTAL, Band.Shock, 1, 1.3)
  view.effects.burst(x, y, 0.3, PORTAL, 34, 4.4, 0.1, Look.Streak, 2)
  view.board.open = look >= BOSS ? 1.5 : 0.6
  view.jolt(look >= BOSS ? 0.4 : 0.05)
  if (look < BOSS) return
  // Those who come alone are announced.
  const title = $('title')
  title.innerHTML = `<b>${CREATURES[look]!.name}</b><span>${look === BOSS ? 'It costs a life at every waystone' : 'It cannot die. Hurt it.'}</span>`
  title.style.setProperty('--tint', `#${plateColors[colour]!.getHexString()}`)
  retrigger(title, 'show')
}

export function spawned(look: number): void {
  const [x, y] = middle(sim.stops[0]!)
  const boss = look >= BOSS
  view.board.open = Math.max(view.board.open, boss ? 2.2 : 0.35)
  view.effects.burst(x, y, 0.4, PORTAL, boss ? 70 : some(5), boss ? 7 : 2.4, boss ? 0.16 : 0.08, Look.Streak, 2)
  if (!boss) return
  view.jolt(0.45)
  for (let i = 0; i < 3; i++) view.effects.ring(x, y, 0.6, 3.4 + i * 0.8, 1.1, i === 1 ? plateColors[plate]! : PORTAL, Band.Shock, 1.8, 1.4, i * 0.22)
  view.effects.burst(x, y, 0.2, DUST, 22, 5, 0.9, Look.Smoke, 1)
}

export function fired(kind: number, x: number, y: number, anchor: number): void {
  const own = kindColors[kind]!
  if (KIND_LOOKS[kind]!.slate) view.slates.light(anchor)
  else view.towers.recoil(anchor)
  const { targets, range } = sim.kinds[kind]!
  if (targets < 1000) {
    if (flashes.take()) view.effects.particle(worldX(x), KIND_LOOKS[kind]!.slate ? 0.15 : 0.85, worldZ(y), 0, 0, 0, own, 1.1, 0.42 + KIND_LOOKS[kind]!.step * 0.04, 0.12)
    return
  }
  if (clock.value - pulsedAt[anchor]! < 0.6 || !pulses.take()) return
  pulsedAt[anchor] = clock.value
  view.effects.ring(x, y, 0.4, range, 0.55, own, Band.Shock, 0.7, 0.22)
}

export function hit(kind: number, x: number, y: number, splash: number, id: number): void {
  const own = kindColors[kind]!
  const { effects } = view
  const look = KIND_LOOKS[kind]!
  const power = 1 + look.rank * 0.1
  view.creatures.flinch(id)
  const at = view.creatures.where(id)
  const [wx, wz] = at ? [at.x, at.z] : [worldX(x), worldZ(y)]
  const high = air() + (at?.raised ?? 0)
  const wave = splash === 0 || waves.take()
  const sparkle = sparks.take()
  const flash = (tint: THREE.Color, size: number, look: number = Look.Glow): void => { if (sparkle) effects.particle(wx, high, wz, 0, 0, 0, tint, 1.3, size * power, 0.16, look) }
  if (!sparkle && splash === 0) return
  // Wide bursts come often and overlap, so they are fainter.
  const faint = splash > 1.6 ? 0.28 : 0.75
  switch (ATTACKS[look.shape]!.hit) {
    case 'spark':
      flash(own, 0.42)
      effects.burst(x, y, high, own, some(4), 3.4 * power, 0.07, Look.Streak, 2)
      break
    case 'splash':
      effects.burst(x, y, high, own, some(3), 1.8, 0.075, Look.Bubble, 1.2)
      effects.ring(x, y, 0.08, 0.5 * power, 0.22, own, Band.Shock, 0.2, 0.7)
      break
    case 'glint':
      flash(CRIT, 0.5, Look.Star)
      effects.burst(x, y, high, own, some(3), 3, 0.06, Look.Streak, 1.8)
      break
    case 'venom':
      effects.burst(x, y, high, own, some(4), 1.5, 0.1, Look.Bubble, 1.1)
      effects.burst(x, y, high * 0.6, own, 1, 0.5, 0.42, Look.Smoke, 0.35)
      break
    case 'ripple':
      flash(own, 0.45)
      effects.ring(x, y, 0.1, 0.75 * power, 0.32, own, Band.Soft, 0.22, 0.8)
      break
    case 'fire':
      flash(EMBER, 0.75)
      if (wave) effects.ring(x, y, 0.15, splash || 0.8, 0.32, EMBER, Band.Shock, 0.5, faint)
      if (!sparkle) break
      effects.burst(x, y, high, EMBER, some(6), 3.6 * power, 0.09, Look.Streak, 2.2)
      if (thin === 1) effects.burst(x, y, 0.3, SMOKE, 2, 1, 0.5, Look.Smoke, 1)
      break
    case 'frost':
      flash(ICE, 0.5)
      if (wave) effects.ring(x, y, 0.1, splash || 0.6, 0.45, own, Band.Frost, 0.55, faint)
      if (!sparkle) break
      effects.burst(x, y, high, ICE, some(4), 2.4, 0.06, Look.Streak, 1.5)
      break
    case 'shock':
      flash(own, 0.42, Look.Star)
      effects.burst(x, y, high, own, some(2), 3.6, 0.055, Look.Streak, 2)
      break
  }
}

/** Lightning to what it strikes, from a gem or from the creature before. Answers whether it is drawn. */
export function beam(kind: number, x: number, y: number, x2: number, y2: number): boolean {
  if (!bolts.take()) return false
  const step = KIND_LOOKS[kind]!.step
  view.effects.arc(worldX(x), 0.9, worldZ(y), worldX(x2), air(), worldZ(y2), kindColors[kind]!, 0.075 + step * 0.014, 0.42, 0.2)
  return true
}

export function stunned(x: number, y: number): void {
  view.effects.ring(x, y, 1, 0.3, 0.35, STUN, Band.Rune, 0.3, 1)
  view.effects.burst(x, y, air() + 0.5, STUN, some(4), 1.4, 0.16, Look.Star, 1.4)
}

/** A burst of lightning round a creature. */
export function nova(kind: number, x: number, y: number, radius: number): void {
  if (!waves.take()) return
  const own = kindColors[kind]!
  const [wx, wz] = [worldX(x), worldZ(y)]
  // Strikes from above.
  for (let i = 0; i < 3; i++) view.effects.arc(wx + (Math.random() - 0.5) * 2, 5, wz - 1 - Math.random(), wx, air(), wz, own, 0.13, 0.7, 0.3 + i * 0.06)
  view.effects.ring(x, y, 0.2, radius, 0.4, own, Band.Shock, 0.6, 0.7)
  view.effects.burst(x, y, 0.9, own, some(12), 3.4, 0.09, Look.Streak, 2)
}

/** A creature is taken off the ground. */
export function lifted(kind: number, x: number, y: number): void {
  const own = kindColors[kind]!
  view.effects.ring(x, y, 0.9, 0.3, 0.5, own, Band.Rune, 0.5, 1.1)
  for (let i = 0; i < some(10); i++) {
    const angle = Math.random() * Math.PI * 2
    view.effects.particle(worldX(x) + Math.cos(angle) * 0.5, 0.1, worldZ(y) + Math.sin(angle) * 0.5, 0, 2 + Math.random() * 1.5, 0, own, 1.4, 0.09, 0.7, Look.Streak, 0, 1, 0.6)
  }
}

/** A spell of a slate at x, y, towards the creature at x2, y2. */
export function cast(kind: number, number: number, x: number, y: number, x2: number, y2: number, anchor: number): void {
  const { shape, reach, width, slow } = sim.spells[number]!
  const own = kindColors[kind]!
  const { effects, slates } = view
  slates.light(anchor)
  if (!pulses.take()) return
  const angle = Math.atan2(y2 - y, x2 - x)
  switch (shape) {
    case Shape.Around:
      effects.ring(x, y, 0.4, reach, 0.5, slow > 0 ? DUST : own, slow > 0 ? Band.Frost : Band.Shock, 0.8, 0.8)
      effects.burst(x, y, 0.3, own, some(18), 7, 0.1, Look.Streak, 2)
      break
    case Shape.Line:
      // A wave that rolls along it.
      for (let far = 0.8; far < reach; far += 0.9) effects.ring(x + Math.cos(angle) * far, y + Math.sin(angle) * far, 0.1, width / 2, 0.3, own, Band.Soft, 0.4, 1.1, far * 0.05)
      break
    case Shape.Cone:
      for (const off of [-0.6, -0.2, 0.2, 0.6]) effects.arc(worldX(x), 0.2, worldZ(y), worldX(x + Math.cos(angle + off) * reach), air(), worldZ(y + Math.sin(angle + off) * reach), own, 0.09, 0.6, 0.28)
      break
    default:
      effects.ring(x2, y2, 1, 0.2, 0.5, own, Band.Rune, 0.4, 1.3)
      effects.burst(x2, y2, air(), own, some(8), 1.6, 0.13, Look.Star, 1.6)
  }
}

/** A creature that a slate had marked blows up. */
export function blast(kind: number, x: number, y: number, outer: number): void {
  if (!waves.take()) return
  view.effects.particle(worldX(x), 0.5, worldZ(y), 0, 0, 0, EMBER, 1.8, 2.2, 0.25)
  view.effects.ring(x, y, 0.2, outer / 3, 0.25, EMBER, Band.Shock, 0.6, 1)
  view.effects.ring(x, y, 0.4, outer, 0.5, kindColors[kind]!, Band.Shock, 0.6, 0.4)
  view.effects.burst(x, y, 0.4, EMBER, some(14), 6, 0.11, Look.Streak, 2.2)
}

export function goldFound(x: number, y: number, gold: number, anchor: number): void {
  view.effects.burst(x, y, 0.9, GOLD, 16, 3, 0.12, Look.Star, 1.6)
  view.coins.add(worldX(x), 0, worldZ(y) - (view.slates.all.has(anchor) ? 0.3 : view.towers.crown(anchor) * 0.8), gold, Pay.Found)
}

/** The gold for a creature, where it dies; bosses pay none. Call before `died`, after which nobody knows where it was drawn. */
export function paid(look: number, x: number, y: number, gold: number, id: number): void {
  if (gold === 0) return
  const { coins, creatures, effects } = view
  const at = creatures.where(id)
  const [wx, wz, high] = [at?.x ?? worldX(x), at?.z ?? worldZ(y), creatures.middle(look) + (at?.raised ?? 0)]
  coins.haste = game.speed > 2 ? 1.5 : 1
  if (coins.add(wx, high, wz, gold, Pay.Kill)) effects.particle(wx - 0.3, high + 0.45, wz, 0, 0.7, 0, GOLD, 1.5, 0.34, 0.3, Look.Star)
}

export function levelled(kind: number, x: number, y: number): void {
  view.effects.ring(x, y, 0.3, 1.5, 0.6, kindColors[kind]!, Band.Rune, 0.4, 0.9)
  view.effects.burst(x, y, 0.9, CRIT, 7, 2.2, 0.1, Look.Star, 1.2)
}

export function died(look: number, x: number, y: number, id: number): void {
  const own = plateColors[plate]!
  const { effects } = view
  const at = view.creatures.where(id)
  view.creatures.die(id, look, at?.x ?? worldX(x), at?.z ?? worldZ(y), plate)
  const high = air()
  if (look < BOSS) {
    effects.shatter(x, y, high, own, some(6), 3.2, 0.1, 0.5)
    effects.burst(x, y, high, own, some(8), 3.6, 0.09, Look.Streak, 1.8)
    effects.particle(worldX(x), high, worldZ(y), 0, 0, 0, own, 1.2, 0.8, 0.22)
    effects.ring(x, y, 0.2, 1.1, 0.3, own, Band.Shock, 0.4, 0.7)
    return
  }
  view.hold(0.14)
  view.jolt(0.5)
  view.post.flash.value = 0.25
  effects.particle(worldX(x), 1, worldZ(y), 0, 0, 0, own, 2.6, 4.5, 0.6)
  for (let i = 0; i < 4; i++) effects.ring(x, y, 0.5, 5 + i * 2.2, 1, i % 2 ? CRIT : own, Band.Shock, 1.6, 1.3, i * 0.4)
  effects.shatter(x, y, 1, own, 44, 7.5, 0.24, 0.6)
  effects.burst(x, y, 1, own, 70, 8, 0.16, Look.Streak, 2.4)
  effects.burst(x, y, 1, own, 70, 7, 0.18, Look.Star, 2, 1.45)
}

export function leaked(x: number, y: number): void {
  view.jolt(0.25)
  view.effects.ring(x, y, 0.5, 2.9, 0.7, HURT, Band.Shock, 0.9, 1)
  view.effects.burst(x, y, 0.9, HURT, 30, 5.5, 0.12, Look.Streak, 2.2)
  view.effects.particle(worldX(x), 1.2, worldZ(y), 0, 0, 0, HURT, 1.6, 2, 0.4)
}
