// After each wave: where creatures got through, and which gem did the most.
import { $, button, make, number } from './dom'
import { isTower, look, on, RoundName, sim, view } from './game'
import { named } from './icons'
import { select } from './selection'
import { TOWER } from './sim'

interface Leak { x: number; y: number; health: number; count: number }
interface Best { anchor: number; kind: number; damage: number }

/** Leaks of this wave, those near each other as one. `x` is -1 for creatures that were never hit. */
let leaks: Leak[] = []
let lives = 0
/** Damage of each tower when the wave started, by anchor. */
let before = new Map<number, number>()
/** Damage that gems used up for a special had by then, waiting for the special they went into. */
let carried = 0
let marks: { x: number; y: number; element: HTMLElement }[] = []

export function leaked(x: number, y: number, health: number, cost: number): void {
  lives += cost
  const near = leaks.find((leak) => (x < 0) === (leak.x < 0) && Math.hypot(leak.x - x, leak.y - y) < 1.5)
  if (!near) leaks.push({ x, y, health, count: 1 })
  else {
    near.health = (near.health * near.count + health) / (near.count + 1)
    near.count++
  }
}

/** A creature got to a waystone and took lives there. */
export function tolled(cost: number): void { lives += cost }

export function waveStarted(): void {
  dismiss()
  leaks = []
  lives = 0
  before = new Map(Array.from({ length: sim.towerCount }, (_, i) => [sim.towers[i * TOWER]!, sim.towers[i * TOWER + 5]!]))
}

/** A gem was used up: what it did goes to the special it became part of. */
export function usedUp(anchor: number): void {
  carried += before.get(anchor) ?? 0
  before.delete(anchor)
}
/** A slate went somewhere else, or what became one did. */
export function moved(from: number, to: number): void {
  const damage = before.get(from)
  if (from === to || damage === undefined) return
  before.delete(from)
  before.set(to, damage)
}
export function specialMade(anchor: number): void {
  before.set(anchor, (before.get(anchor) ?? 0) + carried)
  carried = 0
}

/** The tower with the most damage, of the whole run or since the wave started. */
export function best(ofWave: boolean): Best | undefined {
  let top: Best | undefined
  for (let i = 0; i < sim.towerCount; i++) {
    const anchor = sim.towers[i * TOWER]!
    const damage = sim.towers[i * TOWER + 5]! - (ofWave ? before.get(anchor) ?? 0 : 0)
    if (damage > (top?.damage ?? 0)) top = { anchor, kind: sim.towers[i * TOWER + 1]!, damage }
  }
  return top
}

export function show(wave: number): void {
  dismiss()
  const report = $('report')
  const count = leaks.reduce((sum, leak) => sum + leak.count, 0)
  const missed = leaks.find((leak) => leak.x < 0)?.count ?? 0
  const cost = `−${lives} ${lives === 1 ? 'life' : 'lives'}`
  const line = `${RoundName(wave)}: ${count > 0 ? `${count} got through, ${cost}` : lives > 0 ? `stopped on the way, ${cost}` : 'none got through'}`
  report.replaceChildren(make('p', count || lives ? 'bad' : 'good', line + (missed ? ` (${missed} never hit)` : '')))
  report.append(...([['Best this wave', best(true)], ['Best this run', best(false)]] as const).flatMap(([title, one]) => {
    if (!one) return []
    const row = button(`<span>${title}</span>${named(one.kind)}<b>${number(one.damage)}</b>`, () => { if (isTower(one.anchor)) select([one.anchor]) })
    row.title = 'Show it on the board'
    return [row]
  }))
  const close = button('×', dismiss, 'close')
  close.title = 'Hide the report and its marks'
  report.append(close)
  report.hidden = false
  look.dress?.('report', report)
  marks = leaks.filter((leak) => leak.x >= 0).map(({ x, y, health, count }) => {
    const element = make('div', 'leak', `${count > 1 ? `${count} × ` : ''}${Math.max(1, Math.round(health * 100))}%`)
    element.title = 'Creatures that got through took their last damage here, with this much health left'
    $('leaks').append(element)
    return { x, y, element }
  })
  placeMarks()
}

export function dismiss(): boolean {
  if ($('report').hidden) return false
  $('report').hidden = true
  $('leaks').replaceChildren()
  marks = []
  return true
}

/** Keeps the marks on their places on the board. */
export function placeMarks(): void {
  for (const { x, y, element } of marks) {
    const at = view.projectTile(x, y)
    element.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%)`
  }
}

on('start', () => {
  waveStarted()
  carried = 0
})
