// What can be made of the selected gems, in words, and what Space does. The simulation says what is possible and which
// gems go for it; an action then uses exactly those.
import { button } from './dom'
import { command, game, isDrafted, makeFrom, on, sim } from './game'
import { named } from './icons'
import { onSelect, select, selectedGems, setAdding } from './selection'
import { Command, HAND, Phase, TOWER, type Offer } from './sim'

export interface Action {
  offer: Offer
  /** Markup, as in `Main`. */
  text: string
  key: string
  /** Combining and specials: what a player would rather do than keep the gem as it is. */
  better: boolean
  run(): void
}

/** How each command is offered. `better` and `key` as in `Action`; only the first of a sort has the key. */
const SORTS: Record<number, { verb: string; key: string; better: boolean }> = {
  [Command.Special]: { verb: 'Make', key: 'F', better: true },
  [Command.Combine]: { verb: 'Combine into', key: 'C', better: true },
  [Command.Keep]: { verb: 'Keep', key: 'K', better: false },
  [Command.Downgrade]: { verb: 'Downgrade to', key: 'D', better: false },
}

function run({ command: kind, arg, used }: Offer): void {
  const chosen = kind === Command.Combine || kind === Command.Special
  if (!(chosen ? makeFrom(kind, used, arg) : command(kind, used[0]))) return
  setAdding(false)
  select(kind === Command.Special ? [used[0]!] : [])
}

function actionsFor(gems: readonly number[]): Action[] {
  const offers = gems.length > 0 ? sim.offers(gems) : []
  return offers.map((offer, i) => {
    const { verb, key, better } = SORTS[offer.command]!
    const first = offers.findIndex((other) => other.command === offer.command) === i
    return { offer, text: `${verb} ${named(offer.result)}`, key: first ? key : '', better, run: () => run(offer) }
  })
}

let known: Action[] | undefined
const forget = (): void => { known = undefined }
on('refresh', forget)
onSelect(forget)
/** Everything that can be made of the selected gems without gold, best first. Kept until something changes, so that an
    action takes the gems it was shown with, even if other ones have done less by now. */
export const actions = (): Action[] => (known ??= actionsFor(selectedGems()))

/** What is shown on the board while no action is pointed at: what a player most likely wants. */
export const likely = (): Action | undefined => actions().find((one) => one.better) ?? actions().find((one) => one.key === 'K')
/** The same for a gem that needn't be selected. */
export const likelyFor = (anchor: number): Offer | undefined => actionsFor([anchor])[0]?.offer

/** Runs the action with this key for the selected gems. */
export function runKey(key: string): boolean {
  const action = actions().find((one) => one.key === key)
  action?.run()
  return action !== undefined
}

export const actionButton = (action: Action): HTMLButtonElement =>
  button(`${action.text}${action.key ? ` <kbd>${action.key}</kbd>` : ''}`, action.run, action.better ? 'go' : '')

// ---------- Specials ----------

/** A gem on the board that can become recipe `number` now, drafted ones first, or -1. */
export function makerOf(number: number): number {
  const { from } = sim.recipes[number]!
  const able = (anchor: number): boolean => sim.options(anchor).recipes.includes(number)
  const drafted = game.drafted.find((anchor) => isDrafted(anchor) && able(anchor))
  if (drafted !== undefined) return drafted
  for (let i = 0; i < sim.towerCount; i++) {
    if (from.includes(sim.towers[i * TOWER + 1]!) && able(sim.towers[i * TOWER]!)) return sim.towers[i * TOWER]!
  }
  return -1
}

/** Which gems recipe `number` would take, if it can be made now. */
export function offerOf(number: number): Offer | undefined {
  const maker = makerOf(number)
  return maker < 0 ? undefined : sim.offers([maker]).find((offer) => offer.command === Command.Special && offer.arg === number)
}

// ---------- The big button ----------

/** What the big button and Space do now. Without `run` there is nothing to do yet. */
export interface Main { text: string; note: string; run?: () => void }

export function mainAction(): Main {
  const { state } = game
  if (state.phase === Phase.Draft) return { text: `Place ${HAND - state.placed} more`, note: '' }
  if (state.phase === Phase.Ready) return { text: state.wave === state.waves ? 'Start the finale' : `Start wave ${state.wave + 1}`, note: '', run: () => void command(Command.Start) }
  if (state.phase !== Phase.Choose) return { text: '', note: '' }
  // Only what settles the draft: a special of towers alone leaves it open.
  const settling = actions().filter(({ offer }) => offer.used.some(isDrafted))
  const better = settling.filter((action) => action.better)
  if (better.length > 1) return { text: `Pick one of ${better.length} on the right`, note: `This can become ${better.map(({ offer }) => named(offer.result)).join(' or ')}.` }
  const action = better[0] ?? settling.find((one) => one.key === 'K')
  if (action) return { text: action.text, note: '', run: action.run }
  return { text: 'Choose a gem to keep', note: '' }
}

export const canRaise = (): boolean => game.state.levelPrice > 0 && game.state.gold >= game.state.levelPrice && game.state.phase < Phase.Over
