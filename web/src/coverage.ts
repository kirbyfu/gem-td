// The route tinted by the damage it gets, so that holes stand out.
import * as THREE from 'three/webgpu'
import { $, number } from './dom'
import { game, on, sim, view } from './game'

/** From no damage to the most, dark red to light. The first is only for places that nothing reaches. */
const STEPS = ['#ff2f3f', '#b4541e', '#d9962a', '#d8d24a', '#7fe08a', '#c9fff0']
const colors = STEPS.map((hex) => new THREE.Color(hex))
const mixed = new THREE.Color()

on('refresh', () => {
  view.coverage.mesh.visible = game.coverage
  $('legend').hidden = !game.coverage
  if (!game.coverage) return
  const damage = sim.coverage()
  const most = damage.reduce((max, value) => Math.max(max, value), 0)
  view.coverage.set(sim.route(), view.where, undefined, (point) => {
    const value = damage[point]!
    if (value <= 0 || most === 0) return colors[0]!
    const at = 1 + (value / most) * (STEPS.length - 2)
    const step = Math.min(Math.floor(at), STEPS.length - 2)
    return mixed.copy(colors[step]!).lerp(colors[step + 1]!, at - step)
  })
  $('legend').innerHTML = `<b>Damage a second to ground creatures</b><span><i style="background:${STEPS[0]}"></i>none</span>`
    + `<span><i class="wide" style="background:linear-gradient(90deg, ${STEPS.slice(1).join(', ')})"></i>up to ${number(most)}</span>`
})
