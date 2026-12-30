// Which gems are selected, and the control groups.
import { play } from './audio'
import { game, isTower, on, sim, view } from './game'
import { kindOf, middle, TOWER, What, whatOf } from './sim'

/** Anchors of the selected towers, or of one drafted gem or rock. */
let selected: readonly number[] = []
/** By number, 1 to 9: anchors of towers. A gem that is combined or upgraded where it stands stays in. */
const groups = new Map<number, number[]>()
const listeners: (() => void)[] = []

export const selection = (): readonly number[] => selected
/** The only selected gem or rock, or -1. */
export const only = (): number => (selected.length === 1 ? selected[0]! : -1)
export const selectedTowers = (): number[] => selected.filter(isTower)
export function onSelect(listener: () => void): void { listeners.push(listener) }

export function select(anchors: readonly number[]): void {
  if (anchors.length === selected.length && anchors.every((anchor, i) => anchor === selected[i])) return
  if (anchors.length > 0) play.click()
  set(anchors)
}

function set(anchors: readonly number[]): void {
  selected = view.selected = anchors
  for (const listener of listeners) listener()
}

/** Adds a tower to the selection, or takes it out if it is in it. */
export function toggle(anchor: number): void {
  const towers = selectedTowers()
  select(towers.includes(anchor) ? towers.filter((other) => other !== anchor) : [...towers, anchor])
}

/** Every tower whose foot is inside a part of the screen, optionally of one kind only. */
export function towersIn(left: number, top: number, right: number, bottom: number, kind = -1): number[] {
  const found: number[] = []
  for (let i = 0; i < sim.towerCount; i++) {
    const anchor = sim.towers[i * TOWER]!
    if (kind >= 0 && sim.towers[i * TOWER + 1] !== kind) continue
    const { x, y } = view.projectTile(...middle(anchor), 0.3)
    if (x >= left && x <= right && y >= top && y <= bottom) found.push(anchor)
  }
  return found
}

export const sameKindOnScreen = (anchor: number): number[] => towersIn(0, 0, innerWidth, innerHeight, kindOf(game.cells[anchor]!))

// ---------- Control groups ----------

export const groupList = (): [number, number[]][] => [...groups].sort(([a], [b]) => a - b)

export function setGroup(number: number, extend: boolean): void {
  const towers = selectedTowers()
  if (towers.length === 0) return
  groups.set(number, extend ? [...new Set([...(groups.get(number) ?? []), ...towers])] : towers)
  play.click()
  for (const listener of listeners) listener()
}

let lastRecall = { number: 0, at: 0 }
/** Selects a group. The second time in a row it also moves the view there. */
export function recallGroup(number: number): void {
  const group = groups.get(number)
  if (!group) return
  const again = lastRecall.number === number && performance.now() - lastRecall.at < 400
  lastRecall = { number, at: performance.now() }
  select([...group])
  if (again) view.centre(group)
}

/** The lowest number without a group, or 9. */
export const freeGroup = (): number => [1, 2, 3, 4, 5, 6, 7, 8].find((number) => !groups.has(number)) ?? 9

on('start', () => {
  groups.clear()
  set([])
})
/** Drops what is gone from the board. */
on('refresh', () => {
  for (const [number, group] of groups) {
    const left = group.filter(isTower)
    if (left.length === 0) groups.delete(number)
    else groups.set(number, left)
  }
  const left = selected.length > 1 ? selected.filter(isTower) : selected.filter((anchor) => whatOf(game.cells[anchor]!) !== What.Empty)
  if (left.length !== selected.length) set(left)
})
