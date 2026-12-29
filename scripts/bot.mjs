// A simple player: puts every gem where it lengthens the route most near where it crosses itself, and keeps the best one.
import { COMMAND, PHASE, WIDTH, CELLS } from './sim.mjs'

/** In tiles. */
const CROSSING = { x: 23, y: 16 }
/** Trying a place costs a route, so only this many are tried per gem, spread evenly along the route. */
const TRIES = 60

/** How far the middle of a gem anchored at `cell` is from the crossing. */
export const reach = (cell) => Math.hypot((cell % WIDTH) / 2 - CROSSING.x, Math.floor(cell / WIDTH) / 2 - CROSSING.y)

/** Anchors near the crossing of gems that would stand on the route, in route order. */
export function candidates(points) {
  const near = new Set()
  for (const cell of points) {
    if (cell >= CELLS) continue
    for (const anchor of [cell, cell - 1, cell - WIDTH, cell - WIDTH - 1]) if (anchor >= 0 && reach(anchor) < 11) near.add(anchor)
  }
  const all = [...near]
  const step = Math.max(1, all.length / TRIES)
  return Array.from({ length: Math.min(TRIES, all.length) }, (_, i) => all[Math.floor(i * step)])
}

export function playRound(run) {
  let state = run.state()
  while (state.level < 5 && run.command(COMMAND.LEVEL_UP) === 0) state = run.state()
  while (state.phase === PHASE.DRAFT) {
    let best = { cell: -1, score: -Infinity }
    for (const cell of candidates(run.route().points)) {
      const trial = run.route(COMMAND.PLACE, cell)
      if (trial.code !== 0) continue
      const score = trial.length - 3 * reach(cell)
      if (score > best.score) best = { cell, score }
    }
    if (best.cell < 0) {
      for (let cell = 0; cell < CELLS && best.cell < 0; cell++) if (run.route(COMMAND.PLACE, cell).code === 0) best.cell = cell
    }
    run.command(COMMAND.PLACE, best.cell)
    state = run.state()
  }
  const cells = run.cells()
  let pick = { cell: -1, cut: -1, merge: false }
  for (let cell = 0; cell < CELLS; cell++) {
    // The first cell found of a gem is its anchor.
    if ((cells[cell] & 15) !== 2) continue
    const gain = cells[cell] >> 24
    const cut = ((cells[cell] >> 16) & 255) + gain
    if (cut > pick.cut) pick = { cell, cut, merge: gain > 0 }
  }
  run.command(pick.merge ? COMMAND.MERGE : COMMAND.KEEP, pick.cell)
  run.command(COMMAND.START)
}

export function playGame(run, log = () => {}) {
  for (;;) {
    playRound(run)
    let state = run.state()
    while (state.phase === PHASE.WAVE) {
      run.tick(30)
      state = run.state()
    }
    log(state)
    if (state.phase >= PHASE.WON) return state
  }
}
