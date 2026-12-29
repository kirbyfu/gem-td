// Placeholder sounds, synthesised on the spot. Milestone 3 replaces them.

let context: AudioContext | undefined
let master: GainNode
let noise: AudioBuffer
let muted = false
const lastPlayed = new Map<string, number>()

/** Browsers only allow sound after a click or a key press. */
export function unlock(): void {
  if (context) {
    void context.resume()
    return
  }
  context = new AudioContext({ latencyHint: 'interactive' })
  const limiter = new DynamicsCompressorNode(context, { threshold: -14, ratio: 8, attack: 0.002, release: 0.15 })
  master = new GainNode(context, { gain: muted ? 0 : 0.7 })
  master.connect(limiter).connect(context.destination)
  noise = context.createBuffer(1, context.sampleRate, context.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
}

export function setMuted(value: boolean): void {
  muted = value
  if (context) master.gain.setTargetAtTime(value ? 0 : 0.7, context.currentTime, 0.02)
}

/** True if `name` may play again; keeps crowds of the same sound from piling up. */
function ready(name: string, gap: number): boolean {
  if (!context || muted) return false
  const now = context.currentTime
  if (now - (lastPlayed.get(name) ?? -1) < gap) return false
  lastPlayed.set(name, now)
  return true
}

interface Voice { gain: number; length: number; delay?: number; pan?: number; attack?: number }

function envelope({ gain, length, delay = 0, pan = 0, attack = 0.003 }: Voice): { start: number; end: number; out: GainNode } {
  const start = context!.currentTime + delay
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

export const play = {
  hover(): void {
    if (ready('hover', 0.03)) tone(900, 820, 'sine', { gain: 0.03, length: 0.03 })
  },
  click(): void {
    if (ready('click', 0.03)) tone(620, 480, 'triangle', { gain: 0.14, length: 0.06 })
  },
  refuse(): void {
    if (!ready('refuse', 0.08)) return
    tone(190, 150, 'triangle', { gain: 0.25, length: 0.1 })
    tone(150, 120, 'triangle', { gain: 0.25, length: 0.14, delay: 0.09 })
  },
  place(cut: number, family: number, pan: number): void {
    if (!ready('place', 0.02)) return
    tone(150, 48, 'sine', { gain: 0.8, length: 0.2, pan })
    hiss(1800, 300, 'lowpass', { gain: 0.3, length: 0.12, pan })
    bell(note(5 + cut * 2 + (family % 3)), { gain: 0.16, length: 0.7, delay: 0.03, pan })
  },
  slag(index: number): void {
    if (context && !muted) hiss(700 - index * 60, 120, 'lowpass', { gain: 0.4, length: 0.28, delay: index * 0.05 })
  },
  keep(cut: number): void {
    if (!ready('keep', 0.05)) return
    ;[0, 2, 4].forEach((step, i) => bell(note(5 + step + cut), { gain: 0.2, length: 1.2, delay: i * 0.05 }))
  },
  merge(cut: number): void {
    if (!ready('merge', 0.05)) return
    hiss(400, 5000, 'bandpass', { gain: 0.18, length: 0.3, attack: 0.25 })
    ;[0, 2, 3, 5, 7].forEach((step, i) => bell(note(5 + step + cut * 2), { gain: 0.2, length: 1.6, delay: 0.24 + i * 0.045 }))
  },
  clear(): void {
    if (ready('clear', 0.03)) hiss(900, 200, 'lowpass', { gain: 0.45, length: 0.22 })
  },
  level(): void {
    if (ready('level', 0.05)) [0, 1, 2, 3].forEach((step, i) => bell(note(10 + step), { gain: 0.14, length: 0.5, delay: i * 0.06 }))
  },
  wave(): void {
    if (!ready('wave', 0.2)) return
    tone(110, 104, 'sawtooth', { gain: 0.16, length: 1.3, attack: 0.15 })
    tone(165, 156, 'sawtooth', { gain: 0.1, length: 1.3, attack: 0.2 })
    tone(60, 36, 'sine', { gain: 0.7, length: 0.7 })
  },
  waveEnd(): void {
    if (ready('waveEnd', 0.2)) [0, 2, 4, 5].forEach((step, i) => bell(note(5 + step), { gain: 0.15, length: 0.9, delay: i * 0.09 }))
  },
  fire(family: number, cut: number, pan: number): void {
    if (!ready(`fire${family}`, 0.055)) return
    const gain = 0.07 + cut * 0.015
    if (family === 0) tone(300, 110, 'sawtooth', { gain, length: 0.11, pan })
    else if (family === 1) tone(1300, 1900, 'sine', { gain, length: 0.1, pan })
    else if (family === 2) tone(420, 640, 'triangle', { gain, length: 0.09, pan })
    else if (family === 3) hiss(6000, 1400, 'bandpass', { gain: gain * 1.6, length: 0.1, pan })
    else if (family === 4) tone(120, 42, 'sine', { gain: gain * 4, length: 0.22, pan })
    else tone(1700, 600, 'triangle', { gain, length: 0.12, pan })
  },
  hit(family: number, pan: number): void {
    if (family === 0 && ready('burst', 0.07)) hiss(1300, 160, 'lowpass', { gain: 0.22, length: 0.2, pan })
    else if (family === 4 && ready('heavy', 0.07)) hiss(500, 90, 'lowpass', { gain: 0.35, length: 0.2, pan })
    else if (ready('hit', 0.045)) hiss(3200, 1500, 'bandpass', { gain: 0.06, length: 0.04, pan })
  },
  /** Pitch climbs with the kill streak. */
  death(kind: number, streak: number, pan: number): void {
    if (kind === 5) {
      tone(90, 26, 'sine', { gain: 0.9, length: 1.1 })
      hiss(2500, 80, 'lowpass', { gain: 0.5, length: 0.9 })
    }
    if (ready('death', 0.04)) bell(note(5 + Math.min(streak, 14)), { gain: 0.1, length: 0.3, pan })
  },
  leak(): void {
    if (!ready('leak', 0.08)) return
    tone(240, 70, 'sawtooth', { gain: 0.3, length: 0.45 })
    tone(75, 40, 'sine', { gain: 0.8, length: 0.5 })
  },
  won(): void {
    if (ready('won', 1)) [0, 2, 4, 5, 7, 9, 10].forEach((step, i) => bell(note(5 + step), { gain: 0.22, length: 2, delay: i * 0.13 }))
  },
  lost(): void {
    if (ready('lost', 1)) [9, 7, 5, 2, 0].forEach((step, i) => tone(note(step) / 2, note(step) / 2.1, 'triangle', { gain: 0.3, length: 1.1, delay: i * 0.22 }))
  },
}
