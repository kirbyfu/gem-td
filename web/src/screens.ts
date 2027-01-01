// The start screen, the question before a restart, and the end of a run.
import { play } from './audio'
import { DIFFICULTIES, MODES } from './content'
import { $, button, forget, make, number, recall, remember, toast } from './dom'
import { ended, game, look, newSeed, on, roundName, sim, startRun } from './game'
import { drawStartGuide } from './guide'
import { historyLabel, leaveToList, recordFinished, recordToResults, saveHistoryHandover, showHistory, type HistoryRecord } from './history'
import type { LookEntry } from './look'
import { arrive, liveResults, results } from './results'
import { flush, handOver, isHere, kept, resume } from './saved'
import { Command, Option, Phase } from './sim'

const DIALOGS = ['start', 'ask', 'end', 'history']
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
  if (id === 'end' || id === 'history') $(id).focus()
  else $(id).querySelector<HTMLElement>('.go')?.focus()
}
const close = (): void => { for (const id of ['shade', ...DIALOGS]) $(id).hidden = true }
export const openDialog = open
export const closeDialogs = close

// ---------- Start ----------

let difficulty = Math.min(recall('difficulty', 1), DIFFICULTIES.length - 1)
let options: number = recall('slates', false) ? Option.Slates : 0

export function showStart(seed = ''): void {
  flush()
  drawStart()
  drawStartGuide()
  drawOffer()
  look.dress?.('start', $('start'))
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
/** Offers to go on with the run that is kept, if there is one. Then that is the big button, which Enter presses. */
function drawOffer(): void {
  const run = kept()
  const offer = $('continue')
  offer.hidden = $('or').hidden = !run
  $('about').hidden = run !== undefined
  offer.classList.toggle('go', run !== undefined)
  $('play').classList.toggle('go', !run)
  $('play').textContent = run ? 'New run' : 'Play'
  if (!run) return
  const { wave, difficulty, options, lives, gold } = run.save
  const parts = [runName(difficulty, options), run.endless ? 'endless lives' : `${number(lives)} ${lives === 1 ? 'life' : 'lives'}`, `${number(gold)} gold`, run.dev ? 'dev run' : '']
  offer.innerHTML = `<b>Continue: ${roundName(wave)}</b><span>${parts.filter(Boolean).join(' · ')}</span>`
}
// Another page may have played on, or lost.
addEventListener('storage', () => { if (!$('start').hidden) drawOffer() })

$('continue').onclick = () => {
  const run = kept()
  if (!run) {
    toast('That run is over', true)
    drawOffer()
    $('play').focus()
    return
  }
  play.begin()
  // From Restart: it is still there behind this screen, even in the middle of a wave.
  if (isHere()) return close()
  goOn(run)
}

/** Goes on with a run, and says what no longer fits. */
export function goOn(run: Parameters<typeof resume>[0]): void {
  let lost: string[]
  try { lost = resume(run) } catch (error) {
    if (!(error instanceof WebAssembly.RuntimeError)) throw error
    // The simulation can't go on after it has stopped, and neither can this run.
    forget('run')
    return location.reload()
  }
  if (lost.length > 0) toast(`The game has changed since. This no longer fits the rules: ${lost.join(', ')}`, true)
}

$('slates').onclick = () => {
  options ^= Option.Slates
  play.click()
  drawStart()
}
$('start-history').onclick = () => {
  play.click()
  showHistory()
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
  play.begin()
  begin(seedFrom($<HTMLInputElement>('seed').value.trim()), difficulty, options)
}

export function begin(seed: number, chosen: number, extras = 0): void {
  remember('difficulty', chosen)
  remember('slates', (extras & Option.Slates) !== 0)
  difficulty = chosen
  options = extras
  // Better chances are bought by themselves unless the player has switched that off, in this run or one before.
  startRun(seed, chosen, 0, extras, () => { if (recall('autocast', true)) sim.command(Command.AutoRaise, 0, 1) })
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
const runName = (difficulty = game.difficulty, options = game.options): string => `${DIFFICULTIES[difficulty]!.name}${options & Option.Slates ? ' with slates' : ''}`

export function askRestart(): void {
  if (waiting()) return
  play.click()
  ask('Start over?', `This run on ${runName()} ends here. Its seed is ${game.seed}.`,
    button('New run', again, 'go'), button('Same gems again', same), button('Start screen', () => showStart()), button('Keep playing <kbd>Esc</kbd>', close))
}
/** Asks something before it is done, with the likeliest answer first. */
function ask(title: string, text: string, ...answers: HTMLElement[]): void {
  $('ask').replaceChildren(make('h2', '', title), make('p', '', text), choices(...answers))
  open('ask')
}

/** Changes how the game looks, which takes a new page. The run goes on there, but not a wave or the results. */
export function changeLook({ id, name }: LookEntry): void {
  play.click()
  const starting = !$('start').hidden
  const inHistory = Boolean(game.viewing) || !$('history').hidden
  const change = (): void => {
    if (inHistory) {
      saveHistoryHandover()
    } else if (starting) {
      // The start screen comes back, with what is set there. It offers the run behind it, if there is one.
      flush()
      remember('difficulty', difficulty)
      remember('slates', (options & Option.Slates) !== 0)
    } else handOver()
    const to = new URL(location.href)
    to.searchParams.delete('look')
    // A browser that keeps nothing has to be told by the address.
    if (!remember('look', id)) to.searchParams.set('look', id)
    history.replaceState(null, '', to)
    location.reload()
  }
  const back = button('Keep playing <kbd>Esc</kbd>', close)
  if (starting || inHistory) change()
  else if (game.state.phase === Phase.Wave) ask(`Change to ${name}?`, 'The page loads anew and this wave starts over. All from before it stays.', button(`Change to ${name}`, change, 'go'), back)
  else if (ended()) ask(`Change to ${name}?`, 'The page loads anew. This run is over, so its results and board are gone then.', button(`Change to ${name}`, change, 'go'), back)
  else change()
}

/** Closes the question or the results, or steps back from history. The start screen needs an answer. */
export function cancel(): boolean {
  if (!$('history').hidden) {
    play.click()
    showStart()
    return true
  }
  if (!$('end').hidden && game.viewing) {
    play.click()
    leaveToList()
    return true
  }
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
  recordFinished()
  $('end').replaceChildren(
    ...results(liveResults(), verdict(), close),
    choices(button('New run', again, 'go'), button('Same gems again', same), button('History', () => { play.click(); showHistory() }), button('Start screen', () => showStart()), button('Look at the board <kbd>Esc</kbd>', close)),
  )
  // The name of the finale would come up again once this is closed.
  $('title').classList.remove('show')
  look.dress?.('end', $('end'))
  open('end')
  arrive()
}

/** Shows the results screen for a finished run from history, never writing best scores. */
export function showHistoryEnd(record: HistoryRecord, lost: readonly string[]): void {
  const note = make('p', '', `${historyLabel(record)}.`)
  const parts = results(recordToResults(record), note, close)
  if (lost.length > 0) parts[0]!.append(make('p', 'since', `This save no longer fits the rules in part: ${lost.join(', ')}.`))
  $('end').replaceChildren(
    ...parts,
    choices(button('Look at the board', close, 'go'), button('Back to history <kbd>Esc</kbd>', () => { play.click(); leaveToList() })),
  )
  $('end').classList.remove('arriving')
  $('title').classList.remove('show')
  look.dress?.('end', $('end'))
  open('end')
}

/** Opens them again after a look at the board. */
export const showResults = (): void => {
  play.click()
  open('end')
}
