import './style.css'
import * as THREE from 'three/webgpu'
import { listen, play, setMuted, soundState } from './audio'
import { CREATURES, CUTS, FAMILIES, refusal } from './content'
import { COLUMNS, Command, Event, Phase, Sim, TICK, WIDTH, What, type Cell, type Gem, type State } from './sim'
import { creatureColors, familyColors, View } from './view'

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T
const params = new URLSearchParams(location.search)
const newSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0]!
const gemName = (gem: Gem): string => `${CUTS[gem.cut]} ${FAMILIES[gem.family]!.name}`
const pan = (column: number): number => ((column / COLUMNS) * 2 - 1) * 0.6
const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0')

let seed = Number(params.get('seed') ?? newSeed())
const sim = await Sim.load(seed)
const view = new View($<HTMLCanvasElement>('view'))
await view.renderer.init()

let state: State = sim.state()
let cells: Cell[] = sim.cells()
let speed = 1
let resumeSpeed = 1
let owed = 0
let streak = 0
let streakUntil = 0
/** The anchors of this round's gems, in the order they were placed. */
let drafted: number[] = []
const where = (point: number): [number, number] => sim.point(point)
let pointer = { x: 0, y: 0, over: false }
let trialShown = false

// ---------- Commands ----------

function command(kind: number, cell = 0): boolean {
  const code = sim.command(kind, cell)
  if (code !== 0) {
    refuse(code)
    return false
  }
  if (kind === Command.Place) drafted.push(cell)
  handleEvents()
  refresh()
  return true
}

function refuse(code: number): void {
  play.refuse()
  toast(refusal(code), true)
  if ((code & 255) === 5) {
    view.route.blockedLeg.value = code >> 8
    view.jolt(0.06)
    clearTimeout(refuse.timer)
    refuse.timer = setTimeout(hoverChanged, 900)
  }
}
refuse.timer = 0 as unknown as ReturnType<typeof setTimeout>

function keep(cell: number, merge: boolean): void {
  if (command(merge ? Command.Merge : Command.Keep, cell)) select(-1)
}

function restart(): void {
  seed = newSeed()
  sim.restart(seed)
  sim.takeEvents()
  owed = 0
  drafted = []
  $('end').hidden = true
  select(-1)
  refresh()
  play.click()
}

// ---------- What happened ----------

function handleEvents(): void {
  const count = sim.takeEvents()
  const e = sim.events
  let slagged = 0
  for (let i = 0; i < count; i++) {
    const at = i * 8
    const kind = e[at]!
    const a = e[at + 1]!
    const x = e[at + 2]!
    const y = e[at + 3]!
    const value = e[at + 6]!
    const b = e[at + 7]!
    // For events about a gem: its middle is on a half tile, and there are two cells to a tile.
    const cell = y * 2 * WIDTH + x * 2
    switch (kind) {
      case Event.Placed:
        play.place(b, a, pan(x))
        view.drop(cell)
        view.ring(x, y, 0.4, 1.3 + b * 0.3, 0.35, familyColors[a]!)
        view.burst(x, y, 0.1, DUST, 10, 2.2)
        break
      case Event.Kept:
      case Event.Merged:
        if (kind === Event.Merged) play.merge(b)
        else play.keep(b)
        view.drop(cell)
        view.ring(x, y, 0.4, kind === Event.Merged ? 4 : 2.4, 0.7, familyColors[a]!)
        view.burst(x, y, 0.6, familyColors[a]!, kind === Event.Merged ? 46 : 20, 4)
        if (kind === Event.Merged) view.jolt(0.1)
        break
      case Event.Slagged:
        play.slag(slagged++)
        view.drop(cell)
        view.burst(x, y, 0.3, DUST, 8, 1.6)
        break
      case Event.Cleared:
        play.clear()
        view.burst(x, y, 0.2, DUST, 14, 2.4)
        break
      case Event.Levelled:
        play.level()
        toast(`Better odds: draft level ${a + 1}`)
        break
      case Event.WaveStarted:
        play.wave()
        view.jolt(0.12)
        break
      case Event.Fired:
        play.fire(a, b, pan(x))
        view.recoil(cell)
        break
      case Event.Hit:
        play.hit(a, pan(x))
        if (a === 0) view.ring(x, y, 0.2, 0.9, 0.22, familyColors[a]!)
        view.burst(x, y, 0.5, familyColors[a]!, 3, 2, 0.07)
        break
      case Event.Arc:
        view.bolt(x, y, e[at + 4]!, e[at + 5]!, familyColors[a]!)
        break
      case Event.Died:
        streak = performance.now() < streakUntil ? streak + 1 : 0
        streakUntil = performance.now() + 1200
        play.death(a, streak, pan(x))
        view.burst(x, y, 0.5, creatureColors[a]!, a === 5 ? 90 : 12, a === 5 ? 6 : 3, a === 5 ? 0.2 : 0.11)
        if (a === 5) {
          view.jolt(0.5)
          view.ring(x, y, 0.5, 7, 0.9, creatureColors[a]!)
        }
        break
      case Event.Leaked:
        play.leak()
        view.jolt(0.25)
        view.ring(x, y, 0.5, 4, 0.6, HURT)
        retrigger($('hurt'), 'show')
        break
      case Event.WaveEnded:
        play.waveEnd()
        toast(`Wave ${a} is over: +${value} gold`)
        drafted = []
        break
      case Event.Won:
        play.won()
        finish(true)
        break
      case Event.Lost:
        play.lost()
        finish(false)
        break
    }
  }
}
const DUST = new THREE.Color('#8b93a5')
const HURT = new THREE.Color('#ff4a40')

function finish(won: boolean): void {
  const end = $('end')
  const s = sim.state()
  end.innerHTML = won
    ? `<h2>The lantern still burns</h2><p>All ${s.waves} waves held, with ${s.lives} of ${s.fullLives} light left.</p>`
    : `<h2>The lantern went out</h2><p>The Hollow reached it in wave ${s.wave} of ${s.waves}, after ${s.kills} fell to your gems.</p>`
  const again = document.createElement('button')
  again.className = 'go'
  again.textContent = 'Play again'
  again.onclick = restart
  end.append(again)
  end.hidden = false
  again.focus()
}

// ---------- HUD ----------

function retrigger(element: HTMLElement, name: string): void {
  element.classList.remove(name)
  void element.offsetWidth
  element.classList.add(name)
}

function toast(text: string, bad = false): void {
  const element = $('toast')
  element.textContent = text
  element.className = bad ? 'show bad' : 'show'
  clearTimeout(toast.timer)
  toast.timer = setTimeout(() => (element.className = bad ? 'bad' : ''), 2200)
}
toast.timer = 0 as unknown as ReturnType<typeof setTimeout>

function stat(id: string, text: string): void {
  const element = $(id)
  if (element.textContent === text) return
  const first = element.textContent === ''
  element.textContent = text
  if (!first) retrigger(element, 'bump')
}

/** The numbers that change during a wave. */
function refreshStats(): void {
  stat('wave', `${state.wave} / ${state.waves}`)
  stat('lives', String(state.lives))
  $('lives').classList.toggle('low', state.lives <= state.fullLives / 4)
  stat('gold', String(state.gold))
  stat('route', String(Math.round(state.length / 10)))
  const top = state.levelCost === 0
  const level = $<HTMLButtonElement>('level')
  level.innerHTML = top ? 'Best draft odds' : `Better odds · ${state.levelCost} gold <kbd>U</kbd>`
  level.disabled = top || state.gold < state.levelCost || state.phase >= Phase.Won
  view.setLantern(state.lives / state.fullLives)
}

/** Everything, after a command or a change of phase. */
function refresh(): void {
  state = sim.state()
  cells = sim.cells()
  view.setCells(cells)
  view.route.set(sim.route(), where)
  sim.readTowers()
  sim.readMoving()
  refreshStats()

  const upcoming = state.phase >= Phase.Wave ? state.wave : state.wave + 1
  const groups = sim.wave(upcoming)
  view.showFlight = groups.some((group) => group.flies)
  const words = groups.map(({ kind, count }) => {
    const creature = CREATURES[kind]!
    return `${count} ${count === 1 ? creature.name : creature.plural}${creature.trait ? ` (${creature.trait})` : ''}`
  })
  $('next').textContent = words.length ? `${state.phase >= Phase.Wave ? 'Wave' : 'Next: wave'} ${upcoming} · ${words.join(', ')}` : ''

  drawHand()
  drawMain()
  drawPanel()
  hoverChanged()
}

function drawHand(): void {
  const hand = $('hand')
  hand.hidden = state.phase !== Phase.Draft && state.phase !== Phase.Choose
  if (hand.hidden) return
  hand.replaceChildren(...state.hand.map((gem, i) => {
    const card = document.createElement('div')
    card.className = 'gem'
    card.style.setProperty('--tint', FAMILIES[gem.family]!.color)
    card.innerHTML = `<i></i><b>${FAMILIES[gem.family]!.name}</b><span>${CUTS[gem.cut]}</span>`
    card.title = FAMILIES[gem.family]!.about
    if (state.phase === Phase.Draft) card.classList.add(i === state.placed ? 'next' : i < state.placed ? 'used' : 'waiting')
    else {
      const cell = drafted[i]!
      card.classList.add('pick')
      card.classList.toggle('chosen', cell === view.selected)
      if (cells[cell]!.gain > 0) card.querySelector('span')!.textContent = 'Can merge'
      card.onclick = () => select(cell)
    }
    return card
  }))
}

function drawMain(): void {
  const main = $<HTMLButtonElement>('main')
  const chosen = chosenGem()
  const merged = chosen && chosen.gain > 0 ? { family: chosen.family, cut: chosen.cut + chosen.gain } : undefined
  const words: Record<number, [string, string, boolean]> = {
    [Phase.Draft]: [`Place ${5 - state.placed} more`, 'Click the board to place the marked gem. Build across the route to make it longer.', false],
    [Phase.Choose]: chosen
      ? [`${merged ? `Merge into ${gemName(merged)}` : 'Keep this gem'} <kbd>Space</kbd>`, 'The other four turn to slag, which still blocks the way.', true]
      : ['Choose a gem to keep', 'Click one of the five. The others turn to slag, which still blocks the way.', false],
    [Phase.Ready]: ['Start the wave <kbd>Space</kbd>', 'Right-click slag to clear it. Click a tower to see what it does.', true],
    [Phase.Wave]: ['Wave under way', 'P pauses. WASD or middle drag moves the view, the wheel zooms.', false],
  }
  const [text, hint, enabled] = words[state.phase] ?? ['', '', false]
  main.hidden = text === ''
  main.innerHTML = text
  main.disabled = !enabled
  main.classList.toggle('go', enabled)
  $('hint').textContent = hint
}

/** The drafted gem that is selected, if any. */
function chosenGem(): Cell | undefined {
  const cell = view.selected >= 0 ? cells[view.selected] : undefined
  return cell?.what === What.Drafted ? cell : undefined
}

function mainAction(): void {
  const chosen = chosenGem()
  if (state.phase === Phase.Ready) command(Command.Start)
  else if (state.phase === Phase.Choose && chosen) keep(view.selected, chosen.gain > 0)
}

function select(cell: number): void {
  if (cell !== view.selected && cell >= 0) play.click()
  view.selected = cell
  drawPanel()
  drawHand()
  drawMain()
  hoverChanged()
}

function statRows(gem: Gem): [string, string][] {
  const s = sim.gemStats(gem)
  const rows: [string, string][] = [
    ['Damage', s.damage.toFixed(s.damage < 10 ? 1 : 0)],
    ['Attacks per second', s.rate.toFixed(1)],
    ['Range', s.range.toFixed(1)],
  ]
  if (s.splash > 0) rows.push(['Burst radius', s.splash.toFixed(1)])
  if (s.chill > 0) rows.push(['Slows by', `${Math.round(s.chill * 100)}%`])
  if (s.venom > 0) rows.push(['Venom per second', s.venom.toFixed(1)])
  if (s.arcs > 0) rows.push(['Jumps to', `${s.arcs} more`])
  if (s.flierDamage > 1) rows.push(['Against fliers', `×${s.flierDamage.toFixed(1)}`])
  return rows
}

function drawPanel(): void {
  const panel = $('panel')
  const cell = view.selected >= 0 ? cells[view.selected] : undefined
  panel.hidden = !cell || cell.what === What.Empty
  if (!cell || cell.what === What.Empty) {
    view.selected = -1
    return
  }
  const at = view.selected
  const add = (text: string, act: () => void, go = false): void => {
    const button = document.createElement('button')
    button.innerHTML = text
    button.className = go ? 'go' : ''
    button.onclick = act
    panel.append(button)
  }
  if (cell.what === What.Slag) {
    panel.style.setProperty('--tint', 'var(--ink)')
    panel.innerHTML = '<h2>Slag</h2><p>Blocks the way and does nothing else.</p>'
    if (state.phase < Phase.Wave) add('Clear it <kbd>X</kbd>', () => command(Command.Clear, at))
    return
  }
  const family = FAMILIES[cell.family]!
  const rows = statRows(cell)
  if (cell.what === What.Tower) {
    sim.readTowers()
    for (let i = 0; i < sim.towerCount; i++) {
      if (sim.towers[i * 8] !== at) continue
      rows.push(['Damage dealt', Math.round(sim.towers[i * 8 + 6]!).toLocaleString('en')], ['Kills', String(sim.towers[i * 8 + 7]!)])
    }
  }
  panel.style.setProperty('--tint', family.color)
  panel.innerHTML = `<h2>${gemName(cell)}</h2><p>${family.about}</p><table>${rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}</table>`
  if (cell.what === What.Drafted && state.phase === Phase.Choose) {
    if (cell.gain > 0) add(`Merge into ${gemName({ family: cell.family, cut: cell.cut + cell.gain })} <kbd>M</kbd>`, () => keep(at, true), true)
    add('Keep as it is <kbd>K</kbd>', () => keep(at, false), cell.gain === 0)
  }
}

// ---------- Pointer and preview ----------

function tag(text: string, bad: boolean): void {
  const element = $('tag')
  element.hidden = text === ''
  element.textContent = text
  element.className = bad ? 'bad' : ''
}

/** Asks the simulation what a click here would do and shows it. */
function hoverChanged(): void {
  const cell = pointer.over ? view.target : -1
  const under = pointer.over && view.hover >= 0 ? cells[view.hover]!.what : What.Empty
  const onGem = under === What.Drafted || under === What.Tower
  view.route.blockedLeg.value = -1
  view.hoverBad = false
  trialShown = false
  tag('', false)
  let shown = view.selected
  if (cell >= 0 && state.phase === Phase.Draft && !onGem) {
    const trial = sim.route(Command.Place, cell)
    if (trial.code === 0) {
      view.trial.set(trial, where)
      trialShown = true
      const change = Math.round((trial.length - state.length) / 10)
      tag(signed(change), change < 0)
      const gem = state.hand[state.placed]!
      view.range = { anchor: cell, radius: sim.gemStats(gem).range, color: familyColors[gem.family]! }
      shown = -1
    } else {
      view.hoverBad = true
      if ((trial.code & 255) === 5) {
        view.route.blockedLeg.value = trial.code >> 8
        tag('Blocks the way', true)
      }
    }
  } else if (under === What.Slag && state.phase < Phase.Wave) {
    const trial = sim.route(Command.Clear, cell)
    if (trial.code === 0) {
      const change = Math.round((trial.length - state.length) / 10)
      if (change !== 0) {
        view.trial.set(trial, where)
        trialShown = true
      }
      tag(`Clear: ${signed(change)}`, change < 0)
    }
  }
  view.trial.strength.value = trialShown ? 1 : 0
  view.route.strength.value = trialShown ? 0.22 : 1
  if (!trialShown || state.phase !== Phase.Draft) {
    const over = onGem ? cell : shown
    const gem = over >= 0 ? cells[over]! : undefined
    view.range = gem && (gem.what === What.Drafted || gem.what === What.Tower)
      ? { anchor: over, radius: sim.gemStats(gem).range, color: familyColors[gem.family]! }
      : undefined
  }
}

function moveTag(): void {
  $('tag').style.transform = `translate(${pointer.x + 18}px, ${pointer.y - 34}px)`
}

function pointAt(event: PointerEvent): void {
  pointer = { x: event.clientX, y: event.clientY, over: true }
  moveTag()
  const before = view.target
  view.pointAt(event.clientX, event.clientY)
  if (view.target === before) return
  if (state.phase === Phase.Draft && view.target >= 0) play.hover()
  hoverChanged()
}

const canvas = $<HTMLCanvasElement>('view')
canvas.addEventListener('pointermove', (event) => {
  if (event.buttons & 4) {
    view.pan(-event.movementX * 0.045, -event.movementY * 0.05)
    return
  }
  pointAt(event)
})
canvas.addEventListener('pointerleave', () => {
  pointer.over = false
  view.hover = view.target = -1
  hoverChanged()
})
canvas.addEventListener('pointerdown', (event) => {
  pointAt(event)
  const cell = view.target
  if (event.button === 1) event.preventDefault()
  if (cell < 0) return
  const what = cells[view.hover]!.what
  if (event.button === 2) {
    if (what === What.Slag) command(Command.Clear, cell)
  } else if (event.button === 0) {
    if (state.phase === Phase.Draft && what !== What.Tower && what !== What.Drafted) command(Command.Place, cell)
    else select(what === What.Empty ? -1 : cell)
  }
})
canvas.addEventListener('dblclick', () => {
  if (state.phase === Phase.Choose && view.hover >= 0 && cells[view.hover]!.what === What.Drafted) keep(view.target, false)
})
canvas.addEventListener('contextmenu', (event) => event.preventDefault())
canvas.addEventListener('wheel', (event) => {
  event.preventDefault()
  view.zoom(Math.exp(event.deltaY * 0.0012))
}, { passive: false })

// ---------- Keys and buttons ----------

const held = new Set<string>()
addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return
  const key = event.key.toLowerCase()
  held.add(key)
  if (event.repeat) return
  const chosen = view.selected >= 0 ? cells[view.selected]! : undefined
  if (key === ' ') {
    // The page's buttons also react to Space; let only one of them act.
    event.preventDefault()
    ;(document.activeElement as HTMLElement | null)?.blur()
    if (!$('end').hidden) restart()
    else mainAction()
  } else if (key === 'p') setSpeed(speed === 0 ? resumeSpeed : 0)
  else if (key === 'u') command(Command.LevelUp)
  else if (key === 'escape') select(-1)
  else if (key === 'k' && chosen?.what === What.Drafted) keep(view.selected, false)
  else if (key === 'm' && chosen?.what === What.Drafted) keep(view.selected, true)
  else if (key === 'x' && chosen?.what === What.Slag) command(Command.Clear, view.selected)
})
addEventListener('keyup', (event) => {
  held.delete(event.key.toLowerCase())
  if (event.key === ' ') event.preventDefault()
})
addEventListener('blur', () => held.clear())

function setSpeed(value: number): void {
  if (value > 0) resumeSpeed = value
  speed = value
  play.click()
  for (const button of document.querySelectorAll<HTMLElement>('[data-speed]')) button.classList.toggle('on', Number(button.dataset.speed) === value)
}
for (const button of document.querySelectorAll<HTMLElement>('[data-speed]')) button.onclick = () => setSpeed(Number(button.dataset.speed))
$('level').onclick = () => command(Command.LevelUp)
$('main').onclick = mainAction

const mute = $<HTMLButtonElement>('mute')
const SOUND = {
  on: ['Sound on', 'Turn sound off'],
  off: ['Sound off', 'Turn sound on'],
  blocked: ['Enable sound', 'The browser allows sound after a click, a tap or a key press'],
} as const
function drawMute(): void {
  ;[mute.textContent, mute.title] = SOUND[soundState()]
}
// Any input unblocks sound, often before its click arrives here. A press on "Enable sound" must not then mute it.
let wasBlocked = false
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => (wasBlocked = soundState() === 'blocked'), true)
mute.onclick = () => {
  if (!wasBlocked) setMuted(soundState() !== 'off')
}
listen(drawMute)
drawMute()

function panFromKeys(dt: number): void {
  const down = (...keys: string[]): number => (keys.some((key) => held.has(key)) ? 1 : 0)
  const dx = down('d', 'arrowright') - down('a', 'arrowleft')
  const dz = down('s', 'arrowdown') - down('w', 'arrowup')
  if (dx !== 0 || dz !== 0) view.pan(dx * 24 * dt, dz * 24 * dt)
}

// ---------- Frame loop ----------

/** Runs `count` ticks and brings the page up to date with them. */
function advance(count: number): void {
  const phase = state.phase
  sim.tick(count)
  sim.readMoving()
  handleEvents()
  state = sim.state()
  if (state.phase !== phase) refresh()
  else refreshStats()
}

let last = performance.now()
let panelAt = 0
function frame(now: number): void {
  // After a stall, slow down instead of trying to catch up.
  const dt = Math.min((now - last) / 1000, 0.1)
  last = now
  panFromKeys(dt)
  if (state.phase === Phase.Wave) {
    owed += dt * speed
    const ticks = Math.floor(owed / TICK)
    owed -= ticks * TICK
    if (ticks > 0) advance(ticks)
    if (view.selected >= 0 && now > panelAt) {
      panelAt = now + 400
      drawPanel()
    }
  } else owed = 0
  view.render(sim, owed / TICK, dt)
}

addEventListener('resize', () => view.resize())
view.resize()
view.setBoard(sim.terrain(), sim.stops())
setSpeed(1)
refresh()
await view.renderer.setAnimationLoop(frame)

declare global { interface Window { facetfall: unknown } }
// For scripts/play.mjs and the console. Nothing in the game reads it.
window.facetfall = { sim, view, advance, state: () => sim.state(), Command }
