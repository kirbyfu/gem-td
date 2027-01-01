// What can be made of the selected gems, in words, and what Space / Q W E R do.
// The simulation says what is possible and which gems go for it; an action then uses exactly those.
import { KIND_LOOKS, TYPES } from './content'
import { button } from './dom'
import { command, ended, game, isDrafted, isSlate, isTower, kindAt, makeFrom, on, roundName, setMoving, sim, view } from './game'
import { named } from './icons'
import { only, onSelect, select, selectedGems, setAdding } from './selection'
import { showResults } from './screens'
import { Command, HAND, NONE, Phase, QUALITIES, TOWER, type Offer } from './sim'

const SLOTS = ['Q', 'W', 'E', 'R'] as const

export interface Action {
  offer: Offer
  /** Markup label without key. */
  text: string
  /** Assigned key: 'Space', 'Q', 'W', 'E', 'R', or ''. */
  key: string
  /** Combining, specials and slates: what a player would rather do than keep the gem as it is. */
  better: boolean
  /** True only when this action is the single gold Space button on screen. */
  gold: boolean
  run(): void
}

export interface PanelExtra {
  kind: 'upgrade' | 'move'
  key: string
  result?: number
  price?: number
  moves?: number
  run(): void
}

/** How each command is offered. */
const SORTS: Record<number, { verb: string; better: boolean }> = {
  [Command.Special]: { verb: 'Make', better: true },
  [Command.Slate]: { verb: 'Make', better: true },
  [Command.Combine]: { verb: 'Combine into', better: true },
  [Command.Keep]: { verb: 'Keep', better: false },
  [Command.Downgrade]: { verb: 'Downgrade to', better: false },
}

function run({ command: kind, arg, used, place }: Offer): void {
  const chosen = kind === Command.Combine || kind === Command.Special || kind === Command.Slate
  if (!(chosen ? makeFrom(kind, used, arg) : command(kind, used[0]))) return
  setAdding(false)
  select(kind === Command.Special || kind === Command.Slate ? [place] : [])
}

function actionsFor(gems: readonly number[]): Action[] {
  const offers = gems.length > 0 ? sim.offers(gems) : []
  const list: Action[] = offers.map((offer) => {
    const { verb, better } = SORTS[offer.command]!
    return { offer, text: `${verb} ${named(offer.result)}`, key: '', better, gold: false, run: () => run(offer) }
  })
  // In Choose, Space takes the first special/slate/combine that settles the draft, else keep.
  if (game.state.phase === Phase.Choose) {
    const settling = list.filter(({ offer }) => offer.used.some(isDrafted))
    const best = settling.find((one) => one.better) ?? settling.find((one) => one.offer.command === Command.Keep)
    if (best) {
      best.gold = true
      best.key = 'Space'
      const at = list.indexOf(best)
      if (at > 0) {
        list.splice(at, 1)
        list.unshift(best)
      }
    }
  }
  let slot = 0
  for (const one of list) if (!one.gold) one.key = SLOTS[slot++] ?? ''
  return list
}

let known: Action[] | undefined
const forget = (): void => { known = undefined }
on('refresh', forget)
onSelect(forget)
/** Everything that can be made of the selected gems without gold, best first. Kept until something changes, so that an
    action takes the gems it was shown with, even if other ones have done less by now. */
export const actions = (): Action[] => (known ??= actionsFor(selectedGems()))

/** Extra panel actions after craft/draft offers: upgrade for gold, then move a slate, taking the next QWER letters. */
export function panelExtras(): PanelExtra[] {
  const anchor = only()
  if (anchor < 0 || ended()) return []
  const extras: PanelExtra[] = []
  let slot = actions().filter((one) => !one.gold).length
  if (isTower(anchor)) {
    const { upgrade, price } = sim.options(anchor)
    if (upgrade !== NONE) extras.push({ kind: 'upgrade', key: SLOTS[slot++] ?? '', result: upgrade, price, run: () => void command(Command.Upgrade, anchor) })
  }
  if (isSlate(anchor) && game.moving !== anchor) {
    const moves = view.slates.all.get(anchor)?.moves ?? 0
    if (moves > 0) extras.push({ kind: 'move', key: SLOTS[slot++] ?? '', moves, run: () => setMoving(anchor) })
  }
  return extras
}

/** The gold Space action in the panel, if the selection settles the draft in Choose. */
export const goldAction = (): Action | undefined => actions().find((one) => one.gold)

/** What is shown on the board while no action is pointed at: what a player most likely wants. */
export const likely = (): Action | undefined => goldAction() ?? actions().find((one) => one.better) ?? actions().find((one) => one.offer.command === Command.Keep)
/** The same for a gem that needn't be selected. */
export const likelyFor = (anchor: number): Offer | undefined => actionsFor([anchor])[0]?.offer

/** Runs the Q/W/E/R panel action at `index` (0..3). */
export function runSlot(index: number): boolean {
  const key = SLOTS[index]
  if (!key) return false
  const action = actions().find((one) => one.key === key)
  if (action) {
    action.run()
    return true
  }
  const extra = panelExtras().find((one) => one.key === key)
  if (extra) {
    extra.run()
    return true
  }
  return false
}

/** Short explanation for an offer's tooltip, without cluttering the panel. */
export function offerTitle({ command: kind, used, place }: Offer): string {
  const [stays, ...others] = used
  const lines: string[] = []
  if (kind === Command.Combine) lines.push(`Uses ${used.length} ${KIND_LOOKS[kindAt(stays!)]!.name}`)
  else if (others.length > 0) lines.push(`Uses ${others.map((anchor) => KIND_LOOKS[kindAt(anchor)]!.name).join(', ')}`)
  if (kind === Command.Slate && isDrafted(stays!)) lines.push('Lies in the floor, opening its tile')
  if (place !== stays) lines.push('Placed away from another of its family, where the board shows')
  return lines.join('. ')
}

export const actionButton = (action: Action): HTMLButtonElement => {
  const one = button(`${action.text}${action.key ? ` <kbd>${action.key}</kbd>` : ''}`, action.run, action.gold ? 'go' : '')
  const tip = offerTitle(action.offer)
  if (tip) one.title = tip
  return one
}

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
  return sim.recipes.map(({ result, types }, number) => {
    const slots = slotsOf(number)
    return {
      number, result, slots, have: slots.map((_, i) => (bits[number]! & (1 << i)) !== 0), offer: bits[number]! & 128 ? offerOf(number) : undefined,
      ...(types > 0 && { among: TYPES.map((_, type) => (bits[number]! & (256 << type)) !== 0) }),
    }
  })
}

export function slates(): Recipe[] {
  const drafted = game.drafted.filter(isDrafted)
  const laid = [...view.slates.all.keys()]
  const kinds = new Set([...drafted, ...laid].map(kindAt))
  const offers = [...laid, ...drafted].flatMap((anchor) => sim.offers([anchor])).filter((offer) => offer.command === Command.Slate)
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

// ---------- The column's main button ----------

/** What the left column's main button shows. In Choose with a settling selection, or Draft with rocks, the gold button is in the panel instead. */
export interface Main { text: string; run?: () => void }

export function mainAction(filling = false): Main {
  const { state } = game
  if (state.phase === Phase.Draft) return filling ? { text: '' } : { text: `Place ${HAND - state.placed} more` }
  if (state.phase === Phase.Ready) return { text: `Start ${roundName(state.wave + 1)}`, run: () => void command(Command.Start) }
  if (state.phase >= Phase.Over) return { text: 'Show results', run: showResults }
  if (state.phase === Phase.Choose) return goldAction() ? { text: '' } : { text: 'Choose a gem' }
  return { text: '' }
}

/** What better chances cost now, or once those are the best, better luck. 0 when both are. */
export const raisePrice = (): number => game.state.levelPrice || game.state.luckPrice
export const canRaise = (): boolean => raisePrice() > 0 && game.state.gold >= raisePrice() && game.state.phase < Phase.Over
