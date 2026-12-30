// The mixing desk: every sound goes through one of its buses to a limiter that never clips.
import { soundOf, type Clip, type Sound } from './audio-bank'

/** Seconds of context time before the first sound: Chromium's compressor fades in from silence. */
const WARM_UP = 0.1
const LOUDNESS = 0.9

/** What the player can turn up and down. The sounds of the page itself go with the effects. */
export type Volume = 'music' | 'effects'
/** Attacks and hits go through `battle`, the player's own actions and big events through `moments`. */
export type Bus = 'battle' | 'moments' | 'ui'

export const gainOf = (db: number): number => 10 ** (db / 20)

interface Playing { db?: number; rate?: number; pan?: number; delay?: number; bus?: Bus }

export class Mix {
  readonly context: BaseAudioContext
  /** Music goes in here. */
  readonly music: AudioNode
  private readonly master: GainNode
  private readonly volumes: Record<Volume, GainNode>
  private readonly buses: Record<Bus, AudioNode>
  private readonly musicDuck: GainNode
  private readonly battleDuck: GainNode
  private readonly near: GainNode
  private readonly air: BiquadFilterNode
  private duckedTo = 1
  private duckedUntil = 0

  constructor(context: BaseAudioContext, muted: boolean, volumes: Record<Volume, number>) {
    this.context = context
    const gain = (value = 1): GainNode => new GainNode(context, { gain: value })
    const limiter = new DynamicsCompressorNode(context, { threshold: -14, ratio: 8, attack: 0.002, release: 0.15 })
    // The limiter lets the start of a loud crowd through; this rounds off what would clip.
    const ceiling = new WaveShaperNode(context, { curve: roundedCurve() })
    this.master = gain(muted ? 0 : LOUDNESS)
    this.master.connect(limiter).connect(gain(1 / CURVE_RANGE)).connect(ceiling).connect(context.destination)

    this.volumes = { music: gain(taper(volumes.music)), effects: gain(taper(volumes.effects)) }
    this.volumes.music.connect(this.master)
    this.volumes.effects.connect(this.master)
    this.musicDuck = gain()
    this.musicDuck.connect(this.volumes.music)
    this.music = this.musicDuck

    this.battleDuck = gain()
    this.near = gain()
    this.air = new BiquadFilterNode(context, { type: 'lowpass', frequency: 16000, Q: -3 })
    this.battleDuck.connect(this.near).connect(this.air).connect(this.volumes.effects)
    this.buses = { battle: this.battleDuck, moments: this.volumes.effects, ui: this.volumes.effects }
  }

  get now(): number { return Math.max(this.context.currentTime, WARM_UP) }

  mute(muted: boolean): void { this.master.gain.setTargetAtTime(muted ? 0 : LOUDNESS, this.context.currentTime, 0.02) }
  setVolume(which: Volume, value: number): void {
    this.volumes[which].gain.setTargetAtTime(taper(value), this.context.currentTime, 0.02)
  }

  /** The battle seen from close by is louder and brighter; 0 is the whole board, 1 as near as it gets. */
  closeness(value: number): void {
    const { currentTime } = this.context
    this.near.gain.setTargetAtTime(gainOf(-1 + 3 * value), currentTime, 0.15)
    this.air.frequency.setTargetAtTime(9000 + 9000 * value, currentTime, 0.15)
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

  /** Plays a clip and answers when it ends, or 0 when it hasn't been loaded: late is worse than never. */
  play(name: Clip, { db = 0, rate = 1, pan = 0, delay = 0, bus = 'moments' }: Playing = {}): number {
    const sound = soundOf(name)
    if (!sound) return 0
    const start = this.now + delay
    const out = new GainNode(this.context, { gain: gainOf(db) })
    const source = this.source(sound, rate)
    source.connect(out)
    if (pan === 0) out.connect(this.buses[bus])
    else out.connect(new StereoPannerNode(this.context, { pan })).connect(this.buses[bus])
    source.start(start, sound.start, sound.length)
    return start + sound.length / rate
  }

  /** A loop of a clip, not yet started. */
  loop(sound: Sound, rate = 1): AudioBufferSourceNode {
    const source = this.source(sound, rate)
    source.loop = true
    source.loopStart = sound.start
    source.loopEnd = sound.start + sound.length
    return source
  }

  source({ buffer }: Sound, rate = 1): AudioBufferSourceNode {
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
    const source = new OscillatorNode(this.context, { type: 'triangle', frequency })
    source.connect(out).connect(new StereoPannerNode(this.context, { pan })).connect(this.buses.ui)
    source.start(now)
    source.stop(now + length)
  }
}

/** The slider's 0.8 is the mix as it was made; the ear hears equal steps in it. */
const taper = (value: number): number => (value / 0.8) ** 2

const CURVE_RANGE = 4
/** Straight up to 0.7, then bending towards 0.95. */
function roundedCurve(): Float32Array<ArrayBuffer> {
  return Float32Array.from({ length: 4097 }, (_, i) => {
    const x = (i / 2048 - 1) * CURVE_RANGE
    const over = Math.abs(x) - 0.7
    return over <= 0 ? x : Math.sign(x) * (0.7 + 0.25 * Math.tanh(over / 0.25))
  })
}
