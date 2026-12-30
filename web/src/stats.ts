// What a gem does, as names and values, and what others add to that. The simulation works the numbers out.
import { COLOURS, kindName } from './content'
import { dot } from './dom'
import { game } from './game'
import { iconOf } from './icons'
import { kindOf, type Buffs, type Kind } from './sim'

export const percent = (share: number): string => `${Math.round(share * 1000) / 10}%`
const whole = (share: number): string => `+${Math.round(share * 100)}%`
const short = (n: number): string => String(Math.round(n * 100) / 100)
/** Damage with buffs: tenths only matter while it is small. */
const amount = (n: number): string => String(n < 20 ? Math.round(n * 10) / 10 : Math.round(n))
const SOME = 0.0005

/** What a kind does, in a fixed order; with `now` as the gem on the board does it, buffs and all. */
export function statsOf(k: Kind, now?: Buffs): Map<string, string> {
  const rows = new Map<string, string>()
  const stronger = now !== undefined && now.power > SOME
  /** A value that buffs raise, and by how much. */
  const raised = (base: string, value: string): string => (stronger ? `<b class="raised">${value}</b> <em>${whole(now.power)}</em>` : base)
  const range = (low: number, high: number, tell: (n: number) => string): string => (low === high ? tell(low) : `${tell(low)}–${tell(high)}`)
  if (k.burn > 0) rows.set('Burns', `${raised(`${k.burn}`, amount(now?.burn ?? 0))} a second`)
  if (k.cooldown > 0) {
    rows.set('Damage', raised(range(k.low, k.high, String), range(now?.low ?? 0, now?.high ?? 0, amount)))
    const faster = now !== undefined && now.haste > SOME
    rows.set('Attacks', faster ? `<b class="raised">${short(now.attacks)}</b> a second <em>${short(now.plainAttacks)} base</em>` : `${short(1 / k.cooldown)} a second`)
  }
  rows.set('Range', short(k.range))
  rows.set('Hits', k.hits === 1 ? 'ground only' : k.hits === 2 ? 'fliers only' : 'ground and air')
  rows.set('Damage type', `${dot(COLOURS[k.damageType]!.color)}${COLOURS[k.damageType]!.name}`)
  if (k.targets > 1) rows.set('Targets', k.targets >= 1000 ? 'all in range' : `${k.targets}`)
  if (k.splash > 0) rows.set('Burst radius', short(k.splash))
  if (k.slow > 0) rows.set('Slows', `${percent(k.slow)} for ${short(k.slowTime)} s`)
  if (k.poison > 0) rows.set('Poison', `${raised(`${k.poison}`, amount(now?.poison ?? 0))} a second, ${short(k.poisonTime)} s`)
  if (k.critChance > 0) rows.set('Critical hit', `${percent(k.critChance)} for ×${k.crit}`)
  if (k.stunChance > 0) rows.set('Stuns', `${percent(k.stunChance)} for ${short(k.stunTime)} s`)
  if (k.stormChance > 0) rows.set('Storm', `${percent(k.stormChance)}: ${raised(`${k.storm}`, amount(now?.storm ?? 0))} a second, ${short(k.stormTime)} s`)
  if (k.armourHit > 0) rows.set('Breaks armour', `−${k.armourHit}`)
  if (k.armourAura > 0) rows.set('Armour near it', `−${k.armourAura} within ${short(k.armourRadius)}`)
  if (k.haste > 0) rows.set('Gems near it', `${whole(k.quicker)} attack speed within ${short(k.hasteRadius)}`)
  if (k.might > 0) rows.set('Gems near it', `${whole(k.might)} damage within ${short(k.mightRadius)}`)
  if (k.goldChance > 0) rows.set('Finds gold', `${percent(k.goldChance)} of hits`)
  return rows
}

/** The buffs that count for a gem, each with where it comes from, as markup. */
export function buffsOf(anchor: number, now: Buffs): string {
  const from = (source: number): string => {
    const kind = kindOf(game.cells[source]!)
    return `${iconOf(kind)}<span>${kindName(kind)}${source === anchor ? ', itself' : ''}: `
  }
  const rows: string[] = []
  if (now.hasteFrom >= 0) rows.push(`${from(now.hasteFrom)}<b class="speed">${whole(now.haste)}</b> attack speed</span>`)
  if (now.mightFrom >= 0) rows.push(`${from(now.mightFrom)}<b class="damage">${whole(now.might)}</b> damage</span>`)
  if (now.level > 0) rows.push(`<i class="star">★</i><span>Level ${now.level}: <b>${whole(now.levelShare)}</b> damage</span>`)
  return rows.length === 0 ? '<p class="none">No buffs</p>' : `<ul class="buffs">${rows.map((row) => `<li>${row}</li>`).join('')}</ul>`
}
