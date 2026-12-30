// The start screen, the question before a restart, and the end of a run.
import { play } from './audio'
import { DIFFICULTIES, MODES } from './content'
import { $, button, make, number, recall, remember } from './dom'
import { game, newSeed, on, startRun } from './game'
import { named } from './icons'
import { best } from './report'

const DIALOGS = ['start', 'ask', 'end']
/** Whether something is open that the game waits for. */
export const waiting = (): boolean => DIALOGS.some((id) => !$(id).hidden)

type Scores = Record<string, number>
const scoreOf = (mode: number, difficulty: number): number => recall<Scores>('best', {})[`${mode}-${difficulty}`] ?? 0

function open(id: string): void {
  for (const other of DIALOGS) $(other).hidden = other !== id
  $('shade').hidden = false
  // Not at the end of a run, where a Space meant for the game would start another.
  if (id !== 'end') $(id).querySelector<HTMLElement>('.go')?.focus()
}
const close = (): void => { for (const id of ['shade', ...DIALOGS]) $(id).hidden = true }

// ---------- Start ----------

let difficulty = Math.min(recall('difficulty', 1), DIFFICULTIES.length - 1)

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
    const score = scoreOf(0, i)
    const card = button(`<b>${name}</b><span>${about}</span><em>${score ? `best ${number(score)}` : 'no score yet'}</em>`, () => {
      difficulty = i
      play.click()
      drawStart()
      $('difficulties').querySelector<HTMLElement>('.on')?.focus()
    }, i === difficulty ? 'on' : '')
    card.setAttribute('aria-pressed', String(i === difficulty))
    return card
  }))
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
  begin(seedFrom($<HTMLInputElement>('seed').value.trim()), difficulty)
}

export function begin(seed: number, chosen: number): void {
  remember('difficulty', chosen)
  difficulty = chosen
  startRun(seed, chosen)
}
on('start', close)

/** Closes whatever is open, for the dev mode. Behind the start screen there is no run yet, so it begins one. */
export function leave(): void {
  if (!$('start').hidden) begin(newSeed(), difficulty)
  else close()
}

// ---------- Restart ----------

const again = (): void => begin(newSeed(), game.difficulty)
const same = (): void => begin(game.seed, game.difficulty)

export function askRestart(): void {
  if (waiting()) return
  play.click()
  const ask = $('ask')
  ask.replaceChildren(
    make('h2', '', 'Start over?'), make('p', '', `This run on ${DIFFICULTIES[game.difficulty]!.name} ends here. Its seed is ${game.seed}.`),
    choices(button('New run', again, 'go'), button('Same gems again', same), button('Start screen', () => showStart()), button('Keep playing <kbd>Esc</kbd>', close)),
  )
  open('ask')
}
/** Closes the question; the other screens need an answer. */
export function cancel(): boolean {
  if ($('ask').hidden) return false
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

export function showEnd(scored: boolean): void {
  const { state, mode } = game
  const end = $('end')
  const top = best(false)
  const parts: HTMLElement[] = []
  if (scored) {
    const old = scoreOf(mode, state.difficulty)
    const record = state.score > old && !state.dev
    if (record) remember('best', { ...recall<Scores>('best', {}), [`${mode}-${state.difficulty}`]: state.score })
    parts.push(
      make('h2', '', 'All waves held'), make('div', 'big', number(state.score)),
      make('p', record ? 'good' : '', state.dev ? 'A dev run, so this is not kept as a best score.' : record ? (old ? `New best on ${DIFFICULTIES[state.difficulty]!.name}! It was ${number(old)}.` : `Your first score on ${DIFFICULTIES[state.difficulty]!.name}.`) : `Your best on ${DIFFICULTIES[state.difficulty]!.name} is ${number(old)}.`),
      make('p', '', `${state.lives} of ${state.fullLives} lives left, ${number(state.kills)} creatures stopped.`),
    )
  } else {
    parts.push(make('h2', '', 'They got through'), make('p', '', `Your last life went in wave ${state.wave} of ${state.waves}, after ${number(state.kills)} creatures stopped.`))
  }
  if (top) parts.push(make('p', '', `Best gem: ${named(top.kind)}, ${number(top.damage)} damage.`))
  parts.push(choices(button('New run', again, 'go'), button('Same gems again', same), button('Start screen', () => showStart()), button('Look at the board', close)))
  end.replaceChildren(...parts)
  open('end')
}
