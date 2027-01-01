// The panel of the dev mode at the right: scenarios and saves, the numbers of the run, and a palette for the board.
import { play } from './audio'
import { dev, forget, open, openSlot, openText, restartWave, saveAs, SCENARIOS, slots } from './dev'
import { CREATURES, KIND_LOOKS, kindName, TYPES } from './content'
import { $, button, make, plain, recall, remember, toast } from './dom'
import { building, ERASER, game, isSlateKind, NO_BRUSH, on, roundMark, RoundName, roundName, setBrush, sim, view, withSlates } from './game'
import { iconOf } from './icons'
import { closeBook } from './recipes'
import { Dev, ROCK } from './save'
import { current } from './saved'
import { onSelect, select } from './selection'
import { BASIC, FIRST_SLATE, KINDS, Phase, QUALITIES } from './sim'

const panel = $('dev')
const isOpen = (): boolean => !panel.hidden
let suspended = false

export function toggleDev(show = !isOpen()): void {
  if (game.viewing) return
  panel.hidden = !show
  $('hud').classList.toggle('dev', show)
  $('dev-toggle').innerHTML = `Dev mode <b>${show ? 'On' : 'Off'}</b>`
  $('dev-toggle').setAttribute('aria-pressed', String(show))
  remember('dev', show)
  if (!show) setBrush(NO_BRUSH)
  dock()
  view.resize()
  draw()
}

/** Temporarily hides the dev panel while inspecting a history board without changing its saved setting. */
export function suspendDev(hide: boolean): void {
  if (hide) {
    if (!suspended && isOpen()) {
      suspended = true
      panel.hidden = true
      $('hud').classList.remove('dev')
      setBrush(NO_BRUSH)
      dock()
      view.resize()
    }
  } else if (suspended) {
    suspended = false
    panel.hidden = false
    $('hud').classList.add('dev')
    dock()
    view.resize()
    draw()
  }
}

/** Leaves the board the room beside the panel. On a phone there isn't enough for both. */
function dock(): void {
  view.dock = isOpen() && innerWidth > 700 ? innerWidth - panel.getBoundingClientRect().left + 4 : 0
  $('hud').style.setProperty('--dock', `${view.dock}px`)
}
// Runs before the listener in main.ts that fits the picture to the window.
addEventListener('resize', dock)

// ---------- Tabs ----------

const pages = [...panel.querySelectorAll<HTMLElement>('[data-page]')]
const tabs = [...panel.querySelectorAll<HTMLElement>('[data-tab]')]
function showPage(name: string): void {
  for (const page of pages) page.hidden = page.dataset.page !== name
  for (const tab of tabs) tab.classList.toggle('on', tab.dataset.tab === name)
  remember('dev-tab', name)
}
for (const tab of tabs) {
  tab.onclick = () => {
    // The panel of a gem and the recipes stand where the pages are.
    select([])
    closeBook()
    if (tab.dataset.tab !== 'gems') setBrush(NO_BRUSH)
    play.click()
    showPage(tab.dataset.tab!)
  }
}

// ---------- The two buttons that are always there ----------

$('dev-next').onclick = () => void dev(game.state.phase === Phase.Wave ? Dev.Win : Dev.Settle)
$('dev-again').onclick = () => {
  play.click()
  restartWave()
}

function drawButtons(): void {
  const { phase, wave } = game.state
  const next = $('dev-next')
  next.textContent = phase === Phase.Wave ? 'Win wave' : 'Skip draft'
  next.title = phase === Phase.Wave ? 'Every creature dies and pays, also those still to come' : 'Go straight to the wave. Gems already placed become rocks'
  next.toggleAttribute('disabled', phase === Phase.Ready || phase >= Phase.Over)
  $('dev-again').textContent = `Restart ${roundName(Math.max(1, building() ? wave + 1 : wave))}`
}

// ---------- Scenes ----------

$('dev-scenarios').replaceChildren(...SCENARIOS.map(({ id, name, about, save }) => {
  const one = button(`${name}<small>${roundName(save.wave)}</small>`, () => {
    play.click()
    open(save, name)
  })
  one.title = about
  one.dataset.scenario = id
  return one
}))

const nameField = $('dev-save').querySelector('input')!
$<HTMLFormElement>('dev-save').onsubmit = (event) => {
  event.preventDefault()
  play.click()
  saveAs(nameField.value.trim() || RoundName(current().wave))
  nameField.value = ''
  nameField.blur()
  drawSlots()
}

function drawSlots(): void {
  $('dev-slots').replaceChildren(...slots().map((slot) => {
    const row = make('div', 'row')
    const when = new Date(slot.at).toLocaleString('en', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
    const remove = button('×', () => {
      play.click()
      forget(slot.name)
      drawSlots()
    })
    remove.title = 'Delete this save'
    row.append(button(`${plain(slot.name)}<small>${when}</small>`, () => {
      play.click()
      openSlot(slot)
    }), remove)
    return row
  }))
}

const textField = $('dev-text').querySelector('textarea')!
$('dev-copy').onclick = async () => {
  const text = JSON.stringify(current())
  play.click()
  try {
    await navigator.clipboard.writeText(text)
    toast('The state is on the clipboard')
  } catch {
    // Not allowed here: show it, ready to be copied by hand.
    $('dev-text').hidden = false
    textField.value = text
    textField.select()
    toast('Copy the text in the panel')
  }
}
$('dev-paste').onclick = () => {
  play.click()
  $('dev-text').hidden = !$('dev-text').hidden
  textField.value = ''
  textField.focus()
}
$<HTMLFormElement>('dev-text').onsubmit = (event) => {
  event.preventDefault()
  play.click()
  if (!openText(textField.value)) return
  $('dev-text').hidden = true
  textField.blur()
}

// ---------- Run ----------

const waveField = $<HTMLSelectElement>('dev-wave')
waveField.replaceChildren(...Array.from({ length: game.state.waves + 1 }, (_, i) => {
  const { look, flies, boss } = sim.wave(i + 1)
  const { name, plural } = CREATURES[look]!
  return new Option(`${roundMark(i + 1)} · ${boss ? name : plural}${flies ? ', fly' : ''}`, String(i + 1))
}))
waveField.onchange = () => {
  play.click()
  dev(Dev.Draft, 0, Number(waveField.value))
  waveField.blur()
}

/** The fields with a number: what each sets, its limits, and where it is in the state. */
const FIELDS = [
  { id: 'dev-gold', command: Dev.Gold, least: 0, most: 1e6, read: () => game.state.gold },
  { id: 'dev-lives', command: Dev.Lives, least: 1, most: 1e6, read: () => game.state.lives },
  { id: 'dev-chances', command: Dev.Chances, least: 0, most: sim.chances(0).levels - 1, read: () => game.state.level },
  { id: 'dev-luck', command: Dev.Luck, least: 1, most: sim.luck(0).levels - 1, read: () => game.state.luck },
].map((field) => ({ ...field, element: $<HTMLInputElement>(field.id) }))
for (const { element, command, least, most } of FIELDS) {
  element.max = String(most)
  element.onchange = () => {
    play.click()
    dev(command, 0, Math.max(least, Math.min(most, Math.round(Number(element.value)) || 0)))
    drawFields(true)
  }
  element.onkeydown = (event) => { if (event.key === 'Enter' || event.key === 'Escape') element.blur() }
}
$('dev-endless').onclick = () => {
  play.click()
  dev(Dev.Endless, 0, game.state.endless ? 0 : 1)
}

function drawFields(all = false): void {
  for (const { element, read } of FIELDS) if ((all || element !== document.activeElement) && element.value !== String(read())) element.value = String(read())
}

function drawRun(): void {
  const { wave, endless } = game.state
  waveField.value = String(building() ? wave + 1 : wave)
  $('dev-endless').innerHTML = `Endless lives <b>${endless ? 'On' : 'Off'}</b>`
  $('dev-endless').classList.toggle('on', endless)
  $('dev-luck').toggleAttribute('disabled', game.state.luck === 0)
  drawFields()
}

// ---------- Gems ----------

const brushes = new Map<number, HTMLElement>()
const brushName = (brush: number): string => (brush === ROCK ? 'Rock' : brush === ERASER ? 'Eraser' : kindName(brush))

function brushButton(brush: number, html: string): HTMLElement {
  const one = button(html, () => {
    select([])
    setBrush(game.brush === brush ? NO_BRUSH : brush)
  })
  one.title = brushName(brush)
  one.setAttribute('aria-label', brushName(brush))
  one.dataset.brush = String(brush)
  one.onpointerenter = () => drawTool(brush)
  one.onpointerleave = () => drawTool()
  brushes.set(brush, one)
  return one
}

const tools = make('div', 'pair')
tools.append(brushButton(ROCK, 'Rock'), brushButton(ERASER, 'Eraser'))
const slatePart = make('div', '', '<h3>Slates</h3>')
slatePart.id = 'dev-slates'
slatePart.append(...Array.from({ length: KINDS - FIRST_SLATE }, (_, i) => {
  const one = brushButton(FIRST_SLATE + i, `${iconOf(FIRST_SLATE + i)}${kindName(FIRST_SLATE + i)}`)
  // Two made of gems, then the one combined from them.
  one.className = i % 3 === 2 ? 'special' : 'special first'
  return one
}))
$('dev-kinds').append(
  tools,
  ...TYPES.map(({ name }, type) => {
    const row = make('div', 'tiers', `<span>${name}</span>`)
    row.append(...Array.from({ length: QUALITIES }, (_, tier) => brushButton(type * QUALITIES + tier, iconOf(type * QUALITIES + tier))))
    return row
  }),
  ...Array.from({ length: FIRST_SLATE - BASIC }, (_, i) => {
    const one = brushButton(BASIC + i, `${iconOf(BASIC + i)}${kindName(BASIC + i)}`)
    one.className = KIND_LOOKS[BASIC + i]!.step === 0 ? 'special first' : 'special'
    return one
  }),
  slatePart,
)

/** Says what the tool does, or what the one under the pointer is called. */
function drawTool(over = game.brush): void {
  const what = !building() ? 'The board can change before and after a wave, not during it.'
    : over === NO_BRUSH ? 'Pick a gem, then click the board.'
    : over === ERASER ? 'Click a gem or rock to take it away. A right-click does that with any tool.'
    : isSlateKind(over) ? 'Click the floor. A slate can lie on the way, but not under gems or rocks.'
    : over === ROCK ? 'Click the board, or a gem to replace it.' : 'Click the board, a gem to replace it, or a gem in the hand to swap it.'
  $('dev-tool').innerHTML = over === NO_BRUSH ? what : `<b>${over < KINDS && over >= 0 ? iconOf(over) : ''}${brushName(over)}</b><br>${what}`
  for (const [brush, element] of brushes) element.classList.toggle('on', brush === game.brush)
}

// ---------- All of it ----------

function draw(): void {
  if (!isOpen()) return
  drawButtons()
  drawRun()
  drawTool()
  slatePart.hidden = !withSlates()
  $('dev-when').hidden = building()
}

$('dev-toggle').onclick = () => {
  play.click()
  toggleDev()
  // In a small window the settings would lie over it.
  if (!isOpen()) return
  $('settings').hidden = true
  $('settings-toggle').classList.remove('on')
}
$('dev-close').onclick = () => {
  play.click()
  toggleDev(false)
}
on('refresh', draw)
on('start', () => { if (isSlateKind(game.brush) && !withSlates()) setBrush(NO_BRUSH) })
on('events', () => { if (isOpen()) drawFields() })
// A gem of its own needs the place of the pages, and the tool would act on it.
onSelect(() => { if (view.selected.length > 0) setBrush(NO_BRUSH) })
showPage(recall('dev-tab', 'scenes'))
drawSlots()
toggleDev(recall('dev', false))
