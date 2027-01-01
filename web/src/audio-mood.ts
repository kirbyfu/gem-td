// Tells the music what the game is like.
import { conduct } from './audio'
import { $ } from './dom'
import { game, sim } from './game'
import type { Mood } from './look'
import { Phase } from './sim'

/** Creatures on the board at which a wave counts as crowded. */
const MANY = 12

/** The music for where the run is. */
function theme(): Mood['theme'] {
  const { phase, wave, waves } = game.state
  // The start screen may lie over a run that has ended.
  if (phase < Phase.Wave || !$('start').hidden || !$('history').hidden) return 'calm'
  if (phase === Phase.Over) return 'won'
  if (phase === Phase.Lost) return 'lost'
  return wave > waves ? 'finale' : sim.wave(wave).boss ? 'boss' : 'wave'
}

export function mood(): Mood {
  const { wave, waves, alive, lives, fullLives, phase } = game.state
  const left = lives / fullLives
  return {
    theme: theme(),
    // Late waves are fuller than early ones, and each swells with its creatures.
    intensity: 0.1 + 0.55 * (wave / waves) + 0.35 * Math.min(1, alive / MANY),
    danger: left > 1 / 3 ? 0 : 1 - left * 2,
    paused: game.speed === 0 && phase === Phase.Wave,
    seed: game.seed,
  }
}
conduct(mood)
