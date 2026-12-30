// The header and the left column.
import { play } from './audio'
import { canRaise, mainAction } from './actions'
import { EFFECT_MARKS } from './creatures'
import { dev } from './dev'
import { COLOURS, CREATURES, KIND_LOOKS, kindName, QUALITY_NAMES, TYPES } from './content'
import { $, button, dot, make, number, retrigger } from './dom'
import { brushing, building, command, ended, ERASER, game, isDrafted, NO_BRUSH, on, setRemoving, sim, view } from './game'
import { iconOf, named } from './icons'
import { Dev, ROCK } from './save'
import { groupList, only, onSelect, recallGroup, select, selection } from './selection'
import { Command, NONE, Phase, QUALITIES, TOWER } from './sim'

const shown = new Map<string, number>()
/** Writes a number in the header if it changed, with a nudge. */
function stat(id: string, value: number, text = String(value)): void {
  if (shown.get(id) === value) return
  const first = !shown.has(id)
  shown.set(id, value)
  const element = $(id)
  element.textContent = text
  if (!first) retrigger(element, 'bump')
}

/** What changes during a wave. */
export function drawStats(): void {
  const { state } = game
  const finale = state.wave > state.waves
  stat('wave', state.wave, finale ? 'Finale' : `${state.wave} / ${state.waves}`)
  stat('lives', state.endless ? -1 : state.lives, state.endless ? '∞' : undefined)
  $('lives').classList.toggle('low', state.lives <= state.fullLives / 3)
  stat('gold', state.gold, number(state.gold))
  stat('route', Math.round(state.length / 10))
  $('level').toggleAttribute('disabled', !canRaise())
  $('dev-run').hidden = !state.dev
  const score = $('score')
  score.hidden = !finale || state.phase !== Phase.Wave
  if (!score.hidden) score.textContent = `Score ${number(state.score)}`
}

function drawNext(): void {
  const { state } = game
  const now = state.phase >= Phase.Wave
  const wave = now ? state.wave : state.wave + 1
  const { look, count, health, armour, colour, flies, boss } = sim.wave(wave)
  const { name, plural, trait } = CREATURES[look]!
  const { name: weak, color } = COLOURS[colour]!
  const types = TYPES.filter((_, type) => sim.kinds[type * QUALITIES]!.damageType === colour).map((type) => type.name)
  const finale = wave > state.waves
  view.showFlight = flies
  view.airborne = now && flies
  const traits = [boss && !finale ? 'boss' : '', flies ? `${count === 1 ? 'flies' : 'fly'} over the maze` : '', trait].filter(Boolean).join(', ')
  $('next').innerHTML = `
    <h2>${finale ? (now ? 'The finale' : 'Next: the finale') : `${now ? 'Wave' : 'Next: wave'} ${wave}`}</h2>
    <p><b>${count === 1 ? name : `${count} ${plural}`}</b>${traits ? `, ${traits}` : ''}</p>
    <p>${dot(color)}${types.length ? `weak to ${weak}: ${types.join(', ')}` : 'weak to nothing'}</p>
    <p class="dim">${health > 0 ? `health ${number(health)}, armour ${armour.toFixed(1).replace('.0', '').replace('-', '−')}` : 'All damage before the end is your score'}</p>`
}

/** Makes a card of the hand change to the gem of the dev mode's tool. */
function swapping(card: HTMLElement, slot: number): HTMLElement {
  card.classList.add('swap')
  card.title = `Change it to ${kindName(game.brush)}`
  card.onclick = () => { if (dev(Dev.Hand, slot, game.brush)) play.click() }
  return card
}

function drawHand(): void {
  const { state } = game
  const hand = $('hand')
  hand.hidden = state.phase !== Phase.Draft && state.phase !== Phase.Choose
  view.spotlight = -1
  if (hand.hidden) return
  // With a gem of the dev mode's palette in hand, a click here swaps it in.
  const swap = game.brush !== NO_BRUSH && game.brush !== ERASER && game.brush !== ROCK
  hand.replaceChildren(...state.hand.map((kind, i) => {
    const { color, about, name } = KIND_LOOKS[kind]!
    const card = make('button', 'gem', `${iconOf(kind)}<b>${name}</b>`)
    card.style.setProperty('--tint', color)
    card.title = about
    card.onpointerenter = () => (view.spotlight = game.drafted[i] ?? -1)
    card.onpointerleave = () => (view.spotlight = -1)
    if (state.phase === Phase.Draft) {
      card.classList.add(i === state.placed ? 'next' : i < state.placed ? 'used' : 'waiting')
      card.toggleAttribute('disabled', !swap && i >= state.placed)
      return swap ? swapping(card, i) : card
    }
    const cell = game.drafted[i]!
    const { combine, recipes } = sim.options(cell)
    const best = recipes.length > 0 ? sim.recipes[recipes[0]!]!.result : combine
    if (best !== NONE) {
      card.classList.add('better')
      card.append(make('em', '', `→ ${named(best)}`))
    }
    card.classList.add('pick')
    card.classList.toggle('chosen', cell === only())
    card.onclick = () => select([cell])
    return swap ? swapping(card, i) : card
  }))
}

const HINTS: Record<number, string> = {
  [Phase.Draft]: 'Click the board to place the marked gem. A click on a rock replaces it. To make room, press X or right-click rocks to remove them.',
  [Phase.Choose]: 'Click a gem to see what it can become. The others turn to rock. X or a right-click removes rocks.',
  [Phase.Ready]: 'X or a right-click removes rocks. Click a gem for its options, drag a box for several.',
}
const MARKS = EFFECT_MARKS.map((mark) => `<span>${dot(mark.color)}${mark.name}</span>`).join(' ')

export function drawMain(): void {
  const main = $<HTMLButtonElement>('main')
  const { text, note, run } = mainAction()
  main.hidden = text === ''
  main.innerHTML = run ? `${text} <kbd>Space</kbd>` : text
  main.disabled = !run
  main.classList.toggle('go', run !== undefined)
  $('note').innerHTML = note
  $('note').hidden = note === ''
}

function drawTools(): void {
  const { state } = game
  const tool = $('rocks')
  tool.hidden = !building()
  tool.classList.toggle('on', game.removing)
  tool.innerHTML = game.removing ? 'Done removing <kbd>Esc</kbd>' : 'Remove rocks <kbd>X</kbd>'
  $('banner').hidden = !game.removing
  $('hint').innerHTML = game.removing ? 'Click a rock or drag over several. They come away for free.'
    : brushing() ? 'The dev mode has a tool in hand: a click on the board uses it. <b>Esc</b> puts it down.'
    : state.phase === Phase.Wave ? `Right-click a creature to focus the selected gems on it.<br>${MARKS}` : HINTS[state.phase] ?? ''

  const { quality, levels, price } = sim.chances(state.level)
  const level = $('level')
  level.innerHTML = price === 0 ? 'Best chances' : `Better chances · ${price} gold <kbd>U</kbd>`
  level.title = price === 0 ? '' : `Then ${odds(sim.chances(state.level + 1).quality)}`
  $('odds').innerHTML = `Chances ${state.level} of ${levels - 1}<div>${quality.map((share, i) => `<span class="${share ? '' : 'never'}" title="${QUALITY_NAMES[i]}: ${share}%">${iconOf(CLEAR + i)}${share}%</span>`).join('')}<span class="made" title="Great: only from two Perfect gems">${iconOf(CLEAR + QUALITIES - 1)}–</span></div>`
}
/** Shows the shapes of the tiers: the diamond, which has the least colour. */
const CLEAR = 2 * QUALITIES
const odds = (quality: number[]): string => quality.map((share, i) => (share ? `${QUALITY_NAMES[i]} ${share}%` : '')).filter(Boolean).join(', ')

/** Specials that can be made now, as buttons that go to a gem that can become one. */
function drawReady(): void {
  const ready = $('ready')
  const bits = ended() ? [] : sim.recipeState()
  const numbers = bits.flatMap((have, number) => (have & 128 ? [number] : []))
  ready.hidden = numbers.length === 0
  ready.replaceChildren(...numbers.map((number) => {
    const { result } = sim.recipes[number]!
    const maker = makerOf(number)
    const chip = button(`${named(result)} ${maker < 0 ? 'after placing' : 'is ready'}`, () => select([maker]), 'chip')
    chip.disabled = maker < 0
    return chip
  }))
}

/** A gem on the board that can become recipe `number` now, drafted ones first, or -1. */
export function makerOf(number: number): number {
  const from = sim.recipes[number]!.from
  const able = (anchor: number): boolean => sim.options(anchor).recipes.includes(number)
  const drafted = game.drafted.find((anchor) => isDrafted(anchor) && able(anchor))
  if (drafted !== undefined) return drafted
  for (let i = 0; i < sim.towerCount; i++) {
    if (from.includes(sim.towers[i * TOWER + 1]!) && able(sim.towers[i * TOWER]!)) return sim.towers[i * TOWER]!
  }
  return -1
}

function drawGroups(): void {
  const selected = selection()
  $('groups').replaceChildren(...groupList().map(([number, group]) => {
    const chip = button(`<b>${number}</b> ${group.length}`, () => recallGroup(number), 'chip')
    chip.title = `Group ${number}: press ${number} to select it, twice to go there`
    chip.classList.toggle('on', group.length === selected.length && group.every((anchor) => selected.includes(anchor)))
    return chip
  }))
}

export function setSpeed(value: number): void {
  if (value > 0) resumeSpeed = value
  game.speed = value
  play.click()
  for (const one of document.querySelectorAll<HTMLElement>('[data-speed]')) one.classList.toggle('on', Number(one.dataset.speed) === value)
}
let resumeSpeed = 1
export const togglePause = (): void => setSpeed(game.speed === 0 ? resumeSpeed : 0)
const SPEEDS = [1, 2, 4, 8]
/** Goes to the next speed up or down. */
export function changeSpeed(step: number): void {
  const now = SPEEDS.indexOf(game.speed === 0 ? resumeSpeed : game.speed)
  setSpeed(SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, now + step))]!)
}

export function setAuto(value: boolean): void {
  game.auto = value
  play.click()
  $('auto').classList.toggle('on', value)
  $('auto').setAttribute('aria-pressed', String(value))
}

export const raiseChances = (): void => void command(Command.RaiseChances)
/** Does what the big button says. */
export const runMain = (): void => mainAction().run?.()

for (const one of document.querySelectorAll<HTMLElement>('[data-speed]')) one.onclick = () => setSpeed(Number(one.dataset.speed))
$('level').onclick = raiseChances
$('main').onclick = runMain
$('rocks').onclick = () => setRemoving(!game.removing)
$('auto').onclick = () => setAuto(!game.auto)

on('start', () => shown.clear())
on('refresh', () => {
  drawStats()
  drawNext()
  drawHand()
  drawMain()
  drawTools()
  drawReady()
  drawGroups()
})
onSelect(() => {
  drawHand()
  drawMain()
  drawGroups()
})
