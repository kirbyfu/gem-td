// Shows what a click under the pointer would do. The simulation works out the route it would give.
import { play } from './audio'
import { $, signed } from './dom'
import { at, building, game, isDrafted, isRock, isTower, sim, view, where } from './game'
import { only, selectedTowers } from './selection'
import { Command, kindOf, Phase, What, whatOf } from './sim'
import { armourColors } from './creatures'
import { kindColors } from './towers'
import type { Range } from './view'

const pointer = { x: 0, y: 0, over: false }
const AURA = armourColors[7]!

function tag(text: string, bad = false): void {
  const element = $('tag')
  element.hidden = text === ''
  element.textContent = text
  element.className = bad ? 'bad' : ''
}

/** The circles of a kind: how far it attacks, then how far its aura goes if that differs. */
function circles(anchor: number, kind: number, auras: boolean): Range[] {
  const k = sim.kinds[kind]!
  const all: Range[] = [{ anchor, radius: k.range, color: kindColors[kind]! }]
  const aura = Math.max(k.hasteRadius, k.mightRadius, k.armourRadius)
  if (auras && aura > 0 && aura !== k.range) all.push({ anchor, radius: aura, color: AURA })
  return all
}

export function hoverChanged(): void {
  const { state } = game
  const cell = pointer.over ? view.target : -1
  const under = pointer.over ? whatOf(at(view.hover)) : What.Empty
  const onGem = under === What.Drafted || under === What.Tower
  const removing = game.removing && building()
  const drafting = state.phase === Phase.Draft && !removing
  view.rockTool = removing
  view.building = drafting
  view.hoverBad = false
  view.route.blockedLeg.value = -1
  $('view').classList.toggle('removing', removing)
  tag('')
  let trial: ReturnType<typeof sim.route> | undefined
  let ranges: Range[] | undefined
  if (cell >= 0 && drafting && !onGem) {
    trial = sim.route(Command.Place, cell)
    if (trial.code === 0) {
      const change = Math.round((trial.length - state.length) / 10)
      tag(under === What.Rock ? `Replace the rock: ${signed(change)}` : signed(change), change < 0)
      ranges = circles(cell, state.hand[state.placed]!, false)
    } else {
      view.hoverBad = true
      if ((trial.code & 255) === 5) {
        view.route.blockedLeg.value = trial.code >> 8
        tag('Blocks the way', true)
      }
    }
  } else if (under === What.Rock && building()) {
    trial = sim.route(Command.Clear, cell)
    const change = Math.round((trial.length - state.length) / 10)
    if (removing || change !== 0) tag(`Remove the rock: ${signed(change)}`, change < 0)
    if (change === 0) trial = undefined
  }
  const shown = trial?.code === 0
  if (shown) view.trial.set(trial!, where)
  view.trial.strength.value = shown ? 1 : 0
  // Fainter in a wave, so that creatures stand out from it.
  view.route.strength.value = game.coverage ? 0 : shown ? 0.22 : building() ? 1 : 0.5
  view.coverage.strength.value = shown ? 0.35 : 1
  if (!ranges) {
    const one = only()
    const towers = selectedTowers()
    if (onGem && !towers.includes(cell)) ranges = circles(cell, kindOf(at(cell)), true)
    else if (isDrafted(one) || isTower(one)) ranges = circles(one, kindOf(at(one)), true)
    else ranges = towers.flatMap((anchor) => circles(anchor, kindOf(at(anchor)), false))
  }
  view.ranges = ranges
}

/** The pointer moved, or a finger did. */
export function pointAt(x: number, y: number): void {
  Object.assign(pointer, { x, y, over: true })
  $('tag').style.transform = `translate(${x + 18}px, ${y - 34}px)`
  const { target, hover } = view
  view.pointAt(x, y)
  if (view.target === target && view.hover === hover) return
  if (view.target !== target && view.target >= 0 && (game.state.phase === Phase.Draft || (game.removing && isRock(view.target)))) play.hover()
  hoverChanged()
}

export function pointAway(): void {
  pointer.over = false
  view.hover = view.target = -1
  hoverChanged()
}
