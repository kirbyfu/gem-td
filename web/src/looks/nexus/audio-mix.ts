// The mixing desk: every sound goes through one of its buses, and through the hall of stone, to a limiter that never clips.
import type { Volume } from '../../look'
import { recording, type Clip, type Recording } from './audio-bank'

/** Seconds of context time before the first sound: Chromium's compressor fades in from silence. */
const WARM_UP = 0.1
const LOUDNESS = 0.9

/** Attacks and hits go through `battle`, the player's own actions and big events through `moments`. */
export type Bus = 'battle' | 'moments' | 'ui'
/** How much of each bus is heard from the walls. */
const WET: Record<Bus, number> = { battle: 0.26, moments: 0.42, ui: 0.06 }
/** Loudness of the hall when nothing happens, in dB: just above silence. */
const STILL = -37

export const gainOf = (db: number): number => 10 ** (db / 20)

interface Playing { db?: number; rate?: number; pan?: number; delay?: number; bus?: Bus }

export class Mix {
  readonly context: BaseAudioContext
  /** Music goes in here. */
  readonly music: GainNode
  private readonly master: GainNode
  private readonly volumes: Record<Volume, GainNode>
  private readonly buses: Record<Bus, AudioNode>
  private readonly musicDuck: GainNode
  private readonly battleDuck: GainNode
  private readonly near: GainNode
  private readonly air: BiquadFilterNode
  private readonly battleRoom: GainNode
  private ambience: GainNode | undefined
  private duckedTo = 1
  private duckedUntil = 0

  constructor(context: BaseAudioContext, muted: boolean, volumes: Readonly<Record<Volume, number>>) {
    this.context = context
    const gain = (value = 1): GainNode => new GainNode(context, { gain: value })
    const limiter = new DynamicsCompressorNode(context, { threshold: -12, ratio: 8, attack: 0.002, release: 0.18 })
    // The limiter lets the start of a loud crowd through; this rounds off what would clip.
    const ceiling = new WaveShaperNode(context, { curve: roundedCurve() })
    this.master = gain(muted ? 0 : LOUDNESS)
    this.master.connect(limiter).connect(gain(1 / CURVE_RANGE)).connect(ceiling).connect(context.destination)

    this.volumes = { music: gain(taper(volumes.music)), effects: gain(taper(volumes.effects)) }
    this.volumes.music.connect(this.master)
    this.volumes.effects.connect(this.master)
    this.musicDuck = gain()
    this.musicDuck.connect(this.volumes.music)
    this.music = gain(1.15)
    this.music.connect(this.musicDuck)

    const room = new ConvolverNode(context, { buffer: walls(context, 1.9, 3400, 11) })
    room.connect(this.volumes.effects)
    this.battleDuck = gain()
    this.near = gain()
    this.air = new BiquadFilterNode(context, { type: 'lowpass', frequency: 16000, Q: -3 })
    this.battleRoom = gain(WET.battle)
    this.battleDuck.connect(this.near).connect(this.air).connect(this.volumes.effects)
    this.battleDuck.connect(this.battleRoom).connect(room)
    const moments = gain()
    const ui = gain()
    for (const [bus, wet] of [[moments, WET.moments], [ui, WET.ui]] as const) {
      bus.connect(this.volumes.effects)
      bus.connect(gain(wet)).connect(room)
    }
    this.buses = { battle: this.battleDuck, moments, ui }
  }

  get now(): number { return Math.max(this.context.currentTime, WARM_UP) }

  mute(muted: boolean): void { this.master.gain.setTargetAtTime(muted ? 0 : LOUDNESS, this.context.currentTime, 0.02) }
  setVolume(which: Volume, value: number): void {
    this.volumes[which].gain.setTargetAtTime(taper(value), this.context.currentTime, 0.02)
  }

  /** The battle seen from close by is louder and brighter, and less of it comes from the walls; 0 is the whole board, 1 as near as it gets. */
  closeness(value: number): void {
    const { currentTime } = this.context
    this.near.gain.setTargetAtTime(gainOf(-1 + 3 * value), currentTime, 0.15)
    this.air.frequency.setTargetAtTime(9000 + 9000 * value, currentTime, 0.15)
    this.battleRoom.gain.setTargetAtTime(WET.battle * (1 - 0.55 * value), currentTime, 0.15)
  }

  /** Makes room for a big moment: music and battle go down to `depth` for `hold` seconds, then come back slowly. */
  duck(depth: number, hold: number, back = 0.5): void {
    const { now } = this
    const until = now + hold
    // A small moment doesn't lift what a bigger one holds down.
    if (now < this.duckedUntil && depth > this.duckedTo) return
    this.duckedTo = depth
    this.duckedUntil = until
    for (const [node, to] of [[this.musicDuck, depth], [this.battleDuck, Math.sqrt(depth)]] as const) {
      node.gain.cancelScheduledValues(now)
      node.gain.setTargetAtTime(to, now, 0.025)
      node.gain.setTargetAtTime(1, until, back)
    }
  }

  /** The hum of the hall, under the music and as loud as that is set. */
  stillness(on: boolean): void {
    const { now } = this
    if (!this.ambience) {
      const still = recording('room')
      if (!on || !still) return
      // The music comes from farther back in the hall than the battle. Built with its first note, as it is long.
      const { context } = this
      this.music.connect(new GainNode(context, { gain: 0.8 })).connect(new ConvolverNode(context, { buffer: walls(context, 3.6, 2400, 23) })).connect(this.musicDuck)
      this.ambience = new GainNode(this.context, { gain: 0 })
      const source = this.loop(still)
      source.connect(this.ambience).connect(this.volumes.music)
      source.start(now, still.start)
    }
    this.ambience.gain.setTargetAtTime(on ? gainOf(STILL) : 0, now, on ? 1.5 : 0.15)
  }

  /** Plays a clip and answers when it ends, or 0 when it hasn't been loaded: late is worse than never. */
  play(name: Clip, { db = 0, rate = 1, pan = 0, delay = 0, bus = 'moments' }: Playing = {}): number {
    const found = recording(name)
    if (!found) return 0
    const start = this.now + delay
    const out = new GainNode(this.context, { gain: gainOf(db) })
    const source = this.source(found, rate)
    source.connect(out)
    if (pan === 0) out.connect(this.buses[bus])
    else out.connect(new StereoPannerNode(this.context, { pan })).connect(this.buses[bus])
    source.start(start, found.start, found.length)
    return start + found.length / rate
  }

  /** A loop of a clip, not yet started. */
  loop(found: Recording, rate = 1): AudioBufferSourceNode {
    const source = this.source(found, rate)
    source.loop = true
    source.loopStart = found.start
    source.loopEnd = found.start + found.length
    return source
  }

  source({ buffer }: Recording, rate = 1): AudioBufferSourceNode {
    return new AudioBufferSourceNode(this.context, { buffer, playbackRate: rate })
  }

  bus(name: Bus): AudioNode { return this.buses[name] }

  /** A plain tone, for the few sounds that must answer even before the files are here. */
  tone(frequency: number, db: number, length: number, pan = 0): void {
    const { now } = this
    const out = new GainNode(this.context, { gain: 0 })
    out.gain.setValueAtTime(0, now)
    out.gain.linearRampToValueAtTime(gainOf(db), now + 0.003)
    out.gain.exponentialRampToValueAtTime(0.0001, now + length)
    const source = new OscillatorNode(this.context, { type: 'sine', frequency })
    source.connect(out).connect(new StereoPannerNode(this.context, { pan })).connect(this.buses.ui)
    source.start(now)
    source.stop(now + length)
  }
}

/** The slider's 0.8 is the mix as it was made; the ear hears equal steps in it. */
const taper = (value: number): number => (value / 0.8) ** 2

/** What comes back from the walls of a hall within `seconds`: its highs die first. */
function walls(context: BaseAudioContext, seconds: number, bright: number, seed: number): AudioBuffer {
  const rate = context.sampleRate
  const buffer = context.createBuffer(2, Math.round(rate * seconds), rate)
  let state = seed
  for (const side of [0, 1]) {
    const data = buffer.getChannelData(side)
    let [low, deep] = [0, 0]
    for (let i = 0; i < data.length; i++) {
      state = (Math.imul(state, 1664525) + 1013904223) | 0
      const t = i / data.length
      const open = 1 - Math.exp((-2 * Math.PI * bright * (1 - 0.75 * t)) / rate)
      low += (state / 2147483648 - low) * open
      // No rumble from the walls.
      deep += (low - deep) * 0.025
      data[i] = (low - deep) * Math.exp(-6.9 * t) * (1 - t) * Math.min(1, i / (rate * 0.008))
    }
  }
  return buffer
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
