// What is shown of the route: thin lines for all legs, one leg in full for the stop that is pointed at or pinned, and
// only the legs that a placement would change.
import { play } from './audio'
import { LEGS } from './content'
import { $, recall, remember } from './dom'
import { building, game, on, sim, view } from './game'
import { CELLS, middle, type Route } from './sim'

let shown = recall('route', true)
/** Stops by their number from the start, 0, to the end; -1 is none. */
let pointed = -1
let pinned = -1
/** What a click under the pointer would make of the route, and the leg it would block. */
let trial: Route | undefined
let blocked = -1

/** The leg that belongs to a stop: the one that leaves it, or for the end the one that arrives. */
const legOf = (stop: number): number => Math.min(stop, LEGS.length - 1)
const stopName = (stop: number): string => (stop === 0 ? 'Start' : stop === LEGS.length ? 'End' : String(stop))

function pointsOf(route: Route, leg: number): Uint32Array {
  const start = route.legs.slice(0, leg).reduce((sum, count) => sum + count, 0)
  return route.points.subarray(start, start + route.legs[leg]!)
}

/** How far a leg is, in tiles, counted as the simulation does (docs/INTERFACE.md). */
export function lengthOf(route: Route, leg: number): number {
  const points = pointsOf(route, leg)
  let tenths = 0
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!]
    if (a >= CELLS || b >= CELLS) tenths += 2.5
    else {
      const [[ax, ay], [bx, by]] = [middle(a), middle(b)]
      tenths += ax !== bx && ay !== by ? 7 : 5
    }
  }
  return tenths / 10
}

function same(a: Route, b: Route, leg: number): boolean {
  const [one, other] = [pointsOf(a, leg), pointsOf(b, leg)]
  return one.length === other.length && one.every((point, i) => point === other[i])
}

function draw(): void {
  const now = sim.route()
  const { where } = view
  const stop = pointed >= 0 ? pointed : pinned
  const focused = stop >= 0
  // A new course is only news without a leg in focus.
  const news = shown && !focused && !game.coverage ? trial : undefined
  const changed = LEGS.map((_, leg) => news !== undefined && !same(now, news, leg))
  const next = changed.includes(true) ? news : undefined
  view.route.set(now, where, (leg) => !changed[leg] && leg !== (focused ? legOf(stop) : -1))
  view.route.grey.value = focused ? 1 : 0
  view.route.strength.value = !shown || game.coverage ? 0 : focused ? 0.28 : next ? 0.3 : building() ? 0.62 : 0.34
  if (next) view.trial.set(next, where, (leg) => changed[leg]!)
  view.trial.strength.value = next ? 0.95 : 0
  const alarm = blocked >= 0 ? blocked : game.blocked
  view.lit.alarm.value = alarm >= 0 ? 1 : 0
  const one = alarm >= 0 ? alarm : focused ? legOf(stop) : -1
  if (one >= 0) view.lit.set(now, where, (leg) => leg === one)
  view.lit.strength.value = one >= 0 ? 1 : 0
  for (const ribbon of [view.route, view.trial, view.lit]) ribbon.mesh.visible &&= ribbon.strength.value > 0
  view.coverage.strength.value = focused || trial ? 0.4 : 1
  view.pinned = pinned

  const label = $('leg')
  label.hidden = !focused
  label.classList.toggle('pinned', focused && stop === pinned)
  if (focused) {
    const leg = legOf(stop)
    label.style.setProperty('--tint', LEGS[leg]!)
    label.textContent = `${stopName(leg)} → ${stopName(leg + 1)}: ${Math.round(lengthOf(now, leg))}`
  }
  placeLeg()
}

/** Keeps the label of the leg in focus above its stop. */
export function placeLeg(): void {
  const stop = pointed >= 0 ? pointed : pinned
  if (stop < 0) return
  const { x, y } = view.projectTile(...middle(sim.stops[stop]!))
  $('leg').style.transform = `translate(${x.toFixed(1)}px, ${(y - 24).toFixed(1)}px) translate(-50%, -100%)`
}

/** Tells what is under the pointer: a stop, and what a click would do to the route. */
export function hoverRoute(stop: number, next: Route | undefined, blocks: number): void {
  if (stop === pointed && next === trial && blocks === blocked) return
  pointed = stop
  trial = next
  blocked = blocks
  draw()
}

/** Pins the leg of a stop, or lets go of it if it was pinned. */
export function pin(stop: number): void {
  pinned = stop === pinned ? -1 : stop
  play.click()
  draw()
}

/** Lets go of the pinned leg, and answers whether there was one. */
export function unpin(): boolean {
  if (pinned < 0) return false
  pinned = -1
  play.click()
  draw()
  return true
}

function mark(): void {
  $('route-toggle').classList.toggle('on', shown)
  $('route-toggle').setAttribute('aria-pressed', String(shown))
}
export function toggleRoute(): void {
  shown = !shown
  remember('route', shown)
  play.click()
  mark()
  draw()
}
$('route-toggle').onclick = toggleRoute
mark()

on('refresh', draw)
on('blocked', draw)
on('start', () => (pinned = pointed = -1))
