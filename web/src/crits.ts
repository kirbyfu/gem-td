// How big a critical hit is, by which a look shows and sounds it.
import { on, sim } from './game'
import { Event, EVENT } from './sim'

/** Added to the force of a blow that kills. */
const KILL = 0.17

/** What a hit that isn't critical deals on average of late. */
let usual = 0

on('start', () => (usual = 0))
export function hit(damage: number): void { usual = usual === 0 ? damage : usual + (damage - usual) * 0.03 }

/**
 * How big a critical hit is, 0 to 1: by what it multiplies damage with, and by how far it is above what is usual. The
 * second counts for less when the first is low, so that a double hit stays a snap beside weak gems.
 */
export function forceOf(kind: number, damage: number, kill: boolean): number {
  const share = (n: number): number => Math.max(0, Math.min(1, n))
  const multiple = share((Math.log2(sim.kinds[kind]!.crit) - 1) / 2)
  const above = share((Math.log2(damage / Math.max(usual, 1)) - 1) / 3)
  return Math.min(1, multiple * 0.6 + above * (0.19 + 0.26 * multiple) + (kill ? KILL : 0))
}

/** Whether the hit at event `i` killed: its death follows at once. */
export function kills(all: Float32Array, count: number, i: number): boolean {
  const id = all[i * EVENT + 7]!
  for (let j = i + 1; j < count; j++) {
    const event = all[j * EVENT]
    if (event === Event.Died) return all[j * EVENT + 7] === id
    if (event === Event.Hit || event === Event.Fired) return false
  }
  return false
}
