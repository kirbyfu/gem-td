// History of finished runs: bounded storage, list dialog, and read-only board inspection.
// Rebuilds a past run's final board on a separate simulation handle so the active or kept run is never touched.
import { play } from './audio'
import { DIFFICULTIES, kindName } from './content'
import { $, button, make, number, toast } from './dom'
import { suspendDev } from './dev-panel'
import { ended, enterView, game, leaveView, on, RoundName, sim } from './game'
import { iconOf } from './icons'
import type { RunResults } from './results'
import { capture, check, restore, type Save } from './save'
import { flush, runId } from './saved'
import { closeDialogs, openDialog, showHistoryEnd, showStart } from './screens'
import { parkSelection, restoreSelection } from './selection'
import { KINDS, Option, Phase, statsFromCounts, type Dealt } from './sim'

const KEY = 'gemtd.history'
/** Session handover so changing the look while viewing history reopens the same view without touching `gemtd.run`. */
const HANDOVER = 'gemtd.historyView'

/** Format version of a stored history record. */
export const HISTORY_VERSION = 1
/** Most recent finished runs kept; the best score of each difficulty (with and without slates) is never pushed out. */
export const HISTORY_LIMIT = 30

/** Compact per-tower damage row: [anchor, kind, level, damage, finale]. */
export type SavedDealt = [anchor: number, kind: number, level: number, damage: number, finale: number]

export interface HistoryRecord {
  v: number
  id: string
  at: number
  seed: number
  mode: number
  difficulty: number
  options: number
  dev: boolean
  endless: boolean
  phase: number
  wave: number
  waves: number
  number: number
  numbers: number
  score: number
  scored: number
  gold: number
  lives: number
  kills: number
  luck: number
  /** Up to three best gem kinds for the list row. */
  top: number[]
  /** Final board captured at the end of the run (also holds `stats`). */
  save: Save
  dealt: SavedDealt[]
}

export interface HistorySummary {
  id: string
  at: number
  difficulty: number
  options: number
  dev: boolean
  phase: number
  wave: number
  waves: number
  number: number
  numbers: number
  score: number
  top: number[]
}

export interface HistoryItem {
  /** Verbatim JSON value from storage so unreadable records are preserved rather than thrown away. */
  raw: unknown
  record?: HistoryRecord
  summary: HistorySummary
  problem?: string
}

const whole = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 0xffffffff
const finiteNonNeg = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0

function readRaw(): unknown[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown
    return Array.isArray(parsed) ? parsed : []
  } catch { return [] }
}

/** Reads one raw stored entry. Unreadable or other-version records keep their summary line without a board. */
export function inspectEntry(raw: unknown, index: number): HistoryItem {
  const empty: HistorySummary = { id: `broken-${index}`, at: 0, difficulty: -1, options: 0, dev: false, phase: Phase.Lost, wave: 0, waves: 51, number: 0, numbers: 50, score: 0, top: [] }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { raw, summary: empty, problem: 'This record is damaged' }
  const r = raw as Record<string, unknown>
  const summary: HistorySummary = {
    id: typeof r.id === 'string' && r.id !== '' ? r.id : empty.id,
    at: typeof r.at === 'number' && Number.isFinite(r.at) && r.at > 0 ? r.at : 0,
    difficulty: Number.isInteger(r.difficulty) && (r.difficulty as number) >= 0 && (r.difficulty as number) < DIFFICULTIES.length ? (r.difficulty as number) : -1,
    options: whole(r.options) ? r.options : 0,
    dev: r.dev === true,
    phase: r.phase === Phase.Over || r.phase === Phase.Lost ? r.phase : Phase.Lost,
    wave: whole(r.wave) ? r.wave : 0,
    waves: whole(r.waves) && r.waves > 0 ? r.waves : 51,
    number: whole(r.number) ? r.number : 0,
    numbers: whole(r.numbers) && r.numbers > 0 ? r.numbers : 50,
    score: finiteNonNeg(r.score) ? Math.floor(r.score) : 0,
    top: Array.isArray(r.top) ? r.top.filter((kind): kind is number => Number.isInteger(kind) && kind >= 0 && kind < KINDS).slice(0, 3) : [],
  }
  if (typeof r.v !== 'number') return { raw, summary, problem: 'This record is damaged' }
  if (r.v > HISTORY_VERSION) return { raw, summary, problem: 'From a newer version of the game' }
  if (r.v < 1) return { raw, summary, problem: 'From an older version of the game' }
  const checkedSave = check(r.save)
  if (typeof checkedSave === 'string') return { raw, summary, problem: checkedSave }
  const dealtOk = Array.isArray(r.dealt) && r.dealt.length <= 2560 && r.dealt.every((row) =>
    Array.isArray(row) && row.length === 5 && whole(row[0]) && whole(row[1]) && row[1] < KINDS && whole(row[2]) && finiteNonNeg(row[3]) && finiteNonNeg(row[4]))
  const fieldsOk = dealtOk && whole(r.seed) && r.mode === 0 && summary.difficulty >= 0 && (r.options === 0 || r.options === Option.Slates)
    && typeof r.dev === 'boolean' && typeof r.endless === 'boolean' && (r.phase === Phase.Over || r.phase === Phase.Lost)
    && whole(r.wave) && r.wave >= 1 && r.wave <= summary.waves + 1 && finiteNonNeg(r.scored)
    && whole(r.gold) && whole(r.lives) && whole(r.kills) && whole(r.luck)
  if (!fieldsOk) return { raw, summary, problem: 'This record is damaged' }
  const record: HistoryRecord = {
    v: HISTORY_VERSION, id: summary.id, at: summary.at, seed: r.seed as number, mode: 0, difficulty: summary.difficulty, options: r.options as number,
    dev: r.dev as boolean, endless: r.endless as boolean, phase: r.phase as number, wave: r.wave as number, waves: summary.waves, number: summary.number, numbers: summary.numbers,
    score: summary.score, scored: r.scored as number, gold: r.gold as number, lives: r.lives as number, kills: r.kills as number, luck: r.luck as number,
    top: summary.top, save: checkedSave, dealt: r.dealt as SavedDealt[],
  }
  return { raw, record, summary }
}

/** All stored history items, newest first. */
export function listHistory(): HistoryItem[] {
  return readRaw().map((raw, i) => inspectEntry(raw, i)).sort((a, b) => b.summary.at - a.summary.at)
}

/** IDs of the highest-scoring non-dev won runs per mode, difficulty and slate option, which are never evicted. */
function bestIds(items: readonly HistoryItem[]): Set<string> {
  const best = new Map<string, { id: string; score: number; at: number }>()
  for (const { record } of items) {
    if (!record || record.dev || record.phase !== Phase.Over) continue
    const key = `${record.mode}-${record.difficulty}-${record.options}`
    const prev = best.get(key)
    if (!prev || record.score > prev.score || (record.score === prev.score && record.at > prev.at)) {
      best.set(key, { id: record.id, score: record.score, at: record.at })
    }
  }
  return new Set([...best.values()].map((one) => one.id))
}

/** Deduplicates by id, keeps newest first, and enforces `HISTORY_LIMIT` without pushing out any difficulty's best score. */
function boundItems(items: readonly HistoryItem[]): HistoryItem[] {
  const seen = new Set<string>()
  const unique: HistoryItem[] = []
  for (const item of [...items].sort((a, b) => b.summary.at - a.summary.at)) {
    if (seen.has(item.summary.id)) continue
    seen.add(item.summary.id)
    unique.push(item)
  }
  if (unique.length <= HISTORY_LIMIT) return unique
  const keepIds = bestIds(unique)
  let room = Math.max(0, HISTORY_LIMIT - keepIds.size)
  return unique.filter((item) => {
    if (keepIds.has(item.summary.id)) return true
    if (room > 0) { room--; return true }
    return false
  })
}

/** Writes the bounded history. On storage quota failure, drops oldest non-protected records first; never touches `gemtd.run` or scores. */
function writeItems(items: readonly HistoryItem[]): boolean {
  const keep = boundItems(items)
  for (;;) {
    try {
      localStorage.setItem(KEY, JSON.stringify(keep.map((item) => item.raw)))
      return true
    } catch {
      if (keep.length === 0) return false
      const keepIds = bestIds(keep)
      let dropAt = -1
      for (let i = keep.length - 1; i >= 0; i--) {
        if (!keepIds.has(keep[i]!.summary.id)) { dropAt = i; break }
      }
      if (dropAt < 0) dropAt = keep.length - 1
      keep.splice(dropAt, 1)
    }
  }
}

let recordedId = ''

/** Writes the finished run in the simulation into history, once per run. */
export function recordFinished(): void {
  if (game.viewing || !ended()) return
  const id = runId() || crypto.getRandomValues(new Uint32Array(2)).join('-')
  if (id === recordedId) return
  recordedId = id
  const existing = listHistory()
  if (existing.some((item) => item.summary.id === id)) return

  const state = game.state
  const cells = sim.cells()
  const counts = sim.counts()
  const rawSave = capture(game.seed, state, cells, sim.towers, sim.towerCount, counts)
  // `capture` assumes between-waves state; clamp wave and lives so `restore` replays a finished board cleanly without false refusals.
  const save: Save = {
    ...rawSave,
    wave: Math.min(state.wave, state.waves + 1),
    lives: Math.max(1, state.lives),
    placed: [],
    ready: true,
  }
  const dealtList = sim.dealt()
  const dealt: SavedDealt[] = dealtList.map((d) => [d.anchor, d.kind, d.level, d.damage, d.finale])
  const metric = state.phase === Phase.Over ? 'finale' : 'damage'
  const ranked = [...dealtList].filter((d) => d[metric] > 0).sort((a, b) => b[metric] - a[metric] || b.damage - a.damage)
  const top = (ranked.length > 0 ? ranked : dealtList).slice(0, 3).map((d) => d.kind)
  const record: HistoryRecord = {
    v: HISTORY_VERSION, id, at: Date.now(), seed: game.seed, mode: state.mode, difficulty: state.difficulty, options: state.options,
    dev: state.dev, endless: state.endless, phase: state.phase, wave: state.wave, waves: state.waves, number: state.number, numbers: state.numbers,
    score: state.score, scored: sim.scored(), gold: state.gold, lives: state.lives, kills: state.kills, luck: state.luck,
    top, save, dealt,
  }
  const item = inspectEntry(record, 0)
  writeItems([item, ...existing])
}

// As soon as the run is over: the results come up seconds later, and the page may be closed by then.
on('refresh', recordFinished)

/** Turns a stored record into the plain object that `results.ts` reads. */
export function recordToResults(r: HistoryRecord): RunResults {
  const stats = statsFromCounts(r.save.stats ?? [r.wave, r.gold])
  const dealt: Dealt[] = r.dealt.map(([anchor, kind, level, damage, finale]) => ({ anchor, kind, level, damage, finale }))
  return {
    phase: r.phase, wave: r.wave, waves: r.waves, number: r.number, numbers: r.numbers,
    mode: r.mode, difficulty: r.difficulty, options: r.options,
    score: r.score, scored: r.scored, gold: r.gold, kills: r.kills, luck: r.luck, dev: r.dev,
    stats, dealt,
  }
}

// ---------- Dates and labels ----------

export function formatDate(at: number): string {
  if (!at) return 'Unknown date'
  const date = new Date(at)
  const sameYear = date.getFullYear() === new Date().getFullYear()
  return date.toLocaleDateString('en-GB', sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' })
}

function difficultyLabel(difficulty: number, options: number): string {
  const name = difficulty >= 0 ? DIFFICULTIES[difficulty]!.name : 'Unknown'
  return `${name}${options & Option.Slates ? ' with slates' : ''}`
}

/** Short label shown at the top of the board while inspecting a finished run. */
export function historyLabel(record: Pick<HistoryRecord, 'at' | 'difficulty' | 'options' | 'dev'>): string {
  return `From ${formatDate(record.at)}, ${difficultyLabel(record.difficulty, record.options)}${record.dev ? ' · Dev' : ''}`
}

function outcomeLabel(summary: HistorySummary): string {
  if (summary.phase === Phase.Over) return number(summary.score)
  if (summary.wave > 0 && summary.wave <= summary.waves + 1) {
    if (summary.wave > summary.waves) return 'The finale'
    if (summary.number > 0 && summary.wave <= game.state.waves + 1) {
      return sim.wave(summary.wave).boss ? RoundName(summary.wave, summary.waves) : `Wave ${summary.number}`
    }
    return `Wave ${summary.number || summary.wave}`
  }
  return 'Unreadable run'
}

// ---------- List dialog ----------

export function showHistory(): void {
  drawHistory()
  openDialog('history')
}

export function drawHistory(): void {
  const box = $('history')
  const items = listHistory()
  const close = button('×', () => { play.click(); showStart() }, 'close')
  close.title = 'Back (Esc)'
  close.setAttribute('aria-label', 'Back')

  const head = make('div', 'history-head')
  head.append(make('h2', '', 'History'), close)

  let content: HTMLElement
  if (items.length === 0) {
    content = make('p', 'empty', 'No finished runs yet.')
  } else {
    const list = make('ol', 'history-list')
    list.append(...items.map((item, index) => rowOf(item, index)))
    content = list
  }

  const foot = make('div', 'choices')
  foot.append(button('Back <kbd>Esc</kbd>', () => { play.click(); showStart() }, 'go'))
  box.replaceChildren(head, content, foot)
}

function rowOf(item: HistoryItem, index: number): HTMLElement {
  const { summary, record, problem } = item
  const li = make('li', problem ? 'broken' : '')
  li.dataset.id = summary.id

  const diff = summary.difficulty >= 0 ? DIFFICULTIES[summary.difficulty]!.name : ''
  const tags = [
    diff ? `<span>${diff}</span>` : '',
    summary.options & Option.Slates ? '<em class="tag">Slates</em>' : '',
    summary.dev ? '<em class="tag dev">Dev</em>' : '',
    summary.at > 0 ? `<time>${formatDate(summary.at)}</time>` : '',
  ].filter(Boolean).join('')

  const gems = summary.top.length > 0
    ? `<span class="top-gems">${summary.top.map((kind) => `<span title="${kindName(kind)}" data-kind="${kind}">${iconOf(kind)}</span>`).join('')}</span>`
    : '<span class="top-gems"></span>'

  const outcomeClass = summary.phase === Phase.Over ? 'outcome won' : 'outcome lost'
  const note = problem ? `<span class="broken-note">${problem}</span>` : ''
  const main = button(
    `<span class="${outcomeClass}"><b>${outcomeLabel(summary)}</b>${note}</span><span class="meta">${tags}</span>${gems}`,
    () => {
      if (!record) return
      play.click()
      openHistoryRecord(record)
    },
    'entry',
  )
  if (!record) {
    main.disabled = true
    main.title = problem ?? 'This record cannot be opened'
  } else {
    main.title = `Open board and results (${historyLabel(record)})`
  }

  const del = button('×', () => {
    play.click()
    deleteEntry(index, summary.id)
    drawHistory()
  }, 'delete')
  del.title = 'Delete from history'
  del.setAttribute('aria-label', 'Delete from history')

  li.append(main, del)
  return li
}

function deleteEntry(index: number, id: string): void {
  const items = listHistory()
  const at = items.findIndex((item, i) => item.summary.id === id && (id.startsWith('broken-') ? i === index : true))
  if (at < 0) return
  items.splice(at, 1)
  writeItems(items)
}

// ---------- Viewing a finished board ----------

function drawBar(record: HistoryRecord): void {
  const bar = $('history-bar')
  const back = button('Back <kbd>Esc</kbd>', () => {
    play.click()
    leaveToList()
  })
  back.id = 'history-back'
  bar.replaceChildren(make('span', '', historyLabel(record)), back)
  bar.hidden = false
}

/** Rebuilds a history record's final board on a separate handle and shows its results screen on top. */
export function openHistoryRecord(record: HistoryRecord, showDialog = true): void {
  flush()
  parkSelection()
  suspendDev(true)
  let lost: string[] = []
  enterView(record, () => { lost = restore(sim, record.save) })
  $('hud').classList.add('viewing')
  $('cover').classList.toggle('on', game.coverage)
  drawBar(record)
  showHistoryEnd(record, lost)
  if (!showDialog) closeDialogs()
  if (lost.length > 0) toast(`Opened, but this no longer fits the rules: ${lost.join(', ')}`, true)
}

/** Leaves the history board, restores the parked active run untouched, and returns to the History list. */
export function leaveToList(): void {
  $('history-bar').hidden = true
  $('hud').classList.remove('viewing')
  leaveView()
  restoreSelection()
  suspendDev(false)
  $('cover').classList.toggle('on', game.coverage)
  showHistory()
}

/** Called on Esc when looking at a history board with nothing else to close. */
export function leaveHistoryBoard(): boolean {
  if (!game.viewing) return false
  play.click()
  leaveToList()
  return true
}

// ---------- Look switch handover & cross-tab sync ----------

interface Handover { id?: string; board?: boolean; list?: boolean }

/** Remembers the current history view across a look-switch reload, without touching `gemtd.run`. */
export function saveHistoryHandover(): boolean {
  if (game.viewing) {
    try { sessionStorage.setItem(HANDOVER, JSON.stringify({ id: game.viewing.id, board: $('end').hidden })) } catch { /* Storage unavailable. */ }
    return true
  }
  if (!$('history').hidden) {
    try { sessionStorage.setItem(HANDOVER, JSON.stringify({ list: true })) } catch { /* Storage unavailable. */ }
    return true
  }
  return false
}

/** Reopens the history view left by a look-switch reload, once. Answers whether it took over startup. */
export function takeHistoryHandover(): boolean {
  let raw: Handover | null = null
  try {
    raw = JSON.parse(sessionStorage.getItem(HANDOVER) ?? 'null') as Handover | null
    sessionStorage.removeItem(HANDOVER)
  } catch { return false }
  if (!raw || typeof raw !== 'object') return false
  if (raw.list) {
    showHistory()
    return true
  }
  if (typeof raw.id === 'string') {
    const found = listHistory().find((item) => item.record?.id === raw.id)
    if (found?.record) {
      openHistoryRecord(found.record, !raw.board)
      return true
    }
    showHistory()
    return true
  }
  return false
}

addEventListener('storage', (event) => {
  if (event.key === KEY && !$('history').hidden) drawHistory()
})
on('start', () => {
  $('history-bar').hidden = true
  $('hud').classList.remove('viewing')
  suspendDev(false)
})
