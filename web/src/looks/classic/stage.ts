// What Classic draws on and hears from: the simulation, the view and its own picture. index.ts sets them before anything asks.
import type { Sim } from '../../sim'
import type { View } from '../../view'
import type { Stage } from '../../look'
import type { ClassicPicture } from './picture'

export let sim: Sim
export let view: View
export let picture: ClassicPicture

export function set(stage: Stage, own: ClassicPicture): void {
  ;({ sim, view } = stage)
  picture = own
}
