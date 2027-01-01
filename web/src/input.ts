// Mouse, fingers and keys. What each does depends on the phase and on whether rocks are being removed.
import { play } from './audio'
import { runSlot } from './actions'
import { $, toast } from './dom'
import { brushing, building, command, ERASER, game, isGem, isRock, NO_BRUSH, on, refresh, removeRock, removeRocks, setBrush, setMoving, setRemoving, sim, view } from './game'
import { dev, useBrush } from './dev'
import { toggleDev } from './dev-panel'
import { cycleGuide } from './guide'
import { hoverChanged, pointAt, pointAway, standing } from './hover'
import { changeSpeed, raiseChances, runMain, setAuto, setAutoRaise, togglePause } from './hud'
import { KEY_BINDINGS } from './keys'
import { clearFocus, focusOn } from './panel'
import { closeBook, toggleBook } from './recipes'
import { dismiss } from './report'
import { pin, toggleRoute, unpin } from './route'
import { Dev } from './save'
import { cancel, waiting } from './screens'
import { leaveHistoryBoard } from './history'
import { previewed } from './preview'
import { add, boxed, isAdding, only, putFirst, onSelect, recallGroup, sameKindOnScreen, select, selectKind, selectedGems, selectedRocks, selectedTowers, selection, setAdding, setGroup, toggle } from './selection'
import { Command, Phase, What } from './sim'

const canvas = $<HTMLCanvasElement>('view')
/** Pixels a press may move and still be a click. */
const STEADY = 8
/** On a Mac, Ctrl with a click counts as the right button in some browsers. */
const MAC = /Mac/.test(navigator.platform)
/** Whether a click means every gem of a kind. */
const meansKind = (event: MouseEvent): boolean => event.ctrlKey || event.metaKey

/** Pixels from a creature that still count as on it. */
const REACH = 30

/** What a pressed pointer is doing. */
interface Press { id: number; doing: 'click' | 'box' | 'remove' | 'pan'; x: number; y: number; lastX: number; lastY: number; target: number; start: number; touch: boolean; phase: number }
let press: Press | undefined
const fingers = new Map<number, { x: number; y: number }>()

function drop(): void {
  press = undefined
  $('box').hidden = true
}

function drawBox(x: number, y: number): void {
  const box = $('box')
  box.hidden = false
  box.style.transform = `translate(${Math.min(x, press!.x)}px, ${Math.min(y, press!.y)}px)`
  box.style.width = `${Math.abs(x - press!.x)}px`
  box.style.height = `${Math.abs(y - press!.y)}px`
}

/** Removes every rock between the last place of the pointer and this one. */
function sweep(x: number, y: number): void {
  const { lastX, lastY } = press!
  const steps = Math.max(1, Math.ceil(Math.hypot(x - lastX, y - lastY) / 6))
  for (let i = 1; i <= steps; i++) {
    pointAt(lastX + ((x - lastX) * i) / steps, lastY + ((y - lastY) * i) / steps)
    if (view.hover >= 0 && isRock(view.target)) removeRock(view.target)
  }
}

function click(event: PointerEvent): void {
  const touch = press!.touch
  // A finger aims until it lets go; a mouse that slipped still means where it was pressed.
  if (touch) pointAt(event.clientX, event.clientY)
  else pointAt(press!.x, press!.y)
  const cell = view.target
  const stop = view.stopAt(view.hover)
  const more = event.shiftKey || isAdding()
  if (game.moving >= 0) return void (cell === game.moving ? setMoving(-1) : cell >= 0 && command(Command.Move, game.moving, cell))
  // It never does anything else: a miss mustn't place a gem or lose the selection.
  if (meansKind(event) && !brushing()) return isGem(cell) ? selectKind(cell, more) : undefined
  if (cell < 0) {
    if (more) return
    unpin()
    return select([])
  }
  const what = standing()
  if (touch && game.state.phase === Phase.Wave && (what !== What.Tower || view.onSlate) && !more && selectedTowers().length > 0) {
    const id = view.creatureAt(sim, event.clientX, event.clientY, REACH)
    if (id > 0) return void focus(id)
  }
  if (stop >= 0) return pin(stop)
  if (brushing()) {
    if (game.brush !== ERASER || what !== What.Empty) useBrush(cell)
    return
  }
  // Adding never does anything else: a miss mustn't place a gem.
  if (more) return isGem(cell) || isRock(cell) ? toggle(cell) : undefined
  if (game.state.phase === Phase.Draft && what !== What.Tower && what !== What.Drafted) {
    // A press from before the wave ended wasn't meant to place a gem.
    if (press!.phase === Phase.Draft) command(Command.Place, cell)
  }
  else {
    if (what === What.Empty) unpin()
    if (movesResult(cell)) putFirst(cell)
    else select(what === What.Empty ? [] : [cell])
  }
}

/** Whether a click on this gem means that what the selected ones make should stand there. */
function movesResult(cell: number): boolean {
  const used = previewed()?.used ?? []
  return used.length > 1 && used.length === selectedGems().length && used[0] !== cell && used.includes(cell)
}

function focus(id: number): void {
  if (focusOn(id)) play.click()
}

canvas.addEventListener('pointerdown', (event) => {
  const { clientX: x, clientY: y, pointerId: id } = event
  const button = MAC && event.ctrlKey && event.button === 2 ? 0 : event.button
  const touch = event.pointerType === 'touch'
  ;(document.activeElement as HTMLElement | null)?.blur()
  if (touch) {
    fingers.set(id, { x, y })
    // A second finger means moving the view, not what the first had begun.
    if (fingers.size > 1) return drop()
  }
  if (press) return
  canvas.setPointerCapture(id)
  pointAt(x, y)
  if (button === 2 && game.moving >= 0) return setMoving(-1)
  const start = { id, x, y, lastX: x, lastY: y, target: view.target, start: standing() === What.Empty ? -1 : view.target, touch, phase: game.state.phase }
  if (button === 1) {
    event.preventDefault()
    press = { ...start, doing: 'pan' }
  } else if (button === 2 && !building()) {
    const creature = view.creatureAt(sim, x, y, REACH)
    if (creature > 0 && selectedTowers().length === 0) toast('Select the gems that should attack it first')
    else if (creature > 0) focus(creature)
  } else if (button === 2 && brushing()) {
    if (standing() !== What.Empty) dev(Dev.Erase, view.target)
  } else if (button === 2 || (button === 0 && game.removing)) {
    press = { ...start, doing: 'remove' }
    sweep(x, y)
  } else if (button === 0) press = { ...start, doing: 'click' }
})

canvas.addEventListener('pointermove', (event) => {
  const { clientX: x, clientY: y, pointerId: id } = event
  if (fingers.has(id)) {
    if (fingers.size > 1) return pinch(id, x, y)
    fingers.set(id, { x, y })
  }
  if (!press) {
    if (event.pointerType !== 'touch') pointAt(x, y)
    return
  }
  if (press.id !== id) return
  if (press.doing === 'pan') view.pan(-event.movementX * 0.045, -event.movementY * 0.05)
  else if (press.doing === 'remove') sweep(x, y)
  else {
    pointAt(x, y)
    // In the draft a finger moves the gem about before letting go, and a mouse that slips within a tile still clicks.
    const drafting = game.state.phase === Phase.Draft
    const still = brushing() || game.moving >= 0 || (drafting && !isAdding() && (press.touch || view.target === press.target))
    if (press.doing === 'click' && !still && Math.hypot(x - press.x, y - press.y) > STEADY) press.doing = 'box'
    if (press.doing === 'box') drawBox(x, y)
  }
  if (press) [press.lastX, press.lastY] = [x, y]
})

canvas.addEventListener('pointerup', (event) => {
  const pinched = fingers.size > 1
  fingers.delete(event.pointerId)
  if (press?.id === event.pointerId && !pinched) {
    const { doing, x, y } = press
    // Browsers keep back the first few pixels of a finger's way, so the end of it can come as a surprise.
    if (doing === 'remove') {
      const { clientX, clientY } = event
      sweep(clientX, clientY)
      // The tool has no use for a stop or for empty ground, so a click there is about the route.
      if (event.button === 0 && press.start < 0 && Math.hypot(clientX - x, clientY - y) <= STEADY) {
        const stop = view.stopAt(view.hover)
        if (stop >= 0) pin(stop)
        else unpin()
      }
    }
    else if (doing === 'click') click(event)
    else if (doing === 'box') {
      const { clientX, clientY } = event
      const more = event.shiftKey || isAdding()
      const found = boxed(x, y, clientX, clientY, more)
      if (more) add(found)
      else select(found)
    }
    drop()
  }
  if (event.pointerType === 'touch') pointAway()
})
canvas.addEventListener('pointercancel', (event) => {
  fingers.delete(event.pointerId)
  drop()
})
canvas.addEventListener('pointerleave', () => { if (!press) pointAway() })
canvas.addEventListener('dblclick', (event) => {
  // Two quick clicks for the whole board mustn't end with what is on the screen.
  if (game.removing || brushing() || game.moving >= 0 || meansKind(event)) return
  // After a tap nothing is pointed at any more, but the gem is selected.
  const cell = view.hover >= 0 ? view.target : only()
  if (!isGem(cell)) return
  if (event.shiftKey || isAdding()) add(sameKindOnScreen(cell))
  else select(sameKindOnScreen(cell))
})
canvas.addEventListener('contextmenu', (event) => event.preventDefault())
canvas.addEventListener('wheel', (event) => {
  event.preventDefault()
  view.zoom(Math.exp(event.deltaY * 0.0012))
}, { passive: false })

/** Two fingers move the view and zoom. */
function pinch(id: number, x: number, y: number): void {
  const [a, b] = [...fingers.values()] as [{ x: number; y: number }, { x: number; y: number }]
  const [size, midX, midY] = [Math.hypot(a.x - b.x, a.y - b.y), (a.x + b.x) / 2, (a.y + b.y) / 2]
  fingers.set(id, { x, y })
  const [c, d] = [...fingers.values()] as [{ x: number; y: number }, { x: number; y: number }]
  view.zoom(size / Math.max(1, Math.hypot(c.x - d.x, c.y - d.y)))
  view.pan((midX - (c.x + d.x) / 2) * 0.045, (midY - (c.y + d.y) / 2) * 0.05)
}

// ---------- Keys ----------

const held = new Set<string>()

/** Shows the damage the route gets instead of its legs, while Alt is down or the button is on. */
let pinned = false
let altDown = false
function showCoverage(): void {
  const value = pinned || altDown
  if (game.coverage === value) return
  game.coverage = value
  $('cover').classList.toggle('on', value)
  refresh()
}
$('cover').onclick = () => {
  pinned = !pinned
  play.click()
  showCoverage()
}

/** Removes selected rocks if only rocks are selected, else toggles the rock tool. */
function rocksKey(): void {
  if (!building()) return
  if (selectedGems().length === 0 && selectedRocks().length > 0) removeRocks(selectedRocks())
  else setRemoving(!game.removing)
}

const ACTIONS: Record<string, () => void> = {
  main: runMain,
  slot0: () => void runSlot(0),
  slot1: () => void runSlot(1),
  slot2: () => void runSlot(2),
  slot3: () => void runSlot(3),
  auto: () => setAuto(!game.auto),
  unfocus: clearFocus,
  rocks: rocksKey,
  chances: raiseChances,
  autoRaise: () => setAutoRaise(!game.state.autoRaise),
  book: () => toggleBook(),
  route: toggleRoute,
  guide: cycleGuide,
  pause: togglePause,
  faster: () => changeSpeed(1),
  slower: () => changeSpeed(-1),
  home: () => view.home(),
  // One step back at a time.
  escape: () => void (closeBook() || (game.moving >= 0 ? (setMoving(-1), true) : false) || (game.brush !== NO_BRUSH ? (setBrush(NO_BRUSH), true) : false) || (game.removing ? (setRemoving(false), true) : false) || (isAdding() ? (setAdding(false), true) : false) || (selection().length > 0 ? (select([]), true) : false) || unpin() || dismiss() || leaveHistoryBoard()),
}

/** Whether a field takes this key as text. */
const typing = ({ target }: Event): boolean => target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && target.type !== 'range')

addEventListener('keydown', (event) => {
  // By its place, because on many keyboards it only adds an accent to the next letter.
  if (event.code === 'Backquote' && !typing(event) && !event.ctrlKey && !event.altKey && !event.metaKey) {
    event.preventDefault()
    if (!event.repeat) toggleDev()
    return
  }
  if (waiting()) {
    if (event.code === 'Escape' || event.key === 'Escape') cancel()
    return
  }
  if (typing(event)) return
  // By its place too: with Shift, or on other keyboards, the key gives a sign instead of a digit.
  const digit = /^Digit([1-9])$/.exec(event.code)?.[1]
  if (event.key === 'Alt') {
    // Otherwise some browsers open their menu.
    event.preventDefault()
    altDown = true
    showCoverage()
    return
  }
  if (digit && !event.altKey && !event.metaKey) {
    event.preventDefault()
    if (event.repeat) return
    // Many browsers keep Ctrl+digit for their tabs, so Shift alone has to be enough.
    if (event.ctrlKey) setGroup(Number(digit), false)
    else if (event.shiftKey) setGroup(Number(digit), true)
    else recallGroup(Number(digit))
    return
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return
  held.add(event.code)
  const binding = KEY_BINDINGS.find((one) => one.code === event.code && (one.shift === undefined || one.shift === event.shiftKey))
  const act = binding ? ACTIONS[binding.action] : undefined
  if (!act) return
  event.preventDefault()
  if (event.repeat) return
  // The page's buttons also react to Space; let only one of them act, and never let one Space both settle and start the wave.
  if (event.code === 'Space') (document.activeElement as HTMLElement | null)?.blur()
  act()
})
addEventListener('keyup', (event) => {
  held.delete(event.code)
  if (event.code === 'Space' && !waiting()) event.preventDefault()
  if (event.key === 'Alt') {
    altDown = false
    showCoverage()
  }
})
addEventListener('blur', () => {
  held.clear()
  altDown = false
  showCoverage()
})

export function panFromKeys(dt: number): void {
  const down = (code: string): number => Number(held.has(code))
  const dx = down('ArrowRight') - down('ArrowLeft')
  const dz = down('ArrowDown') - down('ArrowUp')
  if (dx !== 0 || dz !== 0) view.pan(dx * 24 * dt, dz * 24 * dt)
}

on('refresh', () => {
  // A box is only over when the button comes up, but removing ends with the building.
  if (press?.doing === 'remove' && !building()) drop()
  hoverChanged()
})
// The circles belong to what is selected.
onSelect(hoverChanged)
on('start', () => {
  drop()
  fingers.clear()
})
