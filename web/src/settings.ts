// Settings of the picture: shaking, how much to draw, and which look the game has. Remembered between visits.
import { play } from './audio'
import { $, button, make, recall, remember } from './dom'
import { look, view } from './game'
import { KEY_BINDINGS, MOUSE_CONTROLS } from './keys'
import { chosen as shown, LOOKS, type LookEntry } from './look'
import { changeLook } from './screens'

/** What the picture gives up, step by step, to keep its pace: resolution first, then sparks. `most` is the pixels to fill before `scale`. */
const LEVELS = [
  { name: 'Full', scale: 1, most: 3840 * 2160, detail: 1 },
  { name: 'High', scale: 1, most: 2304 * 1296, detail: 1 },
  { name: 'Medium', scale: 0.8, most: 2048 * 1152, detail: 0.7 },
  { name: 'Low', scale: 0.62, most: 1920 * 1080, detail: 0.45 },
] as const
/** Where `Auto` begins. `Full` draws every pixel of a big screen, for machines with a graphics card of their own. */
const FIRST = 1
/** Milliseconds a frame may take on average before `Auto` goes a level down, and for how many frames in a row. */
const SLOW = 21
const PATIENCE = 90

/** A level, or -1 for one that follows the machine. */
let chosen = recall('quality', -1)
let level = chosen < 0 ? FIRST : chosen
let shake = recall('shake', !matchMedia('(prefers-reduced-motion: reduce)').matches)
let numbers = recall('numbers', true)
let coins = recall('coins', true)

function apply(): void {
  const { scale, most, detail } = LEVELS[level]!
  const full = Math.min(devicePixelRatio, 2)
  const fits = Math.sqrt(most / (innerWidth * innerHeight * full * full))
  view.setRatio(full * Math.min(1, fits) * scale)
  look.picture.set({ detail, shake, numbers, coins })
  $('shake').innerHTML = `Screen shake <b>${shake ? 'On' : 'Off'}</b>`
  $('shake').setAttribute('aria-pressed', String(shake))
  $('numbers').innerHTML = `Damage numbers <b>${numbers ? 'Crits' : 'Off'}</b>`
  $('numbers').setAttribute('aria-pressed', String(numbers))
  $('coins').innerHTML = `Gold numbers <b>${coins ? 'On' : 'Off'}</b>`
  $('coins').setAttribute('aria-pressed', String(coins))
  $('quality').innerHTML = `Quality <b>${chosen < 0 ? `Auto (${LEVELS[level]!.name.toLowerCase()})` : LEVELS[level]!.name}</b>`
}

let last = 0
let average = 16
let slow = 0
/** Steps down when frames stay slow. It doesn't step up again, which would only make the picture jump. */
export function watchFrames(now: number): void {
  const took = now - last
  last = now
  // A hidden tab or a stall says nothing about the pace.
  if (chosen >= 0 || took > 120) return
  average += (took - average) * 0.05
  slow = average > SLOW ? slow + 1 : 0
  if (slow < PATIENCE || level === LEVELS.length - 1) return
  level++
  slow = 0
  average = 16
  apply()
}

$('settings-toggle').onclick = () => {
  play.click()
  $('settings').hidden = !$('settings').hidden
  $('settings-toggle').classList.toggle('on', !$('settings').hidden)
}
$('shake').onclick = () => {
  shake = !shake
  remember('shake', shake)
  play.click()
  apply()
  look.picture.jolt(0.3)
}
$('numbers').onclick = () => {
  numbers = !numbers
  remember('numbers', numbers)
  play.click()
  apply()
}
$('coins').onclick = () => {
  coins = !coins
  remember('coins', coins)
  play.click()
  apply()
}
$('quality').onclick = () => {
  chosen = chosen === LEVELS.length - 1 ? -1 : chosen + 1
  level = chosen < 0 ? FIRST : chosen
  remember('quality', chosen)
  play.click()
  apply()
}
// With only one there is nothing to choose.
$('looks').hidden = LOOKS.length < 2
const choice = (entry: LookEntry, text: string): HTMLButtonElement => {
  const one = button(text, () => { if (entry !== shown) changeLook(entry) }, entry === shown ? 'on' : '')
  // On the start screen it would begin the run otherwise.
  one.type = 'button'
  one.dataset.look = entry.id
  one.title = entry.about
  one.setAttribute('aria-pressed', String(entry === shown))
  return one
}
$('looks').append(...LOOKS.map((entry) => choice(entry, `<b>${entry.name}</b><span>${entry.about}</span>`)))
// Controls list generated from the single hotkey table, two columns: keys and mouse.
const controls = $('controls-help')
const keyRows = KEY_BINDINGS.filter((one) => one.label !== '').map(({ label, about }) => `<div><dt><kbd>${label}</kbd></dt><dd>${about}</dd></div>`).join('')
const mouseRows = MOUSE_CONTROLS.map(([label, about]) => `<div><dt><b>${label}</b></dt><dd>${about}</dd></div>`).join('')
controls.append(make('div', 'controls-grid', `<dl><h4>Keys</h4>${keyRows}</dl><dl><h4>Mouse</h4>${mouseRows}</dl>`))
// The same on the start screen, in short.
$('skins').querySelector('.joined')!.append(...LOOKS.map((entry) => choice(entry, entry.name)))
addEventListener('resize', apply)
apply()
