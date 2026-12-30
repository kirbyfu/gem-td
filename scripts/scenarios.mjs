// Writes web/src/scenarios.json, the situations that the dev mode offers. The bot plays up to most of them in the
// spiral maze, so that their boards are like those of real runs. Run it again when the rules or the kinds change: mise run scenarios
import { writeFileSync } from 'node:fs'
import { COMMAND, FIRST_SLATE, load, OPTION, PHASE } from './sim.mjs'
import { placeNext, playGame, playRound } from './bot.mjs'
import { SPIRAL } from './spiral.mjs'
import { capture, Dev, restore, ROCK } from '../web/src/save.ts'

const NORMAL = 1
const HARD = 2
const sim = await load()
const tile = (x, y) => y * 160 + x * 2

const save = (run, seed) => {
  const towers = run.towers().flatMap(({ cell, kind, damage, kills, priority, moves }) => [cell, kind, 0, 0, 0, damage, kills, 0, priority, 0, moves, 0])
  const state = run.state()
  return capture(seed, { ...state, options: state.extras }, run.cells(), towers, towers.length / 12, run.stats())
}

/** Opens a save, lets the bot settle its draft or nobody, and plays the wave. `far` is the share of the route that the first creature got along. */
function fight(save, settle = (run) => playRound(run, sim, SPIRAL)) {
  const run = sim.start(save.seed, { difficulty: save.difficulty, extras: save.options })
  restore(run, save)
  if (!save.ready) settle(run)
  if (run.state().phase !== PHASE.WAVE) run.command(COMMAND.START)
  const length = run.state().length / 10
  let left = length
  while (run.state().phase === PHASE.WAVE) {
    for (const creature of run.creatures()) left = Math.min(left, creature.left)
    run.tick(10)
  }
  const { phase, lives, kills, score } = run.state()
  run.free()
  return { lost: phase === PHASE.LOST, lives, killed: kills - save.kills, far: 1 - left / length, score }
}
const skip = (run) => run.dev(Dev.Settle)
/** Places the hand as the bot would and keeps the gem in one place of it. */
const keep = (slot) => (run) => {
  while (run.state().phase === PHASE.DRAFT) placeNext(run, SPIRAL)
  run.command(COMMAND.KEEP, run.state().drafted[slot])
}

/**
 * The drafts of these waves in the first run in the spiral that `fits`. With `endless` a run goes on that lost, for boards
 * of bad luck. The search takes long, so it starts `from` the seed that it found last.
 */
function played(waves, fits, { from = 1, difficulty = NORMAL, endless = false } = {}) {
  for (let seed = from; seed < from + 3000; seed++) {
    const run = sim.start(seed, { difficulty })
    if (endless) run.dev(Dev.Endless, 0, 1)
    const saves = []
    playGame(run, sim, (state) => { if (state.phase === PHASE.DRAFT && waves.includes(state.wave + 1)) saves.push(save(run, seed)) }, Math.max(...waves), SPIRAL)
    const end = run.state()
    run.free()
    if (saves.length === waves.length && fits(saves, end)) return saves
  }
  throw new Error('no seed will do')
}

/** A board written out by hand. */
function made({ wave, gold, chances, lives = 10, hand, towers, rocks = [] }) {
  const run = sim.start(1, { difficulty: NORMAL })
  const code = (answer) => { if (answer !== 0) throw new Error(`refused: ${answer}`) }
  code(run.dev(Dev.Draft, 0, wave))
  code(run.dev(Dev.Chances, 0, chances))
  code(run.dev(Dev.Gold, 0, gold))
  code(run.dev(Dev.Lives, 0, lives))
  for (const [cell, kind] of towers) code(run.dev(Dev.Put, cell, kind))
  for (const cell of rocks) code(run.dev(Dev.Put, cell, ROCK))
  hand?.forEach((kind, slot) => code(run.dev(Dev.Hand, slot, kind)))
  const made = save(run, 1)
  run.free()
  return made
}

const specials = ({ towers }) => towers.filter(([, kind]) => kind >= 48).length
/** A boss that takes no life but gets most of the way, which the full spiral seldom allows. */
const tense = ([save]) => { const { far, lives } = fight(save); return far > 0.6 && lives === save.lives }

// One run from its first pieces to the finale.
const [early, middle, spiral, finale] = played([5, 15, 38, 51], ([, , late, last], end) => end.phase === PHASE.OVER && specials(late) >= 9 && specials(last) >= 12, { from: 43 })
const [boss] = played([30], tense, { from: 1295, endless: true })
const [boss2] = played([50], (saves) => specials(saves[0]) >= 7 && tense(saves), { from: 1200, difficulty: HARD, endless: true })
// The draft of the wave in which a run with one life left was lost. Another choice wins it, but doing nothing doesn't.
const lost = (() => {
  for (let seed = 1537; ; seed++) {
    const run = sim.start(seed, { difficulty: NORMAL })
    let last
    const end = playGame(run, sim, (state) => { if (state.phase === PHASE.DRAFT) last = save(run, seed) }, Infinity, SPIRAL)
    run.free()
    if (end.phase !== PHASE.LOST || last.lives > 1 || last.wave <= 30 || !fight(last, skip).lost) continue
    const lost = last.hand.filter((_, slot) => fight(last, keep(slot)).lost).length
    if (lost > 0 && lost < 5) return last
  }
})()

// The hand has two alike to combine or downgrade and a whole Silver; the board a Jade to make and specials to upgrade.
const craft = made({
  wave: 12, gold: 600, chances: 3, hand: [31, 31, 42, 12, 36],
  towers: [[tile(12, 6), 20], [tile(14, 6), 26], [tile(17, 6), 37], [tile(12, 2), 51], [tile(17, 2), 48], [tile(17, 9), 57], [tile(13, 9), 33]],
  rocks: [8, 9, 10, 11, 12, 13].map((y) => tile(10, y)),
})

// Types from left to right and tiers downwards; above them the specials, each over its upgrades.
let next = 48
const FORMS = [3, 3, 3, 3, 3, 2, 2, 2, 2, 2, 2, 2, 2]
const showroom = made({
  wave: 25, gold: 3000, chances: 8,
  towers: [
    ...FORMS.flatMap((forms, i) => Array.from({ length: forms }, (_, step) => [tile(1 + (i % 7) * 2, (i < 7 ? 7 : 13) + step * 2), next++])),
    ...Array.from({ length: 48 }, (_, kind) => [tile(1 + Math.floor(kind / 6) * 2, 20 + (kind % 6) * 2), kind]),
  ],
})

// The mid game with one of every slate along the way through the maze, and tough walkers ready to start. Those that hit
// all in range come last, or nothing would get past them to the others.
const SLATE_ORDER = [4, 7, 3, 6, 0, 9, 5, 2, 8, 10, 11, 1]
const slates = (() => {
  const run = sim.start(middle.seed, { difficulty: NORMAL, extras: OPTION.SLATES })
  restore(run, { ...middle, wave: 26, placed: [], ready: true })
  const { points } = run.route()
  const coverage = run.coverage()
  const terrain = run.terrain().slice()
  const places = points.filter((point, i) => coverage[i] > 0 && [0, 1, 80, 81].every((part) => terrain[point + part] === 0))
  const laid = []
  SLATE_ORDER.forEach((which, i) => {
    const kind = FIRST_SLATE + which
    const far = (cell) => laid.every((other) => Math.hypot(cell % 80 - other % 80, Math.floor(cell / 80) - Math.floor(other / 80)) >= 3)
    const cell = places.slice(Math.floor((i * places.length) / SLATE_ORDER.length)).find((cell) => far(cell) && run.lay(kind, cell) === 0)
    if (cell === undefined || run.dev(Dev.Put, cell, kind) !== 0) throw new Error(`no place for slate ${kind}`)
    laid.push(cell)
  })
  const made = save(run, middle.seed)
  run.free()
  return made
})()

const scenarios = [
  ['early', 'Early maze', 'A few gems and the middle of a spiral', early],
  ['mid', 'Mid game', 'Half a spiral and the first specials', middle],
  ['craft', 'Crafting', 'Combine, downgrade, special and upgrade', craft],
  ['lives', 'Few lives', 'Fliers, and one life to lose', lost],
  ['boss', 'First boss', 'A Colossus that gets far', boss],
  ['spiral', 'Late game', 'The whole spiral, which most legs go through', spiral],
  ['boss2', 'Last boss', 'A tougher Colossus, on Hard', boss2],
  ['finale', 'Finale', 'The Endless One', finale],
  ['slates', 'Slates', 'One of every slate in the maze', slates],
  ['showroom', 'Showroom', 'Every tier and every special', showroom],
].map(([id, name, about, save]) => ({ id, name, about, save }))

for (const { id, save } of scenarios) {
  const run = sim.start(save.seed, { difficulty: save.difficulty, extras: save.options })
  const started = performance.now()
  const lost = restore(run, save)
  if (lost.length > 0) throw new Error(`${id} lost ${lost.join(', ')}`)
  const took = performance.now() - started
  console.log(`${id}: wave ${save.wave}, lives ${save.lives}, gold ${save.gold}, chances ${save.chances}, ${save.towers.length} gems (${save.towers.filter(([, kind]) => kind >= 48 && kind < FIRST_SLATE).length} special, ${save.towers.filter(([, kind]) => kind >= FIRST_SLATE).length} slates), ${save.rocks.length} rocks, route ${run.state().length / 10}, loads in ${took.toFixed(0)} ms`)
  run.free()
  if (id === 'craft' || id === 'showroom') continue
  for (const [who, end] of [['the bot', fight(save)], ['a skipped draft', fight(save, skip)]]) {
    console.log(`  ${who}: ${end.lost ? 'lost' : `${end.lives} lives left`}, ${end.killed} killed, the first got ${(end.far * 100).toFixed(0)}% of the way${save.wave > 50 ? `, score ${end.score}` : ''}`)
  }
}
const file = new URL('../web/src/scenarios.json', import.meta.url)
writeFileSync(file, `[\n${scenarios.map((one) => `  ${JSON.stringify(one)}`).join(',\n')}\n]\n`)
