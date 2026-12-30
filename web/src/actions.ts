// What can be done with a gem now, in words, and what Space does. The simulation says what is possible.
import { play } from './audio'
import { button, toast } from './dom'
import { command, game, isDrafted, isTower, sim } from './game'
import { named } from './icons'
import { only, select } from './selection'
import { Command, kindOf, NONE, Phase, HAND, TOWER } from './sim'

export interface Action {
  /** Markup, as in `Main`. */
  text: string
  key: string
  /** The kind it makes. */
  result: number
  /** Combining and specials: what a player would rather do than keep the gem as it is. */
  better: boolean
  run(): void
}

/** Everything that can be made from the gem at `anchor` without gold, best first. */
export function actionsFor(anchor: number): Action[] {
  const options = sim.options(anchor)
  const kind = kindOf(game.cells[anchor]!)
  const actions: Action[] = options.recipes.map((number, i) => {
    const { result } = sim.recipes[number]!
    return {
      text: `Make ${named(result)}`, key: i === 0 ? 'F' : '', result, better: true,
      run: () => { if (command(Command.Special, anchor, number)) select([anchor]) },
    }
  })
  const settle = (code: number) => (): void => { if (command(code, anchor)) select([]) }
  if (options.combine !== NONE) {
    actions.push({ text: `Combine into ${named(options.combine)}`, key: 'C', result: options.combine, better: true, run: settle(Command.Combine) })
  }
  if (options.keep) actions.push({ text: `Keep ${named(kind)}`, key: 'K', result: kind, better: false, run: settle(Command.Keep) })
  if (options.downgrade !== NONE) {
    actions.push({ text: `Downgrade to ${named(options.downgrade)}`, key: 'D', result: options.downgrade, better: false, run: settle(Command.Downgrade) })
  }
  return actions
}

/** Runs the action with this key for the selected gem. */
export function runKey(key: string): boolean {
  const anchor = only()
  if (!isDrafted(anchor) && !isTower(anchor)) return false
  const action = actionsFor(anchor).find((one) => one.key === key)
  action?.run()
  return action !== undefined
}

export const actionButton = (action: Action): HTMLButtonElement =>
  button(`${action.text}${action.key ? ` <kbd>${action.key}</kbd>` : ''}`, action.run, action.better ? 'go' : '')

/** What the other drafted gems could become, that would be lost by settling on `action` with the gem at `anchor`. */
function givenUp(anchor: number, action: Action): string[] {
  /** Towers by kind afterwards, near enough. */
  const left = new Map<number, number>()
  const count = (kind: number): void => { left.set(kind, (left.get(kind) ?? 0) + 1) }
  for (let i = 0; i < sim.towerCount; i++) count(sim.towers[i * TOWER + 1]!)
  count(action.result)
  const lost = new Set<number>()
  for (const other of game.drafted) {
    if (other === anchor || !isDrafted(other)) continue
    const options = sim.options(other)
    if (options.combine !== NONE) lost.add(options.combine)
    for (const number of options.recipes) {
      const { result, from } = sim.recipes[number]!
      // Still possible afterwards if the board alone has all its gems.
      const need = (kind: number): number => from.filter((one) => one === kind).length
      if (!from.every((kind) => (left.get(kind) ?? 0) >= need(kind))) lost.add(result)
    }
  }
  lost.delete(action.result)
  return [...lost].map(named)
}

/** What the big button and Space do now. Without `run` there is nothing to do yet. */
export interface Main { text: string; note: string; run?: () => void }

let sure = { anchor: -1, until: 0 }

export function mainAction(): Main {
  const { state } = game
  if (state.phase === Phase.Draft) return { text: `Place ${HAND - state.placed} more`, note: '' }
  if (state.phase === Phase.Ready) return { text: state.wave === state.waves ? 'Start the finale' : `Start wave ${state.wave + 1}`, note: '', run: () => void command(Command.Start) }
  if (state.phase !== Phase.Choose) return { text: '', note: '' }
  const anchor = only()
  if (!isDrafted(anchor)) return { text: 'Choose a gem to keep', note: '' }
  const actions = actionsFor(anchor)
  const better = actions.filter((action) => action.better)
  if (better.length > 1) return { text: `Pick one of ${better.length} on the right`, note: `This gem can become ${better.map((action) => named(action.result)).join(' or ')}.` }
  const action = better[0] ?? actions.find((one) => one.key === 'K')!
  const lost = givenUp(anchor, action)
  if (lost.length === 0) return { text: action.text, note: '', run: action.run }
  const note = `Gives up ${lost.join(' and ')}, which other gems here can still become.`
  return {
    text: action.text, note,
    run: () => {
      if (sure.anchor === anchor && performance.now() < sure.until) {
        sure = { anchor: -1, until: 0 }
        action.run()
        return
      }
      sure = { anchor, until: performance.now() + 3000 }
      play.refuse()
      toast(`${note} Press again to do it anyway.`, true)
    },
  }
}

export const canRaise = (): boolean => game.state.levelPrice > 0 && game.state.gold >= game.state.levelPrice && game.state.phase < Phase.Over
