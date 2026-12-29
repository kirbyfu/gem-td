// Plays two whole games through the wasm and checks that they are identical; prints how long the work takes.
import assert from 'node:assert/strict'
import { load, COMMAND } from './sim.mjs'
import { playGame } from './bot.mjs'

const sim = await load()
const seed = Number(process.argv[2] ?? 7)

const runs = [1, 2].map(() => {
  const run = sim.start(seed)
  const log = []
  const end = playGame(run, (state) => log.push(state))
  const events = run.events()
  run.free()
  return { end, log, events }
})
assert.deepEqual(runs[0], runs[1], 'the same seed and commands gave two different runs')
for (const s of runs[0].log) console.log(`wave ${s.wave}: lives ${s.lives}, gold ${s.gold}, level ${s.level}, route ${s.length / 10}`)

const run = sim.start(seed)
const before = performance.now()
playGame(sim.start(seed))
const wholeGame = performance.now() - before
const cell = run.route().points[12]
const started = performance.now()
for (let i = 0; i < 1000; i++) run.route(COMMAND.PLACE, cell)
const route = (performance.now() - started) / 1000
console.log(`smoke ok: ${sim.bytes} byte wasm, ${runs[0].end.tick} ticks, whole game in ${wholeGame.toFixed(0)} ms with the bot, route recompute ${route.toFixed(3)} ms`)
