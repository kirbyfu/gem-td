// Plays the same whole game twice through the wasm, checks that they are identical and that every buffer makes
// sense. Then plays runs that are put away and gone on with. Usage: node scripts/smoke.mjs [seed]
import assert from 'node:assert/strict'
import { load, COMMAND, FIRST_SLATE, NONE, PHASE, ROUNDS, roundName } from './sim.mjs'
import { playGame } from './bot.mjs'
import { continued } from './continued.mjs'

const KINDS = 92
/** The dev command for lives that aren't lost. */
const ENDLESS = 110
const sim = await load()
const seed = Number(process.argv[2] ?? 1)

const recipes = sim.recipes()
assert.equal(recipes.length, 14)
for (const { result, from, types } of recipes) assert.ok(result >= 48 && result < FIRST_SLATE && from.length + types >= 3)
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

/** The figures for the end of a run, against the rest of its state. */
function checkEnd(run) {
  const state = run.state()
  const s = run.stats()
  const earned = s[2] + s[3] + s[4]
  assert.equal(s[1] + earned - s[5] - s[6], state.gold)
  const ofWaves = (what) => Array.from({ length: ROUNDS }, (_, i) => s[21 + i * 3 + what]).reduce((a, b) => a + b, 0)
  assert.equal(ofWaves(0), earned)
  assert.equal(15 - ofWaves(1), state.lives)
  const { damage, points } = run.scored()
  const dealt = run.dealt()
  assert.ok(Math.abs(dealt.reduce((sum, one) => sum + one.finale, 0) - damage) < 0.001)
  assert.equal(Math.floor(points), state.score)
  assert.ok(Math.abs(damage - points) < 0.001)
  assert.deepEqual(dealt.map(({ cell, kind, level }) => [cell, kind, level]), run.towers().map(({ cell, kind, level }) => [cell, kind, level]))
  return s
}

const runs = [1, 2].map(() => {
  const run = sim.start(seed, { difficulty: 0 })
  // The bot seldom gets to the finale by itself, and that has to be played too.
  run.dev(ENDLESS, 0, 1)
  const log = []
  const end = playGame(run, sim, (state) => {
    log.push({ ...state, towers: run.towers() })
    if (state.wave % 5 === 0) check(run)
  })
  const events = run.events()
  const stats = checkEnd(run)
  run.free()
  return { end, log, events, stats }
})
assert.deepEqual(runs[0], runs[1], 'the same seed and commands gave two different runs')
for (const s of runs[0].log.filter(({ wave }) => wave % 5 === 0 || wave >= ROUNDS - 1)) {
  const specials = s.towers.filter((tower) => tower.kind >= 48).length
  console.log(`${roundName(s.wave)}: lives ${s.lives}, gold ${s.gold}, level ${s.level}, route ${s.length / 10}, ${s.towers.length} towers, ${specials} special`)
}

const run = sim.start(seed)
const cell = run.route().points[12]
const started = performance.now()
for (let i = 0; i < 1000; i++) run.route(COMMAND.PLACE, cell)
const route = (performance.now() - started) / 1000
run.free()
continued(sim)
const { end } = runs[0]
assert.ok(end.phase === PHASE.OVER && end.score > 0)
console.log(`smoke ok: ${sim.bytes} byte wasm, ${end.tick} ticks, ended in phase ${end.phase} with score ${end.score}, route recompute ${route.toFixed(3)} ms`)
