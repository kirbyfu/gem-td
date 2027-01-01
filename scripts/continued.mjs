// Plays runs that are put away and gone on with many times, as after a reload, beside the same runs left alone, and
// checks that nothing tells them apart. Part of smoke.mjs.
import assert from 'node:assert/strict'
import { COMMAND, NONE, OPTION, PHASE, roundName } from './sim.mjs'
import { PLAN, playRound } from './bot.mjs'
import { SPIRAL } from './spiral.mjs'
import { capture, checkKept, goOn } from '../web/src/save.ts'

const ENDLESS = 110
/** Events of sim/game.blood, each of eight numbers. */
const EVENT = 8
const CHANCES_RAISED = 15

/** What the page keeps of a run between waves, through the text it is kept as. */
export function keep(run, seed) {
  const state = run.state()
  const towers = run.towers().flatMap(({ cell, kind, damage, kills, priority, moves }) => [cell, kind, 0, 0, 0, damage, kills, 0, priority, 0, moves, 0])
  const save = capture(seed, { ...state, options: state.extras }, run.cells(), towers, towers.length / 12, run.stats())
  return checkKept(JSON.parse(JSON.stringify({ id: 'x', save, carry: run.carry(), dev: state.dev, endless: state.endless, autoRaise: state.autoRaise })))
}

/** All that a run shows, without what rocks and gems that are gone have left in the cells, which nothing reads. */
function look(run) {
  const state = run.state()
  // Once the draft is over nothing reads its gems, so a run that goes on doesn't have them again.
  if (state.phase >= PHASE.READY) Object.assign(state, { placed: 0, drafted: Array(5).fill(NONE) })
  return { ...state, cells: [...run.cells()].map((cell) => [0, cell & 0xff][cell & 15] ?? cell), towers: run.towers(), dealt: run.dealt(), scored: run.scored(), stats: run.stats(), carry: run.carry(), route: run.route(), events: [...run.events()] }
}

/** A run is put away before each so manieth command between waves: often enough for every sort of moment, seldom enough to be quick. */
const EVERY = 23

/** A run that is put away and gone on with again and again between waves. */
function interrupted(sim, seed, options) {
  let run = sim.start(seed, options)
  let times = 0
  let commands = 0
  const again = () => {
    const before = look(run)
    const kept = keep(run, seed)
    assert.ok(kept, 'a kept run is not accepted')
    run.free()
    run = sim.start(seed, options)
    assert.deepEqual(goOn(run, kept), [])
    run.events()
    assert.deepEqual(look(run), { ...before, events: [] })
    times++
  }
  const between = (name) => (...args) => {
    if (run.state().phase < PHASE.WAVE && commands++ % EVERY === 0) again()
    return run[name](...args)
  }
  const own = { command: between('command'), make: between('make'), times: () => times }
  return new Proxy(own, { get: (_, name) => own[name] ?? run[name] })
}

/** Plays with everything that a run can have: priorities, luck and wishes, beside what the bot does. Answers a line for each round. */
function play(run, sim, plan, dev, autoRaise) {
  if (dev) run.dev(ENDLESS, 0, 1)
  if (autoRaise) run.command(COMMAND.AUTO_RAISE, 0, 1)
  const log = []
  for (;;) {
    const { wave, level, levelPrice } = run.state()
    if (levelPrice === 0) {
      run.command(COMMAND.RAISE_LUCK)
      run.command(COMMAND.WISH, 0, wave % 8)
    }
    const towers = run.towers()
    if (towers.length > 0) run.command(COMMAND.PRIORITY, towers[wave % towers.length].cell, (wave + level) % 5)
    playRound(run, sim, plan)
    // From here on, because what was built before is read at each interruption.
    run.events()
    while (run.state().phase === PHASE.WAVE) run.tick(30)
    const { phase } = run.state()
    log.push(look(run))
    if (phase >= PHASE.OVER) return log
  }
}

export function continued(sim) {
  // On Easy: two real runs that get to the finale, one of them with slates, and a dev run with endless lives in the bot's own maze. That one
  // buys chances by itself up to the last luck, and so does a real run, which has too little left for upgrades and is lost.
  const RUNS = [{ seed: 5 }, { seed: 3, extras: OPTION.SLATES }, { seed: 1, plan: PLAN, dev: true, autoRaise: true }, { seed: 5, autoRaise: true }]
  for (const { seed, plan = SPIRAL, extras = 0, dev = false, autoRaise = false } of RUNS) {
    const options = { difficulty: 0, extras }
    const alone = sim.start(seed, options)
    const log = play(alone, sim, plan, dev, autoRaise)
    alone.free()
    const run = interrupted(sim, seed, options)
    const other = play(run, sim, plan, dev, autoRaise)
    run.free()
    log.forEach((round, i) => {
      for (const what in round) assert.deepEqual(other[i][what], round[what], `seed ${seed} goes otherwise in ${roundName(round.wave)}: ${what}`)
    })
    assert.equal(other.length, log.length)
    const { phase, wave, score, dev: marked } = log.at(-1)
    assert.equal(marked, dev)
    // The events of a round begin with its wave, so what was bought there was bought by itself.
    assert.equal(log.some(({ events }) => events.some((event, at) => at % EVENT === 0 && event === CHANCES_RAISED)), autoRaise)
    console.log(`continued ${run.times()} times, the same as never: seed ${seed}${extras ? ' with slates' : ''}${dev ? ', a dev run' : ''}${autoRaise ? ', buying chances by itself' : ''}, ended in phase ${phase} at ${roundName(wave)} with score ${score}`)
  }
}
