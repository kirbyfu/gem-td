// Plays the bot over many seeds in several threads and prints how the runs end.
// Usage: node scripts/balance.mjs [runs] [difficulty] [slates] [spiral|guide-spiral|guide-zigzag]
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { load, DIFFICULTY, FIRST_SLATE, OPTION, PHASE, ROUNDS, roundName } from './sim.mjs'
import { PLAN, playGame } from './bot.mjs'
import { SPIRAL } from './spiral.mjs'
import { GUIDE_SPIRAL, GUIDE_ZIGZAG } from './mazes.mjs'

const MOST_THREADS = 6
const PLANS = {
  spiral: ['in the old spiral maze', SPIRAL],
  'guide-spiral': ['in the guide spiral maze', GUIDE_SPIRAL],
  'guide-zigzag': ['in the guide zigzag maze', GUIDE_ZIGZAG],
}

if (isMainThread) {
  const runs = Number(process.argv[2] ?? 30)
  const difficulty = Number(process.argv[3] ?? 1)
  const extras = process.argv.includes('slates') ? OPTION.SLATES : 0
  const maze = Object.keys(PLANS).find((name) => process.argv.includes(name)) ?? ''
  if (!(runs >= 1) || !DIFFICULTY[difficulty]) throw new Error('usage: balance.mjs [runs] [difficulty 0 to 5] [slates] [spiral|guide-spiral|guide-zigzag]')
  const threads = Math.min(MOST_THREADS, availableParallelism(), runs)
  const started = performance.now()
  const parts = await Promise.all(Array.from({ length: threads }, (_, first) => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { first, threads, runs, difficulty, extras, maze } })
    worker.once('message', resolve)
    worker.once('error', reject)
  })))
  if (extras) console.log('with slates')
  if (maze) console.log(PLANS[maze][0])
  print(parts.flat(), difficulty, (performance.now() - started) / 1000)
} else {
  const { first, threads, runs, difficulty, extras, maze } = workerData
  const sim = await load()
  const plan = maze ? PLANS[maze][1] : PLAN
  const ends = []
  for (let seed = first + 1; seed <= runs; seed += threads) {
    const run = sim.start(seed, { difficulty, extras })
    let before = run.state().lives
    const lost = []
    const end = playGame(run, sim, (state) => {
      lost[state.wave] = before - state.lives
      before = state.lives
    }, Infinity, plan)
    ends.push({ ...end, lost, towers: run.towers().length, specials: run.towers().filter((tower) => tower.kind >= 48 && tower.kind < FIRST_SLATE).length, slates: run.towers().filter((tower) => tower.kind >= FIRST_SLATE).length })
    run.free()
  }
  parentPort.postMessage(ends)
}

function print(ends, difficulty, seconds) {
  const sorted = (list) => [...list].sort((a, b) => a - b)
  const spread = (list) => {
    const s = sorted(list)
    const at = (share) => Math.round(s[Math.floor((s.length - 1) * share)]).toLocaleString('en')
    return s.length === 0 ? 'none' : `${at(0)} to ${at(1)}, median ${at(0.5)}`
  }
  const won = ends.filter((end) => end.phase === PHASE.OVER)
  const lostAt = sorted(ends.filter((end) => end.phase === PHASE.LOST).map((end) => end.wave)).map(roundName)
  const past = (wave) => `${Math.round((100 * ends.filter((end) => end.phase === PHASE.OVER || end.number > wave).length) / ends.length)}%`
  const leaks = Array.from({ length: ROUNDS }, (_, i) => ends.reduce((sum, end) => sum + (end.lost[i + 1] ?? 0), 0) / ends.length)
  console.log(`${DIFFICULTY[difficulty]}, ${ends.length} runs in ${seconds.toFixed(1)} s: finished ${won.length} (${past(50)})`)
  console.log(`got past wave 10: ${past(10)}, 20: ${past(20)}, 30: ${past(30)}, 40: ${past(40)}`)
  console.log(`lost at wave: ${lostAt.join(', ') || 'none'}`)
  console.log(`lives lost per run by wave: ${leaks.map((n, i) => [i + 1, n]).filter(([, n]) => n >= 0.05).map(([wave, n]) => `${roundName(wave)}: ${n.toFixed(1)}`).join(', ') || 'none'}`)
  console.log(`lives left when finished: ${spread(won.map((end) => end.lives))}`)
  console.log(`gold left: ${spread(ends.map((end) => end.gold))}`)
  console.log(`towers at the end: ${spread(ends.map((end) => end.towers))}; specials: ${spread(ends.map((end) => end.specials))}; slates: ${spread(ends.map((end) => end.slates))}`)
  console.log(`finale scores: ${spread(won.map((end) => end.score))}`)
}
