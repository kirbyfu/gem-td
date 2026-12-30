// Writes web/src/scenarios.json, the situations that the dev mode offers. The bot plays up to most of them in the
// spiral maze, so that their boards are like those of real runs. Run it again when the rules or the kinds change: mise run scenarios
import { writeFileSync } from 'node:fs'
import { COMMAND, FIRST_SLATE, load, OPTION, PHASE, roundName } from './sim.mjs'
import { placeNext, playGame, playRound } from './bot.mjs'
import { SPIRAL, WIDE_SPIRAL } from './spiral.mjs'
import { capture, Dev, restore, ROCK } from '../web/src/save.ts'

const NORMAL = 1
const HARD = 2
const EXTREME = 3
const sim = await load()
const tile = (x, y) => y * 160 + x * 2

/** With the history of the run if it was really played. Without one the results count from the scene's wave. */
const save = (run, seed, history = run.stats()) => {
  const towers = run.towers().flatMap(({ cell, kind, damage, kills, priority, moves }) => [cell, kind, 0, 0, 0, damage, kills, 0, priority, 0, moves, 0])
  const state = run.state()
  return capture(seed, { ...state, options: state.extras }, run.cells(), towers, towers.length / 12, history)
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
  const towers = run.towers()
  run.free()
  return { lost: phase === PHASE.LOST, lives, killed: kills - save.kills, far: 1 - left / length, score, towers }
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
function played(waves, fits, { from = 1, difficulty = NORMAL, endless = false, plan = SPIRAL } = {}) {
  for (let seed = from; seed < from + 3000; seed++) {
    const run = sim.start(seed, { difficulty })
    if (endless) run.dev(Dev.Endless, 0, 1)
    const saves = []
    playGame(run, sim, (state) => { if (state.phase === PHASE.DRAFT && waves.includes(state.wave + 1)) saves.push(save(run, seed)) }, Math.max(...waves), plan)
    const end = run.state()
    run.free()
    if (saves.length === waves.length && fits(saves, end)) return saves
  }
  throw new Error('no seed will do')
}

/** A board written out by hand. */
function made({ wave, gold, chances, lives = 15, hand, towers, rocks = [] }) {
  const run = sim.start(1, { difficulty: NORMAL })
  const code = (answer) => { if (answer !== 0) throw new Error(`refused: ${answer}`) }
  code(run.dev(Dev.Draft, 0, wave))
  code(run.dev(Dev.Chances, 0, chances))
  code(run.dev(Dev.Gold, 0, gold))
  code(run.dev(Dev.Lives, 0, lives))
  for (const [cell, kind] of towers) code(run.dev(Dev.Put, cell, kind))
  for (const cell of rocks) code(run.dev(Dev.Put, cell, ROCK))
  hand?.forEach((kind, slot) => code(run.dev(Dev.Hand, slot, kind)))
  const made = save(run, 1, null)
  run.free()
  return made
}

const specials = ({ towers }) => towers.filter(([, kind]) => kind >= 48).length
/** Nobody gets through, but not by much. */
const tense = ([save]) => { const { far, lives } = fight(save); return far > 0.6 && lives === save.lives }

// One run from its first pieces to the finale. These are rounds: the boss is the 31st, and later waves come one after their number.
const [early, middle, spiral, finale] = played([5, 15, 39, 52], ([, , late, last], end) => end.phase === PHASE.OVER && specials(late) >= 6 && specials(last) >= 11, { from: 4 })
// It gets past a few waystones, each of which costs a life, but not to the end.
const [boss] = played([31], ([save]) => { const { lives, killed } = fight(save); return killed === 1 && save.lives - lives >= 2 && save.lives - lives <= 4 }, { from: 37 })

const [last] = played([51], (saves) => specials(saves[0]) >= 7 && tense(saves), { from: 4, difficulty: HARD, endless: true })
// Twenty instead of ten, of which some get through.

const [horde] = played([42], ([save]) => { const { lives } = fight(save); return specials(save) >= 6 && save.lives > lives && save.lives - lives <= 8 }, { from: 37, difficulty: EXTREME, endless: true })
// The draft of the wave in which a run with one life left was lost. Another choice wins it, but doing nothing doesn't.
const lost = (() => {
  for (let seed = 630; ; seed++) {
    const run = sim.start(seed, { difficulty: NORMAL })
    let last
    const end = playGame(run, sim, (state) => { if (state.phase === PHASE.DRAFT) last = save(run, seed) }, Infinity, SPIRAL)
    run.free()
    if (end.phase !== PHASE.LOST || last.lives > 1 || last.wave <= 15 || !fight(last, skip).lost) continue
    const lost = last.hand.filter((_, slot) => fight(last, keep(slot)).lost).length
    if (lost > 0 && lost < 5) return last
  }
})()

// The hand has two alike to combine or downgrade and a whole Silver; the board a Jade to make and specials to upgrade.
const craft = made({
  wave: 12, gold: 600, chances: 3, hand: [31, 31, 42, 12, 36],
  towers: [[tile(12, 6), 21], [tile(14, 6), 26], [tile(17, 6), 37], [tile(12, 2), 51], [tile(17, 2), 48], [tile(17, 9), 57], [tile(13, 9), 33]],
  rocks: [8, 9, 10, 11, 12, 13].map((y) => tile(10, y)),
})

// Types from left to right and tiers downwards; above them the specials, each over its upgrades.
let next = 48
const FORMS = [3, 3, 3, 3, 3, 2, 2, 2, 2, 2, 2, 2, 2, 1]
const showroom = made({
  wave: 25, gold: 3000, chances: 8,
  towers: [
    ...FORMS.flatMap((forms, i) => Array.from({ length: forms }, (_, step) => [tile(1 + (i % 7) * 2, (i < 7 ? 7 : 13) + step * 2), next++])),
    ...Array.from({ length: 48 }, (_, kind) => [tile(1 + Math.floor(kind / 6) * 2, 20 + (kind % 6) * 2), kind]),
  ],
})

// The late board with Perfects of four types among its gems, one of them twice, and one of a fifth in the hand.
const PERFECTS = [10, 34, 16, 28, 34]
const stone = (() => {
  const { rocks, towers, stats, ...rest } = spiral
  const [x, y] = [46, 28]
  const near = [...rocks].sort((a, b) => Math.hypot(a % 80 - x, Math.floor(a / 80) - y) - Math.hypot(b % 80 - x, Math.floor(b / 80) - y)).slice(0, PERFECTS.length)
  return {
    ...rest, hand: [18, 22, 7, 24, 0], rocks: rocks.filter((cell) => !near.includes(cell)), stats,
    towers: [...towers.filter(([, kind]) => kind >= 48 || kind % 6 !== 4), ...near.map((cell, i) => [cell, PERFECTS[i], 4 + i * 3])],
  }
})()

// One of every slate in the corridors of a spiral that is wide enough for them, and tough walkers ready to start. Those
// that hit all in range come last, or nothing would get past them to the others.
const SLATE_ORDER = [4, 7, 3, 6, 0, 9, 5, 2, 8, 10, 11, 1]
/** Cells between two slates at least, so that each is clear of the others. */
const APART = 4
/** Every slate takes the gem of its round, and a combined one those of two: of 25 rounds that leaves nine with a gem. */
const ROUNDS = 25
const GEMS_FROM = ROUNDS - 8 - 4 * 2
const withSlates = ([before, { rocks, towers, ...rest }]) => {
  const run = sim.start(rest.seed, { difficulty: NORMAL, extras: OPTION.SLATES })
  const gems = before.towers.map(([cell]) => cell)
  restore(run, { ...rest, towers: before.towers, rocks: [...rocks, ...towers.map(([cell]) => cell)].filter((cell) => !gems.includes(cell)), ready: true })
  const cells = run.cells().slice()
  const wall = (cell) => (cells[cell] & 15) !== 0
  // Where a slate fills a corridor from wall to wall, in the order in which creatures come by.
  const across = (cell) => [[-1, 79, 2, 82], [-80, -79, 160, 161]].some((beside) => beside.every((step) => wall(cell + step)))
  const places = [...new Set(run.route().points.flatMap((point) => [0, -1, -80, -81].map((step) => point + step)))].filter((cell) => across(cell) && run.lay(FIRST_SLATE, cell) === 0)
  const laid = []
  SLATE_ORDER.forEach((which, i) => {
    const kind = FIRST_SLATE + which
    const far = (cell) => laid.every((other) => Math.hypot(cell % 80 - other % 80, Math.floor(cell / 80) - Math.floor(other / 80)) >= APART)
    const from = Math.floor((i * places.length) / SLATE_ORDER.length)
    const cell = [...places.slice(from), ...places.slice(0, from)].find((cell) => far(cell) && run.lay(kind, cell) === 0)
    if (cell === undefined || run.dev(Dev.Put, cell, kind) !== 0) throw new Error(`no place for slate ${kind}`)
    laid.push(cell)
  })
  const made = save(run, rest.seed, null)
  run.free()
  return made
}
/** Most slates have something to do, and nobody gets through. */
const busy = (save) => {
  const { lives, towers } = fight(save)
  return lives === save.lives && towers.filter(({ kind, damage }) => kind >= FIRST_SLATE && damage > 0).length >= 11
}
const slates = withSlates(played([GEMS_FROM + 1, ROUNDS + 1], (saves) => busy(withSlates(saves)), { from: 22, plan: WIDE_SPIRAL }))

const scenarios = [
  ['early', 'Early maze', 'A few gems and the middle of a spiral', early],
  ['mid', 'Mid game', 'Half a spiral and the first specials', middle],
  ['craft', 'Crafting', 'Combine, downgrade, special and upgrade', craft],
  ['stone', 'Stone of God', 'Perfect gems of four types, and a fifth in the hand', stone],
  ['lives', 'Few lives', 'One life to lose, and a choice that saves it', lost],
  ['boss', 'The boss', 'A Colossus that costs a life at every waystone', boss],
  ['spiral', 'Late game', 'The whole spiral, which most legs go through', spiral],
  ['horde', 'A horde', 'Twenty at once, on Extreme', horde],
  ['last', 'Last wave', 'The toughest wave, on Hard', last],
  ['finale', 'Finale', 'The Endless One', finale],
  ['slates', 'Slates', 'One of every slate in the corridors', slates],
  ['showroom', 'Showroom', 'Every tier and every special', showroom],
].map(([id, name, about, save]) => ({ id, name, about, save }))

for (const { id, save } of scenarios) {
  const run = sim.start(save.seed, { difficulty: save.difficulty, extras: save.options })
  const started = performance.now()
  const lost = restore(run, save)
  if (lost.length > 0) throw new Error(`${id} lost ${lost.join(', ')}`)
  const took = performance.now() - started
  console.log(`${id}: ${roundName(save.wave)}, seed ${save.seed}, lives ${save.lives}, gold ${save.gold}, chances ${save.chances}, ${save.towers.length} gems (${save.towers.filter(([, kind]) => kind >= 48 && kind < FIRST_SLATE).length} special, ${save.towers.filter(([, kind]) => kind >= FIRST_SLATE).length} slates), ${save.rocks.length} rocks, route ${run.state().length / 10}, loads in ${took.toFixed(0)} ms`)
  run.free()
  if (id === 'craft' || id === 'showroom') continue
  for (const [who, end] of [['the bot', fight(save)], ['a skipped draft', fight(save, skip)]]) {
    console.log(`  ${who}: ${end.lost ? 'lost' : `${end.lives} lives left`}, ${end.killed} killed, the first got ${(end.far * 100).toFixed(0)}% of the way${save.wave > 51 ? `, score ${end.score}` : ''}`)
  }
}
const file = new URL('../web/src/scenarios.json', import.meta.url)
writeFileSync(file, `[\n${scenarios.map((one) => `  ${JSON.stringify(one)}`).join(',\n')}\n]\n`)
