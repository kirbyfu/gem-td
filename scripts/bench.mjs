// Times the simulation through wasm at the design's limits: a tick with 150 towers, 500 creatures and 1000 shots in
// flight, and working out the route. Usage: node scripts/bench.mjs [ticks]
import { load, COMMAND, OPTION } from './sim.mjs'
import { PLAN, playGame } from './bot.mjs'

const BUDGET = 1
const ticks = Number(process.argv[2] ?? 3000)
const sim = await load()

const report = (name, times) => {
  times.sort((a, b) => a - b)
  const at = (share) => times[Math.min(times.length - 1, Math.floor(times.length * share))]
  const verdict = at(0.99) < BUDGET ? 'ok' : 'OVER BUDGET'
  console.log(`${name}: median ${at(0.5).toFixed(3)} ms, p99 ${at(0.99).toFixed(3)} ms, most ${times.at(-1).toFixed(3)} ms (budget ${BUDGET} ms: ${verdict})`)
}

const time = (count, warmUp, work, before = () => {}) => {
  const times = []
  for (let i = 0; i < warmUp + count; i++) {
    before()
    const start = performance.now()
    work()
    if (i >= warmUp) times.push(performance.now() - start)
  }
  return times
}

for (const [name, extras] of [['tick', 0], ['tick with 30 slates among the towers', OPTION.SLATES]]) {
  const run = sim.start(1, { extras })
  // Topping up isn't timed; it replaces the shots and creatures that the last tick used up.
  const tick = time(ticks, 300, () => run.tick(1), () => {
    run.events()
    run.stress(150, 500, 1000)
  })
  console.log(`stress: ${run.towers().length} towers, ${run.state().alive} creatures, ${run.shots().length} shots after the last tick`)
  report(name, tick)
  run.free()
}

const empty = sim.start(1)
const straight = empty.route().points[12]
report('route, empty board', time(1000, 200, () => empty.route(COMMAND.PLACE, straight)))
empty.free()

const maze = sim.start(1, { difficulty: 0 })
playGame(maze, sim, () => {}, 30)
const anchor = PLAN.find((cell) => maze.route(COMMAND.PLACE, cell).code === 0)
report(`route, the bot's maze of ${maze.state().length / 10} tiles after wave 30`, time(1000, 200, () => maze.route(COMMAND.PLACE, anchor)))
maze.free()
