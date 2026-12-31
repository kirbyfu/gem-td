// The recipe book: every special and slate, what it takes, and what of that is on the board.
import { play } from './audio'
import { KIND_LOOKS } from './content'
import { $, button, make } from './dom'
import { look, on, view, withSlates } from './game'
import { slates, specials, type Recipe } from './actions'
import { named } from './icons'
import { ingredients } from './panel'
import { pointsTo } from './preview'
import { onSelect, select } from './selection'
import { middle, type Offer } from './sim'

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

/** Selects the gems that something would be made of, and goes there if some are out of view. */
export function showOffer({ used }: Offer): void {
  select(used)
  const seen = used.every((anchor) => {
    const { x, y } = view.projectTile(...middle(anchor))
    return x > 0 && x < innerWidth && y > 0 && y < innerHeight
  })
  if (!seen) view.centre(used)
}

const found = ({ have }: Recipe): number => have.filter(Boolean).length
const missing = (one: Recipe): number => one.have.length - found(one)

function rowOf(recipe: Recipe): HTMLElement {
  const { number, result, slots, offer } = recipe
  const whole = offer !== undefined || missing(recipe) === 0
  const row = make('div', whole ? 'recipe ready' : 'recipe', `<h3>${named(result)}</h3>${ingredients(recipe)}`)
  row.dataset.recipe = String(number)
  row.dataset.kind = String(result)
  row.title = KIND_LOOKS[result]!.about
  // A touch counts as hovering too.
  row.onpointerenter = () => (view.highlight = new Set([...slots.flat(), result]))
  row.onpointerleave = () => (view.highlight = NOTHING)
  if (offer) {
    // The row does it too, wherever it is clicked.
    row.onclick = () => showOffer(offer)
    pointsTo(row, offer)
  }
  if (whole) row.append(offer ? button('Select its gems', () => {}, 'go') : make('small', '', 'All here. Make it once the hand is placed.'))
  look.dress?.('recipe', row)
  return row
}

const inOrder = (all: Recipe[]): Recipe[] => all.sort((a, b) => Number(b.offer !== undefined) - Number(a.offer !== undefined) || missing(a) - missing(b) || found(b) - found(a) || a.number - b.number)

function drawBook(): void {
  if (!isOpen()) return
  const list = $('book-list')
  const top = list.scrollTop
  list.replaceChildren(...inOrder(specials()).map(rowOf))
  list.scrollTop = top
  const plates = $('book-slates')
  plates.hidden = !withSlates()
  if (plates.hidden) return
  plates.replaceChildren(make('h2', '', 'Slates'), make('p', '', 'The two gems have to be of the same draft. A combined slate takes two that lie on the board, or all four gems of one draft.'), ...slates().map(rowOf))
}

$('book-toggle').onclick = () => toggleBook()
$('book-close').onclick = () => toggleBook(false)
on('refresh', drawBook)
on('start', () => toggleBook(false))
// The panel of a gem takes the book's place.
onSelect(() => { if (view.selected.length > 0) toggleBook(false) })
