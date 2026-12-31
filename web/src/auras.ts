// Which gems speed up or strengthen which: marks on the board for the selected gem, or for one about to be placed.
import { isGem, kindAt, on, sim, view } from './game'
import { only, onSelect } from './selection'
import type { Reached } from './sim'
import type { AuraSort } from './view'

const sortOf = (kind: number): AuraSort => (sim.kinds[kind]!.haste > 0 ? 'speed' : 'damage')
const reachOf = (anchor: number, kind: number): Reached[] => {
  const { haste, might } = sim.kinds[kind]!
  return haste > 0 || might > 0 ? sim.reach(anchor, kind) : []
}

let aimed: { anchor: number; kind: number } | undefined

function draw(): void {
  const anchor = only()
  if (aimed) view.aura = { ...aimed, sources: [], reached: reachOf(aimed.anchor, aimed.kind), sort: sortOf(aimed.kind) }
  else if (isGem(anchor)) {
    const { hasteFrom, rushFrom, mightFrom, slateHasteFrom, slateMightFrom, blessingFrom } = sim.buffs(anchor)
    const kind = kindAt(anchor)
    const sources = ([
      { anchor: hasteFrom, sort: 'speed' }, { anchor: rushFrom, sort: 'speed' }, { anchor: slateHasteFrom, sort: 'speed' }, { anchor: mightFrom, sort: 'damage' }, { anchor: slateMightFrom, sort: 'damage' }, { anchor: blessingFrom, sort: 'damage' },
    ] satisfies { anchor: number; sort: AuraSort }[]).filter((source) => source.anchor >= 0)
    view.aura = { anchor, sources, reached: reachOf(anchor, kind), sort: sortOf(kind) }
  } else view.aura = undefined
}

const gems = (count: number): string => `${count} ${count === 1 ? 'gem' : 'gems'}`

/** Shows whom a gem of this kind would reach from a place, or with -1 stops that. Answers it in words, if it has an aura. */
export function aimAura(anchor: number, kind = -1): string {
  if (anchor < 0 && !aimed) return ''
  aimed = anchor < 0 ? undefined : { anchor, kind }
  draw()
  if (!aimed) return ''
  const { haste, might } = sim.kinds[kind]!
  return haste > 0 || might > 0 ? `, reaches ${gems(view.aura!.reached.length)}` : ''
}

/** The same for a gem on the board, as a sentence. */
export function reachWords(anchor: number, kind: number, drafted: boolean): string {
  const { haste, might } = sim.kinds[kind]!
  if (haste === 0 && might === 0) return ''
  const reached = reachOf(anchor, kind)
  const covered = reached.filter((one) => one.covered).length
  return `Its aura ${drafted ? 'would reach' : 'reaches'} ${reached.length === 0 ? 'no other gem' : gems(reached.length)}${
    covered === 0 ? '' : covered === reached.length ? ', but all have as much from others' : `, ${covered} of them already ${covered === 1 ? 'has' : 'have'} as much from others`}.`
}

on('refresh', draw)
onSelect(draw)
