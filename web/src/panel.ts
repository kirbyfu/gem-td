// The panel on the right: the selected gem, rock or group.
import { actionButton, actions, resultOf, slates, slotsOf, specials, type Action, type Recipe } from './actions'
import { pointBuff, reachWords } from './auras'
import { KIND_LOOKS, PRIORITIES, TYPES } from './content'
import { $, button, make, number } from './dom'
import { fillings, fillNext } from './fill'
import { building, command, commandAll, ended, game, isDrafted, isSlate, isTower, kindAt, look, on, removeRocks, setMoving, sim, view, withSlates } from './game'
import { iconOf, named, ROCK_ICON } from './icons'
import { onPreview, pointsTo, previewed } from './preview'
import { add, isCounting, only, onSelect, putFirst, sameKind, select, selectedGems, selectedRocks, selectedTowers } from './selection'
import { BASIC, Command, HAND, NONE, Phase, TOWER, type Offer } from './sim'
import { buffsOf, statsOf } from './stats'

const table = (rows: Iterable<[string, string]>): string => `<table>${[...rows].map(([name, value]) => `<tr><td>${name}</td><td>${value}</td></tr>`).join('')}</table>`

/** Where a tower's record starts in the sim's buffer, or -1. */
function recordOf(anchor: number): number {
  for (let i = 0; i < sim.towerCount; i++) if (sim.towers[i * TOWER] === anchor) return i * TOWER
  return -1
}

/** Whether a tower picks its targets: burning ones and those that hit all in range don't. */
const aims = (anchor: number): boolean => {
  const k = sim.kinds[kindAt(anchor)]!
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
  const [now, then] = [statsOf(sim.kinds[kindAt(anchor)]!), statsOf(sim.kinds[upgrade]!)]
  const changes = [...then].filter(([name, value]) => now.get(name) !== value)
  const compared = make('table', 'compare', changes.map(([name, value]) => `<tr><td>${name}</td><td><s>${now.get(name) ?? 'none'}</s> ${value}</td></tr>`).join(''))
  const buy = button(`Upgrade · ${price} gold <kbd>E</kbd>`, upgradeSelected, 'go')
  buy.id = 'upgrade'
  buy.dataset.price = String(price)
  return [make('h3', '', `Next: ${named(upgrade)}`), compared, buy]
}

/** The specials and slates that a kind is part of, and which of the other gems are there. */
function becomes(kind: number): HTMLElement[] {
  const rows = [...specials(), ...(withSlates() ? slates() : [])].filter(({ slots }) => slots.some((able) => able.includes(kind)))
    .map((recipe) => `<li>${iconOf(recipe.result)}<b>${KIND_LOOKS[recipe.result]!.name}</b> ${ingredients(recipe)}</li>`)
  return rows.length === 0 ? [] : [make('h3', '', 'Part of'), make('ul', 'becomes', rows.join(''))]
}

/** The gems of a recipe, with those that are missing dimmed. */
export const ingredients = ({ slots, have, among }: Recipe): string => among
  ? `<small class="among"><span class="types">${among.map((there, i) => `<span class="${there ? 'have' : ''}" title="${KIND_LOOKS[slots[0]![i]!]!.name}">${iconOf(slots[0]![i]!)}</span>`).join('')}</span> <b>${have.filter(Boolean).length} of ${slots.length} types</b> <span>of Perfect gems, any</span></small>`
  : `<small>${slots.map((able, i) => `<span class="${have[i] ? 'have' : ''}">${eitherOf(able)}</span>`).join(' ')}</small>`
/** Kinds of which one will do. */
const eitherOf = (kinds: readonly number[]): string => kinds.map(named).join(' <i class="or">or</i> ')

export function drawPanel(): void {
  const panel = $('panel')
  const anchor = only()
  const gems = selectedGems()
  const rocks = selectedRocks()
  panel.hidden = false
  panel.style.setProperty('--tint', 'var(--ink)')
  delete panel.dataset.kind
  if (gems.length > 1) drawMany(panel, gems)
  else if (gems.length === 1) drawOne(panel, anchor)
  else {
    panel.hidden = rocks.length === 0
    panel.replaceChildren()
  }
  if (rocks.length > 0) panel.append(...rockParts(rocks, gems.length > 0))
  drawLive()
  markShown()
  look.dress?.('panel', panel)
}

/** The selected rocks, and what can go in their place. */
function rockParts(rocks: number[], besideGems: boolean): HTMLElement[] {
  const [one, many] = [rocks.length === 1, `${rocks.length} rocks`]
  const [next] = fillings()
  const parts: HTMLElement[] = []
  if (besideGems) {
    const row = button(`<span class="named">${ROCK_ICON}${one ? 'Rock' : 'Rocks'}</span><b>${rocks.length}</b>`, () => select(rocks))
    row.title = 'Select only these'
    const list = make('div', 'kinds')
    list.append(row)
    parts.push(list)
  } else parts.push(make('h2', '', one ? 'Rock' : many), make('p', '', one ? 'Blocks the way and does nothing else.' : 'They block the way and do nothing else.'))
  if (next) {
    const place = button(`Place on next rock <kbd>G</kbd><br>${named(next.kind)}`, fillNext, 'go')
    place.id = 'fill'
    place.title = 'Puts the next gem of the hand on the marked rock. The one after it goes on the next rock.'
    const left = HAND - game.state.placed
    const row = make('div', 'action')
    row.append(place, make('small', 'goes', `${left} ${left === 1 ? 'gem' : 'gems'} left to place.`))
    parts.push(row)
  } else if (!ended() && !besideGems) parts.push(make('div', 'part', `In the next draft, <kbd>G</kbd> puts a gem ${one ? 'here' : 'on each'}. A group keeps ${one ? 'it' : 'them'} at hand until then.`))
  if (building() && !besideGems) parts.push(button(`Remove ${one ? 'this rock' : `these ${many}`} <kbd>Del</kbd>`, () => removeRocks(rocks)))
  return parts
}

const turn = (count: number): string => (count === 0 ? '' : `The other ${count === 1 ? 'gem of this draft turns' : `${count} of this draft turn`} to rock.`)

/** Says which gems an offer takes, by picture and name. */
function goes({ command, used, rest, place }: Offer): string {
  const [stays, ...others] = used
  const lines: string[] = []
  if (command === Command.Combine) lines.push(`<span class="named">${used.map((anchor) => iconOf(kindAt(anchor))).join('')}</span> Takes ${used.length} ${KIND_LOOKS[kindAt(stays!)]!.name}.`)
  else if (others.length > 0) lines.push(`Takes ${others.map((anchor) => named(kindAt(anchor))).join(' ')} too.`)
  if (command === Command.Slate && isDrafted(stays!)) lines.push('It lies in the floor, so its tile opens.')
  if (place !== stays) lines.push('It has to keep off another of its family, so it comes to lie where the board shows.')
  return [...lines, turn(rest.length)].filter(Boolean).join(' ')
}

/** The buttons for what can be made, each with the gems that go for it. */
function actionRows(all: readonly Action[]): HTMLElement[] {
  return all.map((action) => {
    const row = make('div', 'action')
    row.append(actionButton(action))
    // Keeping and downgrading take the same, so it is said once, with the first.
    const text = action.offer.command === Command.Downgrade ? '' : goes(action.offer)
    if (text) row.append(make('small', 'goes', text))
    row.dataset.offer = offerKey(action.offer)
    pointsTo(row, action.offer)
    return row
  })
}
const offerKey = ({ command, arg, result, used }: Offer): string => [command, arg, result, ...used].join()

/** Points out the button of the action that the board shows. */
function markShown(): void {
  const now = previewed()
  const key = now && now.command !== Command.Keep ? offerKey(now) : ''
  for (const row of $('panel').querySelectorAll<HTMLElement>('.action')) row.classList.toggle('shown', row.dataset.offer === key)
}

/** Values with buffs, then what they come from. Levels change them during a wave. */
function valuesOf(anchor: number): string {
  const now = sim.buffs(anchor)
  const heading = isDrafted(anchor) ? 'Buffs if you keep it' : 'Buffs'
  const buffs = buffsOf(anchor, now)
  const reach = reachWords(anchor, kindAt(anchor), isDrafted(anchor))
  return `${table(statsOf(sim.kinds[kindAt(anchor)]!, now))}${buffs.startsWith('<ul') ? `<h3>${heading}</h3>` : ''}${buffs}${reach ? `<p class="reach">${reach}</p>` : ''}`
}

/** What a slate can do that gems can't: lie somewhere else. */
function movePart(anchor: number): HTMLElement[] {
  const moves = view.slates.all.get(anchor)?.moves ?? 0
  if (game.moving === anchor) return [make('div', 'part', 'Click the place where it should lie.'), button('Leave it here <kbd>Esc</kbd>', () => setMoving(-1))]
  if (moves === 0) return [make('div', 'part', 'It has been moved and stays here now.')]
  const move = button('Move it <kbd>M</kbd>', () => setMoving(anchor))
  move.id = 'move'
  return [move, make('small', 'goes', moves === 1 ? 'Only once, at any time, to anywhere.' : `${moves} times, at any time, to anywhere.`)]
}
export const moveSelected = (): void => { if (isSlate(only())) setMoving(only()) }

const countedAs = (count: number, kind: number): string => `<b class="count">${count} ×</b> ${KIND_LOOKS[kind]!.name}`

function drawOne(panel: HTMLElement, anchor: number): void {
  const kind = kindAt(anchor)
  const { color, name, about } = KIND_LOOKS[kind]!
  panel.style.setProperty('--tint', color)
  panel.dataset.kind = String(kind)
  // Asked how many there are, it answers that also for one.
  const alone = isCounting() && sameKind(anchor).length === 1
  const parts: HTMLElement[] = [make('h2', 'gem-name', `${iconOf(kind)}<span>${alone ? countedAs(1, kind) : name}</span>`), make('p', '', alone ? `The only one on the board. ${about}` : about), ...actionRows(actions())]
  if (isSlate(anchor) && !ended()) parts.push(...movePart(anchor))
  const values = make('div')
  values.dataset.live = 'values'
  parts.push(values)
  if (isTower(anchor)) parts.push(make('div', '', '<table><tr><td>Damage dealt</td><td data-live="damage"></td></tr><tr><td>Level, kills</td><td data-live="level"></td></tr></table>'))
  if (isTower(anchor) && !ended()) parts.push(...upgradePart(anchor), ...priorityRow([anchor]))
  parts.push(...becomes(kind))
  panel.replaceChildren(...parts)
}

/** Lets the player say which of the gems an action takes stays and becomes the result. */
function placeRow({ used }: Offer, gems: readonly number[]): HTMLElement[] {
  const row = make('div', 'tiles')
  row.append(...used.map((anchor, i) => {
    const kind = kindAt(anchor)
    const tile = button(`${iconOf(kind)}${i === 0 ? 'stays' : 'goes'}`, () => putFirst(anchor), i === 0 ? 'on' : '')
    tile.title = i === 0 ? `The result stands here, in place of this ${KIND_LOOKS[kind]!.name}` : `Let the result stand here, in place of this ${KIND_LOOKS[kind]!.name}`
    return tile
  }))
  const extra = gems.length - used.length
  return [make('h3', '', 'Click one to put the result there'), row, ...(extra > 0 ? [make('p', '', `${extra} more selected ${extra === 1 ? "isn't" : "aren't"} needed for this.`)] : [])]
}

/** What the selected gems are part of, and what would complete it. */
function partRows(gems: readonly number[]): HTMLElement[] {
  return sim.fits(gems).flatMap(({ number, chosen, gems: found }) => {
    const result = resultOf(number)
    const slots = slotsOf(number)
    const others = found.flatMap((anchor, i) => (chosen & (1 << i) ? [] : [{ anchor, name: anchor === NONE ? (slots[i]!.length === TYPES.length ? 'a Perfect gem of another type' : eitherOf(slots[i]!)) : named(kindAt(anchor)) }]))
    // With all chosen it is one of the actions, or will be.
    if (others.length === 0) return game.state.phase === Phase.Draft ? [make('div', 'part', `These make ${named(result)} once all five gems are placed.`)] : []
    const there = others.filter(({ anchor }) => anchor !== NONE)
    const absent = others.filter(({ anchor }) => anchor === NONE)
    const row = make('div', 'part', `Part of ${named(result)}.${absent.length > 0 ? ` You don't have ${absent[0]!.name}${absent.length > 1 && absent.every(({ name }) => name === absent[0]!.name) ? `, ${absent.length} times` : absent.slice(1).map(({ name }) => ` ${name}`).join('')} yet.` : ''}`)
    if (there.length > 0) row.append(button(`Add ${there.map(({ name }) => name).join(' ')}`, () => add(there.map(({ anchor }) => anchor))))
    return [row]
  })
}

/** Why gems that are all alike can't be combined now. */
function alikeNote(gems: readonly number[]): HTMLElement[] {
  const kind = kindAt(gems[0]!)
  if (kind >= BASIC || !gems.every((anchor) => kindAt(anchor) === kind)) return []
  if (!gems.every(isDrafted)) return [make('div', 'part', 'Gems that are alike only combine in the draft they were placed in.')]
  return game.state.phase === Phase.Draft ? [make('div', 'part', 'These combine once all five gems are placed.')] : []
}

function drawMany(panel: HTMLElement, gems: number[]): void {
  const kinds = new Map<number, number[]>()
  for (const anchor of gems) kinds.set(kindAt(anchor), [...(kinds.get(kindAt(anchor)) ?? []), anchor])
  const list = make('div', 'kinds')
  for (const [kind, anchors] of [...kinds].sort(([a], [b]) => b - a)) {
    const row = button(`${named(kind)}<b>${anchors.length}</b>`, () => select(anchors))
    row.title = 'Select only these'
    list.append(row)
  }
  const all = actions()
  const towers = gems.filter(isTower)
  const [kind] = kinds.keys()
  const alike = kinds.size === 1
  if (alike) {
    panel.style.setProperty('--tint', KIND_LOOKS[kind!]!.color)
    panel.dataset.kind = String(kind)
  }
  const heading = alike ? make('h2', 'gem-name', `${iconOf(kind!)}<span>${countedAs(gems.length, kind!)}</span>`) : make('h2', '', gems.some(isSlate) ? `${gems.length} selected` : `${gems.length} gems`)
  const parts = [heading, ...actionRows(all)]
  if (all.length > 0) parts.push(...placeRow(all[0]!.offer, gems))
  else parts.push(...(ended() ? [] : [...alikeNote(gems), ...partRows(gems)]))
  // Unless the gems were just shown one by one, or the heading says it all.
  if (!alike && all[0]?.offer.used.length !== gems.length) parts.push(list)
  if (towers.length > 0) parts.push(make('div', '', '<table><tr><td>Damage dealt</td><td data-live="damage"></td></tr></table>'), ...(ended() ? [] : priorityRow(towers)))
  panel.replaceChildren(...parts)
}

let shownValues = ''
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
  const values = panel.querySelector<HTMLElement>('[data-live="values"]')
  if (values) {
    const html = valuesOf(only())
    if (html !== shownValues || values.childElementCount === 0) values.innerHTML = shownValues = html
  }
  if (towers.length === 1) write('level', `${sim.towers[recordOf(towers[0]!) + 7]!}, ${number(sim.towers[recordOf(towers[0]!) + 6]!)}`)
  document.getElementById('unfocus')?.toggleAttribute('hidden', focused === 0)
  const upgrade = document.getElementById('upgrade')
  upgrade?.toggleAttribute('disabled', game.state.gold < Number(upgrade.dataset.price))
}

on('refresh', drawPanel)
onSelect(drawPanel)
onPreview(markShown)

$('panel').addEventListener('pointerover', (event) => {
  const item = (event.target as Element | null)?.closest<HTMLElement>('.buffs li[data-source]')
  if (item) pointBuff(Number(item.dataset.source), item.dataset.sort as 'speed' | 'damage')
  else pointBuff(-1)
})
$('panel').addEventListener('pointerleave', () => pointBuff(-1))
