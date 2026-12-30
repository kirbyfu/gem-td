// The start screen, the question before a restart, and the end of a run.
import { play } from './audio'
import { DIFFICULTIES, MODES } from './content'
import { $, button, make, number, recall, remember } from './dom'
import { game, newSeed, on, startRun, withSlates } from './game'
import { arrive, results } from './results'
import { Option, Phase } from './sim'

const DIALOGS = ['start', 'ask', 'end']
/** Whether something is open that the game waits for. */
export const waiting = (): boolean => DIALOGS.some((id) => !$(id).hidden)

type Scores = Record<string, number>
/** Where the best scores are kept. Those under `best` are from other rules, so they stay there and compare with nothing. */
const BEST = 'best-2'
/** Runs with slates have scores of their own. */
const scoreKey = (mode: number, difficulty: number, options: number): string => `${mode}-${difficulty}${options & Option.Slates ? '-slates' : ''}`
const scoreOf = (mode: number, difficulty: number, options: number): number => recall<Scores>(BEST, {})[scoreKey(mode, difficulty, options)] ?? 0

function open(id: string): void {
  for (const other of DIALOGS) $(other).hidden = other !== id
  $('shade').hidden = false
  // At the end of a run the screen itself, because a Space meant for the game would start another.
  if (id === 'end') $(id).focus()
  else $(id).querySelector<HTMLElement>('.go')?.focus()
}
const close = (): void => { for (const id of ['shade', ...DIALOGS]) $(id).hidden = true }

// ---------- Start ----------

let difficulty = Math.min(recall('difficulty', 1), DIFFICULTIES.length - 1)
let options: number = recall('slates', false) ? Option.Slates : 0

export function showStart(seed = ''): void {
  drawStart()
  $<HTMLInputElement>('seed').value = seed
  open('start')
}

function drawStart(): void {
  $('modes').replaceChildren(...MODES.map(({ name, about, ready }) => {
    const card = make('button', ready ? 'on' : '', `<b>${name}</b><span>${about}</span>`)
    card.toggleAttribute('disabled', !ready)
    return card
  }))
  $('difficulties').replaceChildren(...DIFFICULTIES.map(({ name, about }, i) => {
    const score = scoreOf(0, i, options)
    const card = button(`<b>${name}</b><span>${about}</span><em>${score ? `best ${number(score)}` : 'no score yet'}</em>`, () => {
      difficulty = i
      play.click()
      drawStart()
      $('difficulties').querySelector<HTMLElement>('.on')?.focus()
    }, i === difficulty ? 'on' : '')
    card.setAttribute('aria-pressed', String(i === difficulty))
    return card
  }))
  const on = options !== 0
  $('slates').classList.toggle('on', on)
  $('slates').setAttribute('aria-checked', String(on))
  $('slates').querySelector('em')!.textContent = on ? 'On' : 'Off'
}
$('slates').onclick = () => {
  options ^= Option.Slates
  play.click()
  drawStart()
}

/** A seed as typed: a number as it is, words by their letters. */
function seedFrom(text: string): number {
  if (text === '') return newSeed()
  if (/^\d+$/.test(text)) return Number(BigInt(text) & 0xffffffffn)
  let hash = 2166136261
  for (const letter of text) hash = Math.imul(hash ^ letter.codePointAt(0)!, 16777619)
  return hash >>> 0
}

$<HTMLFormElement>('start').onsubmit = (event) => {
  event.preventDefault()
  play.keep(2)
  begin(seedFrom($<HTMLInputElement>('seed').value.trim()), difficulty, options)
}

export function begin(seed: number, chosen: number, extras = 0): void {
  remember('difficulty', chosen)
  remember('slates', (extras & Option.Slates) !== 0)
  difficulty = chosen
  options = extras
  startRun(seed, chosen, 0, extras)
}
on('start', close)

/** Closes whatever is open, for the dev mode. Behind the start screen there is no run yet, so it begins one. */
export function leave(): void {
  if (!$('start').hidden) begin(newSeed(), difficulty, options)
  else close()
}

// ---------- Restart ----------

const again = (): void => begin(newSeed(), game.difficulty, game.options)
const same = (): void => begin(game.seed, game.difficulty, game.options)

/** What a run is called: its difficulty, and that it has slates. */
const runName = (): string => `${DIFFICULTIES[game.difficulty]!.name}${withSlates() ? ' with slates' : ''}`

export function askRestart(): void {
  if (waiting()) return
  play.click()
  const ask = $('ask')
  ask.replaceChildren(
    make('h2', '', 'Start over?'), make('p', '', `This run on ${runName()} ends here. Its seed is ${game.seed}.`),
    choices(button('New run', again, 'go'), button('Same gems again', same), button('Start screen', () => showStart()), button('Keep playing <kbd>Esc</kbd>', close)),
  )
  open('ask')
}
/** Closes the question or the results. The start screen needs an answer. */
export function cancel(): boolean {
  if ($('ask').hidden && $('end').hidden) return false
  close()
  return true
}
$('restart').onclick = askRestart

function choices(...buttons: HTMLElement[]): HTMLElement {
  const row = make('div', 'choices')
  row.append(...buttons)
  return row
}

// ---------- End ----------

/** How this run compares with the best one, which it may become. */
function verdict(): HTMLElement {
  const { state, mode } = game
  const key = scoreKey(mode, state.difficulty, state.options)
  const old = scoreOf(mode, state.difficulty, state.options)
  if (state.phase !== Phase.Over) return make('p', '', old ? `Your best on ${runName()} is ${number(old)}.` : `No score on ${runName()} yet.`)
  if (state.dev) return make('p', '', `A dev run, so this is not kept as a best score.${old ? ` Your best on ${runName()} is ${number(old)}.` : ''}`)
  if (state.score <= old) return make('p', '', `Your best on ${runName()} is ${number(old)}.`)
  remember(BEST, { ...recall<Scores>(BEST, {}), [key]: state.score })
  return make('p', 'good', old ? `New best on ${runName()}! It was ${number(old)}.` : `Your first score on ${runName()}.`)
}

/** The end of a run: its score or what it was lost to, and how it came to that. */
export function showEnd(): void {
  $('end').replaceChildren(
    ...results(verdict(), close),
    choices(button('New run', again, 'go'), button('Same gems again', same), button('Start screen', () => showStart()), button('Look at the board <kbd>Esc</kbd>', close)),
  )
  // The name of the finale would come up again once this is closed.
  $('title').classList.remove('show')
  open('end')
  arrive()
}
/** Opens them again after a look at the board. */
export const showResults = (): void => {
  play.click()
  open('end')
}
