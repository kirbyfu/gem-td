// Writes the music, a bar at a time, from a seed: the same seed and bar always give the same notes. Knows nothing
// of time or sound; audio-music.ts plays it.
//
// Everything is a waltz in D major, which turns to B minor when there is trouble. A section is sixteen bars: two rows of four
// chords, two bars each, the second row ending open or at home. Every section draws its own chords, tune, figures and
// instruments, so a run of 40 minutes never plays the same one in a row, and nothing is one short loop.

export type Theme = 'calm' | 'wave' | 'boss' | 'finale' | 'won' | 'lost'
export const LAYERS = ['pad', 'air', 'bass', 'harp', 'melody', 'answer', 'pulse', 'works', 'run', 'drums', 'brass', 'danger'] as const
export type Layer = (typeof LAYERS)[number]
export type Voice = 'strings' | 'glass' | 'horn' | 'harp' | 'box' | 'chime' | 'glock' | 'bowed' | 'pizz' | 'bass' | 'timpani' | 'drum' | 'wood' | 'shaker' | 'triangle' | 'swell'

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

export const BARS = 16
export const BEATS = 3

/** Chords as a bass note and the pitch classes above it, all in D major and without C sharp, which rubs against the D of so many effects. */
const CHORDS = {
  D: [38, [2, 6, 9, 4]],
  Bm: [35, [11, 2, 6, 9]],
  G: [43, [7, 11, 2, 9]],
  Em: [40, [4, 7, 11, 2]],
  A: [45, [9, 2, 4, 11]],
  // D with F sharp below: leads on without coming home.
  F: [42, [6, 9, 2, 4]],
} as const satisfies Record<string, readonly [number, readonly number[]]>
type Chord = keyof typeof CHORDS

const PROGRESSIONS: Record<Theme, readonly (readonly [Chord, Chord, Chord, Chord])[]> = {
  calm: [['D', 'Bm', 'G', 'A'], ['G', 'D', 'Em', 'A'], ['D', 'F', 'G', 'D'], ['Bm', 'G', 'D', 'A'], ['Em', 'A', 'D', 'Bm'], ['G', 'A', 'F', 'Bm'], ['D', 'Em', 'F', 'G'], ['Bm', 'F', 'G', 'D']],
  wave: [['Bm', 'G', 'D', 'A'], ['Bm', 'Em', 'G', 'A'], ['Bm', 'D', 'Em', 'G'], ['Em', 'Bm', 'G', 'A'], ['Bm', 'A', 'G', 'A'], ['G', 'A', 'Bm', 'Em']],
  boss: [['Bm', 'Bm', 'G', 'G'], ['Bm', 'Em', 'G', 'A'], ['Bm', 'G', 'Em', 'Bm']],
  finale: [['Bm', 'G', 'D', 'A'], ['G', 'A', 'Bm', 'D'], ['Em', 'G', 'D', 'A'], ['Bm', 'D', 'G', 'A']],
  won: [['D', 'G', 'D', 'A'], ['G', 'D', 'G', 'A'], ['D', 'A', 'G', 'D']],
  lost: [['Bm', 'G', 'Em', 'Bm'], ['Bm', 'Em', 'G', 'Bm']],
}

/** Rhythms of a tune's two bars, as beats: long notes, few of them. */
const RHYTHMS = [[0, 2, 3], [0, 1, 2, 3], [0, 1.5, 2, 3], [1, 2, 3, 5], [0, 3, 4, 5], [0, 2, 2.5, 3], [0, 3], [0, 1, 3, 5]] as const
/** Harp accompaniments of two bars, as steps through the chord for each eighth note; -1 rests. */
const FIGURES = [
  [0, -1, 1, -1, 2, -1, 0, -1, 2, -1, 3, -1], [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, -1], [0, -1, 2, 3, -1, -1, 1, -1, 2, 3, -1, -1], [-1, -1, 1, 2, 3, -1, -1, -1, 1, 2, 3, -1], [0, -1, 2, -1, 3, -1, -1, 2, 1, -1, -1, -1],
] as const
/** The drive under a wave: a bar of eighth notes, plucked. */
const PULSES = [[0, 2, 1, 2, 3, 2], [0, -1, 2, 1, 3, 1], [0, 1, 2, 0, 1, 3], [0, 2, 3, -1, 2, 1], [0, 0, 2, 3, 2, 1]] as const
/** Bass rhythms for a bar, as [beat, on the fifth]. */
const BASS_LINES = [[[0, 0], [1.5, 0]], [[0, 0], [2, 1]], [[0, 0], [1, 0], [2.5, 1]], [[0, 0], [1.5, 1], [2.5, 0]]] as const
const DRUM_LINES = [[0, 1.5], [0, 1, 2.5], [0, 1.5, 2, 2.5], [0, 0.5, 1.5]] as const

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
const PENTATONIC = [0, 2, 4, 7, 9]
const step = (n: number): number => 62 + PENTATONIC[((n % 5) + 5) % 5]! + 12 * Math.floor(n / 5)

/** The notes of bar `bar` of a section, for every layer; the player leaves out those that are silent. */
export function compose(seed: number, section: number, bar: number, theme: Theme): Note[] {
  const themeSalt = Object.keys(PROGRESSIONS).indexOf(theme) * 100
  const row = Math.floor(bar / 8)
  const chords = dealt(PROGRESSIONS[theme], section * 2 + row, seed, themeSalt)
  // Trouble goes round without resting; the rest comes home at the end of a section.
  const name = bar >= 14 && (theme === 'calm' || theme === 'won') ? 'D' : bar >= 14 && theme === 'lost' ? 'Bm' : chords[Math.floor(bar / 2) % 4]!
  const [root, classes] = CHORDS[name]
  const first = bar % 2 === 0
  const notes: Note[] = []
  const add = (layer: Layer, voice: Voice, at: number, midi: number, db: number, more: Pick<Note, 'hold' | 'pan'> = {}): void => void notes.push({ at, layer, voice, midi, db, ...more })
  /** The same for a whole section, whichever bar asks. */
  const choice = (salt: number): (() => number) => random(seed, section, themeSalt + salt)
  /** Different in every bar. */
  const here = random(seed, section, themeSalt + 50 + bar)
  const slow = theme === 'calm' || theme === 'won' || theme === 'lost'
  const big = theme === 'finale' || theme === 'won'

  // ---------- Held: bowed strings, glasses above them, horns ----------
  if (first) {
    voicing(classes, 54).slice(0, 3).forEach((midi, i) => add('pad', 'strings', 0, midi, i === 0 ? 0 : -1.5, { hold: 6, pan: (i - 1) * 0.45 }))
    if (!slow) add('pad', 'strings', 0, root < 40 ? root + 12 : root, 0, { hold: 6 })
    const glasses = voicing(classes, 74)
    add('air', 'glass', 0, glasses[Math.floor(here() * 2)]!, 0, { hold: 6, pan: -0.5 })
    if (here() < 0.6) add('air', 'glass', 0, glasses[2]!, -3, { hold: 6, pan: 0.5 })
    voicing(classes, big ? 54 : 47).slice(0, 2).forEach((midi, i) => add('brass', 'horn', 0, midi, i === 0 ? 0 : -2, { hold: 5.5, pan: i * 0.3 - 0.15 }))
    // A sharp, the note that wants away, very high.
    add('danger', 'glass', 0, 82, -4, { hold: 6, pan: 0.2 })
  }

  // ---------- Bass: one note for a chord under the calm, a line under a wave ----------
  if (slow) {
    if (first) add('bass', 'bass', 0, root, 0)
    else if (choice(1)() < 0.4) add('bass', 'pizz', 0, root + 7 > 48 ? root - 5 : root + 7, -5)
  } else {
    for (const [at, fifth] of dealt(BASS_LINES, section, seed, themeSalt + 2)) add('bass', 'pizz', at, (root < 38 ? root + 12 : root) + (fifth ? 7 : 0), at === 0 ? 0 : -3)
    if (first) add('bass', 'bass', 0, root, -1)
  }

  // ---------- Tune: a phrase of four bars, its answer, something else, and the phrase again ----------
  const plan = choice(3)
  /** Now and then a section goes without, so that the tune is welcome when it comes back. */
  const sings = theme !== 'calm' || section === 0 || plan() > 0.25
  const phrase = Math.floor(bar / 4)
  const half = Math.floor(bar / 2) % 2
  const voice = (['box', 'box', 'chime', 'harp'] as const)[Math.floor(plan() * 4)]!
  const centre = (voice === 'box' ? 8 : 6) + (theme === 'lost' ? -2 : 0) + Math.floor(plan() * 2)
  // The second half of a phrase often rests, and the accompaniment is heard.
  const rests = half === 1 && (phrase === 0 || phrase === 2) && plan() < 0.6
  if (sings && !rests) {
    const motif = choice(10 + (phrase === 2 ? 2 : 0) + half)
    const rhythm = RHYTHMS[Math.floor(motif() * RHYTHMS.length)]!
    let at = centre + (phrase === 2 ? 2 : 0)
    rhythm.forEach((beat, i) => {
      // Mostly to the next step, now and then a leap, and always back towards the middle.
      const leap = motif() < 0.25 ? 2 : 1
      at += (motif() < 0.5 + (at - centre) * 0.15 ? -1 : 1) * leap
      const inBar = beat - (first ? 0 : BEATS)
      if (inBar < 0 || inBar >= BEATS) return
      let midi = step(at + (phrase === 1 && i === rhythm.length - 1 ? 1 : 0))
      // What falls on the bar belongs to its chord, but never on G, which would rub against the F sharp of the effects.
      if (inBar === 0 || i === rhythm.length - 1) {
        midi = classes.filter((c) => c !== 7).map((c) => nearest(c, midi)).reduce((best, m) => (Math.abs(m - midi) < Math.abs(best - midi) ? m : best))
      }
      const db = inBar === 0 ? 0 : inBar % 1 === 0 ? -2 : -3.5
      // Never quite on the beat, as a hand plays.
      const late = here() * 0.02
      add('melody', voice, inBar + late, midi, db - here(), { pan: 0.12 })
      if (big) add('melody', 'glock', inBar + late, midi + (midi < 81 ? 12 : 0), db - 9, { pan: 0.25 })
      // An echo from the other side.
      if (here() < 0.25 && inBar + 1 < BEATS) add('answer', voice === 'box' ? 'chime' : 'box', inBar + 1, midi, -9, { pan: -0.5 })
    })
  }
  // A long bowed tone answers where the tune rests.
  if (first && (rests || (!sings && phrase % 2 === 1))) add('answer', 'bowed', 0, nearest(classes[1 + Math.floor(here() * 2)]!, 73), -1, { pan: -0.35 })

  // ---------- Harp ----------
  const figure = dealt(FIGURES, section + row, seed, themeSalt + 6)
  const strings = [root < 40 ? root + 12 : root, ...voicing(classes, 57).slice(0, 3)]
  for (let i = 0; i < 6; i++) {
    const n = figure[i + (first ? 0 : 6)]!
    // The last bar of a section comes to rest.
    if (n >= 0 && !(slow && bar === BARS - 1 && i > 0)) add('harp', 'harp', i / 2 + here() * 0.015, strings[n]!, (i === 0 ? 0 : i % 2 === 0 ? -2 : -4) - here(), { pan: (n / 3 - 0.5) * 0.5 })
  }

  // ---------- Under a wave: plucked figures, the works of a clock, a music box that runs ----------
  const up = voicing(classes, 59)
  dealt(PULSES, section + row, seed, themeSalt + 7).forEach((n, i) => {
    if (n >= 0) add('pulse', i % 3 === 0 ? 'pizz' : 'harp', i / 2, up[n]!, i === 0 ? 0 : i === 3 ? -2 : -4 - here(), { pan: i % 2 ? 0.3 : -0.3 })
  })
  const wide = [...voicing(classes, 74), ...voicing(classes, 74).map((m) => m + 12)].slice(0, 6)
  const falls = choice(8)() < 0.5
  // Two bars run and two rest.
  if (bar % 4 < 2) {
    for (let i = 0; i < 12; i++) {
      const turn = i % 10 < 6 ? i % 10 : 10 - (i % 10)
      if (here() < 0.12) continue
      add('run', 'box', i / 4, wide[falls ? 5 - turn : turn]!, i % 4 === 0 ? 0 : -3 - here() * 2.5, { pan: ((i % 5) / 4 - 0.5) * 0.9 })
    }
  }
  add('works', 'drum', 0, 0, 0)
  for (let i = 0; i < 6; i++) {
    if (i % 2 === 1) add('works', 'shaker', i / 2, 0, -4 - here() * 3, { pan: 0.35 })
    if (i > 0 && here() < (i === 4 ? 0.9 : 0.2)) add('works', 'wood', i / 2, 0, i === 4 ? -3 : -9, { pan: -0.35 })
  }

  // ---------- Drums ----------
  for (const at of dealt(DRUM_LINES, section, seed, themeSalt + 9)) add('drums', 'drum', at, 0, at === 0 ? 0 : -4 - here(), { pan: (here() - 0.5) * 0.4 })
  if (first) add('drums', 'timpani', 0, root, -2)
  if (bar % 4 === 3) for (const at of [1.5, 2, 2.5]) add('drums', 'timpani', at, 38 + (at === 2.5 ? 7 : 0), -9 + at * 2, { pan: 0.1 })
  if (bar === BARS - 1 && !slow) add('drums', 'swell', 0, 0, -4)
  if (big && bar % 8 === 0) add('melody', 'triangle', 0, 0, -8, { pan: 0.4 })

  // Few lives left: a heart, not a clock.
  add('danger', 'drum', 0, 0, 0)
  add('danger', 'drum', 0.4, 0, -4)
  return notes
}
