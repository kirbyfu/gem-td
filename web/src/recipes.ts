// The recipe book: every special, what it takes, and what of that is on the board.
import { play } from './audio'
import { KIND_LOOKS, kindName } from './content'
import { $, button, dot, make } from './dom'
import { on, sim, view } from './game'
import { makerOf } from './hud'
import { ingredients } from './panel'
import { onSelect, select } from './selection'

const NOTHING: ReadonlySet<number> = new Set()
const isOpen = (): boolean => !$('book').hidden

export function toggleBook(open = !isOpen()): void {
  if (open === isOpen()) return
  play.click()
  $('book').hidden = !open
  $('book-toggle').classList.toggle('on', open)
  $('hud').classList.toggle('reading', open)
  view.highlight = NOTHING
  if (open) drawBook()
}
export const closeBook = (): boolean => {
  if (!isOpen()) return false
  toggleBook(false)
  return true
}

function drawBook(): void {
  if (!isOpen()) return
  const bits = sim.recipeState()
  const found = (number: number): number => sim.recipes[number]!.from.filter((_, i) => bits[number]! & (1 << i)).length
  const missing = (number: number): number => sim.recipes[number]!.from.length - found(number)
  const order = sim.recipes.map((_, number) => number).sort((a, b) => missing(a) - missing(b) || found(b) - found(a) || a - b)
  const list = $('book-list')
  const top = list.scrollTop
  list.replaceChildren(...order.map((number) => {
    const { result, from } = sim.recipes[number]!
    const { color, about } = KIND_LOOKS[result]!
    const row = make('div', missing(number) === 0 ? 'recipe ready' : 'recipe', `<h3>${dot(color)}${kindName(result)}</h3>${ingredients(from, bits[number]!)}`)
    row.dataset.recipe = String(number)
    row.title = about
    // A touch counts as hovering too.
    row.onpointerenter = () => (view.highlight = new Set([...from, result]))
    row.onpointerleave = () => (view.highlight = NOTHING)
    if (missing(number) === 0) {
      const maker = makerOf(number)
      row.append(maker < 0 ? make('small', '', 'All here. Make it once the hand is placed.') : button('Show me', () => select([maker]), 'go'))
    }
    return row
  }))
  list.scrollTop = top
}

$('book-toggle').onclick = () => toggleBook()
$('book-close').onclick = () => toggleBook(false)
on('refresh', drawBook)
on('start', () => toggleBook(false))
// The panel of a gem takes the book's place.
onSelect(() => { if (view.selected.length > 0) toggleBook(false) })
