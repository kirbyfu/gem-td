// The desk that all sound of Jeweller goes through. Its effects by name are in `play`; hear.ts says which goes with what.
import { heard } from '../../audio'
import type { Desk, Sound } from '../../look'
import { loaded } from './audio-bank'
import { effects } from './audio-effects'
import { Mix } from './audio-mix'
import { Music } from './audio-music'

export { loaded }

let sounds: ReturnType<typeof effects>
export const play = heard(() => sounds)

/** `effects` are there for web/sound.mjs too. */
export const sound = {
  open(context, muted, volumes): Desk & { effects: typeof sounds } {
    const mix = new Mix(context, muted, volumes)
    const music = new Music(mix)
    const own = (sounds = effects(mix))
    return {
      effects: own,
      page: { hover: () => own.hover(), click: () => own.click(), refuse: () => own.refuse(), begin: () => own.keep(2) },
      mute: (on) => mix.mute(on),
      volume: (which, value) => mix.setVolume(which, value),
      music: (mood) => (mood ? music.pump(mood) : music.stop()),
      closeness: (value) => mix.closeness(value),
    }
  },
} satisfies Sound
