// Sound: when the browser allows it, what the player has set, and `play` with every effect by name.
// The desk is in audio-mix.ts, the effects in audio-effects.ts, the music in audio-music.ts.
import './audio-bank'
import { effects } from './audio-effects'
import { Mix, type Volume } from './audio-mix'
import { Music, type Mood } from './audio-music'
import { recall, remember } from './dom'

export { COMBINE_FLASH, SPECIAL_FLASH } from './audio-effects'
export { loaded } from './audio-bank'
export type { Mood, Volume }

/** 'blocked': not muted, but the browser has yet to let the page make sound, or has stopped it. */
export type SoundState = 'on' | 'off' | 'blocked'

/** How long a sound waits for the browser, in ms. Later than this it no longer fits what is on screen. */
const PATIENCE = 1000
/** How many wait; `settle` drops those that have waited too long. */
const MOST_WAITING = 12
/** Time between two looks at the music, in ms. */
const PUMP = 100

let context: AudioContext | undefined
let mix: Mix
let music: Music
let sounds: Sounds
let muted = recall('muted', false)
const volumes: Record<Volume, number> = { music: 0.8, effects: 0.8, ...recall<Partial<Record<Volume, number>>>('volumes', {}) }
/** True once the context really runs; `state` alone can say so before anything is rendered. */
let live = false
let waiting: { at: number; start: () => void }[] = []
let changed = (): void => {}
let mood: (() => Mood) | undefined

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
    if (!context) return
    if (document.hidden) music.stop()
    else unlock()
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
  mix = new Mix(context, muted, volumes)
  sounds = effects(mix)
  music = new Music(mix)
  setInterval(pump, PUMP)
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
  remember('muted', value)
  if (context) mix.mute(value)
  changed()
}

export const volume = (which: Volume): number => volumes[which]
export function setVolume(which: Volume, value: number): void {
  volumes[which] = value
  remember('volumes', volumes)
  if (context) mix.setVolume(which, value)
}

/** The music asks this what the game is like. */
export function conduct(source: () => Mood): void { mood = source }

/** Lets the music write its next beats. Runs by itself; exported for web/sound.mjs. */
export function pump(): void {
  if (!live || !mood || document.hidden) return
  if (muted || volumes.music === 0) music.stop()
  else music.pump(mood())
}

/** How near the camera is to the battle, 0 to 1. */
export function setCloseness(value: number): void {
  if (live) mix.closeness(value)
}

type Sounds = ReturnType<typeof effects>
/** The sounds by name. One asked for before the browser allows sound waits for it briefly. */
export const play = new Proxy({} as Sounds, {
  get: (_, name: keyof Sounds) => (...values: number[]): void => {
    if (muted) return
    const start = (): void => (sounds[name] as (...values: number[]) => void)(...values)
    if (live) return start()
    // A battle asks for hundreds a second.
    if (waiting.length >= MOST_WAITING) waiting.shift()
    waiting.push({ at: performance.now(), start })
  },
})
