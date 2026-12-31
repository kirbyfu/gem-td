// Writes the music, a bar at a time, from a seed: the same seed and bar always give the same notes. Knows nothing
// of time or sound; audio-music.ts plays it.
//
// Slow and wide, in E minor: bars of bowed metal over low strings, crystals far apart, and drums that a wave brings in.
// A section is sixteen bars of over four seconds: two rows of four chords, two bars each. Every section draws its own chords,
// tune, figures and what stays silent, so that nothing is one short loop. Each layer has bars in which it rests, the drums most of all.

export type Theme = 'calm' | 'wave' | 'boss' | 'finale' | 'won' | 'lost'
export const LAYERS = ['bed', 'air', 'bass', 'bow', 'bells', 'stir', 'pulse', 'works', 'run', 'drums', 'brass', 'danger'] as const
export type Layer = (typeof LAYERS)[number]
export type Voice = 'low' | 'cello' | 'trem' | 'brass' | 'bow' | 'bell' | 'drum' | 'hand' | 'deep' | 'timp' | 'gong' | 'plate' | 'stone' | 'swell' | 'scrape'

export interface Note {
  /** Beats from the start of the bar. */
  at: number
  layer: Layer
  voice: Voice
  /** MIDI number; 0 for sounds without a pitch. */
  midi: number
  db: number
  /** Beats that a held or bowed note lasts. */
  hold?: number
  pan?: number
}

export const BARS = 16
export const BEATS = 4

/** Chords as a bass note and the pitch classes above it, all in E minor. */
const CHORDS = {
  Em: [28, [4, 7, 11, 6]],
  C: [36, [0, 4, 7, 11]],
  G: [31, [7, 11, 2, 9]],
  D: [38, [2, 6, 9, 4]],
  Am: [33, [9, 0, 4, 11]],
  Bm: [35, [11, 2, 6, 9]],
  // G with B below: leads on without coming home.
  B: [35, [7, 11, 2, 4]],
  // Neither minor nor major: the open fifth with its fourth.
  E: [28, [4, 11, 9, 6]],
} as const satisfies Record<string, readonly [number, readonly number[]]>
type Chord = keyof typeof CHORDS

const PROGRESSIONS: Record<Theme, readonly (readonly [Chord, Chord, Chord, Chord])[]> = {
  calm: [['Em', 'C', 'G', 'D'], ['Em', 'Am', 'C', 'E'], ['C', 'G', 'Am', 'E'], ['E', 'D', 'C', 'Am'], ['G', 'D', 'Em', 'C'], ['Am', 'Em', 'C', 'D'], ['Em', 'B', 'C', 'G'], ['E', 'Bm', 'Am', 'C']],
  wave: [['Em', 'C', 'Am', 'Bm'], ['Em', 'D', 'C', 'Bm'], ['Em', 'G', 'C', 'D'], ['Am', 'Em', 'C', 'Bm'], ['Em', 'Em', 'C', 'D'], ['Em', 'Am', 'B', 'C']],
  boss: [['Em', 'Em', 'C', 'Bm'], ['Em', 'C', 'Em', 'Am'], ['E', 'E', 'C', 'D']],
  finale: [['Em', 'C', 'G', 'D'], ['C', 'D', 'Em', 'G'], ['Am', 'C', 'Em', 'D'], ['Em', 'G', 'Am', 'C']],
  won: [['C', 'D', 'Em', 'G'], ['G', 'D', 'C', 'Em'], ['Em', 'C', 'G', 'D']],
  lost: [['Em', 'C', 'Am', 'E'], ['Em', 'Am', 'C', 'Em']],
}

/** Rhythms of a tune's two bars, as beats: long notes, few of them. */
const RHYTHMS = [[0, 3, 4], [0, 2, 5], [0, 4, 6], [1, 4], [0, 3], [0, 1.5, 4], [2, 4, 6], [0, 5, 6]] as const
/** Where crystals sound in two bars, in half beats. */
const SPARKS = [[1, 6, 11], [3, 4, 13], [2, 9, 10], [5, 12], [0, 7, 14], [3, 8, 9, 15], [6, 13]] as const
/** The step under a wave: bars of hand drums, in half beats, each with a gap in it. */
const STEPS = [[0, 3, 6], [0, 1, 4], [0, 3, 4, 7], [0, 5, 6], [2, 3, 6]] as const
/** Figures of low strings, in half beats. */
const FIGURES = [[0, 2, 1, 2, -1, 2, 1, -1], [0, -1, 1, 2, -1, 1, 0, -1], [0, 1, 2, -1, 0, 1, 3, -1], [0, 0, -1, 2, 1, -1, 2, -1]] as const
const DRUM_LINES = [[0, 1.5, 3], [0, 0.75, 2.5], [0, 2, 2.75], [0, 1.5, 2, 3.5]] as const

/** A stream of numbers from 0 to 1 that depends only on its keys. */
function random(...keys: number[]): () => number {
  let state = keys.reduce((hash, key) => Math.imul(hash ^ (key + 0x9e3779b9), 0x85ebca6b) ^ (hash >>> 13), 0x1b873593)
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffled(count: number, next: () => number): number[] {
  const order = Array.from({ length: count }, (_, i) => i)
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    ;[order[i], order[j]] = [order[j]!, order[i]!]
  }
  return order
}
/** Goes through all of `list` in a new order each time. The turn from one round to the next never repeats if there are more than two. */
function dealt<T>(list: readonly T[], turn: number, seed: number, salt: number): T {
  const round = Math.floor(turn / list.length)
  const deal = (n: number): number[] => shuffled(list.length, random(seed, salt, n))
  const order = deal(round)
  if (round > 0 && list.length > 2 && order[0] === deal(round - 1).at(-1)) [order[0], order[1]] = [order[1]!, order[0]!]
  return list[order[turn % list.length]!]!
}

/** The note of a pitch class nearest to a MIDI number. */
const nearest = (pitchClass: number, to: number): number => to + ((((pitchClass - to) % 12) + 18) % 12) - 6
/** The chord's notes upwards from `low`. */
function voicing(classes: readonly number[], low: number): number[] {
  return classes.map((c) => low + ((((c - low) % 12) + 12) % 12)).sort((a, b) => a - b)
}
const PENTATONIC = [0, 3, 5, 7, 10]
const step = (n: number): number => 64 + PENTATONIC[((n % 5) + 5) % 5]! + 12 * Math.floor(n / 5)

/** The notes of bar `bar` of a section, for every layer; the player leaves out those that are silent. */
export function compose(seed: number, section: number, bar: number, theme: Theme): Note[] {
  const themeSalt = Object.keys(PROGRESSIONS).indexOf(theme) * 100
  const row = Math.floor(bar / 8)
  const phrase = Math.floor(bar / 4)
  const chords = dealt(PROGRESSIONS[theme], section * 2 + row, seed, themeSalt)
  const slow = theme === 'calm' || theme === 'won' || theme === 'lost'
  const big = theme === 'finale' || theme === 'won'
  // Trouble goes round without resting; the rest comes home at the end of a section.
  const name = bar >= 14 && slow ? (theme === 'lost' ? 'Em' : 'E') : chords[Math.floor(bar / 2) % 4]!
  const [root, classes] = CHORDS[name]
  const first = bar % 2 === 0
  const notes: Note[] = []
  const add = (layer: Layer, voice: Voice, at: number, midi: number, db: number, more: Pick<Note, 'hold' | 'pan'> = {}): void => void notes.push({ at, layer, voice, midi, db, ...more })
  /** The same for a whole section, whichever bar asks. */
  const choice = (salt: number): (() => number) => random(seed, section, themeSalt + salt)
  /** Different in every bar. */
  const here = random(seed, section, themeSalt + 50 + bar)

  // ---------- Low strings: they breathe, and in the calm leave one phrase of four to what is above them ----------
  const plan = choice(3)
  const empty = 1 + Math.floor(plan() * 3)
  const bare = theme === 'calm' && phrase === empty
  /** Bars that strings hold under a wave: the long chord is the exception, and one phrase of four has none. */
  const thin = !slow && theme !== 'finale' && phrase === empty
  const held = slow ? 6.5 : here() < 0.3 ? 6.5 : 4 + Math.floor(here() * 2)
  if (first && !bare && !thin) {
    voicing(classes, 50).slice(0, 3).forEach((midi, i) => add('bed', 'cello', i * 0.5, midi, i === 0 ? 0 : -2, { hold: held - i * 0.5, pan: (i - 1) * 0.55 }))
    if (!slow) add('bed', 'cello', 0, root < 36 ? root + 12 : root, -1, { hold: held })
  }
  if (first) {
    if (!bare) add('bass', 'low', 0, root, 0, { hold: slow ? 5 : thin ? 1.5 : 3 + Math.floor(here() * 3) })
    // One crystal of air over the open bars.
    if (bare || thin || here() < 0.35) add('air', 'bow', 1, nearest(classes[1 + Math.floor(here() * 2)]!, 88), -4, { hold: 6, pan: here() < 0.5 ? -0.6 : 0.6 })
    if (bar % 8 === 4 && here() < 0.7) add('air', 'scrape', 2, 0, -6, { pan: here() - 0.5 })
    voicing(classes, big ? 52 : 45).slice(0, 2).forEach((midi, i) => add('brass', 'brass', 0, midi, i === 0 ? 0 : -2, { hold: phrase % 2 ? 6 : 4.5, pan: i * 0.4 - 0.2 }))
    add('stir', 'trem', 0, nearest(classes[0], 52), 0, { hold: thin ? 7 : 5, pan: 0.4 })
    add('stir', 'trem', 0, nearest(classes[1], 59), -3, { hold: thin ? 7 : 4, pan: -0.4 })
    // F over E, the note that wants away.
    add('danger', 'trem', 0, 65, -3, { hold: 7, pan: 0.2 })
  }
  if (!slow && !first && here() < 0.6) add('bass', 'deep', 2, 0, -3)

  // ---------- Tune: a phrase of bowed metal, its answer, something else, and the phrase again ----------
  /** Now and then a section goes without, so that the tune is welcome when it comes back. */
  const sings = theme !== 'calm' || section === 0 || plan() > 0.3
  const half = Math.floor(bar / 2) % 2
  const centre = 3 + (theme === 'lost' ? -2 : 0) + Math.floor(plan() * 3)
  const rests = half === 1 && plan() < (slow ? 0.75 : 0.5)
  if (sings && !rests) {
    const motif = choice(10 + (phrase === 2 ? 2 : 0) + half)
    const rhythm = RHYTHMS[Math.floor(motif() * RHYTHMS.length)]!
    let at = centre + (phrase === 2 ? 2 : 0)
    rhythm.forEach((beat, i) => {
      // Mostly to the next step, now and then a leap, and always back towards the middle.
      const leap = motif() < 0.3 ? 2 : 1
      at += (motif() < 0.5 + (at - centre) * 0.15 ? -1 : 1) * leap
      const inBar = beat - (first ? 0 : BEATS)
      if (inBar < 0 || inBar >= BEATS) return
      let midi = step(at + (phrase === 1 && i === rhythm.length - 1 ? 1 : 0))
      // What falls on the bar belongs to its chord, but never on C, which would rub against the B of the effects.
      if (inBar === 0 || i === rhythm.length - 1) {
        midi = classes.filter((c) => c !== 0).map((c) => nearest(c, midi)).reduce((best, m) => (Math.abs(m - midi) < Math.abs(best - midi) ? m : best))
      }
      const lasts = (rhythm[i + 1] ?? 8) - beat
      const db = inBar === 0 ? 0 : -1.5
      add('bow', 'bow', inBar + here() * 0.04, midi, db - here(), { hold: Math.min(5, lasts + 0.5), pan: -0.15 })
      if (big) add('bow', 'bow', inBar, midi - 12, db - 4, { hold: Math.min(5, lasts + 0.5), pan: 0.3 })
      // A crystal repeats it from the other side of the hall.
      if (here() < 0.35 && inBar + 1.5 < BEATS) add('bells', 'bell', inBar + 1.5, midi + (midi < 77 ? 12 : 0), -6, { pan: 0.55 })
    })
  }

  // ---------- Crystals: a few, never in the same places ----------
  const wide = [...voicing(classes, 74), ...voicing(classes, 86)].slice(0, 7)
  const sparks = dealt(SPARKS, section * 8 + Math.floor(bar / 2), seed, themeSalt + 6)
  if (rests || bare || !sings || half === 0) {
    for (const spark of sparks) {
      const at = spark / 2 - (first ? 0 : BEATS)
      if (at >= 0 && at < BEATS) add('bells', 'bell', at + here() * 0.05, wide[Math.floor(here() * wide.length)]!, -1 - here() * 5, { pan: (here() - 0.5) * 1.4 })
    }
  }

  // ---------- Under a wave: hands on skin, low strings that walk, metal that ticks; the fourth bar holds its breath ----------
  const breath = bar % 4 === 3
  const steps = dealt(STEPS, section * 2 + row, seed, themeSalt + 7)
  if (!breath) for (const n of steps) add('pulse', 'hand', n / 2, 0, n === 0 ? 0 : -3 - here() * 3, { pan: (n % 2 ? 0.35 : -0.25) })
  const walk = [root < 36 ? root + 12 : root, ...voicing(classes, 52).slice(0, 3)]
  dealt(FIGURES, section + row, seed, themeSalt + 8).forEach((n, i) => {
    if (n >= 0 && !(breath && i > 3)) add('pulse', 'cello', i / 2, walk[n]!, (i === 0 ? -1 : -4) - here() * 2, { hold: 0.35, pan: i % 2 ? 0.3 : -0.3 })
  })
  if (here() < 0.75) add('works', 'plate', [1, 2.5, 3][Math.floor(here() * 3)]!, 0, -2 - here() * 4, { pan: 0.5 })
  if (!first || here() < 0.4) add('works', 'stone', [0.5, 1.5, 3.5][Math.floor(here() * 3)]!, 0, -4 - here() * 4, { pan: -0.5 })
  add('works', 'stone', 2, 0, -1 - here() * 2, { pan: 0.15 })
  // Two bars run and two rest.
  if (bar % 4 < 2) {
    const falls = choice(9)() < 0.5
    const gap = 3 + Math.floor(choice(12)() * 4)
    for (let i = 0; i < 16; i++) {
      if (i % 8 === gap || here() < 0.15) continue
      const turn = i % 8 < 5 ? i % 8 : 8 - (i % 8)
      add('run', 'bell', i / 4, wide[falls ? 4 - turn : turn]!, i % 4 === 0 ? 0 : -4 - here() * 3, { pan: ((i % 5) / 4 - 0.5) * 1.1 })
    }
  }

  // ---------- Drums: deep, with a bar of quiet in every phrase ----------
  if (!breath || theme === 'finale') {
    for (const at of dealt(DRUM_LINES, section, seed, themeSalt + 9)) add('drums', 'drum', at, 0, at === 0 ? 0 : -4 - here() * 2, { pan: (here() - 0.5) * 0.6 })
    add('drums', 'deep', 0, 0, -1)
  } else for (const [i, at] of [2, 2.5, 3, 3.25, 3.5, 3.75].entries()) add('drums', 'drum', at, 0, -12 + i * 1.8, { pan: i % 2 ? 0.3 : -0.3 })
  if (first && bar % 4 === 0) add('drums', 'timp', 0, nearest(classes[0], 41), -3)
  if (bar === BARS - 1 && !slow) add('drums', 'swell', 0, 0, -5)
  if (bar % 8 === 0) add(slow ? 'air' : 'drums', 'gong', 0, 0, slow ? -8 : -6)

  // Few lives left: a heart, slower than the drums.
  add('danger', 'deep', 0, 0, 0)
  add('danger', 'deep', 0.35, 0, -4)
  if (!breath) add('danger', 'deep', 2, 0, -2)
  return notes
}
