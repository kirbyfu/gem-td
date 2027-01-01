// Compact hover card by the pointer: what a gem (or action's result) is, what it upgrades into, and what specials/slates
// it is part of, with owned ingredients lit and missing ones dimmed and named. Never covers the gem, leaves the screen,
// flickers, or takes the pointer.
import { actions } from './actions'
import { KIND_LOOKS, kindName } from './content'
import { $, number } from './dom'
import { game, isGem, kindAt, on, sim, view } from './game'
import { iconOf, named } from './icons'
import { partOfRecipes, recipeRowsMarkup } from './panel'
import { only, onSelect } from './selection'
import { KINDS, What } from './sim'

/** Milliseconds to wait before showing the hover card on the board. */
const BOARD_DELAY = 120
/** Margin from viewport edges and gap from the hovered gem or element. */
const EDGE = 8
const GAP = 12
const GEM_PAD = 38

let timer = 0
let boardCell = -1
let uiTarget: HTMLElement | undefined
let pointerX = 0
let shownKey = ''

function clearTimer(): void {
  if (!timer) return
  clearTimeout(timer)
  timer = 0
}

export function hideCard(): void {
  clearTimer()
  boardCell = -1
  uiTarget = undefined
  shownKey = ''
  $('card').hidden = true
}

/** Builds the card HTML for `kind`. When `assume` is true, counts `kind` itself as present and ignores `gone` anchors. */
function renderCard(kind: number, assume: boolean, gone?: ReadonlySet<number>, onlyIfUseful = false): boolean {
  const info = KIND_LOOKS[kind]
  if (!info) return false
  const k = sim.kinds[kind]!
  const hasUpgrade = k.price > 0 && k.next < KINDS
  const recipes = partOfRecipes(kind, { assume, gone })
  if (onlyIfUseful && !hasUpgrade && recipes.length === 0) return false

  const key = `${kind}:${assume ? 1 : 0}:${gone ? [...gone].join(',') : ''}:${recipes.map((r) => `${r.number}:${r.have.map(Number).join('')}`).join(';')}`
  const card = $('card')
  if (card.hidden || key !== shownKey) {
    shownKey = key
    card.style.setProperty('--tint', info.color)
    const parts: string[] = [`<div class="card-head">${iconOf(kind)}<b>${kindName(kind)}</b></div>`]
    if (hasUpgrade) {
      const next2 = sim.kinds[k.next]!
      const chain = next2.price > 0 && next2.next < KINDS ? ` <span class="card-chain">→ ${named(next2.next)}</span>` : ''
      parts.push(`<div class="card-next">Upgrades to ${named(k.next)} <em>· ${number(k.price)} gold</em>${chain}</div>`)
    }
    if (recipes.length > 0) parts.push(`<ul class="becomes">${recipeRowsMarkup(recipes)}</ul>`)
    else if (!hasUpgrade) parts.push(`<p class="card-about">${info.about}</p>`)
    card.innerHTML = parts.join('')
    card.hidden = false
  }
  return true
}

const clamp = (value: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, value))

/** Places `#card` beside a board gem at `(gx, gy)` without covering the gem or leaving the screen. */
function placeForBoard(anchor: number): void {
  const card = $('card')
  const { width: w, height: h } = card.getBoundingClientRect()
  const { x: gx, y: gy } = view.project(anchor)
  // The panel has buttons that the card mustn't lie on.
  const panel = $('panel')
  const right = panel.hidden ? innerWidth : Math.min(innerWidth, panel.getBoundingClientRect().left)
  let x = Math.max(gx + GEM_PAD, pointerX + 16)
  let y = clamp(gy - h / 2, EDGE, innerHeight - h - EDGE)
  if (x + w > right - EDGE) x = Math.min(gx - GEM_PAD, pointerX - 16) - w
  if (x < EDGE) {
    x = clamp(gx - w / 2, EDGE, innerWidth - w - EDGE)
    y = gy - GEM_PAD - h >= EDGE ? gy - GEM_PAD - h : clamp(gy + GEM_PAD, EDGE, innerHeight - h - EDGE)
  }
  card.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
}

/** Places `#card` beside a UI element without covering it or leaving the screen. */
function placeForRect(rect: DOMRect, preferAbove = false): void {
  const card = $('card')
  const { width: w, height: h } = card.getBoundingClientRect()
  let x: number
  let y: number
  if (preferAbove && rect.top - GAP - h >= EDGE) {
    x = clamp(rect.left + (rect.width - w) / 2, EDGE, innerWidth - w - EDGE)
    y = rect.top - GAP - h
  } else if (rect.left + rect.width / 2 < innerWidth / 2 && rect.right + GAP + w <= innerWidth - EDGE) {
    x = rect.right + GAP
    y = clamp(rect.top, EDGE, innerHeight - h - EDGE)
  } else if (rect.left - GAP - w >= EDGE) {
    x = rect.left - GAP - w
    y = clamp(rect.top, EDGE, innerHeight - h - EDGE)
  } else if (rect.top - GAP - h >= EDGE) {
    x = clamp(rect.left + (rect.width - w) / 2, EDGE, innerWidth - w - EDGE)
    y = rect.top - GAP - h
  } else {
    x = clamp(rect.left + (rect.width - w) / 2, EDGE, innerWidth - w - EDGE)
    y = clamp(rect.bottom + GAP, EDGE, innerHeight - h - EDGE)
  }
  card.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
}

/** Called from `hover.ts` when board hover state changes. Shows the card after ~120 ms for a gem on the board. */
export function hoverBoardGem(anchor: number, x: number, _y: number, quiet: boolean): void {
  if (matchMedia('(hover: none)').matches) return
  pointerX = x
  if (uiTarget) return
  // The panel says all of it about the gem that is selected.
  if (anchor < 0 || quiet || !isGem(anchor) || anchor === only()) {
    if (boardCell >= 0 || timer) {
      clearTimer()
      boardCell = -1
      shownKey = ''
      $('card').hidden = true
    }
    return
  }
  if (anchor === boardCell) {
    if (!$('card').hidden) placeForBoard(anchor)
    return
  }
  const wasShown = !$('card').hidden && boardCell >= 0
  clearTimer()
  boardCell = anchor
  const show = (): void => {
    timer = 0
    if (boardCell !== anchor || !isGem(anchor)) return
    if (renderCard(kindAt(anchor), false)) placeForBoard(anchor)
  }
  if (wasShown) show()
  else timer = window.setTimeout(show, BOARD_DELAY)
}

/** Finds what hover card a UI element should show, if any. */
function targetInfo(el: HTMLElement): { kind: number; assume: boolean; gone?: ReadonlySet<number>; onlyIfUseful?: boolean; preferAbove?: boolean } | undefined {
  const handCard = el.closest<HTMLElement>('#hand .gem[data-kind]')
  if (handCard) {
    const kind = Number(handCard.dataset.kind)
    // Unplaced gems in the hand during Draft aren't on the board yet, so count them as present.
    const unplaced = handCard.classList.contains('next') || handCard.classList.contains('waiting')
    const box = handCard.getBoundingClientRect()
    return { kind, assume: unplaced, preferAbove: box.bottom > innerHeight - 140 }
  }
  const actionBtn = el.closest<HTMLElement>('#panel .action button[data-result]')
  if (actionBtn) {
    const result = Number(actionBtn.dataset.result)
    const row = actionBtn.closest<HTMLElement>('.action')
    const key = row?.dataset.offer ?? ''
    const match = actions().find(({ offer }) => [offer.command, offer.arg, offer.result, ...offer.used].join() === key)
    const gone = match ? new Set([...match.offer.used, ...match.offer.rest]) : undefined
    return { kind: result, assume: true, gone }
  }
  const upgradeBtn = el.closest<HTMLElement>('#panel #upgrade[data-result]')
  if (upgradeBtn) {
    const anchor = only()
    return { kind: Number(upgradeBtn.dataset.result), assume: true, gone: anchor >= 0 ? new Set([anchor]) : undefined }
  }
  const chip = el.closest<HTMLElement>('#ready .chip[data-kind]')
  if (chip) return { kind: Number(chip.dataset.kind), assume: true }
  const recipeRow = el.closest<HTMLElement>('#book .recipe[data-kind]')
  if (recipeRow) return { kind: Number(recipeRow.dataset.kind), assume: true, onlyIfUseful: true }
  return undefined
}

const TRIGGERS = '#hand .gem[data-kind], #panel .action button[data-result], #panel #upgrade[data-result], #ready .chip[data-kind], #book .recipe[data-kind]'

function showForElement(el: HTMLElement): void {
  if (matchMedia('(hover: none)').matches) return
  clearTimer()
  boardCell = -1
  const info = targetInfo(el)
  if (!info) return hideCard()
  uiTarget = el
  if (renderCard(info.kind, info.assume, info.gone, info.onlyIfUseful)) placeForRect(el.getBoundingClientRect(), info.preferAbove)
  else $('card').hidden = true
}

const hud = $('hud')
hud.addEventListener('pointerover', (event) => {
  if (event.pointerType === 'touch') return
  const trigger = (event.target as Element | null)?.closest<HTMLElement>(TRIGGERS)
  if (trigger === uiTarget) return
  if (trigger) showForElement(trigger)
  else if (uiTarget) hideCard()
})
hud.addEventListener('pointerout', (event) => {
  if (!uiTarget) return
  const next = (event.relatedTarget as Element | null)?.closest<HTMLElement>(TRIGGERS)
  if (next !== uiTarget) hideCard()
})
addEventListener('pointerdown', hideCard, true)
addEventListener('blur', hideCard)

on('start', hideCard)
on('refresh', () => {
  if (uiTarget && !uiTarget.isConnected) hideCard()
  else if (boardCell >= 0 && (!isGem(boardCell) || game.removing || game.moving >= 0)) hideCard()
  else if (!$('card').hidden && boardCell >= 0 && view.pieces.some((p) => p.anchor === boardCell && p.what !== What.Rock)) {
    if (renderCard(kindAt(boardCell), false)) placeForBoard(boardCell)
  }
})
onSelect(() => {
  if ((uiTarget && !uiTarget.isConnected) || (boardCell >= 0 && boardCell === only())) hideCard()
})
