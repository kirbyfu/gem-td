// Plays what audio-composer.ts writes, and decides which layers of it are heard.
import { soundOf, type Instrument, type Sound } from './audio-bank'
import { BARS, BEATS, compose, LAYERS, type Layer, type Note, type Theme, type Voice } from './audio-composer'
import { gainOf, type Mix } from './audio-mix'

/** What the game is like now, for the music. */
export interface Mood {
  theme: Theme
  /** How much is going on in a wave, 0 to 1. */
  intensity: number
  /** Few lives left, 0 to 1. */
  danger: number
  paused: boolean
  seed: number
}

const BEAT = 60 / 76
/** Seconds of notes handed to the browser in advance. Longer than any stalled frame, shorter than a beat. */
const AHEAD = 0.5
/** Seconds that the rests of a layer that faded out are still written. */
const FADING = 4

/** Loudness of the layers in dB for each theme; what is missing is silent. */
const MIX: Record<Theme, Partial<Record<Layer, number>>> = {
  calm: { pad: -15, bass: -8, melody: -13 },
  wave: { pad: -19, bass: -7, pulse: -12 },
  boss: { pad: -20, bass: -6, pulse: -13, beat: -15, drums: -10, growl: -13 },
  finale: { pad: -19, bass: -6, melody: -12, pulse: -14, beat: -13, run: -17, drums: -11, choir: -13 },
  won: { pad: -14, bass: -7, melody: -11, choir: -14 },
  lost: { pad: -15, bass: -7, melody: -15 },
}
/** Layers that a wave adds from this intensity on, and how loud they are. */
const RISING: readonly (readonly [Layer, number, number])[] = [['beat', 0.3, -16], ['run', 0.5, -18], ['drums', 0.68, -14], ['melody', 0.85, -15]]
/** A layer that came in stays until the intensity is this much lower, so that it doesn't flicker. */
const STAY = 0.12

const HELD = new Set<Voice>(['pad', 'choir', 'growl', 'shiver'])
/** The notes each pitched instrument is recorded on. */
const RECORDED: Partial<Record<Voice, readonly number[]>> = {
  pad: [50, 56, 62, 68], choir: [57, 63, 69], growl: [38, 45], shiver: [81],
  bass: [31, 38, 45], celeste: [65, 71, 77, 83], mallet: [52, 58, 64, 70], string: [62, 68, 74, 80],
}
const VARIANTS: Partial<Record<Voice, number>> = { drum: 2, shaker: 2, pebble: 2 }

export class Music {
  private readonly mix: Mix
  private readonly layers: Record<Layer, GainNode>
  private readonly levels = Object.fromEntries(LAYERS.map((layer) => [layer, 0])) as Record<Layer, number>
  private readonly silentAt = Object.fromEntries(LAYERS.map((layer) => [layer, -FADING])) as Record<Layer, number>
  private readonly out: GainNode
  private readonly tone: BiquadFilterNode
  private readonly door: GainNode
  private held: { stop(at: number, release: number): void }[] = []
  private theme: Theme | undefined
  private section = -1
  /** Beat of the section that comes next, and when. */
  private beat = 0
  private next = 0
  private notes: Note[] = []
  private paused = false
  private playing = false

  constructor(mix: Mix) {
    this.mix = mix
    const { context } = mix
    this.out = new GainNode(context, { gain: 0 })
    this.tone = new BiquadFilterNode(context, { type: 'lowpass', frequency: 18000, Q: -3 })
    this.door = new GainNode(context)
    this.out.connect(this.tone).connect(this.door).connect(mix.music)
    this.layers = Object.fromEntries(LAYERS.map((layer) => {
      const gain = new GainNode(context, { gain: 0 })
      gain.connect(this.out)
      return [layer, gain]
    })) as unknown as Record<Layer, GainNode>
  }

  /** Writes the next beats. To be called several times a second. */
  pump(mood: Mood): void {
    const now = this.mix.context.currentTime
    if (!soundOf('tick')) return
    if (!this.playing || this.next < now - 1) {
      // The first time, or the page was asleep: begin afresh instead of catching up.
      this.release(now, 0.1)
      this.playing = true
      this.theme = undefined
      this.next = Math.max(now, 0.1) + 0.1
      this.out.gain.cancelScheduledValues(now)
      this.out.gain.setTargetAtTime(1, now, 0.8)
    }
    if (mood.paused !== this.paused) {
      this.paused = mood.paused
      // As if from the next room.
      this.tone.frequency.setTargetAtTime(this.paused ? 500 : 18000, now, 0.15)
      this.door.gain.setTargetAtTime(this.paused ? 0.4 : 1, now, 0.15)
    }
    while (this.next < now + AHEAD) this.step(mood, now)
  }

  /** Fades out; the next `pump` starts a new section. */
  stop(): void {
    if (!this.playing) return
    const now = this.mix.context.currentTime
    this.playing = false
    this.out.gain.cancelScheduledValues(now)
    this.out.gain.setTargetAtTime(0, now, 0.15)
    this.release(now + 0.6, 0.1)
  }

  private step(mood: Mood, now: number): void {
    const time = this.next
    const inBar = this.beat % BEATS
    // Trouble comes in on the next beat with a downbeat of its own; calm waits for the end of the bar.
    if (mood.theme !== this.theme && (this.theme === undefined || mood.theme !== 'calm' || inBar === 0)) {
      this.release(time, mood.theme === 'calm' ? 2 : 0.5)
      this.theme = mood.theme
      this.section++
      this.beat = 0
    } else if (this.beat === BARS * BEATS) {
      this.section++
      this.beat = 0
    }
    this.balance(mood, time)
    if (this.beat % BEATS === 0) this.notes = compose(mood.seed, this.section, this.beat / BEATS, this.theme!)
    const from = this.beat % BEATS
    for (const note of this.notes) {
      const at = time + (note.at - from) * BEAT
      if (note.at < from || note.at >= from + 1 || at < now) continue
      if (this.levels[note.layer] > 0 || time - this.silentAt[note.layer] < FADING) this.play(note, at)
    }
    this.beat++
    this.next += BEAT
  }

  /** Brings each layer to its loudness from the beat at `time` on. */
  private balance(mood: Mood, time: number): void {
    const wanted: Partial<Record<Layer, number>> = { ...MIX[this.theme!] }
    if (this.theme === 'wave') {
      for (const [layer, from, db] of RISING) if (mood.intensity >= from - (this.levels[layer] > 0 ? STAY : 0)) wanted[layer] = db
    }
    if (mood.danger > 0 && this.theme !== 'won' && this.theme !== 'lost') wanted.danger = -21 + 6 * mood.danger
    for (const layer of LAYERS) {
      const db = wanted[layer]
      const level = db === undefined ? 0 : gainOf(db)
      const old = this.levels[layer]
      if (level === old) continue
      if (level === 0) this.silentAt[layer] = time
      this.levels[layer] = level
      // Rhythm enters at once and leaves slowly; what is held swells in by itself.
      this.layers[layer].gain.setTargetAtTime(level, time, level > old ? 0.12 : 0.7)
    }
  }

  private play({ voice, midi, layer, db, hold, pan = 0 }: Note, at: number): void {
    const recorded = RECORDED[voice]
    const from = recorded?.reduce((best, one) => (Math.abs(one - midi) < Math.abs(best - midi) ? one : best))
    const variants = VARIANTS[voice]
    const name = from ? `${voice}-${from}` : variants ? `${voice}-${Math.floor(Math.random() * variants)}` : voice
    const sound = soundOf(name as Instrument)!
    const rate = from ? 2 ** ((midi - from) / 12) : 1
    const { context } = this.mix
    const out = new GainNode(context, { gain: gainOf(db) })
    out.connect(new StereoPannerNode(context, { pan })).connect(this.layers[layer])
    if (HELD.has(voice)) return this.hold(sound, rate, out, gainOf(db), at, (hold ?? BEATS) * BEAT)
    const source = this.mix.source(sound, rate)
    source.connect(out)
    source.start(at, sound.start, sound.length)
  }

  private hold(sound: Sound, rate: number, out: GainNode, level: number, at: number, seconds: number): void {
    const source = this.mix.loop(sound, rate)
    source.connect(out)
    out.gain.setValueAtTime(0, at)
    out.gain.setTargetAtTime(level, at, 0.45)
    // Anywhere in the loop, so that the notes of a chord don't swell together.
    source.start(at, sound.start + Math.random() * sound.length)
    let end = Infinity
    const voice = {
      stop: (when: number, release: number): void => {
        if (when >= end) return
        end = when
        out.gain.cancelScheduledValues(when)
        out.gain.setTargetAtTime(0, when, release)
        source.stop(when + release * 7)
      },
    }
    // Chords melt into each other.
    voice.stop(at + seconds, 0.6)
    source.onended = () => (this.held = this.held.filter((one) => one !== voice))
    this.held.push(voice)
  }

  private release(at: number, seconds: number): void {
    for (const voice of this.held) voice.stop(at, seconds)
  }
}
