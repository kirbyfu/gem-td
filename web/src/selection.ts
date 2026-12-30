// Which gems are selected, and the control groups.
import { play } from './audio'
import { toast } from './dom'
import { game, isDrafted, isGem, isRock, isTower, kindAt, on, sim, view } from './game'
import { middle, TOWER } from './sim'

/** Anchors of the selected gems, drafted ones and towers, or of one rock. What is made of them stands at the first. */
let selected: readonly number[] = []
/** By number, 1 to 9: anchors of gems. A gem that is combined or upgraded where it stands stays in. */
const groups = new Map<number, number[]>()
const listeners: (() => void)[] = []

export const selection = (): readonly number[] => selected
/** The only selected gem or rock, or -1. */
export const only = (): number => (selected.length === 1 ? selected[0]! : -1)
export const selectedGems = (): number[] => selected.filter(isGem)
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

/** Adds a gem to the selection, or takes it out if it is in it. */
export function toggle(anchor: number): void {
  const gems = selectedGems()
  select(gems.includes(anchor) ? gems.filter((other) => other !== anchor) : [...gems, anchor])
}
export const add = (anchors: readonly number[]): void => select([...new Set([...selectedGems(), ...anchors])])

let adding = false
/** Whether a tap adds to the selection as Shift does: for fingers. */
export const isAdding = (): boolean => adding
export function setAdding(on: boolean): void {
  if (on === adding) return
  adding = on
  play.click()
  for (const listener of listeners) listener()
}

/** Every gem whose foot is inside a part of the screen, optionally of one kind only. */
export function gemsIn(left: number, top: number, right: number, bottom: number, kind = -1): number[] {
  const towers = Array.from({ length: sim.towerCount }, (_, i) => sim.towers[i * TOWER]!)
  return [...game.drafted.filter(isDrafted), ...towers].filter((anchor) => {
    if (kind >= 0 && kindAt(anchor) !== kind) return false
    const { x, y } = view.projectTile(...middle(anchor), 0.3)
    return x >= left && x <= right && y >= top && y <= bottom
  })
}

/** The gem itself comes first. */
export const sameKindOnScreen = (anchor: number): number[] => [...new Set([anchor, ...gemsIn(0, 0, innerWidth, innerHeight, kindAt(anchor))])]

// ---------- Control groups ----------

export const groupList = (): [number, number[]][] => [...groups].sort(([a], [b]) => a - b)

/** Makes a group of the selected gems, or adds them to the one there is. */
export function setGroup(number: number, extend: boolean): void {
  const gems = selectedGems()
  if (gems.length === 0) return toast(`Select the gems for group ${number} first`)
  const old = groups.get(number)
  const group = extend && old ? [...new Set([...old, ...gems])] : gems
  groups.set(number, group)
  play.click()
  const count = `${group.length} ${group.length === 1 ? 'gem' : 'gems'}`
  toast(old && extend ? `Group ${number} now has ${count}` : `Group ${number}: ${count}. Press ${number} to select it.`)
  for (const listener of listeners) listener()
}

export function removeGroup(number: number): void {
  groups.delete(number)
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

/** A slate has another place now: it stays selected and in its groups. Call before the board is read again. */
export function moved(from: number, to: number): void {
  if (from === to) return
  const follow = (anchors: readonly number[]): number[] => anchors.map((anchor) => (anchor === from ? to : anchor))
  for (const [number, group] of groups) groups.set(number, follow(group))
  if (selected.includes(from)) selected = view.selected = follow(selected)
}

on('start', () => {
  adding = false
  groups.clear()
  set([])
})
/** Drops what is gone from the board. */
on('refresh', () => {
  for (const [number, group] of groups) {
    const left = group.filter(isGem)
    if (left.length === 0) groups.delete(number)
    else groups.set(number, left)
  }
  const left = selected.length > 1 ? selected.filter(isGem) : selected.filter((anchor) => isRock(anchor) || isGem(anchor))
  if (left.length !== selected.length) set(left)
})
