// The route by the damage it gets, so that holes stand out.
import { $, number } from './dom'
import { game, look, on, sim } from './game'

on('refresh', () => {
  $('legend').hidden = !game.coverage
  if (!game.coverage) return look.picture.showCoverage(undefined)
  const damage = sim.coverage()
  const most = damage.reduce((max, value) => Math.max(max, value), 0)
  look.picture.showCoverage({ route: sim.route(), damage, most })
  $('legend').innerHTML = `<b>Damage a second to ground creatures</b><span><i></i>none</span><span><i class="wide"></i>up to ${number(most)}</span>`
})
