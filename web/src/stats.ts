// What a gem does, as names and values, and what others add to that. The simulation works the numbers out.
import { COLOURS, kindName, WEAK_AGAINST } from './content'
import { dot } from './dom'
import { kindAt, sim } from './game'
import { iconOf } from './icons'
import { Shape, type Buffs, type Kind, type Spell } from './sim'

export const percent = (share: number): string => `${Math.round(share * 1000) / 10}%`
const whole = (share: number): string => `+${Math.round(share * 100)}%`
const short = (n: number): string => String(Math.round(n * 100) / 100)
/** Damage with buffs: tenths only matter while it is small. */
const amount = (n: number): string => String(n < 20 ? Math.round(n * 10) / 10 : Math.round(n))
const SOME = 0.0005

/** What a kind does, in a fixed order; with `now` as the gem on the board does it, buffs and all. */
export function statsOf(k: Kind, now?: Buffs): Map<string, string> {
  const rows = new Map<string, string>()
  const share = now !== undefined && now.power > SOME ? now.power : 0
  const grown = now?.grown ?? 0
  /** A value that buffs raise, and by how much. */
  const raised = (base: string, value: string): string => (share > 0 ? `<b class="raised">${value}</b> <em>${whole(share)}</em>` : base)
  const range = (low: number, high: number, tell: (n: number) => string): string => (low === high ? tell(low) : `${tell(low)}–${tell(high)}`)
  if (k.burn > 0) rows.set('Burns', `${raised(`${k.burn}`, amount(now?.burn ?? 0))} a second${k.burnReach > 0 ? ` within ${short(k.burnReach)}` : ''}`)
  if (k.cooldown > 0) {
    const hits = range(now?.low ?? 0, now?.high ?? 0, amount)
    rows.set('Damage', grown > 0 ? `<b class="raised">${hits}</b> <em>${range(k.low, k.high, String)} base</em>` : raised(range(k.low, k.high, String), hits))
    const faster = now !== undefined && now.attacks > now.plainAttacks + SOME
    rows.set('Attacks', faster ? `<b class="raised">${short(now.attacks)}</b> a second <em>${short(now.plainAttacks)} base</em>` : `${short(1 / k.cooldown)} a second`)
  }
  rows.set('Range', short(k.range))
  rows.set('Hits', k.hits === 1 ? 'ground only' : k.hits === 2 ? 'fliers only' : 'ground and air')
  rows.set('Damage type', `${dot(COLOURS[k.damageType]!.color)}${COLOURS[k.damageType]!.name}`)
  if (k.weak < 1) rows.set('Weak against', weakness(k))
  if (k.targets > 1) rows.set('Targets', k.targets >= 1000 ? 'all in range' : `${k.targets}`)
  if (k.passesOn > 0) rows.set('Passes on', `to the nearest without its own effect, within ${short(k.passesOn)} of its target`)
  if (k.splash > 0) rows.set('Burst radius', `${short(k.splash)}${k.splashOuter > 0 ? `, half within ${short(k.splashOuter)}` : ''}`)
  if (k.slow > 0) rows.set('Slows', `${percent(k.slow)}${k.burns > 0 ? '' : ` for ${short(k.slowTime)} s`}${k.slowRadius > 0 ? `, also within ${short(k.slowRadius)} of its target` : ''}`)
  if (k.poison > 0) rows.set('Poison', `${raised(`${k.poison}`, amount(now?.poison ?? 0))} a second, ${short(k.poisonTime)} s`)
  if (k.venom > 0) rows.set('Venom', `${raised(`${k.venom}`, amount(now?.venom ?? 0))} a second, ${short(k.venomTime)} s; hits pile it up ${k.venomMost} times`)
  if (k.critChance > 0) rows.set('Critical hit', `${percent(k.critChance)} for ×${k.crit}`)
  if (k.perKill > 0) rows.set('Each kill', `+${k.perKill} damage`)
  if (k.stunChance > 0) rows.set(k.grabs > 0 ? 'Stops it' : 'Stuns', `${k.stunChance < 1 ? `${percent(k.stunChance)} ` : ''}for ${range(k.stunTime, Math.max(k.stunTime, k.stunMost), short)} s`)
  if (k.taunt > 0) rows.set('Turns on it', `towers within ${short(k.taunt)}`)
  if (k.drag > 0) rows.set('Slows for good', percent(k.drag))
  if (k.novaChance > 0) rows.set('Burst', `${percent(k.novaChance)}: ${raised(`${k.nova}`, amount(now?.nova ?? 0))} within ${short(k.novaRadius)}`)
  if (k.chainChance > 0) rows.set('Lightning', chainWords(k, share))
  if (k.weakenHit > 0) rows.set('Its target takes', `${whole(k.weakenHit)} damage${k.weakenHitAir > 0 ? `, fliers ${whole(k.weakenHitAir)}` : ''} for ${k.grabs > 0 ? 'as long' : `${short(k.weakenTime)} s`}`)
  if (k.perOther > 0) rows.set('Per other one', `${whole(k.perOther)}${k.perOtherAir > 0 ? `, fliers ${whole(k.perOtherAir)}` : ''} more`)
  if (k.blast > 0) rows.set('Blows up', `${raised(`${k.blast}`, amount(k.blast * (1 + share)))} within ${short(k.blastRadius)}, half within ${short(k.blastOuter)}`)
  if (k.castChance > 0) {
    rows.set('Casts', `${percent(k.castChance)} of attacks`)
    sim.spells.slice(k.spell, k.spell + k.spells).forEach((spell, i) => rows.set(`· ${i + 1}`, castWords(spell, share)))
  }
  if (k.weakenAura > 0) rows.set(k.hits === 2 ? 'Fliers near it take' : k.weakenAir > 0 && k.hits !== 1 ? 'Creatures near it take' : 'Ground creatures near it take', `${whole(k.weakenAura)} damage within ${short(k.weakenRadius)}`)
  if (k.lifts > 0) rows.set('Lifts', `one ground creature within ${short(k.liftRadius)}, ${percent(k.liftChance)} each second, for ${short(k.liftTime)} s`)
  if (k.haste > 0) rows.set('Gems near it', `${whole(k.haste)} attack speed within ${short(k.hasteRadius)}`)
  if (k.might > 0) rows.set('Gems near it', `${whole(k.might)} damage within ${short(k.mightRadius)}${k.mightPerLevel > 0 ? `, ${whole(k.mightPerLevel)} a level` : ''}`)
  if (k.goldChance > 0) rows.set('Finds gold', `${percent(k.goldChance)} of hits`)
  return rows
}

/** The colour it does less to, and how much of its damage is left there. */
function weakness({ damageType, weak }: Kind): string {
  const colour = WEAK_AGAINST[damageType]!
  return `${dot(COLOURS[colour]!.color)}${COLOURS[colour]!.name} ×${weak}`
}

/** What its lightning does, leap by leap. */
function chainWords(k: Kind, share: number): string {
  const all: [number, number][] = [[k.link1Low, k.link1High], [k.link2Low, k.link2High], [k.link3Low, k.link3High], [k.link4Low, k.link4High]]
  const hits = all.slice(0, k.links).map(([low, high]) => (low === high ? amount(low * (1 + share)) : `${amount(low * (1 + share))}–${amount(high * (1 + share))}`)).join(', then ')
  const who = k.chainStarts > 0 ? '' : k.targets >= 1000 ? ', from each it hits to others' : ', to another creature'
  return `${k.chainChance < 1 ? `${percent(k.chainChance)}: ` : ''}${hits}${who}`
}

function castWords({ shape, damage, reach, most, air, slow, slowTime, weaken, weakenTime }: Spell, share: number): string {
  if (shape === Shape.One) return `its target takes ${whole(weaken)} damage for ${short(weakenTime)} s`
  const where = shape === Shape.Line ? `in a line, ${short(reach)} long` : shape === Shape.Cone ? `to ${most} in a fork, ${short(reach)} far` : `to all within ${short(reach)}`
  return `${amount(damage * (1 + share))} ${where}${air ? '' : ', ground only'}${slow > 0 ? `, slows ${percent(slow)} for ${short(slowTime)} s` : ''}`
}

/** The buffs that count for a gem, each with where it comes from, as markup. */
export function buffsOf(anchor: number, now: Buffs): string {
  const from = (source: number, sort: 'speed' | 'damage', text: string): string => {
    const kind = kindAt(source)
    const mark = source === anchor ? '' : ` data-source="${source}" data-sort="${sort}"`
    return `<li${mark}>${iconOf(kind)}<span>${kindName(kind)}${source === anchor ? ', itself' : ''}: ${text}</span></li>`
  }
  const rows: string[] = []
  if (now.hasteFrom >= 0) rows.push(from(now.hasteFrom, 'speed', `<b class="speed">${whole(now.haste)}</b> attack speed`))
  if (now.rushFrom >= 0) rows.push(from(now.rushFrom, 'speed', `<b class="speed">${whole(now.rush)}</b> attack speed`))
  if (now.mightFrom >= 0) rows.push(from(now.mightFrom, 'damage', `<b class="damage">${whole(now.might)}</b> damage`))
  if (now.blessingFrom >= 0) rows.push(from(now.blessingFrom, 'damage', `<b class="damage">${whole(now.blessing)}</b> damage`))
  if (now.slateHasteFrom >= 0) rows.push(from(now.slateHasteFrom, 'speed', `<b class="speed">${whole(now.slateHaste)}</b> attack speed`))
  if (now.slateMightFrom >= 0) rows.push(from(now.slateMightFrom, 'damage', `<b class="damage">${whole(now.slateMight)}</b> damage`))
  if (now.grown > 0) rows.push(`<li><i class="star">⚔</i><span>Kills: <b>+${Math.round(now.grown)}</b> damage</span></li>`)
  if (now.level > 0) rows.push(`<li><i class="star">★</i><span>Level ${now.level}: <b>${whole(now.levelShare)}</b> damage</span></li>`)
  return rows.length === 0 ? '<p class="none">No buffs</p>' : `<ul class="buffs">${rows.join('')}</ul>`
}
