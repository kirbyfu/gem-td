// Which gems speed up or strengthen which: marks on the board for a gem being placed or hovered, or for a buff source pointed at in the panel.
import { on, sim, view } from './game'
import { onPreview } from './preview'
import { only, onSelect } from './selection'
import type { Reached } from './sim'
import type { AuraSort } from './view'

const sortOf = (kind: number): AuraSort => (sim.kinds[kind]!.haste > 0 ? 'speed' : 'damage')
const reachOf = (anchor: number, kind: number): Reached[] => {
  const { haste, might } = sim.kinds[kind]!
  return haste > 0 || might > 0 ? sim.reach(anchor, kind) : []
}

let aimed: { anchor: number; kind: number } | undefined
let source: { anchor: number; sort: AuraSort } | undefined

/** Whether a multi-gem plan is shown on the board, which must not be mixed with aura rings. */
const hasPlan = (): boolean => (view.plan?.used.length ?? 0) > 1

function draw(): void {
  if (source) {
    // One quiet ring on the buff's source, no arrow: `reached` draws a ring without a link.
    view.aura = { anchor: only(), sources: [], reached: [{ anchor: source.anchor, covered: false }], sort: source.sort }
    return
  }
  if (aimed && !hasPlan()) {
    const reached = reachOf(aimed.anchor, aimed.kind)
    view.aura = reached.length > 0 ? { ...aimed, sources: [], reached, sort: sortOf(aimed.kind) } : undefined
    return
  }
  view.aura = undefined
}

const gems = (count: number): string => `${count} ${count === 1 ? 'gem' : 'gems'}`

/** Marks the source of one buff from the panel's list, or with -1 stops that. */
export function pointBuff(anchor: number, sort: AuraSort = 'speed'): void {
  if (anchor < 0 && !source) return
  if (source && source.anchor === anchor && source.sort === sort) return
  source = anchor < 0 ? undefined : { anchor, sort }
  draw()
}

/** Shows whom a gem of this kind would reach from a place, or with -1 stops that. Answers it in words, if it has an aura. */
export function aimAura(anchor: number, kind = -1): string {
  if (anchor < 0 && !aimed) return ''
  aimed = anchor < 0 ? undefined : { anchor, kind }
  draw()
  if (!aimed) return ''
  const { haste, might } = sim.kinds[kind]!
  return haste > 0 || might > 0 ? `, reaches ${gems(reachOf(anchor, kind).length)}` : ''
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
onPreview(draw)
onSelect(() => {
  source = undefined
  draw()
})
