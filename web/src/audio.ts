// Sound: when the browser allows it, and what the player has set. What is heard is up to the look, whose desk all of it goes
// through. The sounds of the page itself are asked for here with `play`.
import { recall, remember } from './dom'
import type { Desk, Mood, Sound, Volume } from './look'

/** 'blocked': not muted, but the browser has yet to let the page make sound, or has stopped it. */
export type SoundState = 'on' | 'off' | 'blocked'

/** How long a sound waits for the browser, in ms. Later than this it no longer fits what is on screen. */
const PATIENCE = 1000
/** How many wait; `settle` drops those that have waited too long. */
const MOST_WAITING = 12
/** Time between two looks at the music, in ms. */
const PUMP = 100

let context: AudioContext | undefined
let sound: Sound
let desk: Desk
let muted = recall('muted', false)
const volumes: Record<Volume, number> = { music: 0.8, effects: 0.8, ...recall<Partial<Record<Volume, number>>>('volumes', {}) }
/** True once the context really runs; `state` alone can say so before anything is rendered. */
let live = false
let waiting: { at: number; start: () => void }[] = []
let changed = (): void => {}
let mood: (() => Mood) | undefined

/** Sets whose sounds are heard, before the first input. */
export function use(own: Sound): void { sound = own }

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
    if (document.hidden) desk.music(undefined)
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
  desk = sound.open(context, muted, volumes)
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
  if (context) desk.mute(value)
  changed()
}

export const volume = (which: Volume): number => volumes[which]
export function setVolume(which: Volume, value: number): void {
  volumes[which] = value
  remember('volumes', volumes)
  if (context) desk.volume(which, value)
}

/** The music asks this what the game is like. */
export function conduct(source: () => Mood): void { mood = source }

/** Lets the music write its next beats. Runs by itself; exported for web/sound.mjs. */
export function pump(): void {
  if (!live || !mood || document.hidden) return
  desk.music(muted || volumes.music === 0 ? undefined : mood())
}

/** How near the camera is to the battle, 0 to 1. */
export function setCloseness(value: number): void {
  if (live) desk.closeness(value)
}

/** Sounds by name as functions of numbers, for a look's effects. One asked for before the browser allows sound waits for it briefly. */
export const heard = <T extends object>(voices: () => T): T => new Proxy({} as T, {
  get: (_, name) => (...values: number[]): void => {
    if (muted) return
    const start = (): void => (voices()[name as keyof T] as (...values: number[]) => void)(...values)
    if (live) return start()
    // A battle asks for hundreds a second.
    if (waiting.length >= MOST_WAITING) waiting.shift()
    waiting.push({ at: performance.now(), start })
  },
})
/** The sounds of the page itself. */
export const play = heard(() => desk.page)
