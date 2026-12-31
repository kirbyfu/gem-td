// Writes the music, a bar at a time, from a seed: the same seed and bar always give the same notes. Knows nothing
// of time or sound; audio-music.ts plays it.
//
// A section is eight bars with four chords of two bars each. Every section draws its own chords, tune, figures and
// instruments, so a run of 40 minutes never plays the same one in a row, and nothing is one short loop.

export type Theme = 'calm' | 'wave' | 'boss' | 'finale' | 'won' | 'lost'
export const LAYERS = ['pad', 'bass', 'melody', 'pulse', 'beat', 'run', 'drums', 'growl', 'choir', 'danger'] as const
export type Layer = (typeof LAYERS)[number]
export type Voice = 'pad' | 'bass' | 'celeste' | 'mallet' | 'string' | 'kick' | 'drum' | 'shaker' | 'pebble' | 'tick' | 'swell' | 'growl' | 'choir' | 'shiver'

export interface Note {
  /** Beats from the start of the bar. */
  at: number
  layer: Layer
  voice: Voice
  /** MIDI number; 0 for sounds without a pitch. */
  midi: number
  db: number
  /** Beats that a held note lasts. */
  hold?: number
  pan?: number
}

export const BARS = 8
export const BEATS = 4

/**
 * Chords as a bass note and the pitch classes above it. All in D minor, and without E, the one note that rubs
 * against the F that so many effects play.
 */
const CHORDS = {
  Dm: [38, [2, 5, 9, 0]],
  F: [41, [5, 9, 0, 7]],
  Gm: [43, [7, 10, 2, 5]],
  Am: [45, [9, 0, 7, 2]],
  Bb: [34, [10, 2, 5, 9]],
  C: [36, [0, 7, 2, 5]],
} as const satisfies Record<string, readonly [number, readonly number[]]>
type Chord = keyof typeof CHORDS

const PROGRESSIONS: Record<Theme, readonly (readonly [Chord, Chord, Chord, Chord])[]> = {
  calm: [
    ['Dm', 'F', 'C', 'Gm'], ['F', 'C', 'Dm', 'Bb'], ['Bb', 'F', 'C', 'Dm'], ['Dm', 'Am', 'Bb', 'C'],
    ['F', 'Am', 'Dm', 'C'], ['Gm', 'Dm', 'F', 'C'], ['Bb', 'C', 'Am', 'Dm'], ['F', 'Bb', 'Gm', 'C'],
  ],
  wave: [['Dm', 'Dm', 'Bb', 'C'], ['Dm', 'F', 'Gm', 'Am'], ['Dm', 'C', 'Bb', 'C'], ['Dm', 'Am', 'Bb', 'Gm'], ['Gm', 'Dm', 'Bb', 'Am'], ['Dm', 'Bb', 'F', 'C']],
  boss: [['Dm', 'Dm', 'Bb', 'Bb'], ['Dm', 'Gm', 'Bb', 'C'], ['Dm', 'Bb', 'Gm', 'Am']],
  finale: [['Dm', 'Bb', 'F', 'C'], ['Bb', 'C', 'Dm', 'F'], ['Gm', 'Bb', 'F', 'C'], ['Dm', 'F', 'Bb', 'C']],
  won: [['F', 'Bb', 'F', 'C'], ['F', 'C', 'Bb', 'F']],
  lost: [['Dm', 'Bb', 'Gm', 'Dm'], ['Dm', 'Gm', 'Bb', 'Dm']],
}

/** Rhythms of a tune's two bars, as beats. */
const RHYTHMS = [
  [0, 1.5, 3, 4], [0, 1, 2, 4.5, 6], [0.5, 1, 2.5, 4], [0, 3, 4, 5.5], [0, 2, 3, 3.5, 4], [1, 2, 4, 5, 6.5], [0, 0.5, 1, 4], [0, 2.5, 5],
] as const
/** Figures of the pulse, as steps through the chord for each eighth note; -1 rests. */
const FIGURES = [
  [0, 2, 1, 2, 3, 2, 1, 2], [0, -1, 2, 1, -1, 2, 3, -1], [0, 1, 2, 3, 2, 1, 2, -1], [0, 2, -1, 2, 0, 3, -1, 2], [0, 0, 2, 0, 0, 3, 2, 1], [0, 3, 2, -1, 1, 2, 3, 2],
] as const
/** Bass rhythms for a bar, as [beat, on the fifth]. */
const BASS_LINES = [
  [[0, 0], [1.5, 0], [2.5, 0]], [[0, 0], [2, 1], [3.5, 0]], [[0, 0], [0.5, 0], [2, 0], [3, 1]], [[0, 0], [1.5, 0], [3, 1]],
] as const
const DRUM_LINES = [[0, 1.5, 3], [0, 2.5, 3.5], [0, 1.5, 2.5, 3.5], [0, 0.75, 1.5, 3]] as const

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
/** Goes through all of `list` in a new order each time, never the same twice in a row. */
function dealt<T>(list: readonly T[], section: number, seed: number, salt: number): T {
  const round = Math.floor(section / list.length)
  const deal = (n: number): number[] => shuffled(list.length, random(seed, salt, n))
  const order = deal(round)
  if (round > 0 && list.length > 1) {
    // Settle the seam with the round before, whose own first two may have been swapped for the same reason.
    const before = deal(round - 1).at(-1)
    if (list.length > 2 && order[0] === before) [order[0], order[1]] = [order[1]!, order[0]!]
  }
  return list[order[section % list.length]!]!
}

/** The note of a pitch class nearest to a MIDI number. */
const nearest = (pitchClass: number, to: number): number => to + ((((pitchClass - to) % 12) + 18) % 12) - 6
/** The chord's notes upwards from `low`. */
function voicing(classes: readonly number[], low: number): number[] {
  return classes.map((c) => low + ((((c - low) % 12) + 12) % 12)).sort((a, b) => a - b)
}
const PENTATONIC = [0, 3, 5, 7, 10]
const step = (n: number): number => 62 + PENTATONIC[((n % 5) + 5) % 5]! + 12 * Math.floor(n / 5)

/** The notes of bar `bar` of a section, for every layer; the player leaves out those that are silent. */
export function compose(seed: number, section: number, bar: number, theme: Theme): Note[] {
  const themeSalt = Object.keys(PROGRESSIONS).indexOf(theme) * 100
  const chords = dealt(PROGRESSIONS[theme], section, seed, themeSalt)
  const [root, classes] = CHORDS[chords[Math.floor(bar / 2)]!]
  const first = bar % 2 === 0
  const notes: Note[] = []
  const add = (layer: Layer, voice: Voice, at: number, midi: number, db: number, more: Pick<Note, 'hold' | 'pan'> = {}): void => void notes.push({ at, layer, voice, midi, db, ...more })
  /** The same for a whole section, whichever bar asks. */
  const choice = (salt: number): (() => number) => random(seed, section, themeSalt + salt)
  /** Different in every bar. */
  const here = random(seed, section, themeSalt + 50 + bar)
  const big = theme === 'finale' || theme === 'won'

  if (first) {
    const held = voicing(classes, 53)
    held.forEach((midi, i) => add('pad', 'pad', 0, midi, i === 0 ? 0 : -1.5, { hold: 8, pan: (i / 3 - 0.5) * 0.7 }))
    voicing(classes, big ? 60 : 55).slice(0, 3).forEach((midi, i) => add('choir', 'choir', 0, midi, -1, { hold: 8, pan: (i - 1) * 0.35 }))
    add('growl', 'growl', 0, root < 38 ? root + 12 : root, 0, { hold: 8 })
    add('danger', 'shiver', 0, 81, 0, { hold: 8 })
  }

  // ---------- Bass: long notes under the calm, a line under a wave ----------
  if (theme === 'calm' || theme === 'won' || theme === 'lost') {
    if (first) add('bass', 'bass', 0, root, 0)
    else if (choice(1)() < 0.5) add('bass', 'bass', 2, root + 7, -5)
  } else {
    for (const [at, fifth] of dealt(BASS_LINES, section, seed, themeSalt + 2)) add('bass', 'bass', at, root + (fifth ? 7 : 0), at === 0 ? 0 : -3)
  }

  // ---------- Tune: a phrase, its answer, something else, and the phrase again ----------
  const plan = choice(3)
  /** Now and then a section goes without, so that the tune is welcome when it comes back. */
  const sings = theme !== 'calm' || section === 0 || plan() > 0.22
  const sparse = plan() < 0.45
  const phrase = Math.floor(bar / 2)
  if (sings && !(sparse && phrase % 2 === 1)) {
    const other = phrase === 2
    const motif = choice(other ? 5 : 4)
    const rhythm = RHYTHMS[Math.floor(motif() * RHYTHMS.length)]!
    const voice: Voice = theme === 'calm' && plan() < 0.3 ? 'string' : 'celeste'
    const centre = (theme === 'lost' ? 3 : big ? 8 : 5) + Math.floor(plan() * 3)
    let at = centre
    rhythm.forEach((beat, i) => {
      // Mostly to the next step, now and then a leap, and always back towards the middle.
      const leap = motif() < 0.25 ? 2 : 1
      at += (motif() < 0.5 + (at - centre) * 0.15 ? -1 : 1) * leap
      const answer = phrase === 1 && i >= rhythm.length - 2 ? 1 : phrase === 3 && i === rhythm.length - 1 ? -1 : 0
      const inBar = beat - (first ? 0 : BEATS)
      if (inBar < 0 || inBar >= BEATS) return
      let midi = step(at + answer)
      if (inBar % 2 === 0 || i === rhythm.length - 1) {
        midi = classes.map((c) => nearest(c, midi)).reduce((best, m) => (Math.abs(m - midi) < Math.abs(best - midi) ? m : best))
      }
      add('melody', voice, inBar, midi, inBar % 1 === 0 ? 0 : -2.5, { pan: 0.15 + (here() - 0.5) * 0.3 })
      // An echo from the other side.
      if (here() < 0.35 && inBar + 0.75 < BEATS) add('melody', voice, inBar + 0.75, midi, -10, { pan: -0.5 })
    })
  }

  // ---------- Pulse and running figures ----------
  const up = voicing(classes, 62)
  dealt(FIGURES, section, seed, themeSalt + 6).forEach((n, i) => {
    if (n >= 0) add('pulse', 'mallet', i / 2, up[n]!, i % 4 === 0 ? 0 : i % 2 === 0 ? -2.5 : -4.5, { pan: i % 2 ? 0.3 : -0.3 })
  })
  const run = choice(7)
  const falls = run() < 0.5
  const wide = [...voicing(classes, 69), ...voicing(classes, 69).map((m) => m + 12)].slice(0, 6)
  for (let i = 0; i < 16; i++) {
    const turn = i % 10 < 6 ? i % 10 : 10 - (i % 10)
    if ((i + bar) % 8 === 7) continue
    add('run', 'string', i / 4, wide[falls ? 5 - turn : turn]!, i % 4 === 0 ? 0 : -3.5 - here() * 2, { pan: ((i % 5) / 4 - 0.5) * 0.9 })
  }

  // ---------- Stones and drums ----------
  const taps = choice(8)
  const swung = taps() < 0.5
  add('beat', 'kick', 0, 0, 0)
  add('beat', 'kick', swung ? 2.5 : 2, 0, -3)
  for (let i = 0; i < 8; i++) {
    if (i % 2 === 1) add('beat', 'shaker', i / 2, 0, -3 - here() * 2, { pan: 0.35 })
    if (here() < (i % 4 === 2 ? 0.95 : 0.22)) add('beat', 'pebble', i / 2, 0, i % 4 === 2 ? 0 : -8, { pan: -0.35 })
  }
  if (bar === BARS - 1) add('beat', 'swell', 0, 0, 0)
  for (const at of dealt(DRUM_LINES, section, seed, themeSalt + 9)) add('drums', 'drum', at, 0, at === 0 ? 0 : -4, { pan: (here() - 0.5) * 0.4 })
  if (bar % 4 === 3) for (const at of [3.25, 3.5, 3.75]) add('drums', 'drum', at, 0, -9 + at, { pan: at - 3.5 })

  for (let beat = 0; beat < BEATS; beat++) add('danger', 'tick', beat + 0.5, 0, beat % 2 ? -4 : 0, { pan: beat % 2 ? 0.2 : -0.2 })
  return notes
}
