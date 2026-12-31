// The recorded sounds: three files made by tools/audio/jeweller, and where in them each sound is.
import battle from '../../../../build/audio-jeweller/battle.ogg?url'
import clips from '../../../../build/audio-jeweller/clips.json'
import moments from '../../../../build/audio-jeweller/moments.ogg?url'
import music from '../../../../build/audio-jeweller/music.ogg?url'

type Group = keyof typeof clips
export type Clip = keyof typeof clips.battle | keyof typeof clips.moments
export type Instrument = keyof typeof clips.music
/** Where a sound is: `start` and `length` in seconds of its buffer. */
export interface Recording { buffer: AudioBuffer; start: number; length: number }

/** The files in the order they are needed. The player's own actions come first, music can wait. */
const FILES: readonly (readonly [Group, string])[] = [['moments', moments], ['battle', battle], ['music', music]]
const TRIES = 3

const recordings = new Map<string, Recording>()
export const recording = (name: Clip | Instrument): Recording | undefined => recordings.get(name)

/** Decodes without the context that plays: that one may not exist before the first input. Off the main thread. */
const decoder = new OfflineAudioContext(1, 1, 48000)

async function load(group: Group, url: string): Promise<void> {
  for (let tried = 1; ; tried++) {
    try {
      const response = await fetch(url, { priority: 'low' })
      if (!response.ok) throw new Error(`${url}: ${response.status}`)
      const buffer = await decoder.decodeAudioData(await response.arrayBuffer())
      for (const [name, [start, length]] of Object.entries(clips[group]) as [string, [number, number]][]) recordings.set(name, { buffer, start, length })
      return
    } catch (error) {
      // The game plays on without these sounds.
      if (tried === TRIES) return console.warn('sounds are missing', error)
      await new Promise((done) => setTimeout(done, 2000 * tried))
    }
  }
}

/** One after the other, so that they never compete with the game for the connection. */
export const loaded: Promise<void> = (async () => {
  for (const [group, url] of FILES) await load(group, url)
})()
