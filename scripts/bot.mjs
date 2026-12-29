// A simple player: puts every gem where it lengthens the route most near where it crosses itself, and keeps the best one.
import { COMMAND, PHASE, WIDTH, CELLS } from './sim.mjs'

const CROSSING = { x: 23, y: 16 }

export function playRound(run) {
  let state = run.state()
  while (state.level < 5 && run.command(COMMAND.LEVEL_UP) === 0) state = run.state()
  while (state.phase === PHASE.DRAFT) {
    const route = run.route().cells
    const near = new Set()
    for (const cell of route) {
      const x = cell % WIDTH
      const y = Math.floor(cell / WIDTH)
      const reach = Math.hypot(x - CROSSING.x, y - CROSSING.y)
      if (reach < 11) near.add(cell)
    }
    let best = { cell: -1, score: -Infinity }
    for (const cell of near) {
      const trial = run.route(COMMAND.PLACE, cell)
      if (trial.code !== 0) continue
      const x = cell % WIDTH
      const y = Math.floor(cell / WIDTH)
      const score = trial.length - 3 * Math.hypot(x - CROSSING.x, y - CROSSING.y)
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
    if ((cells[cell] & 255) !== 2) continue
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
