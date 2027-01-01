// What the browser would show for a `title`, on a card like the game's own. The attributes stay the source of the text:
// they are off only while the pointer is there, so that the browser doesn't show its own as well.
import { $ } from './dom'
import { on } from './game'

/** Milliseconds on something before its tip shows. The next one comes at once, also across a gap that takes no longer than `GRACE`. */
const DELAY = 350
const GRACE = 250
/** Milliseconds that a tip outlasts its element, which is often written anew under the pointer. */
const LOST = 120
/** Margin from the edges of the window and gap from the element. */
const EDGE = 8
const GAP = 8
/** A key at the end of a text, which becomes a chip. Other words in brackets are text. */
const KEY = /^(.*\S)\s+\(((?:hold )?(?:(?:Shift|Ctrl|Alt)\+)*(?:\S|Esc|Space|Enter|Tab|Delete|Home|Shift|Ctrl|Alt))\)$/s

const tip = $('tip')
/** The texts of what is under the pointer, whose attributes are off. */
const taken = new Map<HTMLElement, string>()
/** The innermost of them, which the tip is about. */
let owner: HTMLElement | undefined
/** When the pointer came to it, and when it was last seen in the page. */
let since = 0
let seen = 0
/** When a shown tip went because the pointer left. */
let left = -Infinity
/** After a press or a key it stays away until the pointer is on something else. */
let quiet = false
let shown = ''
let frame = 0

function hide(): void {
  tip.hidden = true
  tip.textContent = shown = ''
}

function giveBack(element: HTMLElement): void {
  const text = taken.get(element)
  taken.delete(element)
  // The code may have set a new one meanwhile.
  if (text && !element.hasAttribute('title')) element.title = text
}

function leave(): void {
  for (const element of [...taken.keys()]) giveBack(element)
  owner = undefined
  if (!tip.hidden) left = performance.now()
  hide()
  cancelAnimationFrame(frame)
  frame = 0
}

function silence(): void {
  quiet = true
  hide()
}

/** Takes the titles of an element and all it is in: the browser would show that of the next one out. */
function come(target: HTMLElement | null, pressed: boolean): void {
  const chain: HTMLElement[] = []
  for (let element = target; element; element = element.parentElement) {
    if (taken.has(element) || element.hasAttribute('title')) chain.push(element)
  }
  const next = chain[0]
  if (!next) return leave()
  const before = owner && taken.get(owner)
  // The same thing written anew goes on as if nothing had happened.
  const same = next === owner || (owner?.isConnected === false && before === (taken.get(next) ?? next.title))
  for (const element of [...taken.keys()]) if (!chain.includes(element)) giveBack(element)
  for (const element of chain) take(element)
  owner = next
  if (!same) {
    const now = performance.now()
    since = tip.hidden && now - left > GRACE ? now : now - DELAY
    quiet = false
  }
  if (pressed) silence()
  check()
}

function take(element: HTMLElement): void {
  if (!element.hasAttribute('title')) return
  taken.set(element, element.title)
  element.removeAttribute('title')
}

/** Runs in every frame while the pointer is on something with a title, as the code changes texts and elements under it. */
function check(): void {
  cancelAnimationFrame(frame)
  frame = 0
  if (!owner) return
  const now = performance.now()
  if (owner.isConnected) {
    if (!owner.checkVisibility()) return leave()
    seen = now
    for (const element of taken.keys()) take(element)
    const text = taken.get(owner)!
    if (text === '') hide()
    else if (!quiet && now - since >= DELAY) show(owner, text)
  } else if (now - seen > LOST) {
    // Nobody is told that the pointer leaves what is gone. If it is still there, what came instead gets a `pointerover`.
    return leave()
  }
  frame = requestAnimationFrame(check)
}

function show(element: HTMLElement, text: string): void {
  if (tip.hidden || text !== shown) {
    shown = text
    const [, words, key] = KEY.exec(text) ?? [, text]
    tip.textContent = words!
    if (key) {
      const chip = document.createElement('kbd')
      chip.textContent = key
      tip.append(' ', chip)
    }
    tip.hidden = false
  }
  place(element)
}

/** Columns of things to press. A tip under one of them would lie on the next. */
const COLUMNS = '#round, #panel, #book, #settings, #dev'

/**
 * Beside the column that the element is in, or under the element, or else over it. Never on the card, which says more: with no
 * room beside that, only the card shows.
 */
function place(element: HTMLElement): void {
  const rect = element.getBoundingClientRect()
  const { width, height } = tip.getBoundingClientRect()
  const card = $('card').hidden ? undefined : $('card').getBoundingClientRect()
  const column = element.closest(COLUMNS)?.getBoundingClientRect()
  const spots: [x: number, y: number][] = []
  if (column) {
    const x = column.left + column.width / 2 < innerWidth / 2 ? column.right + GAP : column.left - GAP - width
    const y = Math.max(EDGE, Math.min(innerHeight - height - EDGE, rect.top))
    spots.push([x, y])
    if (card) spots.push([x, card.bottom + GAP], [x, card.top - GAP - height])
  }
  const x = Math.max(EDGE, Math.min(innerWidth - width - EDGE, rect.left + (rect.width - width) / 2))
  spots.push([x, rect.bottom + GAP], [x, rect.top - GAP - height])
  const spot = spots.find(([x, y]) =>
    x >= EDGE && x + width <= innerWidth - EDGE && y >= EDGE && y + height <= innerHeight - EDGE
    && !(card && x < card.right && x + width > card.left && y < card.bottom && y + height > card.top))
  tip.style.visibility = spot ? '' : 'hidden'
  if (spot) tip.style.transform = `translate(${Math.round(spot[0])}px, ${Math.round(spot[1])}px)`
}

document.addEventListener('pointerover', ({ target, pointerType, buttons }) => {
  if (pointerType === 'touch' || matchMedia('(hover: none)').matches) leave()
  else come(target as HTMLElement | null, buttons !== 0)
}, true)
document.addEventListener('pointerout', ({ relatedTarget }) => {
  // Out of the window. Anything else in the page gets a `pointerover`.
  if (!relatedTarget) leave()
}, true)
addEventListener('pointerdown', silence, true)
addEventListener('keydown', ({ key }) => {
  if (!['Shift', 'Control', 'Alt', 'Meta'].includes(key)) silence()
}, true)
addEventListener('blur', silence)
on('start', silence)
