// Tells the sound what the game is like: the music's mood, and where the camera listens from.
import { conduct, setCloseness, type Mood } from './audio'
import { $ } from './dom'
import { game, sim, view } from './game'
import { COLUMNS, Phase, ROWS } from './sim'

/** Creatures on the board at which a wave counts as crowded. */
const MANY = 12

/** The music for where the run is. */
function theme(): Mood['theme'] {
  const { phase, wave, waves } = game.state
  // The start screen may lie over a run that has ended.
  if (phase < Phase.Wave || !$('start').hidden) return 'calm'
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

let left = 0
let width = innerWidth
/** Takes the camera's place; `pan` answers from there. Once for each batch of events. */
export function hearFrom(): void {
  left = view.projectTile(0, ROWS / 2).x
  width = view.projectTile(COLUMNS, ROWS / 2).x - left
  setCloseness(Math.max(0, Math.min(1, Math.log2(width / innerWidth) / 1.5)))
}
/** Where a column of the board is heard, -1 to 1. Never quite at one ear. */
export const pan = (column: number): number => Math.max(-1, Math.min(1, ((left + (column / COLUMNS) * width) / innerWidth) * 2 - 1)) * 0.6
