// What can be made of the selected gems, in words, and what Space does. The simulation says what is possible and which
// gems go for it; an action then uses exactly those.
import { TYPES } from './content'
import { button } from './dom'
import { command, ended, game, isDrafted, kindAt, makeFrom, on, roundName, sim, view } from './game'
import { named } from './icons'
import { onSelect, select, selectedGems, setAdding } from './selection'
import { showResults } from './screens'
import { Command, HAND, Phase, QUALITIES, TOWER, type Offer } from './sim'

export interface Action {
  offer: Offer
  /** Markup, as in `Main`. */
  text: string
  key: string
  /** Combining, specials and slates: what a player would rather do than keep the gem as it is. */
  better: boolean
  run(): void
}

/** How each command is offered. `better` and `key` as in `Action`; only the first of a sort has the key. */
const SORTS: Record<number, { verb: string; key: string; better: boolean }> = {
  [Command.Special]: { verb: 'Make', key: 'F', better: true },
  [Command.Slate]: { verb: 'Make', key: 'L', better: true },
  [Command.Combine]: { verb: 'Combine into', key: 'C', better: true },
  [Command.Keep]: { verb: 'Keep', key: 'K', better: false },
  [Command.Downgrade]: { verb: 'Downgrade to', key: 'D', better: false },
}

function run({ command: kind, arg, used, place }: Offer): void {
  const chosen = kind === Command.Combine || kind === Command.Special || kind === Command.Slate
  if (!(chosen ? makeFrom(kind, used, arg) : command(kind, used[0]))) return
  setAdding(false)
  select(kind === Command.Special || kind === Command.Slate ? [place] : [])
}

function actionsFor(gems: readonly number[]): Action[] {
  const offers = ended() || gems.length === 0 ? [] : sim.offers(gems)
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

// ---------- Specials and slates ----------

/** Something the recipe book tells about. Slates are numbered on from the specials, as in `sim.fits`. */
export interface Recipe {
  number: number
  result: number
  /** For each ingredient the kinds that will do. */
  slots: number[][]
  /** Which of them are there. The gems of a slate have to be in this draft. */
  have: boolean[]
  /** For one that takes any kinds of `slots[0]` as long as all differ: which of those are there. */
  among?: boolean[]
  /** What it would take, if it can be made now. */
  offer: Offer | undefined
}

/** For each ingredient of recipe `number` the kinds that will do. */
export function slotsOf(number: number): number[][] {
  const special = sim.recipes[number]
  if (special?.types) return Array.from({ length: special.types }, () => TYPES.map((_, type) => type * QUALITIES + special.quality))
  if (special) return special.from.map((kind) => [kind])
  const { gem, beside, parts } = sim.slates[number - sim.recipes.length]!
  return parts.length > 0 ? parts.map((kind) => [kind]) : [[gem], beside]
}
export const resultOf = (number: number): number => (sim.recipes[number] ?? sim.slates[number - sim.recipes.length]!).result

export function specials(): Recipe[] {
  const bits = sim.recipeState()
  const over = ended()
  return sim.recipes.map(({ result, types }, number) => {
    const slots = slotsOf(number)
    return {
      number, result, slots, have: slots.map((_, i) => (bits[number]! & (1 << i)) !== 0), offer: !over && bits[number]! & 128 ? offerOf(number) : undefined,
      ...(types > 0 && { among: TYPES.map((_, type) => (bits[number]! & (256 << type)) !== 0) }),
    }
  })
}

export function slates(): Recipe[] {
  const drafted = game.drafted.filter(isDrafted)
  const laid = [...view.slates.all.keys()]
  const kinds = new Set([...drafted, ...laid].map(kindAt))
  const offers = ended() ? [] : [...laid, ...drafted].flatMap((anchor) => sim.offers([anchor])).filter((offer) => offer.command === Command.Slate)
  return sim.slates.map(({ result }, row) => {
    const slots = slotsOf(sim.recipes.length + row)
    return { number: sim.recipes.length + row, result, slots, have: slots.map((able) => able.some((kind) => kinds.has(kind))), offer: offers.find((offer) => offer.arg === row) }
  })
}

/** A gem on the board that can become recipe `number` now, drafted ones first, or -1. */
function makerOf(number: number): number {
  const kinds = new Set(slotsOf(number).flat())
  const able = (anchor: number): boolean => sim.options(anchor).recipes.includes(number)
  const drafted = game.drafted.find((anchor) => isDrafted(anchor) && able(anchor))
  if (drafted !== undefined) return drafted
  for (let i = 0; i < sim.towerCount; i++) {
    if (kinds.has(sim.towers[i * TOWER + 1]!) && able(sim.towers[i * TOWER]!)) return sim.towers[i * TOWER]!
  }
  return -1
}

/** Which gems recipe `number` would take, if it can be made now. */
function offerOf(number: number): Offer | undefined {
  const maker = makerOf(number)
  return maker < 0 ? undefined : sim.offers([maker]).find((offer) => offer.command === Command.Special && offer.arg === number)
}

// ---------- The big button ----------

/** What the big button and Space do now. Without `run` there is nothing to do yet. */
export interface Main { text: string; note: string; run?: () => void }

export function mainAction(): Main {
  const { state } = game
  if (state.phase === Phase.Draft) return { text: `Place ${HAND - state.placed} more`, note: '' }
  if (state.phase === Phase.Ready) return { text: `Start ${roundName(state.wave + 1)}`, note: '', run: () => void command(Command.Start) }
  if (state.phase >= Phase.Over) return { text: 'Show the results', note: '', run: showResults }
  if (state.phase !== Phase.Choose) return { text: '', note: '' }
  // Only what settles the draft: a special of towers alone leaves it open.
  const settling = actions().filter(({ offer }) => offer.used.some(isDrafted))
  const better = settling.filter((action) => action.better)
  if (better.length > 1) return { text: `Pick one of ${better.length} on the right`, note: `This can become ${better.map(({ offer }) => named(offer.result)).join(' or ')}.` }
  const action = better[0] ?? settling.find((one) => one.key === 'K')
  if (action) return { text: action.text, note: '', run: action.run }
  return { text: 'Choose a gem to keep', note: '' }
}

/** What better chances cost now, or once those are the best, better luck. 0 when both are. */
export const raisePrice = (): number => game.state.levelPrice || game.state.luckPrice
export const canRaise = (): boolean => raisePrice() > 0 && game.state.gold >= raisePrice() && game.state.phase < Phase.Over
