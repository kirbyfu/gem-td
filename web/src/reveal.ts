// The name over a gem that was just placed, which is when the player learns what it is.
import { KIND_LOOKS } from './content'
import { $, make } from './dom'
import { view } from './game'

/** Milliseconds that the name stands there: as long as the looks let it rise. */
const SHOWN = 1200
let last = { anchor: -1, until: 0 }

/** Milliseconds that the name of a gem still needs its place, which the card by the pointer would cover. */
export const namedFor = (anchor: number): number => (anchor === last.anchor ? Math.max(0, last.until - performance.now()) : 0)

/** A few words that rise from the board. */
export function float(text: string, x: number, y: number): HTMLElement {
  const at = view.projectTile(x, y, 1)
  const element = make('div', 'float', text)
  element.style.left = `${at.x}px`
  element.style.top = `${at.y}px`
  element.onanimationend = () => element.remove()
  $('leaks').after(element)
  return element
}

/** Says what a gem that was just placed has turned out to be. */
export function reveal(kind: number, x: number, y: number, anchor: number): void {
  const { name, color } = KIND_LOOKS[kind]!
  const word = float(name, x, y)
  word.classList.add('reveal')
  word.style.setProperty('--tint', color)
  // All of it stays in the window, also beside the edge of a phone.
  const half = word.offsetWidth / 2
  word.style.left = `${Math.max(half, Math.min(innerWidth - half, word.offsetLeft))}px`
  last = { anchor, until: performance.now() + SHOWN }
}
