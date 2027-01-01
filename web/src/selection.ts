// Which gems and rocks are selected, and the control groups.
import { play } from './audio'
import { toast } from './dom'
import { game, isDrafted, isGem, isRock, isTower, kindAt, on, sim, view } from './game'
import { middle, TOWER, What, whatOf } from './sim'

/** Anchors of the selected gems, drafted ones and towers, and rocks. What is made of the gems stands at the first of them,
    and rocks are filled in this order. */
let selected: readonly number[] = []
/** By number, 1 to 9: anchors of gems and rocks. A gem that is combined or upgraded where it stands stays in. */
const groups = new Map<number, number[]>()
const listeners: (() => void)[] = []

export const selection = (): readonly number[] => selected
export const selectedGems = (): number[] => selected.filter(isGem)
export const selectedRocks = (): number[] => selected.filter(isRock)
/** The only selected gem, whatever rocks are selected with it, or else the only rock, or -1. */
export function only(): number {
  const gems = selectedGems()
  const one = gems.length > 0 ? gems : selected
  return one.length === 1 ? one[0]! : -1
}
export const selectedTowers = (): number[] => selected.filter(isTower)
export function onSelect(listener: () => void): void { listeners.push(listener) }

/** Whether the selection was asked for as all of a kind, so that even a single gem is worth counting. */
let counting = false
export const isCounting = (): boolean => counting

export function select(anchors: readonly number[]): void {
  if (anchors.length === selected.length && anchors.every((anchor, i) => anchor === selected[i])) return
  if (anchors.length > 0) play.click()
  set(anchors)
}

function set(anchors: readonly number[], count = false): void {
  counting = count
  selected = view.selected = anchors
  for (const listener of listeners) listener()
}

/** Adds a gem or rock to the selection, or takes it out if it is in it. */
export const toggle = (anchor: number): void => select(selected.includes(anchor) ? selected.filter((other) => other !== anchor) : [...selected, anchor])
export const add = (anchors: readonly number[]): void => select([...new Set([...selected, ...anchors])])
/** Makes a gem the first, so that the result stands there. */
export const putFirst = (anchor: number): void => select([anchor, ...selected.filter((other) => other !== anchor)])
/** Makes a rock the last to be filled. */
export const postpone = (anchor: number): void => set([...selected.filter((other) => other !== anchor), anchor])

let adding = false
/** Whether a tap adds to the selection as Shift does: for fingers. */
export const isAdding = (): boolean => adding
export function setAdding(on: boolean): void {
  if (on === adding) return
  adding = on
  play.click()
  for (const listener of listeners) listener()
}

/** Every gem and slate on the board. */
const allGems = (): number[] => [...game.drafted.filter(isDrafted), ...Array.from({ length: sim.towerCount }, (_, i) => sim.towers[i * TOWER]!)]

/** Every gem whose foot is inside a part of the screen, optionally of one kind only. */
export function gemsIn(left: number, top: number, right: number, bottom: number, kind = -1): number[] {
  return allGems().filter((anchor) => {
    if (kind >= 0 && kindAt(anchor) !== kind) return false
    const { x, y } = footOf(anchor)
    return x >= left && x <= right && y >= top && y <= bottom
  })
}
const footOf = (anchor: number): { x: number; y: number } => view.projectTile(...middle(anchor), 0.3)

/** What a box means that was drawn from one corner to the other: the gems in it, and only without any its rocks, from where it
    was begun. A maze has rocks around every gem. One that adds to a selection of nothing but rocks means rocks first. */
export function boxed(fromX: number, fromY: number, toX: number, toY: number, adding: boolean): number[] {
  const sides = [Math.min(fromX, toX), Math.min(fromY, toY), Math.max(fromX, toX), Math.max(fromY, toY)] as const
  const gems = gemsIn(...sides)
  const collecting = adding && selected.length > 0 && selected.every(isRock)
  if (gems.length > 0 && !collecting) return gems
  const rocks: { anchor: number; off: number }[] = []
  game.cells.forEach((cell, anchor) => {
    // Every rock once, by the first of its cells.
    if ((cell & 63) !== What.Rock) return
    const { x, y } = footOf(anchor)
    if (x >= sides[0] && x <= sides[2] && y >= sides[1] && y <= sides[3]) rocks.push({ anchor, off: Math.hypot(x - fromX, y - fromY) })
  })
  return rocks.length > 0 ? rocks.sort((a, b) => a.off - b.off).map(({ anchor }) => anchor) : gems
}

/** The gem itself comes first. */
export const sameKindOnScreen = (anchor: number): number[] => [...new Set([anchor, ...gemsIn(0, 0, innerWidth, innerHeight, kindAt(anchor))])]

/** All of that kind on the whole board, the gem itself first. */
export function sameKind(anchor: number): number[] {
  const kind = kindAt(anchor)
  return [anchor, ...allGems().filter((other) => other !== anchor && kindAt(other) === kind)]
}
/** Selects them, to count them, or adds them to the selection. */
export function selectKind(anchor: number, adding: boolean): void {
  if (adding) return add(sameKind(anchor))
  play.click()
  set(sameKind(anchor), true)
}

// ---------- Control groups ----------

export const groupList = (): [number, number[]][] => [...groups].sort(([a], [b]) => a - b)

/** How many gems and rocks these are, in words. */
export function countOf(anchors: readonly number[]): string {
  const rocks = anchors.filter(isRock).length
  const gems = anchors.length - rocks
  return [gems > 0 ? `${gems} ${gems === 1 ? 'gem' : 'gems'}` : '', rocks > 0 ? `${rocks} ${rocks === 1 ? 'rock' : 'rocks'}` : ''].filter(Boolean).join(' and ')
}

/** Makes a group of what is selected, or adds it to the one there is. */
export function setGroup(number: number, extend: boolean): void {
  if (selected.length === 0) return toast(`Select the gems or rocks for group ${number} first`)
  const old = groups.get(number)
  const group = extend && old ? [...new Set([...old, ...selected])] : [...selected]
  groups.set(number, group)
  play.click()
  const count = countOf(group)
  toast(old && extend ? `Group ${number} now has ${count}` : `Group ${number}: ${count}. Press ${number} to select it.`)
  for (const listener of listeners) listener()
}

/** Puts back the groups of a run that is continued, with what is still there of them. */
export function putGroups(all: readonly [number, number[]][]): void {
  for (const entry of all) {
    if (!Array.isArray(entry) || !Array.isArray(entry[1])) continue
    const [number, group] = entry
    const left = group.filter((anchor) => isGem(anchor) || isRock(anchor))
    if ([1, 2, 3, 4, 5, 6, 7, 8, 9].includes(number) && left.length > 0) groups.set(number, left)
  }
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

let parked: { selected: readonly number[]; groups: [number, number[]][]; adding: boolean; counting: boolean } | undefined
/** Parks the active run's selection and groups while inspecting a board from history. */
export function parkSelection(): void {
  if (!parked) parked = { selected: [...selected], groups: groupList().map(([number, group]) => [number, [...group]]), adding, counting }
  adding = false
  groups.clear()
  set([])
}
/** Restores the active run's selection and groups after leaving history. */
export function restoreSelection(): void {
  if (!parked) return
  const back = parked
  parked = undefined
  adding = back.adding
  groups.clear()
  for (const [number, group] of back.groups) groups.set(number, group)
  before = game.cells
  set(back.selected, back.counting)
}

on('start', () => {
  parked = undefined
  adding = false
  groups.clear()
  set([])
})
/** The board at the last look, which tells what the anchors in the lists meant. */
let before = game.cells
/** Drops what is gone from the board. A rock that became a gem is gone too: its place must never come to mean the gem. */
on('refresh', () => {
  const same = (anchor: number): boolean => (whatOf(before[anchor]!) === What.Rock ? isRock(anchor) : isGem(anchor))
  for (const [number, group] of groups) {
    const left = group.filter(same)
    if (left.length === 0) groups.delete(number)
    else groups.set(number, left)
  }
  const left = selected.filter(same)
  before = game.cells
  if (left.length !== selected.length) set(left)
})
