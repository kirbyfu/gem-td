// Puts the gems of the hand on the selected rocks, one after the other, and shows on the board which goes where.
import { play } from './audio'
import { $, make, toast } from './dom'
import { command, ended, game, on, view } from './game'
import { iconOf, named } from './icons'
import { onSelect, postpone, selectedRocks } from './selection'
import { Command, HAND, middle, Phase } from './sim'
import { kindColors } from './towers'

export interface Filling { anchor: number; kind: number }
/** The rocks that the gems left in the hand go on, in order. Empty outside the draft. */
export const fillings = (): Filling[] => (game.state.phase === Phase.Draft ? selectedRocks().slice(0, HAND - game.state.placed).map((anchor, i) => ({ anchor, kind: game.state.hand[game.state.placed + i]! })) : [])

/** Puts the next gem on the next selected rock. If the simulation refuses, that rock goes to the end of the row. */
export function fillNext(): void {
  const [next] = fillings()
  if (next) {
    if (!command(Command.Place, next.anchor)) postpone(next.anchor)
    return
  }
  play.refuse()
  if (game.state.phase === Phase.Draft) toast('Select the rocks for your gems first: Shift-click, a box, or their group')
  else toast(ended() ? 'The run is over' : 'Gems go on rocks in the next draft')
}

let labels: { element: HTMLElement; anchor: number }[] = []
function draw(): void {
  const all = fillings()
  view.filling = all[0] && { anchor: all[0].anchor, color: kindColors[all[0].kind]! }
  labels = all.map(({ anchor, kind }, i) => ({ anchor, element: i === 0 ? make('div', 'first', `${named(kind)} <kbd>G</kbd>`) : make('div', '', iconOf(kind)) }))
  // The first one last, so that it lies over the others.
  $('filling').replaceChildren(...labels.map(({ element }) => element).reverse())
  placeFilling()
}

/** Keeps the labels over their rocks. */
export function placeFilling(): void {
  for (const { element, anchor } of labels) {
    // The first stands above its row, so that it doesn't hide what goes beside it.
    const { x, y } = view.projectTile(...middle(anchor), element.className ? 1.5 : 0.5)
    element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, ${element.className ? '-100%' : '-50%'})`
  }
}

on('refresh', draw)
onSelect(draw)
