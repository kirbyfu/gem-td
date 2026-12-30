// Writes web/src/scenarios.json, the situations that the dev mode offers. The bot plays up to most of them, so that their
// boards are like those of real runs. Run it again when the rules or the kinds change: mise run scenarios
import { writeFileSync } from 'node:fs'
import { FIRST_SLATE, load, OPTION, PHASE } from './sim.mjs'
import { PLAN, playGame } from './bot.mjs'
import { SPIRAL } from './spiral.mjs'
import { capture, Dev, restore, ROCK } from '../web/src/save.ts'

const NORMAL = 1
const sim = await load()
const tile = (x, y) => y * 160 + x * 2

const save = (run, seed) => {
  const towers = run.towers().flatMap(({ cell, kind, damage, kills, priority, moves }) => [cell, kind, 0, 0, 0, damage, kills, 0, priority, 0, moves, 0])
  const state = run.state()
  return capture(seed, { ...state, options: state.extras }, run.cells(), towers, towers.length / 12)
}

/** The drafts of these waves in the bot's first run on Normal that `fits`. Without `endless` it can lose. */
function played(waves, fits, { plan = PLAN, endless = false } = {}) {
  for (let seed = 1; seed < 3000; seed++) {
    const run = sim.start(seed, { difficulty: NORMAL })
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

const [early, middle, boss, late, finale] = played([5, 15, 30, 50, 51], ([, { towers }], end) => end.phase === PHASE.OVER && towers.some(([, kind]) => kind >= 48))
  // A boss that gets through takes five.
  .map((save) => ({ ...save, lives: 10 }))
const [spiral] = played([38], ([{ towers }]) => towers.filter(([, kind]) => kind >= 48).length >= 7, { plan: SPIRAL, endless: true })
// A run that is lost in the wave that this is the draft of.
const lost = (() => {
  for (let seed = 1; ; seed++) {
    const run = sim.start(seed, { difficulty: NORMAL })
    let last
    const end = playGame(run, sim, (state) => { if (state.phase === PHASE.DRAFT) last = save(run, seed) })
    run.free()
    if (end.phase === PHASE.LOST && last.lives <= 2 && last.wave >= 15 && last.wave <= 30) return last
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
  ['early', 'Early maze', 'A few gems and the first rings', early],
  ['mid', 'Mid game', 'The maze takes shape', middle],
  ['craft', 'Crafting', 'Combine, downgrade, special and upgrade', craft],
  ['lives', 'Few lives', 'The bot lost this wave', lost],
  ['boss', 'First boss', 'A Colossus', boss],
  ['spiral', 'Late spiral', 'Narrow corridors that most legs share', spiral],
  ['boss2', 'Last boss', 'A tougher Colossus', late],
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
}
const file = new URL('../web/src/scenarios.json', import.meta.url)
writeFileSync(file, `[\n${scenarios.map((one) => `  ${JSON.stringify(one)}`).join(',\n')}\n]\n`)
