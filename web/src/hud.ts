// The header and the left column.
import { play } from './audio'
import { actions, canRaise, goldAction, likelyFor, mainAction, raisePrice, slates, specials } from './actions'
import { dev } from './dev'
import { COLOURS, CREATURES, KIND_LOOKS, kindName, QUALITY_NAMES, TYPES } from './content'
import { $, button, dot, make, number, retrigger } from './dom'
import { fillNext, fillings } from './fill'
import { building, command, ended, ERASER, game, isSlateKind, look, NO_BRUSH, on, roundMark, RoundName, roundName, setRemoving, sim, view, withSlates } from './game'
import { iconOf, named } from './icons'
import { luckOf } from './luck'
import { pointsTo } from './preview'
import { showOffer } from './recipes'
import { Dev, ROCK } from './save'
import { isAdding, onSelect, select, selection, toggle } from './selection'
import { Command, Phase, QUALITIES } from './sim'

const shown = new Map<string, number>()
/** When each was last nudged. One that changes in every frame still gets to move. */
const nudged = new Map<string, number>()
/** Writes a number in the header if it changed, with a nudge. */
function stat(id: string, value: number, text = String(value)): void {
  if (shown.get(id) === value) return
  const first = !shown.has(id)
  shown.set(id, value)
  const element = $(id)
  element.textContent = text
  const now = performance.now()
  if (first || now - (nudged.get(id) ?? 0) < 180) return
  nudged.set(id, now)
  retrigger(element, 'bump')
}

/** What changes during a wave. */
export function drawStats(): void {
  const { state } = game
  const finale = state.wave > state.waves
  const round = state.wave > 0 ? sim.wave(state.wave) : undefined
  // A boss has the number of the wave after it, which hasn't begun when it is gone.
  const shownNumber = round?.boss ? round.number - 1 : state.number
  stat('wave', state.phase === Phase.Draft ? -state.wave : state.wave, finale || (round?.boss && state.phase >= Phase.Wave) ? roundMark(state.wave) : `${shownNumber} / ${state.numbers}`)
  stat('lives', state.endless ? -1 : state.lives, state.endless ? '∞' : undefined)
  $('lives').classList.toggle('low', state.lives <= state.fullLives / 3)
  stat('gold', state.gold, number(state.gold))
  stat('route', Math.round(state.length / 10))
  $('level').toggleAttribute('disabled', !canRaise() && !(game.autoRaise && raisePrice() > 0))
  $('dev-run').hidden = !state.dev
  $('slate-run').hidden = !withSlates()
  const score = $('score')
  score.hidden = !finale || state.phase !== Phase.Wave
  if (!score.hidden) score.textContent = `Score ${number(state.score)}`
}

function drawNext(): void {
  const { state } = game
  const now = state.phase >= Phase.Wave
  const wave = now ? state.wave : state.wave + 1
  const { look: who, count, health, colour, flies, boss, speed, toll, taken } = sim.wave(wave)
  const { name, plural, trait } = CREATURES[who]!
  const { name: weak, color } = COLOURS[colour]!
  const types = TYPES.filter((_, type) => sim.kinds[type * QUALITIES]!.damageType === colour).map((type) => type.name)
  const finale = wave > state.waves
  view.showFlight = flies
  view.airborne = now && flies
  const traits = [boss && !finale ? 'boss' : '', toll > 0 ? 'a life per waystone' : '', flies ? `${count === 1 ? 'flies' : 'fly'}` : '', trait].filter(Boolean).join(', ')
  $('next').innerHTML = `
    <h2>${now ? RoundName(wave) : `Next: ${roundName(wave)}`}</h2>
    <p><b>${count === 1 ? name : `${count} ${plural}`}</b>${traits ? `, ${traits}` : ''}</p>
    <p>${dot(color)}${types.length ? `weak to ${weak}: ${types.join(', ')}` : 'weak to nothing'}</p>
    <p class="dim">${health > 0 ? `health ${number(health)}, speed ${Math.round(speed * 100) / 100}` : 'All damage is your score'}${taken === 1 ? '' : `, ${Math.round(taken * 100)}% damage`}</p>`
  look.dress?.('next', $('next'))
}

/** Makes a card of the hand change to the gem of the dev mode's tool. */
function swapping(card: HTMLElement, slot: number): HTMLElement {
  card.classList.add('swap')
  card.title = `Change it to ${kindName(game.brush)}`
  card.onclick = () => { if (dev(Dev.Hand, slot, game.brush)) play.click() }
  return card
}

/** Last draft hand seen, to flash unplaced cards whose kind improved when chances were raised mid-draft. */
let lastDraft: { wave: number; hand: number[] } | undefined
const improvedUntil = new Map<number, number>()
const FLASH_MS = 850

function drawHand(): void {
  const { state } = game
  const hand = $('hand')
  hand.hidden = state.phase !== Phase.Draft && state.phase !== Phase.Choose
  view.spotlight = -1
  if (state.phase !== Phase.Draft) {
    lastDraft = undefined
    improvedUntil.clear()
  }
  if (hand.hidden) return
  const now = performance.now()
  if (state.phase === Phase.Draft) {
    if (lastDraft && lastDraft.wave === state.wave) {
      for (let i = state.placed; i < state.hand.length; i++) {
        if (state.hand[i] !== lastDraft.hand[i]) improvedUntil.set(i, now + FLASH_MS)
      }
    } else improvedUntil.clear()
    lastDraft = { wave: state.wave, hand: [...state.hand] }
  }
  // With a gem of the dev mode's palette in hand, a click here swaps it in.
  const swap = game.brush !== NO_BRUSH && game.brush !== ERASER && game.brush !== ROCK && !isSlateKind(game.brush)
  const cards = state.hand.map((kind, i) => {
    const { color, name } = KIND_LOOKS[kind]!
    const card = make('button', 'gem', `${iconOf(kind)}<b>${name}</b>`)
    card.style.setProperty('--tint', color)
    card.dataset.kind = String(kind)
    card.onpointerenter = () => (view.spotlight = game.drafted[i] ?? -1)
    card.onpointerleave = () => (view.spotlight = -1)
    if (state.phase === Phase.Draft) {
      card.classList.add(i === state.placed ? 'next' : i < state.placed ? 'used' : 'waiting')
      if (i >= state.placed && (improvedUntil.get(i) ?? 0) > now) card.classList.add('improved')
      card.toggleAttribute('disabled', !swap && i >= state.placed)
      return swap ? swapping(card, i) : card
    }
    const cell = game.drafted[i]!
    const best = likelyFor(cell)
    if (best && best.command !== Command.Keep) {
      card.classList.add('better')
      card.append(make('em', '', `→ ${named(best.result)}`))
    }
    card.classList.add('pick')
    card.classList.toggle('chosen', selection().includes(cell))
    card.onclick = (event) => (event.shiftKey || isAdding() ? toggle(cell) : select([cell]))
    pointsTo(card, best)
    return swap ? swapping(card, i) : card
  })
  hand.replaceChildren(...cards)
  for (const card of cards) look.dress?.('card', card)
}

export function drawMain(): void {
  const main = $<HTMLButtonElement>('main')
  const { text, run } = mainAction(fillings().length > 0)
  main.hidden = text === ''
  main.innerHTML = run ? `${text} <kbd>Space</kbd>` : text
  main.disabled = !run
  main.classList.toggle('go', run !== undefined)
}

function drawTools(): void {
  const { state } = game
  const tool = $('rocks')
  tool.hidden = !building()
  tool.classList.toggle('on', game.removing)
  tool.innerHTML = game.removing ? 'Done removing <kbd>Esc</kbd>' : 'Remove rocks <kbd>D</kbd>'
  $('banner').hidden = !game.removing && game.moving < 0
  $('banner').textContent = game.removing ? 'Removing rocks: click or drag over them' : 'Moving a slate: click its new place'

  const { quality, levels, price } = sim.chances(state.level)
  const level = $<HTMLButtonElement>('level')
  const { luck, luckPrice } = state
  const more = raisePrice() > 0
  const auto = game.autoRaise && more
  const autoSwitch = more ? `<span class="auto-switch${auto ? ' on' : ''}" role="switch" aria-checked="${auto}" title="Auto-buy when affordable">Auto</span>` : ''
  const autoTip = auto ? ' Auto-buy is on (right-click or Shift+C to turn off).' : more ? ' Right-click or Shift+C to auto-buy when you have the gold.' : ''
  if (price > 0) {
    level.innerHTML = `<span class="label">Better chances · ${price} gold</span>${autoSwitch}<kbd>C</kbd>`
    level.title = `Then ${odds(sim.chances(state.level + 1).quality)}${state.level + 2 === levels ? '. Brings Lucky Chance' : ''}.${autoTip}`
  } else {
    level.innerHTML = luckPrice > 0 ? `<span class="label">Better luck · ${luckPrice} gold</span>${autoSwitch}<kbd>C</kbd>` : '<span class="label">Best chances and luck</span>'
    level.title = luckPrice > 0 ? `Then ${luckOf(luck + 1)} per gem instead of ${luckOf(luck)}.${autoTip}` : ''
  }
  level.classList.toggle('autocast', auto)
  level.classList.toggle('poor', !canRaise() && more)
  level.disabled = !canRaise() && !auto
  $('odds').innerHTML = `Chances ${state.level} of ${levels - 1}<div>${quality.map((share, i) => `<span class="${share ? '' : 'never'}" title="${QUALITY_NAMES[i]}: ${share}%">${iconOf(CLEAR + i)}${share}%</span>`).join('')}<span class="made" title="Great: only from two Perfect gems">${iconOf(CLEAR + QUALITIES - 1)}–</span></div>${luck > 0 ? `<p>Luck ${luck} of ${sim.luck(luck).levels - 1}: ${luckOf(luck)}</p>` : ''}`
}
/** Shows the shapes of the tiers: the diamond, which has the least colour. */
const CLEAR = 2 * QUALITIES
const odds = (quality: number[]): string => quality.map((share, i) => (share ? `${QUALITY_NAMES[i]} ${share}%` : '')).filter(Boolean).join(', ')

/** Specials and slates that can be made now, as buttons that go to the gems for it.
    Ones already offered in the panel for the current selection are hidden to avoid duplicates. */
function drawReady(): void {
  const ready = $('ready')
  const shown = new Set(actions().map(({ offer }) => `${offer.command}:${offer.arg}`))
  const able = ended() ? [] : [...specials().filter(({ have }) => !have.includes(false)), ...(withSlates() ? slates().filter(({ offer }) => offer) : [])]
    .filter(({ offer }) => !offer || !shown.has(`${offer.command}:${offer.arg}`))
  ready.hidden = able.length === 0
  ready.replaceChildren(...able.map(({ result, offer }) => {
    const chip = button(`${named(result)}${offer ? '' : ' · after placing'}`, () => { if (offer) showOffer(offer) }, 'chip')
    chip.disabled = !offer
    chip.dataset.kind = String(result)
    chip.title = offer ? 'Ready: select its gems' : 'All ingredients on the board; make after placing'
    pointsTo(chip, offer)
    return chip
  }))
}

export function setSpeed(value: number): void {
  if (value > 0) game.pace = value
  game.speed = value
  play.click()
  drawSwitches()
}
/** The buttons for speed and auto-start, which a run that is continued sets as well. */
function drawSwitches(): void {
  const { speed: value, auto } = game
  $('auto').classList.toggle('on', auto)
  $('auto').setAttribute('aria-pressed', String(auto))
  for (const one of document.querySelectorAll<HTMLElement>('[data-speed]')) one.classList.toggle('on', Number(one.dataset.speed) === value)
}
export const togglePause = (): void => setSpeed(game.speed === 0 ? game.pace : 0)
const SPEEDS = [1, 2, 4, 8]
/** Goes to the next speed up or down. */
export function changeSpeed(step: number): void {
  const now = SPEEDS.indexOf(game.speed === 0 ? game.pace : game.speed)
  setSpeed(SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, now + step))]!)
}

export function setAuto(value: boolean): void {
  game.auto = value
  play.click()
  drawSwitches()
}

/** Toggles autocast of better chances (right-click or Shift+C). */
export function setAutoRaise(value: boolean): void {
  // MERGE: connect to sim's "auto raise" command (arg 1/0) and state flag here.
  if (raisePrice() === 0 && value) return
  if (value === game.autoRaise) return
  game.autoRaise = value
  play.click()
  drawTools()
}

/** Buys the next level of the chances, and after the last of luck. */
export const raiseChances = (): void => void command(game.state.levelPrice > 0 ? Command.RaiseChances : Command.RaiseLuck)

/** Runs the single Space action on screen: place on selected rock, settle draft from panel, start wave, or show results. */
export function runMain(): void {
  if (game.state.phase === Phase.Draft && fillings().length > 0) return fillNext()
  const gold = goldAction()
  if (gold) return gold.run()
  mainAction().run?.()
}

for (const one of document.querySelectorAll<HTMLElement>('[data-speed]')) one.onclick = () => setSpeed(Number(one.dataset.speed))
$('level').onclick = (event) => {
  if ((event.target as Element | null)?.closest('.auto-switch')) {
    event.stopPropagation()
    return setAutoRaise(!game.autoRaise)
  }
  raiseChances()
}
$('level').oncontextmenu = (event) => {
  event.preventDefault()
  setAutoRaise(!game.autoRaise)
}
$('main').onclick = runMain
$('rocks').onclick = () => setRemoving(!game.removing)
$('auto').onclick = () => setAuto(!game.auto)

on('start', () => {
  shown.clear()
  lastDraft = undefined
  improvedUntil.clear()
  game.autoRaise = false
  drawSwitches()
})
on('refresh', () => {
  drawStats()
  drawNext()
  drawHand()
  drawMain()
  drawReady()
  drawTools()
})
onSelect(() => {
  drawHand()
  drawMain()
  drawReady()
})
