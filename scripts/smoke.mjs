// Plays the same whole game twice through the wasm, checks that they are identical and that every buffer makes
// sense. Usage: node scripts/smoke.mjs [seed]
import assert from 'node:assert/strict'
import { load, COMMAND, FIRST_SLATE, NONE, PHASE } from './sim.mjs'
import { playGame } from './bot.mjs'

const KINDS = 91
const sim = await load()
const seed = Number(process.argv[2] ?? 1)

const recipes = sim.recipes()
assert.equal(recipes.length, 13)
for (const { result, from } of recipes) assert.ok(result >= 48 && result < FIRST_SLATE && from.length >= 3)
const slates = sim.slates()
assert.deepEqual(slates.map(({ result }) => result), Array.from({ length: 12 }, (_, i) => FIRST_SLATE + i))
for (let kind = 0; kind < KINDS; kind++) assert.ok(sim.kind(kind).every(Number.isFinite))

/** What the host reads, checked against each other. Only while drafting: nothing else has cells that aren't rocks or towers. */
function check(run) {
  const state = run.state()
  const cells = run.cells().slice()
  const towers = run.towers()
  assert.equal(cells.filter((cell) => (cell & 15) === 3).length, towers.length * 4)
  for (const tower of towers) {
    assert.equal(cells[tower.cell] & 0xffff, 3 | (tower.kind << 8))
    const options = run.options(tower.cell)
    assert.equal(options.keep, false)
    assert.equal(options.upgrade === NONE, options.price === 0)
  }
  const { points } = run.route()
  assert.equal(run.coverage().length, points.length)
  assert.equal(run.recipeState().length, recipes.length)
  if (state.phase === PHASE.DRAFT) assert.equal(state.wave + 1 > state.waves, run.wave(state.wave + 1).health === 0)
}

const runs = [1, 2].map(() => {
  const run = sim.start(seed, { difficulty: 0 })
  const log = []
  const end = playGame(run, sim, (state) => {
    log.push({ ...state, towers: run.towers() })
    if (state.wave % 5 === 0) check(run)
  })
  const events = run.events()
  run.free()
  return { end, log, events }
})
assert.deepEqual(runs[0], runs[1], 'the same seed and commands gave two different runs')
for (const s of runs[0].log.filter(({ wave }) => wave % 5 === 0 || wave === 51)) {
  const specials = s.towers.filter((tower) => tower.kind >= 48).length
  console.log(`wave ${s.wave}: lives ${s.lives}, gold ${s.gold}, level ${s.level}, route ${s.length / 10}, ${s.towers.length} towers, ${specials} special`)
}

const run = sim.start(seed)
const cell = run.route().points[12]
const started = performance.now()
for (let i = 0; i < 1000; i++) run.route(COMMAND.PLACE, cell)
const route = (performance.now() - started) / 1000
run.free()
const { end } = runs[0]
if (end.phase === PHASE.OVER) assert.ok(end.score > 0)
console.log(`smoke ok: ${sim.bytes} byte wasm, ${end.tick} ticks, ended in phase ${end.phase} with score ${end.score}, route recompute ${route.toFixed(3)} ms`)
