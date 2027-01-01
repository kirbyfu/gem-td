// Puts the gems of the hand on the selected rocks, one after the other, and shows on the board in which order.
import { play } from './audio'
import { $, make, toast } from './dom'
import { command, ended, game, on, view } from './game'
import { onSelect, postpone, selectedRocks } from './selection'
import { Command, HAND, middle, Phase } from './sim'

/** The rocks that the gems still to be placed go on, in order. Empty outside the draft. */
export const fillings = (): number[] => (game.state.phase === Phase.Draft ? selectedRocks().slice(0, HAND - game.state.placed) : [])

/** Puts the next gem on the next selected rock. If the simulation refuses, that rock goes to the end of the row. */
export function fillNext(): void {
  const [next] = fillings()
  if (next !== undefined) {
    if (!command(Command.Place, next)) postpone(next)
    return
  }
  play.refuse()
  if (game.state.phase === Phase.Draft) toast('Select the rocks for your gems first: Shift-click, a box, or their group')
  else toast(ended() ? 'The run is over' : 'Gems go on rocks in the next draft')
}

let labels: { element: HTMLElement; anchor: number }[] = []
function draw(): void {
  const all = fillings()
  view.filling = all[0] ?? -1
  labels = all.map((anchor, i) => ({ anchor, element: i === 0 ? make('div', 'first', '1 <kbd>Space</kbd>') : make('div', '', String(i + 1)) }))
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
