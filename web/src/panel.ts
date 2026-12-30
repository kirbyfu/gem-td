// The panel on the right: the selected gem, rock or group.
import { actionButton, actionsFor } from './actions'
import { COLOURS, KIND_LOOKS, kindName, PRIORITIES } from './content'
import { $, button, dot, make, number } from './dom'
import { building, command, commandAll, ended, game, isDrafted, isRock, isTower, on, removeRock, sim } from './game'
import { freeGroup, only, onSelect, select, selectedTowers, setGroup } from './selection'
import { Command, kindOf, NONE, Phase, TOWER, type Kind } from './sim'

const percent = (share: number): string => `${Math.round(share * 1000) / 10}%`
const short = (n: number): string => String(Math.round(n * 100) / 100)

/** What a kind does, as names and values, in a fixed order. */
function statsOf(k: Kind): Map<string, string> {
  const rows = new Map<string, string>()
  if (k.burn > 0) rows.set('Burns', `${k.burn} a second`)
  if (k.cooldown > 0) {
    rows.set('Damage', k.low === k.high ? `${k.low}` : `${k.low}–${k.high}`)
    rows.set('Attacks', `${short(1 / k.cooldown)} a second`)
  }
  rows.set('Range', short(k.range))
  rows.set('Hits', k.hits === 1 ? 'ground only' : k.hits === 2 ? 'fliers only' : 'ground and air')
  rows.set('Damage type', `${dot(COLOURS[k.damageType]!.color)}${COLOURS[k.damageType]!.name}`)
  if (k.targets > 1) rows.set('Targets', k.targets >= 1000 ? 'all in range' : `${k.targets}`)
  if (k.splash > 0) rows.set('Burst radius', short(k.splash))
  if (k.slow > 0) rows.set('Slows', `${percent(k.slow)} for ${short(k.slowTime)} s`)
  if (k.poison > 0) rows.set('Poison', `${k.poison} a second, ${short(k.poisonTime)} s`)
  if (k.critChance > 0) rows.set('Critical hit', `${percent(k.critChance)} for ×${k.crit}`)
  if (k.stunChance > 0) rows.set('Stuns', `${percent(k.stunChance)} for ${short(k.stunTime)} s`)
  if (k.stormChance > 0) rows.set('Storm', `${percent(k.stormChance)}: ${k.storm} a second, ${short(k.stormTime)} s`)
  if (k.armourHit > 0) rows.set('Breaks armour', `−${k.armourHit}`)
  if (k.armourAura > 0) rows.set('Armour near it', `−${k.armourAura} within ${short(k.armourRadius)}`)
  if (k.haste > 0) rows.set('Gems near it', `${percent(k.haste)} less wait, ${short(k.hasteRadius)}`)
  if (k.might > 0) rows.set('Gems near it', `+${percent(k.might)} damage, ${short(k.mightRadius)}`)
  if (k.goldChance > 0) rows.set('Finds gold', `${percent(k.goldChance)} of hits`)
  return rows
}

const table = (rows: Iterable<[string, string]>): string => `<table>${[...rows].map(([name, value]) => `<tr><td>${name}</td><td>${value}</td></tr>`).join('')}</table>`

/** Where a tower's record starts in the sim's buffer, or -1. */
function recordOf(anchor: number): number {
  for (let i = 0; i < sim.towerCount; i++) if (sim.towers[i * TOWER] === anchor) return i * TOWER
  return -1
}

/** Whether a tower picks its targets: burning ones and those that hit all in range don't. */
const aims = (anchor: number): boolean => {
  const k = sim.kinds[kindOf(game.cells[anchor]!)]!
  return k.cooldown > 0 && k.targets < 1000
}

/** The choice of whom to attack, for one or many towers. */
function priorityRow(towers: number[]): HTMLElement[] {
  const able = towers.filter(aims)
  if (able.length === 0) return [make('p', '', 'Hits everything in range, so it has no target to choose.')]
  const now = new Set(able.map((anchor) => sim.towers[recordOf(anchor) + 8]))
  const row = make('div', 'choice')
  row.append(...PRIORITIES.map(([name, about], i) => {
    const one = button(name, () => commandAll(Command.Priority, able, i), now.size === 1 && now.has(i) ? 'on' : '')
    one.title = about
    return one
  }))
  const parts = [make('h3', '', 'Attacks first'), row]
  if (game.state.phase === Phase.Wave) {
    const stop = button('Forget the focus <kbd>S</kbd>', clearFocus)
    stop.id = 'unfocus'
    parts.push(stop)
  }
  return parts
}

/** Orders the selected towers onto a creature. */
export const focusOn = (id: number): boolean => commandAll(Command.Focus, selectedTowers(), id)
export function clearFocus(): void {
  const towers = selectedTowers()
  if (game.state.phase === Phase.Wave && towers.length > 0) commandAll(Command.Focus, towers, 0)
}

export function upgradeSelected(): void {
  const anchor = only()
  if (isTower(anchor) && sim.options(anchor).upgrade !== NONE) command(Command.Upgrade, anchor)
}

function upgradePart(anchor: number): HTMLElement[] {
  const { upgrade, price } = sim.options(anchor)
  if (upgrade === NONE) return []
  const [now, then] = [statsOf(sim.kinds[kindOf(game.cells[anchor]!)]!), statsOf(sim.kinds[upgrade]!)]
  const changes = [...then].filter(([name, value]) => now.get(name) !== value)
  const compared = make('table', 'compare', changes.map(([name, value]) => `<tr><td>${name}</td><td><s>${now.get(name) ?? 'none'}</s> ${value}</td></tr>`).join(''))
  const buy = button(`Upgrade · ${price} gold <kbd>E</kbd>`, upgradeSelected, 'go')
  buy.id = 'upgrade'
  buy.dataset.price = String(price)
  return [make('h3', '', `Next: ${kindName(upgrade)}`), compared, buy]
}

/** The specials that a kind is part of, and which of the other gems are there. */
function becomes(kind: number): HTMLElement[] {
  const bits = sim.recipeState()
  const rows = sim.recipes.flatMap(({ result, from }, number) => (from.includes(kind)
    ? [`<li>${dot(KIND_LOOKS[result]!.color)}<b>${kindName(result)}</b> ${ingredients(from, bits[number]!)}</li>`] : []))
  return rows.length === 0 ? [] : [make('h3', '', 'Part of'), make('ul', 'becomes', rows.join(''))]
}

/** The gems of a recipe, with those that are missing dimmed. */
export const ingredients = (from: number[], bits: number): string =>
  `<small>${from.map((kind, i) => (bits & (1 << i) ? `<span class="have">✓ ${kindName(kind)}</span>` : `<span>${kindName(kind)}</span>`)).join(', ')}</small>`

export function drawPanel(): void {
  const panel = $('panel')
  const anchor = only()
  const towers = selectedTowers()
  panel.hidden = false
  panel.style.setProperty('--tint', 'var(--ink)')
  if (towers.length > 1) drawMany(panel, towers)
  else if (isRock(anchor)) {
    panel.replaceChildren(make('h2', '', 'Rock'), make('p', '', 'Blocks the way and does nothing else.'))
    if (building()) panel.append(button('Remove this rock <kbd>Del</kbd>', () => removeRock(anchor), 'go'))
  } else if (isDrafted(anchor) || isTower(anchor)) drawOne(panel, anchor)
  else {
    panel.hidden = true
    panel.replaceChildren()
  }
  drawLive()
}

function drawOne(panel: HTMLElement, anchor: number): void {
  const kind = kindOf(game.cells[anchor]!)
  const { color, name, about } = KIND_LOOKS[kind]!
  panel.style.setProperty('--tint', color)
  const parts: HTMLElement[] = [make('h2', '', name), make('p', '', about)]
  const actions = actionsFor(anchor).map(actionButton)
  const live = isTower(anchor) ? '<tr><td>Damage dealt</td><td data-live="damage"></td></tr><tr><td>Level, kills</td><td data-live="level"></td></tr>' : ''
  const stats = make('div', '', table(statsOf(sim.kinds[kind]!)).replace('</table>', `${live}</table>`))
  parts.push(...actions, stats)
  if (isTower(anchor) && !ended()) parts.push(...upgradePart(anchor), ...priorityRow([anchor]))
  parts.push(...becomes(kind))
  panel.replaceChildren(...parts)
}

function drawMany(panel: HTMLElement, towers: number[]): void {
  const kinds = new Map<number, number[]>()
  for (const anchor of towers) {
    const kind = kindOf(game.cells[anchor]!)
    kinds.set(kind, [...(kinds.get(kind) ?? []), anchor])
  }
  const list = make('div', 'kinds')
  for (const [kind, anchors] of [...kinds].sort(([a], [b]) => b - a)) {
    const row = button(`${dot(KIND_LOOKS[kind]!.color)}${kindName(kind)}<b>${anchors.length}</b>`, () => select(anchors))
    row.title = 'Select only these'
    list.append(row)
  }
  const free = freeGroup()
  panel.replaceChildren(
    make('h2', '', `${towers.length} gems`), list, make('div', '', '<table><tr><td>Damage dealt</td><td data-live="damage"></td></tr></table>'),
    ...(ended() ? [] : priorityRow(towers)), button(`Make this group ${free} <kbd>Ctrl ${free}</kbd>`, () => setGroup(free, false)),
  )
}

/** The numbers in the panel that move during a wave. */
export function drawLive(): void {
  const panel = $('panel')
  if (panel.hidden) return
  let damage = 0
  let focused = 0
  const towers = selectedTowers()
  for (const anchor of towers) {
    const at = recordOf(anchor)
    damage += sim.towers[at + 5]!
    if (sim.towers[at + 9]! > 0) focused++
  }
  const write = (name: string, text: string): void => {
    const cell = panel.querySelector(`[data-live="${name}"]`)
    if (cell && cell.textContent !== text) cell.textContent = text
  }
  write('damage', number(damage))
  if (towers.length === 1) write('level', `${sim.towers[recordOf(towers[0]!) + 7]!}, ${number(sim.towers[recordOf(towers[0]!) + 6]!)}`)
  document.getElementById('unfocus')?.toggleAttribute('hidden', focused === 0)
  const upgrade = document.getElementById('upgrade')
  upgrade?.toggleAttribute('disabled', game.state.gold < Number(upgrade.dataset.price))
}

on('refresh', drawPanel)
onSelect(drawPanel)
