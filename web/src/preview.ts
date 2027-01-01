// Shows on the board which gems an action would take before it is pressed: the one that is pointed at in the page, or
// else the likeliest for the selection.
import { likely } from './actions'
import { $ } from './dom'
import { on, view } from './game'
import { named } from './icons'
import { onSelect } from './selection'
import { Command, middle, type Offer } from './sim'

let pointed: Offer | undefined
const listeners: (() => void)[] = []
/** Told when another action is shown. */
export function onPreview(listener: () => void): void { listeners.push(listener) }
export const previewed = (): Offer | undefined => pointed ?? likely()?.offer

function draw(): void {
  const offer = previewed()
  view.plan = offer
  const label = $('becomes')
  // A gem that is kept as it is needs no word for it.
  const makes = offer !== undefined && offer.command !== Command.Keep
  label.hidden = !makes
  if (makes) label.innerHTML = `<i>→</i> ${named(offer.result)}`
  placePreview()
  for (const listener of listeners) listener()
}

/** Shows the action of an element while it is pointed at or has the focus. */
export function pointsTo(element: HTMLElement, offer: Offer | undefined): void {
  if (!offer) return
  const point = (to: Offer | undefined): void => {
    pointed = to
    draw()
  }
  element.addEventListener('pointerenter', () => point(offer))
  element.addEventListener('pointerleave', () => point(undefined))
  element.addEventListener('focus', () => { if (element.matches(':focus-visible')) point(offer) })
  element.addEventListener('blur', () => { if (pointed === offer) point(undefined) })
}

/** Keeps the name of the result above the gem that becomes it. */
export function placePreview(): void {
  const place = view.plan?.place
  if (place === undefined) return
  const { x, y } = view.projectTile(...middle(place), 1.5)
  $('becomes').style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`
}

// The elements that were pointed at are drawn anew after either.
const reset = (): void => {
  pointed = undefined
  draw()
}
on('refresh', reset)
onSelect(reset)
