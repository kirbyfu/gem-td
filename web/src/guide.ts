// Beginner maze guide: ghost outlines of a Spiral or Zigzag template, numbered 1 to 5 for the next pieces,
// with half-tile snapping while placing. Drawn on a 2D overlay canvas using view.projectTile so it works in all looks.
import { play } from './audio'
import { $, button, recall, remember } from './dom'
import { brushing, game, on, sim, view } from './game'
import { hoverChanged } from './hover'
import { MAZES, type GuideId, type GuideMode, type MazeTemplate } from './mazes'
import { Dev } from './save'
import { waiting } from './screens'
import { isAdding } from './selection'
import { anchorOf, middle, Phase, What, whatOf, WIDTH } from './sim'

const ORDER: readonly GuideMode[] = ['off', 'spiral', 'zigzag']
const LABELS: Record<GuideMode, string> = { off: 'Off', spiral: 'Spiral', zigzag: 'Zigzag' }
/** Half a tile in cells: clicks within this distance of an open guide spot snap to it while placing. */
const SNAP_CELLS = 1.0
/** Inset from the 0.5-tile edge so adjacent ghost squares show a clean tile seam. */
const INSET = 0.45

export interface GuideMark {
  anchor: number
  /** 1..5 for the next five to build, 0 for remaining open spots, -1 for blocked or leg-closing spots that step back. */
  rank: number
  blocked: boolean
}

const canvas = $<HTMLCanvasElement>('guide')
const ctx = canvas.getContext('2d')!

function recallMode(): GuideMode {
  const saved = recall<string>('guide', 'spiral')
  return ORDER.includes(saved as GuideMode) ? (saved as GuideMode) : 'off'
}

let mode: GuideMode = recallMode()
let marks: GuideMark[] = []
/** Open, non-blocking anchors eligible for half-tile snapping, next five first. */
let openAnchors: number[] = []
let version = 0
let lastVersion = -1
let lastTarget = -2
let lastWidth = 0
let lastHeight = 0
let lastRatio = 0
const lastMatrix = new Float64Array(16)

export const guideMode = (): GuideMode => mode

const templateOf = (id: GuideId): MazeTemplate => MAZES.find((one) => one.id === id)!

/** True when the overlay should be shown on the board: never during waves, dialogs, or when viewing history. */
export function guideVisible(): boolean {
  return mode !== 'off' && !game.viewing && game.state.phase < Phase.Wave && !waiting()
}

/** Recomputes which template spots are done, blocked, leg-closing, or next 1..5. Called on `refresh`. */
export function recomputeGuide(): void {
  version++
  if (mode === 'off' || game.viewing || game.state.phase >= Phase.Wave) {
    marks = []
    openAnchors = []
    canvas.hidden = true
    return
  }
  const { anchors } = templateOf(mode)
  const cells = game.cells
  const terrain = view.terrain
  const nextMarks: GuideMark[] = []
  const nextOpen: number[] = []
  let foundNext = 0

  for (let i = 0; i < anchors.length; i++) {
    const anchor = anchors[i]!
    // Anything already standing anchored on this exact spot counts as done.
    if (whatOf(cells[anchor]!) !== What.Empty && anchorOf(cells, anchor) === anchor) continue
    // A rock or gem elsewhere overlapping any of the four cells makes this spot step back.
    const overlapped =
      terrain[anchor] !== 0 || terrain[anchor + 1] !== 0 || terrain[anchor + WIDTH] !== 0 || terrain[anchor + WIDTH + 1] !== 0 ||
      whatOf(cells[anchor]!) !== What.Empty || whatOf(cells[anchor + 1]!) !== What.Empty ||
      whatOf(cells[anchor + WIDTH]!) !== What.Empty || whatOf(cells[anchor + WIDTH + 1]!) !== What.Empty
    if (overlapped) {
      nextMarks.push({ anchor, rank: -1, blocked: true })
      continue
    }
    if (foundNext < 5) {
      // If the player's own maze makes this piece close a leg, skip it and move on to others.
      if (sim.route(Dev.Put, anchor).code !== 0) {
        nextMarks.push({ anchor, rank: -1, blocked: true })
        continue
      }
      foundNext++
      nextMarks.push({ anchor, rank: foundNext, blocked: false })
      nextOpen.push(anchor)
    } else {
      nextMarks.push({ anchor, rank: 0, blocked: false })
      nextOpen.push(anchor)
    }
  }
  marks = nextMarks
  openAnchors = nextOpen
}

/** Snaps pointer cell coordinates to the nearest open marked spot within half a tile while placing. */
function snapToGuide(cellX: number, cellY: number): number {
  if (!guideVisible() || openAnchors.length === 0) return -1
  if (game.state.phase !== Phase.Draft || game.removing || brushing() || game.moving >= 0 || isAdding()) return -1
  let best = -1
  let bestDist = SNAP_CELLS
  for (let i = 0; i < openAnchors.length; i++) {
    const anchor = openAnchors[i]!
    const cx = (anchor % WIDTH) + 1
    const cy = Math.floor(anchor / WIDTH) + 1
    const dist = Math.hypot(cellX - cx, cellY - cy)
    if (dist <= bestDist) {
      // Strictly closer wins; on exact ties earlier template order (next 5 first) stays.
      if (dist < bestDist || best < 0) {
        best = anchor
        bestDist = dist
      }
    }
  }
  return best
}

view.snapTarget = snapToGuide

// ---------- Drawing ----------

function cameraChanged(): boolean {
  const el = view.camera.matrixWorld.elements
  let diff = false
  for (let i = 0; i < 16; i++) {
    if (el[i] !== lastMatrix[i]) {
      lastMatrix[i] = el[i]!
      diff = true
    }
  }
  return diff
}

/** Projects the four ground corners of an anchor's tile and adds the quad to the current canvas path. */
function addQuad(anchor: number): void {
  const [mx, my] = middle(anchor)
  const a = view.projectTile(mx - INSET, my - INSET, 0)
  const b = view.projectTile(mx + INSET, my - INSET, 0)
  const c = view.projectTile(mx + INSET, my + INSET, 0)
  const d = view.projectTile(mx - INSET, my + INSET, 0)
  ctx.moveTo(a.x, a.y)
  ctx.lineTo(b.x, b.y)
  ctx.lineTo(c.x, c.y)
  ctx.lineTo(d.x, d.y)
  ctx.closePath()
}

/** Draws the overlay canvas. Zero work when off or hidden; skips redraws when camera and state are unchanged. */
export function drawGuide(force = false): void {
  if (!guideVisible()) {
    if (!canvas.hidden) canvas.hidden = true
    return
  }
  if (canvas.hidden) {
    canvas.hidden = false
    force = true
  }
  const ratio = Math.min(devicePixelRatio || 1, 2)
  const w = innerWidth
  const h = innerHeight
  const sizeChanged = w !== lastWidth || h !== lastHeight || ratio !== lastRatio
  if (sizeChanged) {
    canvas.width = Math.round(w * ratio)
    canvas.height = Math.round(h * ratio)
    lastWidth = w
    lastHeight = h
    lastRatio = ratio
    force = true
  }
  const camDirty = cameraChanged()
  const hovered = view.building ? view.target : -1
  if (!force && !camDirty && version === lastVersion && hovered === lastTarget) return
  lastVersion = version
  lastTarget = hovered

  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, w, h)
  if (marks.length === 0) return

  // 1. Blocked / skipped spots: stepped back as a very faint dashed outline so they never obscure gems.
  ctx.save()
  ctx.beginPath()
  let hasBlocked = false
  for (let i = 0; i < marks.length; i++) {
    const m = marks[i]!
    if (!m.blocked) continue
    addQuad(m.anchor)
    hasBlocked = true
  }
  if (hasBlocked) {
    ctx.setLineDash([3, 4])
    ctx.lineWidth = 1
    ctx.strokeStyle = 'rgba(218, 198, 166, 0.16)'
    ctx.stroke()
  }
  ctx.restore()

  // 2. Remaining open spots beyond the next five: quiet ghost outlines lying on the ground.
  ctx.beginPath()
  let hasRest = false
  for (let i = 0; i < marks.length; i++) {
    const m = marks[i]!
    if (m.rank !== 0) continue
    addQuad(m.anchor)
    hasRest = true
  }
  if (hasRest) {
    ctx.fillStyle = 'rgba(236, 212, 168, 0.06)'
    ctx.fill()
    ctx.lineWidth = 1.2
    ctx.strokeStyle = 'rgba(236, 212, 168, 0.34)'
    ctx.stroke()
  }

  // 3. The next five spots: clearly stronger, numbered 1 to 5.
  const nextFive: GuideMark[] = []
  for (let i = 0; i < marks.length; i++) {
    const m = marks[i]!
    if (m.rank > 0) nextFive.push(m)
  }
  if (nextFive.length === 0) return

  ctx.beginPath()
  for (let i = 0; i < nextFive.length; i++) addQuad(nextFive[i]!.anchor)
  ctx.fillStyle = 'rgba(247, 210, 128, 0.20)'
  ctx.fill()
  ctx.lineWidth = 1.9
  ctx.strokeStyle = 'rgba(255, 224, 150, 0.86)'
  ctx.stroke()

  // Extra highlight on #1 and whichever spot is currently hovered/snapped.
  for (let i = 0; i < nextFive.length; i++) {
    const m = nextFive[i]!
    if (m.rank !== 1 && m.anchor !== hovered) continue
    ctx.beginPath()
    addQuad(m.anchor)
    ctx.fillStyle = m.anchor === hovered ? 'rgba(255, 234, 176, 0.22)' : 'rgba(255, 224, 146, 0.12)'
    ctx.fill()
    ctx.lineWidth = 2.4
    ctx.strokeStyle = m.anchor === hovered ? '#fff3cc' : 'rgba(255, 232, 168, 0.96)'
    ctx.stroke()
  }

  // Numbers 1 to 5 scaled to the projected ground tile size.
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  for (let i = 0; i < nextFive.length; i++) {
    const m = nextFive[i]!
    const [mx, my] = middle(m.anchor)
    const center = view.projectTile(mx, my, 0)
    const left = view.projectTile(mx - 0.5, my, 0)
    const right = view.projectTile(mx + 0.5, my, 0)
    const tilePx = Math.hypot(right.x - left.x, right.y - left.y)
    const size = Math.max(7, Math.min(22, Math.round(tilePx * 0.56)))
    ctx.font = `700 ${size}px system-ui, sans-serif`
    ctx.lineWidth = Math.max(2, size * 0.22)
    ctx.strokeStyle = 'rgba(10, 8, 6, 0.88)'
    ctx.strokeText(String(m.rank), center.x, center.y)
    ctx.fillStyle = m.rank === 1 || m.anchor === hovered ? '#fff7dc' : '#f7dfa8'
    ctx.fillText(String(m.rank), center.x, center.y)
  }
}

// ---------- Controls, settings and first-run start screen offer ----------

/** Small SVG picture of a template (or empty board for Off) for the start screen's first-run line. */
function miniMap(id: GuideMode): string {
  if (id === 'off') {
    return '<svg class="guide-mini" viewBox="0 0 80 64" aria-hidden="true"><rect x="2" y="2" width="76" height="60" fill="none" stroke="currentColor" stroke-opacity="0.35" stroke-width="3" stroke-dasharray="6 5" /></svg>'
  }
  const { anchors } = templateOf(id)
  const rects = anchors.map((a) => `<rect x="${a % WIDTH}" y="${Math.floor(a / WIDTH)}" width="2.2" height="2.2" />`).join('')
  // Highlight waystones 1 (15,4 -> 30,8), 3 (31,16 -> 62,32), 5 (23,4 -> 46,8) encapsulated by the maze.
  const stops = '<g class="guide-stops"><circle cx="31" cy="9" r="3" /><circle cx="63" cy="32" r="3" /><circle cx="47" cy="9" r="3" /></g>'
  return `<svg class="guide-mini" viewBox="14 0 60 46" aria-hidden="true"><g fill="currentColor" fill-opacity="0.88">${rects}</g>${stops}</svg>`
}

function drawButtons(): void {
  const toggle = $('guide-toggle')
  toggle.textContent = mode === 'off' ? 'Maze guide' : `Maze: ${LABELS[mode]}`
  toggle.classList.toggle('on', mode !== 'off')
  toggle.setAttribute('aria-pressed', String(mode !== 'off'))
  const setting = $('guide-setting')
  setting.innerHTML = `Maze guide <b>${LABELS[mode]}</b>`
  setting.setAttribute('aria-pressed', String(mode !== 'off'))
  for (const one of document.querySelectorAll<HTMLButtonElement>('#start-guide button[data-guide]')) {
    const active = one.dataset.guide === mode
    one.classList.toggle('on', active)
    one.setAttribute('aria-pressed', String(active))
  }
}

export function setGuide(next: GuideMode, quiet = false): void {
  if (next === mode) return
  mode = next
  remember('guide', mode)
  if (!quiet) play.click()
  drawButtons()
  recomputeGuide()
  drawGuide(true)
  hoverChanged()
}

export function cycleGuide(): void {
  if (game.viewing) return
  setGuide(ORDER[(ORDER.indexOf(mode) + 1) % ORDER.length]!)
}

/** True only on the player's first visit before any run has been started, kept or recorded. */
function isFirstRun(): boolean {
  try {
    return (
      localStorage.getItem('gemtd.played') === null &&
      localStorage.getItem('gemtd.run') === null &&
      localStorage.getItem('gemtd.history') === null &&
      localStorage.getItem('gemtd.best-2') === null
    )
  } catch {
    return true
  }
}

let startBuilt = false
/** Updates the one-line maze guide offer on the start screen (shown only on the first run ever). */
export function drawStartGuide(): void {
  const row = $('start-guide')
  row.hidden = !isFirstRun()
  if (!startBuilt) {
    startBuilt = true
    const group = row.querySelector('.joined')!
    group.append(
      ...ORDER.map((id) => {
        const one = button(`${miniMap(id)}<span>${LABELS[id]}</span>`, () => setGuide(id))
        one.type = 'button'
        one.dataset.guide = id
        return one
      }),
    )
  }
  drawButtons()
}

$('guide-toggle').onclick = cycleGuide
$('guide-setting').onclick = cycleGuide

on('start', () => {
  remember('played', true)
  recomputeGuide()
})
on('refresh', () => {
  recomputeGuide()
  drawGuide(true)
})

drawButtons()

/** Exposed on `window.gemtd.guide` for tests and measurements. */
export const guideApi = {
  mode: (): GuideMode => mode,
  set: (next: GuideMode): void => setGuide(next, true),
  cycle: cycleGuide,
  visible: guideVisible,
  marks: (): readonly GuideMark[] => marks,
  templates: MAZES,
  /** Measures average full-redraw cost in milliseconds over `frames` forced draws. */
  measure(frames = 60): { visible: boolean; count: number; msPerFrame: number } {
    const vis = guideVisible()
    if (!vis) return { visible: false, count: 0, msPerFrame: 0 }
    const start = performance.now()
    for (let i = 0; i < frames; i++) drawGuide(true)
    return { visible: true, count: marks.length, msPerFrame: (performance.now() - start) / frames }
  },
}
