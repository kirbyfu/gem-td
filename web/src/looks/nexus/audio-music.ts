// Plays what audio-composer.ts writes, and decides which layers of it are heard.
import type { Mood } from '../../look'
import { recording, type Instrument, type Recording } from './audio-bank'
import { BARS, BEATS, compose, LAYERS, type Layer, type Note, type Theme, type Voice } from './audio-composer'
import { gainOf, type Mix } from './audio-mix'

const BEAT = 60 / 56
/** Seconds of notes handed to the browser in advance. Longer than any stalled frame, shorter than a beat. */
const AHEAD = 0.5
/** Seconds that the rests of a layer that faded out are still written. */
const FADING = 4

/** Loudness of the layers in dB for each theme; what is missing is silent. */
const MIX: Record<Theme, Partial<Record<Layer, number>>> = {
  calm: { bed: -21, air: -21, bass: -17, bow: -17, bells: -19 },
  wave: { bed: -21, air: -24, bass: -16, bells: -22, pulse: -16, works: -21 },
  boss: { bed: -18, bass: -13, stir: -19, pulse: -15, works: -18, drums: -11, brass: -15 },
  finale: { bed: -17, bass: -13, bow: -13, stir: -20, pulse: -15, works: -19, run: -19, drums: -10, brass: -15 },
  won: { bed: -17, air: -19, bass: -15, bow: -13, bells: -16, brass: -20 },
  lost: { bed: -19, air: -20, bass: -16, bow: -17, bells: -21 },
}
/** Layers that a wave adds from this intensity on, and how loud they are. */
const RISING: readonly (readonly [Layer, number, number])[] = [['stir', 0.25, -24], ['bow', 0.4, -18], ['drums', 0.55, -14], ['run', 0.7, -21], ['brass', 0.82, -18]]
/** A layer that came in stays until the intensity is this much lower, so that it doesn't flicker. */
const STAY = 0.12

const HELD = new Set<Voice>(['low', 'cello', 'trem', 'brass'])
/** The notes each pitched instrument is recorded on. */
const RECORDED: Partial<Record<Voice, readonly number[]>> = {
  low: [28, 33, 38], cello: [40, 43, 47, 50, 57, 60, 64, 67, 71], trem: [40, 50, 57, 64], brass: [41, 46, 53],
  bow: [57, 64, 67, 74, 81, 88], bell: [72, 76, 80, 84, 88, 92, 96], timp: [41],
}
const VARIANTS: Partial<Record<Voice, number>> = { drum: 4, hand: 4, deep: 2, plate: 2, stone: 2, scrape: 2 }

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
    if (!recording('room')) return
    if (!this.playing || this.next < now - 1) {
      // The first time, or the page was asleep: begin afresh instead of catching up.
      this.release(now, 0.1)
      this.playing = true
      this.mix.stillness(true)
      this.theme = undefined
      this.next = Math.max(now, 0.1) + 0.1
      this.out.gain.cancelScheduledValues(now)
      this.out.gain.setTargetAtTime(1, now, 0.8)
    }
    if (mood.paused !== this.paused) {
      this.paused = mood.paused
      // As if from behind the gate.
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
    this.mix.stillness(false)
    this.out.gain.cancelScheduledValues(now)
    this.out.gain.setTargetAtTime(0, now, 0.15)
    this.release(now + 0.6, 0.1)
  }

  private step(mood: Mood, now: number): void {
    const time = this.next
    const inBar = this.beat % BEATS
    // Trouble comes in on the next beat with a downbeat of its own; calm waits for the end of the bar.
    if (mood.theme !== this.theme && (this.theme === undefined || mood.theme !== 'calm' || inBar === 0)) {
      this.release(time, mood.theme === 'calm' ? 2 : 0.6)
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
    if (mood.danger > 0 && this.theme !== 'won' && this.theme !== 'lost') wanted.danger = -26 + 7 * mood.danger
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
    const sound = recording(name as Instrument)!
    const rate = from ? 2 ** ((midi - from) / 12) : 1
    const { context } = this.mix
    const out = new GainNode(context, { gain: gainOf(db) })
    out.connect(new StereoPannerNode(context, { pan })).connect(this.layers[layer])
    if (HELD.has(voice)) return this.hold(sound, rate, out, gainOf(db), at, (hold ?? BEATS) * BEAT)
    const source = this.mix.source(sound, rate)
    source.connect(out)
    // Bowed metal rings for long; the next note asks it to make way.
    if (hold !== undefined) out.gain.setTargetAtTime(0, at + hold * BEAT, 0.6)
    source.start(at, sound.start, sound.length)
  }

  private hold(sound: Recording, rate: number, out: GainNode, level: number, at: number, seconds: number): void {
    const source = this.mix.loop(sound, rate)
    source.connect(out)
    out.gain.setValueAtTime(0, at)
    out.gain.setTargetAtTime(level, at, Math.min(0.55, seconds / 8))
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
    voice.stop(at + seconds, Math.min(0.9, seconds / 3))
    source.onended = () => (this.held = this.held.filter((one) => one !== voice))
    this.held.push(voice)
  }

  private release(at: number, seconds: number): void {
    for (const voice of this.held) voice.stop(at, seconds)
  }
}
