// The panel on the right: the selected gem, rock or group.
import { actionButton, actions, panelExtras, resultOf, slates, slotsOf, specials, type Action, type Recipe } from './actions'
import { pointBuff, reachWords } from './auras'
import { KIND_LOOKS, PRIORITIES, TYPES } from './content'
import { $, button, make, number } from './dom'
import { fillings, fillNext } from './fill'
import { building, commandAll, ended, game, isDrafted, isSlate, isTower, kindAt, look, on, removeRocks, setMoving, sim, view, withSlates } from './game'
import { iconOf, named, ROCK_ICON } from './icons'
import { onPreview, pointsTo, previewed } from './preview'
import { add, isCounting, only, onSelect, putFirst, sameKind, select, selectedGems, selectedRocks, selectedTowers } from './selection'
import { BASIC, Command, NONE, Phase, QUALITIES, TOWER, What, type Offer } from './sim'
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
  if (able.length === 0) return []
  const now = new Set(able.map((anchor) => sim.towers[recordOf(anchor) + 8]))
  const row = make('div', 'choice')
  row.append(...PRIORITIES.map(([name, about], i) => {
    const one = button(name, () => commandAll(Command.Priority, able, i), now.size === 1 && now.has(i) ? 'on' : '')
    one.title = about
    return one
  }))
  const parts = [make('h3', '', 'Attacks first'), row]
  if (game.state.phase === Phase.Wave) {
    const stop = button('Forget focus <kbd>S</kbd>', clearFocus)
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

function upgradePart(anchor: number): HTMLElement[] {
  const extra = panelExtras().find((one) => one.kind === 'upgrade')
  if (!extra) return []
  const upgrade = extra.result!
  const price = extra.price!
  const [now, then] = [statsOf(sim.kinds[kindAt(anchor)]!), statsOf(sim.kinds[upgrade]!)]
  const changes = [...then].filter(([name, value]) => now.get(name) !== value)
  const compared = make('table', 'compare', changes.map(([name, value]) => `<tr><td>${name}</td><td><s>${now.get(name) ?? 'none'}</s> ${value}</td></tr>`).join(''))
  const buy = button(`Upgrade · ${price} gold${extra.key ? ` <kbd>${extra.key}</kbd>` : ''}`, extra.run)
  buy.id = 'upgrade'
  buy.dataset.price = String(price)
  buy.dataset.result = String(upgrade)
  return [make('h3', '', `Next: ${named(upgrade)}`), compared, buy]
}

/** Missing ingredient count for sorting recipe rows (ready or closest first). */
const missingOf = ({ have }: Recipe): number => have.filter((one) => !one).length

/** Recipe rows for a kind (shared with the hover card).
    When `assume` is true, counts `kind` itself as present and ignores anchors in `gone` (e.g. gems used up by an action). */
export function partOfRecipes(kind: number, options: { assume?: boolean; gone?: ReadonlySet<number> } = {}): Recipe[] {
  const { assume = false, gone } = options
  const all = [...specials(), ...(withSlates() ? slates() : [])].filter(({ slots }) => slots.some((able) => able.includes(kind)))
  const mapped = !assume && !gone ? all : all.map((recipe) => {
    // Recompute which ingredients will be present after `gone` anchors are consumed and `kind` exists.
    const slateRecipe = recipe.number >= sim.recipes.length
    const pool: number[] = slateRecipe
      ? [...[...view.slates.all.values()].filter((s) => !gone?.has(s.anchor)).map((s) => s.kind), ...view.pieces.filter((p) => p.what === What.Drafted && !gone?.has(p.anchor)).map((p) => p.kind), ...(assume ? [kind] : [])]
      : [...view.pieces.filter((p) => (p.what === What.Tower || p.what === What.Drafted) && !gone?.has(p.anchor)).map((p) => p.kind), ...(assume ? [kind] : [])]
    if (recipe.among) {
      const quality = Math.floor(recipe.slots[0]![0]! % QUALITIES)
      const among = TYPES.map((_, type) => pool.includes(type * QUALITIES + quality))
      const count = among.filter(Boolean).length
      return { ...recipe, among, have: recipe.have.map((_, i) => i < count) }
    }
    const left = [...pool]
    const have = recipe.slots.map((able) => {
      const at = left.findIndex((one) => able.includes(one))
      if (at < 0) return false
      left.splice(at, 1)
      return true
    })
    return { ...recipe, have }
  })
  return mapped.sort((a, b) => missingOf(a) - missingOf(b) || Number(b.offer !== undefined) - Number(a.offer !== undefined) || a.number - b.number)
}

/** Markup for the "Part of" list (shared by the panel and the hover card). */
export function recipeRowsMarkup(recipes: readonly Recipe[]): string {
  return recipes.map((recipe) => `<li class="${missingOf(recipe) === 0 ? 'ready' : ''}">${iconOf(recipe.result)}<b>${KIND_LOOKS[recipe.result]!.name}</b> ${ingredients(recipe)}</li>`).join('')
}

/** The specials and slates that a kind is part of, and which of the other gems are there. */
function becomes(kind: number): HTMLElement[] {
  const rows = partOfRecipes(kind)
  return rows.length === 0 ? [] : [make('h3', '', 'Part of'), make('ul', 'becomes', recipeRowsMarkup(rows))]
}

/** The gems of a recipe, with those that are missing dimmed. */
export const ingredients = ({ slots, have, among }: Recipe): string => among
  ? `<small class="among"><span class="types">${among.map((there, i) => `<span class="${there ? 'have' : 'miss'}" title="${KIND_LOOKS[slots[0]![i]!]!.name}">${iconOf(slots[0]![i]!)}</span>`).join('')}</span> <b>${have.filter(Boolean).length} of ${slots.length} Perfects</b></small>`
  : `<small>${slots.map((able, i) => `<span class="${have[i] ? 'have' : 'miss'}">${eitherOf(able)}</span>`).join(' ')}</small>`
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
  } else {
    const heading = make('h2', '', one ? 'Rock' : many)
    heading.title = 'Blocks the way. Select in a group to fill with Space in the next draft.'
    parts.push(heading)
  }
  if (next) {
    const place = button(`Place on next rock <kbd>Space</kbd><br>${named(next.kind)}`, fillNext, 'go')
    place.id = 'fill'
    place.title = 'Puts the next gem of the hand on the marked rock'
    const row = make('div', 'action')
    row.append(place)
    parts.push(row)
  }
  if (building() && !besideGems) {
    const clear = button(`Remove <kbd>D</kbd>`, () => removeRocks(rocks))
    clear.title = one ? 'Remove this rock' : `Remove these ${many}`
    parts.push(clear)
  }
  return parts
}

/** Compact icon strip of extra gems used by an offer (no prose sentences). */
function usesStrip({ command: kind, used }: Offer): HTMLElement | undefined {
  const others = kind === Command.Combine ? used : used.slice(1)
  if (others.length === 0) return undefined
  const strip = make('small', 'uses', others.map((anchor) => `<span title="${KIND_LOOKS[kindAt(anchor)]!.name}">${iconOf(kindAt(anchor))}</span>`).join(''))
  return strip
}

/** The buttons for what can be made. `showUses` omits the icon strip when `placeRow` already lists those gems. */
function actionRows(all: readonly Action[], showUses = true): HTMLElement[] {
  return all.map((action) => {
    const row = make('div', 'action')
    const btn = actionButton(action)
    btn.dataset.result = String(action.offer.result)
    row.append(btn)
    if (showUses) {
      const strip = usesStrip(action.offer)
      if (strip) row.append(strip)
    }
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
  const heading = isDrafted(anchor) ? 'Buffs if kept' : 'Buffs'
  const buffs = buffsOf(anchor, now)
  const reach = reachWords(anchor, kindAt(anchor), isDrafted(anchor))
  return `${table(statsOf(sim.kinds[kindAt(anchor)]!, now))}${buffs ? `<h3>${heading}</h3>${buffs}` : ''}${reach ? `<p class="reach">${reach}</p>` : ''}`
}

/** What a slate can do that gems can't: lie somewhere else. */
function movePart(anchor: number): HTMLElement[] {
  if (game.moving === anchor) return [button('Leave here <kbd>Esc</kbd>', () => setMoving(-1))]
  const extra = panelExtras().find((one) => one.kind === 'move')
  if (!extra) return []
  const move = button(`Move${extra.key ? ` <kbd>${extra.key}</kbd>` : ''}`, extra.run)
  move.id = 'move'
  move.title = extra.moves === 1 ? 'Move this slate anywhere (once)' : `Move this slate anywhere (${extra.moves} moves left)`
  return [move]
}

const countedAs = (count: number, kind: number): string => `<b class="count">${count} ×</b> ${KIND_LOOKS[kind]!.name}`

function drawOne(panel: HTMLElement, anchor: number): void {
  const kind = kindAt(anchor)
  const { color, name, about } = KIND_LOOKS[kind]!
  panel.style.setProperty('--tint', color)
  panel.dataset.kind = String(kind)
  // Asked how many there are, it answers that also for one.
  const alone = isCounting() && sameKind(anchor).length === 1
  const heading = make('h2', 'gem-name', `${iconOf(kind)}<span>${alone ? countedAs(1, kind) : name}</span>`)
  heading.title = about
  const parts: HTMLElement[] = [heading, ...actionRows(actions())]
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
function placeRow({ used }: Offer): HTMLElement[] {
  const row = make('div', 'tiles')
  row.append(...used.map((anchor, i) => {
    const kind = kindAt(anchor)
    const tile = button(`${iconOf(kind)}${i === 0 ? 'stays' : 'goes'}`, () => putFirst(anchor), i === 0 ? 'on' : '')
    tile.title = i === 0 ? `Result stands here (${KIND_LOOKS[kind]!.name})` : `Put result here (${KIND_LOOKS[kind]!.name})`
    return tile
  }))
  const heading = make('h3', '', 'Result stands at')
  heading.title = 'Click a gem to put the result there'
  return [heading, row]
}

/** What the selected gems are part of, and a button to add any remaining ingredients on the board. */
function partRows(gems: readonly number[]): HTMLElement[] {
  return sim.fits(gems).flatMap(({ number, chosen, gems: found }) => {
    const result = resultOf(number)
    const slots = slotsOf(number)
    const others = found.flatMap((anchor, i) => (chosen & (1 << i) ? [] : [{ anchor, name: anchor === NONE ? (slots[i]!.length === TYPES.length ? 'another Perfect' : eitherOf(slots[i]!)) : named(kindAt(anchor)) }]))
    if (others.length === 0) return game.state.phase === Phase.Draft ? [make('div', 'part', `${named(result)} · after placing`)] : []
    const there = others.filter(({ anchor }) => anchor !== NONE)
    const absent = others.filter(({ anchor }) => anchor === NONE)
    const row = make('div', 'part', `${named(result)}${absent.length > 0 ? `<small>Missing ${absent.map(({ name }) => name).join(' ')}</small>` : ''}`)
    if (there.length > 0) row.append(button(`Add ${there.map(({ name }) => name).join(' ')}`, () => add(there.map(({ anchor }) => anchor))))
    return [row]
  })
}

/** Brief status when drafted gems are waiting for the hand to finish placing. */
function alikeNote(gems: readonly number[]): HTMLElement[] {
  const kind = kindAt(gems[0]!)
  if (kind >= BASIC || !gems.every((anchor) => kindAt(anchor) === kind)) return []
  return game.state.phase === Phase.Draft && gems.every(isDrafted) ? [make('div', 'part', 'Combines after placing')] : []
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
  const parts = [heading, ...actionRows(all, false)]
  if (all.length > 0) parts.push(...placeRow(all[0]!.offer))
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
