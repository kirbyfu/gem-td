// The dev mode's part that isn't on screen: opening scenarios and saves, and the saves themselves. The simulation does the
// work; see `sim_dev` in docs/INTERFACE.md. The panel is in dev-panel.ts.
import { plain, recall, remember, toast } from './dom'
import { brushCommand, building, devCommand, ERASER, game, on, RoundName, sim, startRun } from './game'
import { capture, check, Dev, parse, restore, type Save } from './save'
import scenarios from './scenarios.json'
import { leave, waiting } from './screens'
import { Phase } from './sim'

export interface Scenario { id: string; name: string; about: string; save: Save }
export const SCENARIOS: readonly Scenario[] = scenarios

// ---------- Where the run was ----------

/** The run as it was last between waves, and at the start of that round's draft or as it was opened in the middle of it. */
let latest: Save | undefined
let drafting: Save | undefined
const now = (): Save => capture(game.seed, game.state, game.cells, sim.towers, sim.towerCount, sim.counts())

on('start', () => (latest = drafting = undefined))
on('refresh', () => {
  if (!building()) return
  latest = now()
  if (!drafting || (game.state.phase === Phase.Draft && game.state.placed === 0)) drafting = latest
})

/** What a save keeps now. During a wave that is the state from before it. */
export const current = (): Save => latest ?? now()

/** Sends a dev command. Behind the start screen it goes to a new run. */
export function dev(kind: number, cell = 0, arg = 0): boolean {
  if (waiting()) leave()
  if (!devCommand(kind, cell, arg)) return false
  follow(kind)
  return true
}

/** The place of the gems placed among the numbers of `sim_stats`. */
const PLACED = 7

/** What `save` counted, but with the gems placed as in `before`: those of the draft go back into the hand. */
const unplaced = ({ stats = [] }: Save, before: Save): number[] =>
  Array.from({ length: Math.max(stats.length, PLACED + 1) }, (_, i) => (i === PLACED ? before.stats?.[i] : stats[i]) ?? 0)

/** Lets a change count for the restart too, whenever in the round it was made. */
function follow(kind: number): void {
  if (!drafting || !latest) return
  const { gold, lives, level: chances, luck, hand } = game.state
  if (kind === Dev.Gold) drafting = { ...drafting, gold }
  if (kind === Dev.Lives) drafting = { ...drafting, lives }
  if (kind === Dev.Chances || kind === Dev.Luck) drafting = { ...drafting, chances, luck }
  if (kind === Dev.Hand) drafting = { ...drafting, hand }
  // The board as it is now, without the gems that aren't settled and what luck did to them.
  if (kind === Dev.Put || kind === Dev.Erase) drafting = { ...latest, placed: [], ready: false, hand: drafting.hand, wish: drafting.wish, stats: unplaced(latest, drafting) }
}

/** Uses the tool on the tile anchored at a cell. */
export const useBrush = (anchor: number): boolean => dev(brushCommand(), anchor, game.brush === ERASER ? 0 : game.brush)

// ---------- Opening ----------

/** Puts a saved state in place of this run and says what no longer fits. */
export function open(save: Save, name = ''): void {
  // A switch of the person who tests, not part of the situation.
  const { endless } = game.state
  let lost: string[] = []
  startRun(save.seed, save.difficulty, save.mode, save.options, () => {
    lost = restore(sim, save)
    if (endless) sim.dev(Dev.Endless, 0, 1)
  })
  if (lost.length > 0) toast(`Opened, but this no longer fits the rules: ${lost.join(', ')}`, true)
  else if (name !== '') toast(`${RoundName(save.wave)}: ${plain(name)}`)
}

export function openText(text: string): boolean {
  const save = parse(text)
  if (typeof save === 'string') {
    toast(save, true)
    return false
  }
  open(save, 'opened from text')
  return true
}

export function restartWave(): void { if (drafting) open(drafting, 'its draft again') }

/** For ?dev=name. */
export function openScenario(id: string): boolean {
  const found = SCENARIOS.find((one) => one.id === id)
  if (found) open(found.save, found.name)
  return found !== undefined
}

// ---------- Saves in this browser ----------

export interface Slot { name: string; at: number; save: unknown }
export const slots = (): Slot[] => recall<Slot[]>('saves', [])
const keep = (all: Slot[]): boolean => remember('saves', all)

/** Saves under a name, in place of an older one of that name. */
export function saveAs(name: string): void {
  const kept = keep([{ name, at: Date.now(), save: current() }, ...slots().filter((slot) => slot.name !== name)])
  if (kept) toast(building() ? 'Saved' : 'Saved as it was before this wave')
  else toast("This browser doesn't let the page save anything", true)
}
export const forget = (name: string): void => void keep(slots().filter((slot) => slot.name !== name))
export function openSlot({ name, save }: Slot): void {
  const checked = check(save)
  if (typeof checked === 'string') toast(checked, true)
  else open(checked, name)
}
