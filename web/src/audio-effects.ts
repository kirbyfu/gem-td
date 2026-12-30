// What every event sounds like: which clips, how loud, on which note.
import { soundOf, type Clip } from './audio-bank'
import { gainOf, type Mix } from './audio-mix'

/** Seconds from a combine to its chord: the gems are drawn together, then a hush. The picture's flash belongs here. */
export const COMBINE_FLASH = 0.24
/** The same for a special gem. */
export const SPECIAL_FLASH = 0.4

/** The key of the game, D minor pentatonic. Music and effects share it. */
export const SCALE = [0, 3, 5, 7, 10] as const
/** A step of the scale as a MIDI number; 0 is the D above middle C. */
export const pitch = (step: number): number => 62 + SCALE[((step % 5) + 5) % 5]! + 12 * Math.floor(step / 5)
export const shift = (semitones: number): number => 2 ** (semitones / 12)

/** Gem types whose hits are shown as bursts sound like this one. */
const RUBY = 5
/** Shapes from here on are specials. */
const SPECIAL = 8
const ANCIENT_BLOOD_STONE = SPECIAL + 5

/** Of sounds that come in crowds: how many may play at once, and the least time between two of a kind. */
const CROWDS = {
  fire: { most: 9, gap: 0.05 },
  hit: { most: 7, gap: 0.045 },
  status: { most: 6, gap: 0.1 },
  crit: { most: 4, gap: 0.09 },
  death: { most: 8, gap: 0.04 },
} as const
type Crowd = keyof typeof CROWDS

/** Critical hits by size: how many clips there are, and how loud. */
const CRITS = [{ clips: 4, db: -11 }, { clips: 3, db: -7 }, { clips: 2, db: -3 }] as const

/** How far music and battle step back, in how many seconds they start to return, and how slowly. */
const ROOM = {
  combine: [0.16, COMBINE_FLASH + 0.5, 0.6],
  special: [0.1, SPECIAL_FLASH + 1.1, 0.9],
  divine: [0.06, SPECIAL_FLASH + 1.6, 1.1],
  leak: [0.35, 0.35, 0.3],
  boss: [0.2, 1.8, 0.8],
  bossDeath: [0.12, 1.4, 1],
  finale: [0.15, 2.2, 0.8],
  end: [0.1, 2.6, 1.4],
  small: [0.5, 0.35, 0.4],
} as const satisfies Record<string, readonly [number, number, number]>

/** The notes a streak is recorded on; those between are shifted from the nearest. */
const STREAK_CLIPS = [7, 12, 17] as const
const STREAK_TOP = 17

export function effects(mix: Mix) {
  const last = new Map<string, number>()
  const ends: Record<Crowd, number[]> = { fire: [], hit: [], status: [], crit: [], death: [] }
  const turns = new Map<string, number>()
  /** Critical hits of late, when that was counted, and the last one's size and how long it is the loudest. */
  let [critHeat, critAt, critSize, critUntil] = [0, 0, 0, 0]

  /** True if `name` may play again; keeps crowds of the same sound from piling up. */
  function ready(name: string, gap: number): boolean {
    const now = mix.context.currentTime
    if (now - (last.get(name) ?? -1) < gap) return false
    last.set(name, now)
    return true
  }
  /** The next of a sound's variants. Taking turns never repeats one at once. */
  function variant(name: string, count: number): number {
    const turn = ((turns.get(name) ?? Math.floor(Math.random() * count)) + 1) % count
    turns.set(name, turn)
    return turn
  }
  const loose = (cents = 25): number => shift(((Math.random() * 2 - 1) * cents) / 100)
  const duck = (what: keyof typeof ROOM): void => {
    const [depth, hold, back] = ROOM[what]
    mix.duck(depth, hold, back)
  }

  /** Plays one of a crowd. The more there are, the quieter each; those that don't fit feed the swarm instead. */
  function crowded(crowd: Crowd, name: string, clip: Clip, db: number, pan: number, rate = 1): void {
    const { most, gap } = CROWDS[crowd]
    const now = mix.context.currentTime
    const playing = (ends[crowd] = ends[crowd].filter((end) => end > now))
    if (playing.length >= most || !ready(name, gap)) return swarm()
    // At high speed one frame brings many at once; apart by a little they are a patter and not one bang.
    const delay = playing.length === 0 ? 0 : Math.random() * 0.035
    const end = mix.play(clip, { db: db - playing.length * 0.9, pan, rate, delay, bus: 'battle' })
    if (end > 0) playing.push(end)
  }

  // ---------- The swarm: a bed of tiny impacts, as loud as there are sounds that had no room ----------

  let bed: GainNode | undefined
  let crowding = 0
  let countedAt = 0
  let shapedAt = -1
  function swarm(): void {
    const now = mix.context.currentTime
    crowding = crowding * Math.exp((countedAt - now) / 0.4) + 1
    countedAt = now
    if (now - shapedAt < 0.05) return
    shapedAt = now
    const sound = soundOf('swarm')
    if (!sound) return
    if (!bed) {
      bed = new GainNode(mix.context, { gain: 0 })
      const source = mix.loop(sound)
      source.connect(bed).connect(mix.bus('battle'))
      source.start(now, sound.start)
    }
    bed.gain.cancelScheduledValues(now)
    bed.gain.setTargetAtTime(gainOf(-15) * Math.min(1, crowding / 60), now, 0.08)
    bed.gain.setTargetAtTime(0, now + 0.15, 0.2)
  }

  const moment = (name: Clip, db: number, gap = 0.05, rate = 1, delay = 0): number => (ready(name, gap) ? mix.play(name, { db, rate, delay }) : 0)

  // `type` is a gem type, 0 Amethyst to 7 Topaz; `shape` the same, or 8 and up for specials; `quality` 0 to 5;
  // `pan` -1 to 1. Loudness is in dB from the level that every clip is made at.
  return {
    hover(): void {
      if (ready('hover', 0.04)) mix.play('hover', { db: -19, rate: loose(), bus: 'ui' })
    },
    click(): void {
      if (ready('click', 0.03) && !mix.play('click', { db: -8, rate: loose(), bus: 'ui' })) mix.tone(620, -10, 0.07)
    },
    refuse(): void {
      if (ready('refuse', 0.08) && !mix.play('refuse', { db: -2, bus: 'ui' })) mix.tone(262, -4, 0.2)
    },
    place(quality: number, type: number, pan: number): void {
      if (!ready('place', 0.02)) return
      // Each quality is a step of the scale higher, from the D an octave above middle C's.
      const to = pitch(5 + quality)
      const high = quality > 2
      const rung = mix.play(`ring-${type}-${high ? 1 : 0}` as Clip, { db: 1, rate: shift(to - pitch(high ? 9 : 7)), pan, delay: 0.02 })
      if (!rung) return mix.tone(440 * shift(to - 69), -6, 0.5, pan)
      mix.play(`thud-${variant('thud', 3)}` as Clip, { db: -2, rate: loose(60), pan })
    },
    /** `count` gems turn to rock, `delay` seconds from now. */
    rocks(count: number, delay = 0): void {
      mix.play(count === 1 ? 'rocks-1' : count < 4 ? 'rocks-3' : 'rocks-4', { db: -4, rate: loose(40), delay })
    },
    keep(quality: number): void {
      if (moment('keep', 1, 0.05, shift(pitch(5 + (quality > 2 ? 1 : 0)) - pitch(5)))) duck('small')
    },
    combine(quality: number): void {
      if (!ready('combine', 0.05)) return
      duck('combine')
      mix.play('combine-gather', { db: -3 })
      // Up a third from Perfect on: the chord stays within the scale only on D and F.
      mix.play('combine-chord', { db: 2, rate: quality > 3 ? shift(3) : 1, delay: COMBINE_FLASH })
    },
    downgrade(): void { moment('downgrade', 0) },
    special(): void {
      if (!ready('special', 0.1)) return
      duck('special')
      mix.play('special-gather', { db: -2 })
      mix.play('special-chord', { db: 4, delay: SPECIAL_FLASH })
    },
    /** The Stone of God: gathered as a special, then a bell, its five gems and a choir. */
    divine(): void {
      if (!ready('divine', 0.1)) return
      duck('divine')
      mix.play('special-gather', { db: -1 })
      mix.play('divine-chord', { db: 6, delay: SPECIAL_FLASH })
    },
    upgrade(): void {
      if (moment('upgrade', 1)) duck('small')
    },
    clear(): void {
      if (ready('clear', 0.05)) mix.play(`crumble-${variant('crumble', 3)}` as Clip, { db: -4, rate: loose(60) })
    },
    chances(): void { moment('chances', 1) },
    /** A lucky gem: gathered as a special, then its own ring runs up the scale into the four glasses. */
    lucky(type: number, pan: number): void {
      if (!ready('lucky', 0.1)) return
      duck('special')
      mix.play('special-gather', { db: -2 })
      ;[5, 7, 8, 10].forEach((step, i) => mix.play(`ring-${type}-1` as Clip, { db: -1 + i, rate: shift(pitch(step) - pitch(9)), pan, delay: SPECIAL_FLASH + i * 0.075 }))
      mix.play('chances', { db: 2, delay: SPECIAL_FLASH + 0.3 })
    },
    wave(): void { moment('wave', 1, 0.2) },
    boss(): void {
      if (moment('boss', 3, 0.5)) duck('boss')
    },
    finale(): void {
      if (moment('finale', 3, 0.5)) duck('finale')
    },
    waveEnd(): void { moment('wave-end', 0, 0.2) },
    fire(shape: number, quality: number, pan: number): void {
      if (shape >= SPECIAL) crowded('fire', `cast${shape}`, `cast-${shape - SPECIAL}-${variant(`cast${shape}`, 2)}` as Clip, -13 + quality * 0.7, pan)
      else crowded('fire', `fire${shape}`, `fire-${shape}-${variant(`fire${shape}`, 3)}` as Clip, -17 + quality * 0.7, pan)
    },
    hit(type: number, pan: number): void {
      crowded('hit', type === RUBY ? 'burst' : 'hit', `hit-${type}-${variant(`hit${type}`, 2)}` as Clip, type === RUBY ? -15 : -18, pan, loose(60))
    },
    /** `size` 0 to 2. A snap, a crack, and a blow that rings on; one that kills has a low note under it. */
    crit(size: number, kill: boolean, pan: number): void {
      const now = mix.context.currentTime
      // Many in a row are a tremble and not a drill: the more there have been, the longer until the next small one.
      critHeat *= Math.exp((critAt - now) / 0.7)
      critAt = now
      if (size < critSize && now < critUntil) return
      if (size < 2 && !ready('crit-any', 0.07 + 0.05 * critHeat)) return
      if (size === 2 && !ready('crit-huge', 0.22 + 0.06 * critHeat)) size = 1
      critHeat++
      ;[critSize, critUntil] = [size, now + [0.05, 0.1, 0.25][size]!]
      const { clips, db } = CRITS[size]!
      crowded('crit', `crit${size}`, `crit-${size}-${variant(`crit${size}`, clips)}` as Clip, db + (kill ? 2.5 : 0) - Math.min(6, critHeat * 0.7), pan, loose(12))
      if (kill && size > 0) crowded('crit', 'crit-kill', 'crit-kill', -6, pan)
    },
    stun(pan: number): void { crowded('status', 'stun', `stun-${variant('stun', 2)}` as Clip, -10, pan) },
    /** Lightning and other wonders. That of a Blood Stone has fire in it. */
    storm(shape: number, pan: number): void {
      const name = shape === ANCIENT_BLOOD_STONE ? 'burn' : 'storm'
      if (ready(name, 0.25)) mix.play(`${name}-${variant(name, 2)}` as Clip, { db: -9, pan, rate: loose(), bus: 'battle' })
    },
    gold(): void {
      if (ready('gold', 0.15)) mix.play(`gold-${variant('gold', 2)}` as Clip, { db: -5 })
    },
    /** A tower gained a level. */
    level(): void { moment('level', -9, 0.25) },
    /** Pitch climbs the scale with the kill streak, then circles at the top. */
    death(big: number, streak: number, pan: number): void {
      if (big) {
        duck('bossDeath')
        mix.play('boss-death', { db: 4 })
      }
      const step = 5 + streak <= STREAK_TOP ? 5 + streak : STREAK_TOP - 2 + (streak % 3)
      const from = STREAK_CLIPS.reduce((best, clip) => (Math.abs(clip - step) < Math.abs(best - step) ? clip : best))
      crowded('death', 'death', `streak-${from}`, -11, pan, shift(pitch(step) - pitch(from)))
      crowded('death', 'shatter', `shatter-${variant('shatter', 3)}` as Clip, -13, pan, loose(100))
    },
    leak(): void {
      if (moment('leak', 5, 0.12)) duck('leak')
    },
    scored(): void {
      if (moment('scored', 3, 1)) duck('end')
    },
    lost(): void {
      if (moment('lost', 3, 1)) duck('end')
    },
  }
}
