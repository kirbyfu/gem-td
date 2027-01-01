// What the hover card says about buying better chances, and about the autocast that buys them by itself.
import { raisePrice } from './actions'
import { QUALITY_NAMES } from './content'
import { number } from './dom'
import { game, sim } from './game'
import { iconOf } from './icons'
import { luckOf } from './luck'
import { Phase, QUALITIES } from './sim'

/** The first kind of the type that shows the shapes of the qualities: the diamond, which has the least colour. */
export const CLEAR = 2 * QUALITIES

const head = (title: string, aside: string): string => `<div class="card-head"><b>${title}</b><em>${aside}</em></div>`
const about = (text: string): string => `<p class="card-about">${text}</p>`

/** Whether the autocast is on, and how to change that. */
function autocast(): string {
  const on = game.state.autoRaise
  return `<div class="card-auto${on ? ' on' : ''}"><b>Autocast</b><em>${on ? 'On' : 'Off'}</em><p>All your gold goes into this after each wave.</p><p class="how"><kbd>Right-click</kbd> or <kbd>Shift+C</kbd> turns it ${on ? 'off' : 'on'}</p></div>`
}

/** What the next level changes, each chance now and then. Empty once there is nothing left to buy. */
export function chancesCard(): string {
  const { level, luck, levelPrice, luckPrice, phase } = game.state
  if (raisePrice() === 0) return ''
  if (levelPrice === 0) {
    const row = `<li class="up"><span>Lucky Chance per gem</span><b>${luckOf(luck)}</b><i>→</i><b>${luckOf(luck + 1)}</b></li>`
    return head('Better luck', `${number(luckPrice)} gold`) + `<ul class="odds">${row}</ul>` + autocast()
  }
  const [now, next] = [sim.chances(level), sim.chances(level + 1)]
  const rows = now.quality.map((share, i) => {
    const then = next.quality[i]!
    const way = then > share ? 'up' : then < share ? 'down' : share === 0 ? 'never' : 'same'
    return `<li class="${way}">${iconOf(CLEAR + i)}<span>${QUALITY_NAMES[i]}</span><b>${share}%</b><i>→</i><b>${then}%</b></li>`
  })
  const notes = [
    level + 2 === now.levels ? 'Also brings <strong>Lucky Chance</strong>.' : '',
    phase === Phase.Draft ? 'Counts for the gems you have still to place.' : 'Counts from the next draft on.',
  ]
  return head('Better chances', `${number(levelPrice)} gold`) + `<ul class="odds">${rows.join('')}</ul>${about(notes.filter(Boolean).join(' '))}${autocast()}`
}
