// Placeholder sounds, synthesised on the spot. Milestone 3 replaces them.

/** 'blocked': not muted, but the browser has yet to let the page make sound, or has stopped it. */
export type SoundState = 'on' | 'off' | 'blocked'

const LOUDNESS = 0.9
/** Seconds of context time before the first sound: Chromium's compressor fades in from silence. */
const WARM_UP = 0.1
/** How long a sound waits for the browser, in ms. Later than this it no longer fits what is on screen. */
const PATIENCE = 1000
/** How many wait; `settle` drops those that have waited too long. */
const MOST_WAITING = 12

let context: AudioContext | undefined
let master: GainNode
let noise: AudioBuffer
let muted = false
/** True once the context really runs; `state` alone can say so before anything is rendered. */
let live = false
let waiting: { at: number; start: () => void }[] = []
let changed = (): void => {}
const lastPlayed = new Map<string, number>()

export const soundState = (): SoundState => (muted ? 'off' : live ? 'on' : 'blocked')

/** Starts sound with the first input of any kind, and again whenever the browser has stopped it. */
export function listen(onChange: () => void): void {
  changed = onChange
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
    addEventListener(type, (event) => {
      // A finger going down doesn't count as consent to play sound yet; lifting it does.
      if (type === 'pointerdown' && (event as PointerEvent).pointerType !== 'mouse') return
      unlock()
    }, { capture: true, passive: true })
  }
  document.addEventListener('visibilitychange', () => {
    if (context && !document.hidden) unlock()
  })
}

/** Only works during an input event that the browser accepts as consent. */
export function unlock(): void {
  if (live) return
  if (!context) build()
  // A refusal is not an error: the next input tries again.
  context!.resume().then(settle, () => {})
}

function build(): void {
  context = new AudioContext({ latencyHint: 'interactive' })
  context.onstatechange = settle
  const limiter = new DynamicsCompressorNode(context, { threshold: -14, ratio: 8, attack: 0.002, release: 0.15 })
  // The limiter lets the start of a loud crowd through; this rounds off what would clip.
  const ceiling = new WaveShaperNode(context, { curve: roundedCurve() })
  master = new GainNode(context, { gain: muted ? 0 : LOUDNESS })
  master.connect(limiter).connect(new GainNode(context, { gain: 1 / CURVE_RANGE })).connect(ceiling).connect(context.destination)
  noise = context.createBuffer(1, context.sampleRate, context.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
}

const CURVE_RANGE = 4
/** Straight up to 0.7, then bending towards 0.95. */
function roundedCurve(): Float32Array<ArrayBuffer> {
  return Float32Array.from({ length: 4097 }, (_, i) => {
    const x = (i / 2048 - 1) * CURVE_RANGE
    const over = Math.abs(x) - 0.7
    return over <= 0 ? x : Math.sign(x) * (0.7 + 0.25 * Math.tanh(over / 0.25))
  })
}

/** The context started or stopped: play what was waiting for it and tell the page. */
function settle(): void {
  const running = context!.state === 'running'
  if (running === live) return
  live = running
  if (live) {
    const oldest = performance.now() - PATIENCE
    for (const { at, start } of waiting) if (at >= oldest) start()
    waiting = []
  }
  changed()
}

export function setMuted(value: boolean): void {
  muted = value
  waiting = []
  if (context) master.gain.setTargetAtTime(value ? 0 : LOUDNESS, context.currentTime, 0.02)
  changed()
}

/** True if `name` may play again; keeps crowds of the same sound from piling up. */
function ready(name: string, gap: number): boolean {
  const now = context!.currentTime
  if (now - (lastPlayed.get(name) ?? -1) < gap) return false
  lastPlayed.set(name, now)
  return true
}

interface Voice { gain: number; length: number; delay?: number; pan?: number; attack?: number }

function envelope({ gain, length, delay = 0, pan = 0, attack = 0.003 }: Voice): { start: number; end: number; out: GainNode } {
  const start = Math.max(context!.currentTime, WARM_UP) + delay
  const end = start + length
  const out = new GainNode(context!, { gain: 0 })
  out.gain.setValueAtTime(0, start)
  out.gain.linearRampToValueAtTime(gain, start + attack)
  out.gain.exponentialRampToValueAtTime(0.0001, end)
  out.connect(new StereoPannerNode(context!, { pan })).connect(master)
  return { start, end, out }
}

function tone(from: number, to: number, type: OscillatorType, voice: Voice): void {
  const { start, end, out } = envelope(voice)
  const oscillator = new OscillatorNode(context!, { type, frequency: from })
  oscillator.frequency.setValueAtTime(from, start)
  oscillator.frequency.exponentialRampToValueAtTime(to, end)
  oscillator.connect(out)
  oscillator.start(start)
  oscillator.stop(end)
}

function hiss(from: number, to: number, type: BiquadFilterType, voice: Voice): void {
  const { start, end, out } = envelope(voice)
  const source = new AudioBufferSourceNode(context!, { buffer: noise, loop: true, loopStart: 0, loopEnd: 1 })
  const filter = new BiquadFilterNode(context!, { type, frequency: from, Q: 0.9 })
  filter.frequency.setValueAtTime(from, start)
  filter.frequency.exponentialRampToValueAtTime(to, end)
  source.connect(filter).connect(out)
  source.start(start, Math.random() * 0.9)
  source.stop(end)
}

const SCALE = [0, 3, 5, 7, 10]
const note = (step: number): number => 220 * 2 ** ((SCALE[step % 5]! + 12 * Math.floor(step / 5)) / 12)

function bell(frequency: number, voice: Voice): void {
  tone(frequency, frequency, 'sine', voice)
  tone(frequency * 2.76, frequency * 2.75, 'sine', { ...voice, gain: voice.gain * 0.3, length: voice.length * 0.4 })
}

/** An arpeggio of bells. */
function bells(steps: number[], from: number, voice: Voice, gap: number): void {
  steps.forEach((step, i) => bell(note(from + step), { ...voice, delay: (voice.delay ?? 0) + i * gap }))
}

// `type` is a gem type, 0 Amethyst to 7 Topaz; `quality` 0 to 5; `pan` -1 to 1.
const sounds = {
  hover(): void {
    if (ready('hover', 0.03)) tone(900, 820, 'sine', { gain: 0.05, length: 0.03 })
  },
  click(): void {
    if (ready('click', 0.03)) tone(620, 480, 'triangle', { gain: 0.35, length: 0.07 })
  },
  refuse(): void {
    if (!ready('refuse', 0.08)) return
    tone(440, 370, 'triangle', { gain: 0.8, length: 0.13 })
    tone(330, 262, 'triangle', { gain: 0.8, length: 0.2, delay: 0.1 })
  },
  place(quality: number, type: number, pan: number): void {
    if (!ready('place', 0.02)) return
    tone(150, 48, 'sine', { gain: 0.8, length: 0.2, pan })
    hiss(1800, 300, 'lowpass', { gain: 0.6, length: 0.12, pan })
    bell(note(5 + quality * 2 + (type % 3)), { gain: 0.32, length: 0.7, delay: 0.03, pan })
  },
  /** The gem number `index` of this moment turns to rock. */
  rock(index: number): void {
    hiss(900 - Math.min(index, 8) * 60, 160, 'lowpass', { gain: 1.1, length: 0.28, delay: index * 0.05 })
  },
  keep(quality: number): void {
    if (ready('keep', 0.05)) bells([0, 2, 4], 5 + quality, { gain: 0.2, length: 1.2 }, 0.05)
  },
  combine(quality: number): void {
    if (!ready('combine', 0.05)) return
    hiss(400, 5000, 'bandpass', { gain: 0.18, length: 0.3, attack: 0.25 })
    bells([0, 2, 3, 5, 7], 5 + quality * 2, { gain: 0.2, length: 1.6, delay: 0.24 }, 0.045)
  },
  downgrade(): void {
    if (ready('downgrade', 0.05)) bells([4, 2, 0], 5, { gain: 0.24, length: 0.8 }, 0.08)
  },
  special(): void {
    if (!ready('special', 0.1)) return
    hiss(300, 7000, 'bandpass', { gain: 0.25, length: 0.45, attack: 0.4 })
    tone(82, 41, 'sine', { gain: 0.8, length: 0.9, delay: 0.4 })
    bells([0, 2, 4, 5, 7, 9], 7, { gain: 0.2, length: 2.2, delay: 0.4 }, 0.03)
  },
  upgrade(): void {
    if (!ready('upgrade', 0.05)) return
    hiss(3500, 7000, 'bandpass', { gain: 0.3, length: 0.09 })
    bells([0, 3, 5, 8], 8, { gain: 0.22, length: 1.1, delay: 0.05 }, 0.055)
  },
  clear(): void {
    if (ready('clear', 0.03)) hiss(1200, 260, 'lowpass', { gain: 1.1, length: 0.22 })
  },
  chances(): void {
    if (ready('chances', 0.05)) bells([0, 1, 2, 3], 10, { gain: 0.22, length: 0.5 }, 0.06)
  },
  wave(): void {
    if (!ready('wave', 0.2)) return
    tone(220, 208, 'sawtooth', { gain: 0.3, length: 1.3, attack: 0.15 })
    tone(330, 312, 'sawtooth', { gain: 0.2, length: 1.3, attack: 0.2 })
    tone(60, 36, 'sine', { gain: 0.6, length: 0.7 })
  },
  finale(): void {
    if (!ready('finale', 0.5)) return
    for (const [i, frequency] of [110, 165, 220, 277].entries()) tone(frequency, frequency * 0.97, 'sawtooth', { gain: 0.24, length: 2.4, attack: 0.3, delay: i * 0.18 })
    tone(55, 28, 'sine', { gain: 0.8, length: 1.8 })
  },
  waveEnd(): void {
    if (ready('waveEnd', 0.2)) bells([0, 2, 4, 5], 5, { gain: 0.2, length: 0.9 }, 0.09)
  },
  fire(type: number, quality: number, pan: number): void {
    if (!ready(`fire${type}`, 0.055)) return
    const gain = 0.17 + quality * 0.015
    if (type === 0) tone(1700, 600, 'triangle', { gain, length: 0.13, pan })
    else if (type === 1) tone(1100, 1500, 'sine', { gain: gain * 0.8, length: 0.06, pan })
    else if (type === 2) {
      tone(2600, 2100, 'sine', { gain: gain * 0.7, length: 0.12, pan })
      tone(300, 180, 'triangle', { gain, length: 0.07, pan })
    }
    else if (type === 3) tone(420, 640, 'triangle', { gain, length: 0.09, pan })
    else if (type === 4) tone(700, 880, 'sine', { gain: gain * 0.7, length: 0.14, attack: 0.03, pan })
    else if (type === 5) tone(300, 110, 'sawtooth', { gain, length: 0.11, pan })
    else if (type === 6) tone(1300, 1900, 'sine', { gain, length: 0.1, pan })
    else hiss(6000, 1400, 'bandpass', { gain: gain * 2, length: 0.1, pan })
  },
  hit(type: number, pan: number): void {
    if (type === 5) {
      if (ready('burst', 0.07)) hiss(1300, 160, 'lowpass', { gain: 0.5, length: 0.2, pan })
    }
    else if (ready('hit', 0.045)) hiss(3200, 1500, 'bandpass', { gain: 0.35, length: 0.05, pan })
  },
  crit(pan: number): void {
    if (!ready('crit', 0.09)) return
    tone(1900, 950, 'square', { gain: 0.09, length: 0.08, pan })
    hiss(5200, 2400, 'bandpass', { gain: 0.3, length: 0.09, pan })
  },
  stun(pan: number): void {
    if (!ready('stun', 0.12)) return
    tone(520, 390, 'triangle', { gain: 0.17, length: 0.22, pan })
    tone(526, 380, 'triangle', { gain: 0.15, length: 0.3, delay: 0.05, pan })
  },
  storm(pan: number): void {
    if (ready('storm', 0.25)) hiss(700, 2600, 'bandpass', { gain: 0.35, length: 0.35, attack: 0.08, pan })
  },
  gold(): void {
    if (ready('gold', 0.06)) bells([0, 2], 15, { gain: 0.24, length: 0.4 }, 0.07)
  },
  /** A tower gained a level. */
  level(): void {
    if (ready('level', 0.2)) bells([0, 4], 12, { gain: 0.1, length: 0.5 }, 0.06)
  },
  /** Pitch climbs with the kill streak. */
  death(big: number, streak: number, pan: number): void {
    if (big) {
      tone(90, 26, 'sine', { gain: 0.9, length: 1.1 })
      hiss(2500, 80, 'lowpass', { gain: 0.9, length: 0.9 })
    }
    if (ready('death', 0.04)) bell(note(5 + Math.min(streak, 14)), { gain: 0.16, length: 0.3, pan })
  },
  leak(): void {
    if (!ready('leak', 0.08)) return
    tone(620, 180, 'sawtooth', { gain: 0.5, length: 0.45 })
    tone(75, 40, 'sine', { gain: 0.6, length: 0.5 })
  },
  scored(): void {
    if (ready('scored', 1)) bells([0, 2, 4, 5, 7, 9, 10], 5, { gain: 0.22, length: 2 }, 0.13)
  },
  lost(): void {
    if (ready('lost', 1)) [9, 7, 5, 2, 0].forEach((step, i) => tone(note(step) / 2, note(step) / 2.1, 'triangle', { gain: 0.3, length: 1.1, delay: i * 0.22 }))
  },
}

type Sounds = typeof sounds

/** The sounds by name. One asked for before the browser allows sound waits for it briefly. */
export const play = Object.fromEntries(Object.entries(sounds).map(([name, sound]) => [name, (...values: number[]) => {
  if (muted) return
  const start = (): void => (sound as (...values: number[]) => void)(...values)
  if (live) return start()
  // A battle asks for hundreds a second.
  if (waiting.length >= MOST_WAITING) waiting.shift()
  waiting.push({ at: performance.now(), start })
}])) as unknown as Sounds
