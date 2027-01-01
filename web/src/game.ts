// The run being played: the one simulation, view and look, and the way every command goes to the simulation.
import { play, use } from './audio'
import { refusal } from './content'
import { $, toast } from './dom'
import { loading } from './look'
import { Dev } from './save'
import { Command, FIRST_SLATE, kindOf, KINDS, NONE, Option, Phase, Sim, What, whatOf, type State } from './sim'
import { View } from './view'

const [loaded, chosen] = await Promise.all([Sim.load(), loading])
export const sim = loaded
export const view = new View(sim)
/** What the run looks and sounds like. */
export const look = await chosen.open({ canvas: $<HTMLCanvasElement>('view'), sim, view })
view.use(look)
use(look.sound)

export const NO_BRUSH = -1
export const ERASER = -2

export const game = {
  seed: 0,
  mode: 0,
  difficulty: 1,
  /** Bits of `Option` that the run began with. */
  options: 0,
  /** What the simulation said after the last command or tick. */
  state: sim.state() as State,
  cells: sim.cells(),
  /** The anchors of this round's gems, in the order they were placed. */
  drafted: [] as number[],
  /** Times the simulation goes faster than usual; 0 is paused. */
  speed: 1,
  /** The speed that goes on after a pause. */
  pace: 1,
  /** Whether waves start by themselves. */
  auto: false,
  /** Whether better chances are bought automatically when affordable. */
  autoRaise: false,
  /** Whether the tool for removing rocks is on. */
  removing: false,
  /** The anchor of the slate that is being moved, or -1. */
  moving: -1,
  /** What the dev mode's tool puts on the board: a kind, `ROCK`, `ERASER` or `NO_BRUSH`. */
  brush: NO_BRUSH,
  /** Whether the route shows how much damage it gets. */
  coverage: false,
  /** The leg that a refused command would have blocked, for a moment, or -1. */
  blocked: -1,
}

type Listener = () => void
const listeners: Record<'leave' | 'start' | 'events' | 'refresh' | 'blocked', Listener[]> = { leave: [], start: [], events: [], refresh: [], blocked: [] }
/** `leave`: this run is about to make way for another. `start`: a new run. `events`: the simulation did something. `refresh`: the board or the phase may have changed. `blocked`: `game.blocked` changed. */
export function on(what: keyof typeof listeners, listener: Listener): void { listeners[what].push(listener) }
const tell = (what: keyof typeof listeners): void => { for (const listener of listeners[what]) listener() }

export const newSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0]!
export const building = (): boolean => game.state.phase < Phase.Wave
export const ended = (): boolean => game.state.phase >= Phase.Over
export const at = (cell: number): number => (cell >= 0 ? game.cells[cell]! : 0)
/** What a round is called: a wave by its number, the boss, or the finale. */
export function roundName(round: number): string {
  const { boss, number } = sim.wave(round)
  return !boss ? `wave ${number}` : round > game.state.waves ? 'the finale' : 'the boss'
}
/** The same as the start of a sentence. */
export const RoundName = (round: number): string => roundName(round).replace(/^./, (letter) => letter.toUpperCase())
/** The same where there is little room. */
export const roundMark = (round: number): string => roundName(round).replace('wave ', '').replace('the b', 'B').replace('the f', 'F')
/** Whether slates are part of this run. */
export const withSlates = (): boolean => (game.options & Option.Slates) !== 0
export const isSlate = (anchor: number): boolean => view.slates.all.has(anchor)
export const isSlateKind = (kind: number): boolean => kind >= FIRST_SLATE && kind < KINDS
/** The kind of the gem or slate at an anchor. */
export const kindAt = (anchor: number): number => view.slates.all.get(anchor)?.kind ?? kindOf(at(anchor))
/** A gem that stays, or a slate. */
export const isTower = (cell: number): boolean => whatOf(at(cell)) === What.Tower || isSlate(cell)
export const isDrafted = (cell: number): boolean => whatOf(at(cell)) === What.Drafted
export const isGem = (cell: number): boolean => isTower(cell) || isDrafted(cell)
export const isRock = (cell: number): boolean => whatOf(at(cell)) === What.Rock

/** Whether the dev mode's tool acts on the board now. During a wave the pointer does what it always does. */
export const brushing = (): boolean => game.brush !== NO_BRUSH && building()
/** The dev command that the tool stands for. */
export const brushCommand = (): number => (game.brush === ERASER ? Dev.Erase : Dev.Put)

/** Begins a run. `fill` may put something in it before it shows. */
export function startRun(seed: number, difficulty: number, mode = 0, options = 0, fill?: () => void): void {
  tell('leave')
  Object.assign(game, { seed, mode, difficulty, options, removing: false, moving: -1 })
  sim.start(seed, mode, difficulty, options)
  fill?.()
  // What was built just now is not news.
  sim.takeEvents()
  view.reset()
  tell('start')
  refresh()
}

/** Reads everything again, after a command or a change of phase. */
export function refresh(): void {
  game.state = sim.state()
  game.drafted = game.state.drafted.filter((anchor) => anchor !== NONE)
  game.cells = sim.cells()
  sim.readTowers()
  sim.readMoving()
  if (!building()) game.removing = false
  view.slates.read(sim)
  if ((view.slates.all.get(game.moving)?.moves ?? 0) === 0 || ended()) game.moving = -1
  view.waving = !building() && !ended()
  view.lives = game.state.lives / game.state.fullLives
  view.setCells(game.cells)
  tell('refresh')
}

/** Runs `count` ticks and brings the page up to date with them. */
export function advance(count: number): void {
  const { phase } = game.state
  sim.tick(count)
  sim.readMoving()
  sim.readTowers()
  game.state = sim.state()
  view.speed = game.speed
  tell('events')
  if (game.state.phase !== phase) refresh()
}

/** Sends a command, shows what came of it, and answers whether it was allowed. */
export const command = (kind: number, cell = 0, arg = 0): boolean => settle(sim.command(kind, cell, arg))
/** Makes something out of exactly these gems. The first becomes the result. */
export const makeFrom = (kind: number, cells: readonly number[], arg = 0): boolean => settle(sim.make(kind, cells, arg))
/** The same for a command of the dev mode. Send them with `dev` in dev.ts. */
export const devCommand = (kind: number, cell = 0, arg = 0): boolean => settle(sim.dev(kind, cell, arg))

function settle(code: number): boolean {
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
  look.picture.jolt(0.06)
  clearTimeout(flash)
  flash = window.setTimeout(set, 900, -1)
}

export function setRemoving(on: boolean): void {
  const value = on && building()
  if (value === game.removing) return
  game.removing = value
  if (value) [game.brush, game.moving] = [NO_BRUSH, -1]
  play.click()
  tell('refresh')
}

/** Takes up a tool of the dev mode, or puts it down with `NO_BRUSH`. */
export function setBrush(brush: number): void {
  if (brush === game.brush) return
  game.brush = brush
  if (brush !== NO_BRUSH) [game.removing, game.moving] = [false, -1]
  play.click()
  tell('refresh')
}
/** Takes up a slate to lay it elsewhere, or with -1 leaves it where it is. */
export function setMoving(anchor: number): void {
  const value = (view.slates.all.get(anchor)?.moves ?? 0) > 0 ? anchor : -1
  if (value === game.moving) return
  game.moving = value
  if (value >= 0) [game.brush, game.removing] = [NO_BRUSH, false]
  play.click()
  tell('refresh')
}
/** Removes the rock on a cell, if there is one. */
export const removeRock = (anchor: number): boolean => isRock(anchor) && command(Command.Clear, anchor)
export function removeRocks(anchors: readonly number[]): void {
  if (building() && anchors.length > 0) commandAll(Command.Clear, anchors)
}
