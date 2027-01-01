// Shows what a click under the pointer would do. The simulation works out the route it would give.
import { play } from './audio'
import { aimAura } from './auras'
import { hideCard, hoverBoardGem } from './card'
import { $, signed } from './dom'
import { at, brushCommand, brushing, building, ERASER, game, isDrafted, isRock, isSlateKind, isTower, kindAt, sim, view, withSlates } from './game'
import { fillings } from './fill'
import { hoverRoute } from './route'
import { isAdding, only, selectedGems } from './selection'
import { Command, KINDS, NONE, Phase, What, whatOf } from './sim'
import type { Range } from './view'

const pointer = { x: 0, y: 0, over: false }
/** The answer that two slates of a family would lie too close together. */
const TOO_NEAR = 18
/** Pixels at the right in which the words by the pointer go to its left. */
const EDGE = 260

function tag(text: string, bad = false): void {
  const element = $('tag')
  element.hidden = text === ''
  element.textContent = text
  element.className = bad ? 'bad' : ''
}

/** The circles of a kind: how far it attacks, then how far its aura goes if that differs. */
function circles(anchor: number, kind: number, auras: boolean): Range[] {
  const k = sim.kinds[kind]!
  const all: Range[] = [{ anchor, radius: k.range, kind, aura: false }]
  const aura = Math.max(k.hasteRadius, k.mightRadius, k.weakenRadius, k.taunt)
  if (auras && aura > 0 && aura !== k.range) all.push({ anchor, radius: aura, kind, aura: true })
  return all
}

/** Says that nothing can go here. Answers the leg that it would block, or -1. */
function refused(code: number): number {
  view.hoverBad = true
  const blocks = (code & 255) === 5
  tag(blocks ? 'Blocks the way' : 'No room here', true)
  return blocks ? code >> 8 : -1
}

/** What stands or lies under the pointer. A slate counts as a tower, as it does in the simulation. */
export const standing = (): number => (view.onSlate ? What.Tower : view.laying ? What.Empty : whatOf(at(view.hover)))

/** Shows a slate where it would be laid, and whether it may. */
function hoverLaying(cell: number): Range[] {
  const from = game.moving
  const kind = from >= 0 ? kindAt(from) : game.brush
  if (cell === from) {
    tag('Leave it here')
    return circles(cell, kind, true)
  }
  const code = sim.lay(kind, cell, from >= 0 ? from : NONE)
  const bad = code !== 0
  view.hoverBad = bad
  view.ghost = { anchor: cell, kind, bad }
  const reaches = aimAura(bad ? -1 : cell, bad ? -1 : kind)
  tag(bad ? (code === TOO_NEAR ? 'Too near one like it' : 'No room here') : `${from >= 0 ? 'Move it here' : 'Lay it here'}${reaches}`, bad)
  return circles(cell, kind, true)
}

export function hoverChanged(): void {
  const { state } = game
  const laying = game.moving >= 0 || (brushing() && isSlateKind(game.brush))
  if (laying !== view.laying || withSlates()) {
    view.laying = laying
    // What is under the pointer is another thing now, or another slate lies there.
    if (pointer.over) view.pointAt(pointer.x, pointer.y)
  }
  view.ghost = undefined
  const cell = pointer.over ? view.target : -1
  const under = pointer.over ? standing() : What.Empty
  const onGem = under === What.Drafted || under === What.Tower
  const removing = game.removing && building()
  const tool = brushing() && !laying
  const drafting = state.phase === Phase.Draft && !removing && !tool && !laying && !isAdding()
  view.rockTool = removing
  view.building = laying || (drafting && !onGem) || (tool && game.brush !== ERASER)
  view.replacing = tool
  view.erasing = tool && game.brush === ERASER
  view.hoverBad = false
  let blocks = -1
  /** Where a gem would go, and its kind. */
  let next: [anchor: number, kind: number] | undefined
  const stop = pointer.over && !laying ? view.stopAt(view.hover) : -1
  $('view').classList.toggle('removing', removing || view.erasing)
  tag('')
  let trial: ReturnType<typeof sim.route> | undefined
  let ranges: Range[] | undefined
  if (stop >= 0) {
    // Nothing can be built on a stop; it shows its leg instead.
    view.building = false
  } else if (cell >= 0 && laying) {
    ranges = hoverLaying(cell)
    if (!view.hoverBad && cell !== game.moving) next = [cell, game.moving >= 0 ? kindAt(game.moving) : game.brush]
  } else if (view.onSlate && view.erasing) {
    tag('Take it away')
  } else if (cell >= 0 && tool) {
    trial = under === What.Empty && view.erasing ? undefined : sim.route(brushCommand(), cell)
    if (trial && trial.code !== 0) blocks = refused(trial.code)
    else if (trial) {
      const change = Math.round((trial.length - state.length) / 10)
      tag(`${view.erasing ? 'Take it away: ' : under === What.Empty ? '' : 'Replace it: '}${signed(change)}`, change < 0)
      if (change === 0) trial = undefined
    }
    if (!view.hoverBad && game.brush >= 0 && game.brush < KINDS) {
      ranges = circles(cell, game.brush, true)
      next = [cell, game.brush]
    }
  } else if (cell >= 0 && drafting && !onGem) {
    trial = sim.route(Command.Place, cell)
    if (trial.code === 0) {
      const change = Math.round((trial.length - state.length) / 10)
      next = [cell, state.hand[state.placed]!]
      const reaches = aimAura(...next)
      tag(`${under === What.Rock ? 'Replace the rock: ' : ''}${signed(change)}${reaches}`, change < 0)
      ranges = circles(...next, false)
    } else blocks = refused(trial.code)
  } else if (under === What.Rock && building()) {
    trial = sim.route(Command.Clear, cell)
    const change = Math.round((trial.length - state.length) / 10)
    if (removing || change !== 0) tag(`Remove the rock: ${signed(change)}`, change < 0)
    if (change === 0) trial = undefined
  }
  ;[...$('hand').children].forEach((card, i) => card.classList.toggle('lit', under === What.Drafted && game.drafted[i] === cell))
  aimAura(...(next ?? (onGem && cell >= 0 ? [cell, kindAt(cell)] : [-1])) as [number, number])
  hoverBoardGem(onGem && cell >= 0 ? cell : -1, pointer.x, pointer.y, removing || tool || laying)
  hoverRoute(stop, trial?.code === 0 ? trial : undefined, blocks)
  if (!ranges) {
    const one = only()
    const gems = selectedGems()
    const [filling] = fillings()
    if (onGem && !gems.includes(cell)) ranges = circles(cell, kindAt(cell), true)
    else if (filling && gems.length === 0) ranges = circles(filling.anchor, filling.kind, true)
    else if (isDrafted(one) || isTower(one)) ranges = circles(one, kindAt(one), true)
    else ranges = gems.flatMap((anchor) => circles(anchor, kindAt(anchor), false))
  }
  view.ranges = ranges
}

/** The pointer moved, or a finger did. */
export function pointAt(x: number, y: number): void {
  Object.assign(pointer, { x, y, over: true })
  $('tag').style.transform = x < innerWidth - EDGE ? `translate(${x + 18}px, ${y - 34}px)` : `translate(${x - 18}px, ${y - 34}px) translate(-100%, 0)`
  const { target, hover } = view
  view.pointAt(x, y)
  if (view.target === target && view.hover === hover) {
    if (view.target >= 0 && (standing() === What.Drafted || standing() === What.Tower)) hoverBoardGem(view.target, x, y, game.removing || brushing() || game.moving >= 0)
    return
  }
  if (view.target !== target && view.target >= 0 && (game.state.phase === Phase.Draft || brushing() || game.moving >= 0 || (game.removing && isRock(view.target)))) play.hover()
  hoverChanged()
}

export function pointAway(): void {
  pointer.over = false
  view.hover = view.target = -1
  hideCard()
  hoverChanged()
}
