// The run being played: the one simulation and view, and the way every command goes to the simulation.
import { play } from './audio'
import { refusal } from './content'
import { $, toast } from './dom'
import { loadModels } from './models'
import { Command, Phase, Sim, What, whatOf, type State } from './sim'
import { View } from './view'

const [loaded, models] = await Promise.all([Sim.load(), loadModels()])
export const sim = loaded
export const view = new View($<HTMLCanvasElement>('view'), sim, models)
await view.renderer.init()

export const game = {
  seed: 0,
  mode: 0,
  difficulty: 1,
  /** What the simulation said after the last command or tick. */
  state: sim.state() as State,
  cells: sim.cells(),
  /** The anchors of this round's gems, in the order they were placed. */
  drafted: [] as number[],
  /** Times the simulation goes faster than usual; 0 is paused. */
  speed: 1,
  /** Whether waves start by themselves. */
  auto: false,
  /** Whether the tool for removing rocks is on. */
  removing: false,
  /** Whether the route shows how much damage it gets. */
  coverage: false,
  /** The leg that a refused command would have blocked, for a moment, or -1. */
  blocked: -1,
}

type Listener = () => void
const listeners: Record<'start' | 'events' | 'refresh' | 'blocked', Listener[]> = { start: [], events: [], refresh: [], blocked: [] }
/** `start`: a new run. `events`: the simulation did something. `refresh`: the board or the phase may have changed. `blocked`: `game.blocked` changed. */
export function on(what: keyof typeof listeners, listener: Listener): void { listeners[what].push(listener) }
const tell = (what: keyof typeof listeners): void => { for (const listener of listeners[what]) listener() }

export const newSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0]!
export const building = (): boolean => game.state.phase < Phase.Wave
export const ended = (): boolean => game.state.phase >= Phase.Over
export const at = (cell: number): number => (cell >= 0 ? game.cells[cell]! : 0)
export const isTower = (cell: number): boolean => whatOf(at(cell)) === What.Tower
export const isDrafted = (cell: number): boolean => whatOf(at(cell)) === What.Drafted
export const isRock = (cell: number): boolean => whatOf(at(cell)) === What.Rock

export function startRun(seed: number, difficulty: number, mode = 0): void {
  Object.assign(game, { seed, mode, difficulty, drafted: [], removing: false })
  sim.start(seed, mode, difficulty)
  view.reset()
  tell('start')
  refresh()
}

/** Reads everything again, after a command or a change of phase. */
export function refresh(): void {
  game.state = sim.state()
  game.cells = sim.cells()
  sim.readTowers()
  sim.readMoving()
  if (!building()) game.removing = false
  view.waving = !building() && !ended()
  view.setCells(game.cells)
  view.setLives(game.state.lives / game.state.fullLives)
  tell('refresh')
}

/** Runs `count` ticks and brings the page up to date with them. */
export function advance(count: number): void {
  const { phase } = game.state
  sim.tick(count)
  sim.readMoving()
  sim.readTowers()
  game.state = sim.state()
  tell('events')
  if (game.state.phase !== phase) refresh()
}

/** Sends a command, shows what came of it, and answers whether it was allowed. */
export function command(kind: number, cell = 0, arg = 0): boolean {
  const code = sim.command(kind, cell, arg)
  if (code !== 0) {
    refuse(code)
    return false
  }
  changed()
  return true
}

/** Sends the same command for several gems. It is refused only if none of them could do it. */
export function commandAll(kind: number, cells: readonly number[], arg = 0): boolean {
  const codes = cells.map((cell) => sim.command(kind, cell, arg))
  if (codes.every((code) => code !== 0)) {
    if (codes.length > 0) refuse(codes[0]!)
    return false
  }
  changed()
  return true
}

function changed(): void {
  game.state = sim.state()
  sim.readTowers()
  tell('events')
  refresh()
}

let flash = 0
function refuse(code: number): void {
  play.refuse()
  toast(refusal(code), true)
  if ((code & 255) !== 5) return
  const set = (leg: number): void => {
    game.blocked = leg
    tell('blocked')
  }
  set(code >> 8)
  view.jolt(0.06)
  clearTimeout(flash)
  flash = window.setTimeout(set, 900, -1)
}

export function setRemoving(on: boolean): void {
  const value = on && building()
  if (value === game.removing) return
  game.removing = value
  play.click()
  tell('refresh')
}

/** Removes the rock on a cell, if there is one. */
export const removeRock = (anchor: number): boolean => isRock(anchor) && command(Command.Clear, anchor)
