// Plays the bot over many seeds and prints how the runs end. Usage: node scripts/balance.mjs [runs]
import { load, PHASE } from './sim.mjs'
import { playGame } from './bot.mjs'

const runs = Number(process.argv[2] ?? 30)
const sim = await load()
const leaks = []
const losses = []
let won = 0
let lives = 0
for (let seed = 1; seed <= runs; seed++) {
  const run = sim.start(seed)
  let before = run.state().lives
  const end = playGame(run, (s) => {
    leaks[s.wave] = (leaks[s.wave] ?? 0) + before - s.lives
    before = s.lives
  })
  if (end.phase === PHASE.WON) {
    won++
    lives += end.lives
  } else losses.push(end.wave)
  run.free()
}
console.log(`won ${won} of ${runs}, with ${(lives / Math.max(won, 1)).toFixed(1)} lives left on average`)
console.log(`lives lost per run by wave: ${leaks.slice(1).map((n, i) => `${i + 1}: ${(n / runs).toFixed(1)}`).join(', ')}`)
console.log(`lost at wave: ${losses.sort((a, b) => a - b).join(', ') || 'none'}`)
