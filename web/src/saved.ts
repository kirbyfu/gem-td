// The run that the browser keeps by itself, so that a reload or a closed tab doesn't end it. It is always the state from
// between waves; a wave that was interrupted starts over. "Continue" on the start screen, screens.ts, goes on with it.
import { recall, remember, forget } from './dom'
import { building, ended, game, on, restoringView, sim, startRun } from './game'
import { capture, checkKept, goOn, type Kept, type Save } from './save'
import { groupList, putGroups } from './selection'

const KEY = 'run'
/** Under this the run waits for the page that takes this one's place in the tab. */
const NEXT = 'gemtd.next'
/** Milliseconds until a change is written, so that placing gems quickly writes once. */
const PAUSE = 500

/** What is kept, with what of the page belongs to the run. */
interface Stored extends Kept { groups: [number, number[]][]; speed: number; auto: boolean }

/** The run as it was last between waves. */
let latest: Save | undefined
let carry: number[] = []
/** The run that is being played, once there is one. The page has a board behind the start screen from the beginning, which isn't a run. */
let id = ''
/** How that run began, until something has changed in it. A run that nobody has touched doesn't replace the one that is kept. */
let untouched: string | undefined
let written = ''
let timer = 0

const now = (): Save => capture(game.seed, game.state, game.cells, sim.towers, sim.towerCount, sim.counts())
/** The run as a save. During a wave that is the state from before it. */
export const current = (): Save => latest ?? now()
/** The unique id of the run being played, kept across Continue. */
export const runId = (): string => id

on('leave', flush)
on('start', () => {
  id = crypto.getRandomValues(new Uint32Array(2)).join('-')
  latest = undefined
  untouched = ''
  written = ''
})
on('refresh', () => {
  if (game.viewing || restoringView()) return
  if (building()) {
    latest = now()
    carry = sim.carry()
  }
  if (id === '') return
  if (ended()) return drop()
  if (untouched !== undefined) {
    const { dev, endless } = game.state
    const look = JSON.stringify([latest, dev, endless])
    untouched ||= look
    if (look === untouched) return
    untouched = undefined
  }
  later()
})

function later(): void { timer ||= window.setTimeout(flush, PAUSE) }

/** All of the run for the browser. A run is asked for its marks again, because a refused dev command makes it a dev run and changes nothing else. */
function stored(save: Save): Stored {
  const { dev, endless, autoRaise } = sim.state()
  return { id, save, carry, dev, endless, autoRaise, groups: groupList(), speed: game.pace, auto: game.auto }
}

/** Writes the run down now, if there is something new. */
export function flush(): void {
  clearTimeout(timer)
  timer = 0
  // A run that is over, was only looked at, or is parked behind history isn't written now.
  if (game.viewing || restoringView() || id === '' || untouched !== undefined || !latest || ended()) return
  const kept = stored(latest)
  const text = JSON.stringify(kept)
  if (text === written) return
  // Where nothing can be kept the game goes on without.
  if (remember(KEY, kept)) written = text
}
addEventListener('pagehide', flush)
document.addEventListener('visibilitychange', () => { if (document.hidden) flush() })

/** Lets go of this run, which is over. Another page may have kept another one since. */
function drop(): void {
  clearTimeout(timer)
  timer = 0
  written = ''
  if (kept()?.id === id) forget(KEY)
}

/** The run that can be continued. */
export const kept = (): Stored | undefined => check(recall<Partial<Stored> | undefined>(KEY, undefined))

function check(raw: Partial<Stored> | undefined): Stored | undefined {
  const checked = checkKept(raw)
  // Rounds that this mode doesn't have, from a damaged save. After the waves comes the finale.
  if (!raw || !checked || checked.save.wave > game.state.waves + 1) return undefined
  const { groups, speed, auto } = raw
  return { ...checked, groups: Array.isArray(groups) ? groups : [], speed: [1, 2, 4, 8].includes(speed!) ? speed! : 1, auto: auto === true }
}

/** Whether the kept run is the one on this page, just as it is here, so that it only has to be shown again. */
export const isHere = (): boolean => written !== '' && !ended() && localStorage.getItem(`gemtd.${KEY}`) === written

/** Leaves this run to the page that a reload brings, which goes on with it at once. During a wave that is the state from before it. */
export function handOver(): void {
  if (game.viewing || restoringView()) return
  flush()
  if (id === '' || !latest || ended()) return
  // Where that isn't allowed the start screen offers the kept run.
  try { sessionStorage.setItem(NEXT, JSON.stringify({ ...stored(latest), untouched: untouched !== undefined })) } catch { /* Then there is nothing to take over. */ }
}
/** The run that the page before this one has left, once. `untouched`: nothing has been done in it yet. */
export function takeOver(): Stored & { untouched: boolean } | undefined {
  try {
    const raw = JSON.parse(sessionStorage.getItem(NEXT) ?? 'null') as (Partial<Stored> & { untouched?: boolean }) | null
    sessionStorage.removeItem(NEXT)
    const run = check(raw ?? undefined)
    return run && { ...run, untouched: raw?.untouched === true }
  } catch { return undefined }
}

/** Goes on with a run and answers what the rules no longer allow. One that is untouched doesn't replace the one that is kept. */
export function resume(run: Stored & { untouched?: boolean }): string[] {
  let lost: string[] = []
  Object.assign(game, { speed: run.speed, pace: run.speed, auto: run.auto })
  startRun(run.save.seed, run.save.difficulty, run.save.mode, run.save.options, () => (lost = goOn(sim, run)))
  id = run.id
  putGroups(run.groups)
  if (run.untouched) return lost
  untouched = undefined
  // As it is now, which another page may see.
  flush()
  return lost
}
