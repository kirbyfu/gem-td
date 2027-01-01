// A run between waves as plain data: what "Save this state" keeps, what scenarios.json holds and what can be pasted into
// a bug report. The scripts in Node use this too, so it imports nothing but types.
import type { State } from './sim'

/** The commands of `sim_dev`, listed in docs/INTERFACE.md. */
export const Dev = {
  Draft: 101, Gold: 102, Lives: 103, Chances: 104, Put: 105, Erase: 106, Hand: 107, Settle: 108, Win: 109, Endless: 110,
  Kills: 111, TowerKills: 112, TowerDamage: 113, Moves: 114, Stat: 115, Luck: 116, Wish: 117,
} as const
/** What `Dev.Put` takes for a rock. */
export const ROCK = 0xffffffff

/** Raise it when the numbers of kinds, cells or priorities change their meaning, and turn older saves into the new ones in `check`, or refuse them. */
export const VERSION = 5
/** The first with the rules of now. States from before would be other games. */
const OLDEST = 4

/** Anchor and kind, then kills, damage, priority and, for slates, moves left, as far as they aren't 0. */
export type SavedTower = number[]
export interface Save {
  v: number
  seed: number
  mode: number
  difficulty: number
  /** Bits of `Option` in sim.ts. */
  options: number
  /** The round that this is the draft of. */
  wave: number
  gold: number
  lives: number
  /** Chance level. */
  chances: number
  /** Level of Lucky Chance. Without it the one that the chances bring. */
  luck?: number
  /** The type wished for in this draft, and 1 if a gem of the hand has become it. */
  wish?: number[] | undefined
  kills: number
  hand: number[]
  /** Anchors of the gems of the hand that are on the board, in order. */
  placed: number[]
  /** Whether the draft is over and the wave can start. */
  ready: boolean
  /** Anchors. */
  rocks: number[]
  towers: SavedTower[]
  /** What was counted in the run, `Sim.counts`, without the zeros at the end. Without it counting begins anew. */
  stats?: number[]
}

const READY = 2
const TOWER = 12
const FIRST_SLATE = 80
const PLACE = 1
const PRIORITY = 10
const AUTO_RAISE = 16
/** No type is wished for. */
const NONE = 0xffffffff
/** What the kinds of slates were counted from up to version 4, before the Stone of God came in front of them. */
const SLATES_BEFORE = 79
/** The places of kinds in `sim_stats`. */
const STATS_KINDS = [16, 19]
/** How many numbers `sim_stats` has. */
const STATS = 177

/** Writes down a run before a wave. `cells` and `towers` are the buffers of `sim_cells` and `sim_towers`, `stats` that of `sim_stats`. */
export function capture(seed: number, state: State, cells: Uint32Array, towers: ArrayLike<number>, towerCount: number, stats?: readonly number[]): Save {
  const counts = [...stats ?? []]
  while (counts.at(-1) === 0) counts.pop()
  const anchors = (what: number): number[] => [...cells].flatMap((cell, at) => ((cell & 63) === what ? [at] : []))
  return {
    v: VERSION, seed, mode: state.mode, difficulty: state.difficulty, options: state.options, wave: state.wave + 1, gold: state.gold, lives: state.lives,
    chances: state.level, ...(state.luck > 0 && { luck: state.luck }), ...(state.wish !== NONE && { wish: [state.wish, Number(state.lucky)] }), kills: state.kills, hand: [...state.hand], placed: state.drafted.filter((anchor) => (cells[anchor]! & 63) === 2),
    ready: state.phase === READY, rocks: anchors(1),
    towers: Array.from({ length: towerCount }, (_, i) => {
      const at = i * TOWER
      const all = [towers[at]!, towers[at + 1]!, towers[at + 6]!, Math.min(Math.round(towers[at + 5]!), 0xffffffff), towers[at + 8]!, towers[at + 1]! >= FIRST_SLATE ? towers[at + 10]! : 0]
      while (all.length > 2 && all.at(-1) === 0) all.pop()
      return all
    }),
    ...(stats && { stats: counts }),
  }
}

/** A run that has just begun, in the page or in Node. */
export interface Run {
  command(command: number, cell?: number, arg?: number): number
  dev(command: number, cell?: number, arg?: number): number
}

/** Builds a save in a new run of its seed, mode, difficulty and options. Answers in words what the rules no longer allow. */
export function restore(run: Run, save: Save): string[] {
  const lost = new Map<string, number>()
  const attempt = (what: string, code: number): boolean => {
    if (code !== 0) lost.set(what, (lost.get(what) ?? 0) + 1)
    return code === 0
  }
  attempt('the wave', run.dev(Dev.Draft, 0, save.wave))
  attempt('the chance level', run.dev(Dev.Chances, 0, save.chances))
  if (save.luck) attempt('the luck', run.dev(Dev.Luck, 0, save.luck))
  attempt('the gold', run.dev(Dev.Gold, 0, save.gold))
  attempt('the lives', run.dev(Dev.Lives, 0, save.lives))
  run.dev(Dev.Kills, 0, save.kills)
  for (const cell of save.rocks) attempt('rocks', run.dev(Dev.Put, cell, ROCK))
  for (const [cell = 0, kind = 0, kills = 0, damage = 0, priority = 0, moves = 0] of save.towers) {
    if (!attempt('gems', run.dev(Dev.Put, cell, kind))) continue
    if (kills > 0) run.dev(Dev.TowerKills, cell, kills)
    if (damage > 0) run.dev(Dev.TowerDamage, cell, damage)
    if (priority > 0) attempt('priorities', run.command(PRIORITY, cell, priority))
    if (kind >= FIRST_SLATE) run.dev(Dev.Moves, cell, moves)
  }
  save.hand.forEach((kind, slot) => attempt('gems of the hand', run.dev(Dev.Hand, slot, kind)))
  for (const cell of save.placed) attempt('gems of the hand', run.command(PLACE, cell))
  // After its gems, which would be rolled for again. The places left have the rolls they had.
  if (save.wish) attempt('the lucky gem', run.dev(Dev.Wish, save.wish[1] ?? 0, save.wish[0]))
  if (save.ready) run.dev(Dev.Settle)
  // Last, because everything above was counted too. Without a history it begins here.
  const stats = save.stats ?? [save.wave, save.gold]
  for (let i = 0; i < STATS; i++) attempt('the history', run.dev(Dev.Stat, i, stats[i] ?? 0))
  return [...lost].map(([what, count]) => (what.startsWith('the ') ? what : `${what} (${count})`))
}

/** Reads a save out of a text that may have other words around it. Answers what is wrong with it as a string. */
export function parse(text: string): Save | string {
  const [from, to] = [text.indexOf('{'), text.lastIndexOf('}')]
  if (from < 0) return "There's no saved state in that text"
  let raw: Record<string, unknown>
  try { raw = JSON.parse(text.slice(from, to + 1)) as Record<string, unknown> } catch { return 'That saved state is damaged or cut off' }
  return check(raw)
}

/** Makes sure that everything is there and a number the simulation can take. Whether it fits the rules it says itself. */
export function check(raw: unknown): Save | string {
  const save = (raw ?? {}) as Partial<Record<keyof Save, unknown>>
  if (typeof save.v !== 'number') return "There's no saved state in that text"
  if (save.v > VERSION) return 'That state was saved by a newer version of the game'
  if (save.v < OLDEST) return "That state is from before the new rules: its gems and waves were different, so it can't be opened any more"
  const whole = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 0xffffffff
  const list = (value: unknown): value is number[] => Array.isArray(value) && value.length <= 5120 && value.every(whole)
  const numbers = [save.options, save.seed, save.mode, save.difficulty, save.wave, save.gold, save.lives, save.chances, save.kills]
  const towers = save.towers
  const { stats, luck, wish } = save
  const fine = numbers.every(whole) && list(save.hand) && list(save.placed) && list(save.rocks) && Array.isArray(towers) && towers.length <= 5120 && towers.every((tower) => list(tower) && tower.length >= 2) && (stats === undefined || list(stats)) && (luck === undefined || whole(luck)) && (wish === undefined || (list(wish) && wish.length > 0))
  // The simulation has no answer for these two, it stops.
  if (!fine || (save.mode as number) > 0 || (save.difficulty as number) > 5 || (save.options as number) > 1) return 'That saved state is damaged'
  // One kind more before the slates.
  const now = (kind: number): number => (save.v as number) < 5 && kind >= SLATES_BEFORE ? kind + 1 : kind
  return {
    v: VERSION, seed: save.seed as number, mode: save.mode as number, difficulty: save.difficulty as number, options: save.options as number, wave: save.wave as number, gold: save.gold as number,
    lives: save.lives as number, chances: save.chances as number, ...(luck !== undefined && { luck: luck as number }), ...(wish !== undefined && { wish: wish as number[] }), kills: save.kills as number, hand: save.hand as number[], placed: save.placed as number[],
    ready: save.ready === true, rocks: save.rocks as number[], towers: (towers as SavedTower[]).map(([cell, kind, ...rest]) => [cell!, now(kind!), ...rest]),
    ...(stats !== undefined && { stats: (stats as number[]).map((value, at) => (STATS_KINDS.includes(at) ? now(value) : value)) }),
  }
}

// ---------- The run that goes on ----------

/** The run that the browser keeps by itself, with what a save leaves out: it goes on exactly as it would have. */
export interface Kept {
  /** Tells runs apart, for a page that ends one while another page plays another. */
  id: string
  save: Save
  /** The numbers of `sim_carry`. */
  carry: number[]
  dev: boolean
  endless: boolean
  /** Whether the end of a wave buys better chances. Runs kept before there was this have it off. */
  autoRaise?: boolean
}

/** A new run that can become a kept one. */
export interface Resumable extends Run { resume(numbers: readonly number[], dev: boolean): number }

/** Builds a kept run in a new one of its seed, mode, difficulty and options. It is a dev run only if it was one. Answers like `restore`. */
export function goOn(run: Resumable, { save, carry, dev, endless, autoRaise }: Kept): string[] {
  const lost = restore(run, save)
  if (endless) run.dev(Dev.Endless, 0, 1)
  if (run.resume(carry, dev) !== 0) lost.push('the state of the battles')
  if (autoRaise) run.command(AUTO_RAISE, 0, 1)
  return lost
}

/** Makes sure that what the browser kept can be gone on with. Anything else is as good as nothing. */
export function checkKept(raw: unknown): Kept | undefined {
  const kept = (raw ?? {}) as Partial<Record<keyof Kept, unknown>>
  const save = check(kept.save)
  const { id, carry, dev, endless, autoRaise } = kept
  if (typeof save === 'string' || typeof id !== 'string' || typeof dev !== 'boolean' || typeof endless !== 'boolean') return undefined
  if (save.wave < 1 || save.lives < 1 || !Array.isArray(carry) || !carry.every((value) => Number.isFinite(value) && value >= 0)) return undefined
  return { id, save, carry: carry as number[], dev, endless, autoRaise: autoRaise === true }
}
