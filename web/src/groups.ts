// The bar under the board: control groups for mouse and fingers, and the switch that lets a tap add to the selection.
import './select.css'
import { play } from './audio'
import { kindName } from './content'
import { $, button, make } from './dom'
import { ended, isGem, isRock, kindAt, on } from './game'
import { iconOf, ROCK_ICON } from './icons'
import { countOf, freeGroup, groupList, isAdding, onSelect, recallGroup, removeGroup, selection, setAdding, setGroup } from './selection'

let editing = false
/** Whether fingers are in use. They have no Shift key. */
let fingers = matchMedia('(pointer: coarse)').matches

/** The kind that a group has most of; of several the best. */
function mainKind(group: readonly number[]): number {
  const counts = new Map<number, number>()
  for (const anchor of group) {
    const kind = kindAt(anchor)
    counts.set(kind, (counts.get(kind) ?? 0) + 1)
  }
  return [...counts].sort(([a, many], [b, more]) => more - many || b - a)[0]![0]
}

function chipOf(number: number, group: number[], selected: readonly number[]): HTMLElement {
  const [gems, rocks] = [group.filter(isGem), group.filter(isRock)]
  const parts = [gems.length > 0 ? `${iconOf(mainKind(gems))}<span>${gems.length}</span>` : '', rocks.length > 0 ? `${ROCK_ICON}<span>${rocks.length}</span>` : '']
  const chip = make('button', 'group', `<b>${number}</b>${parts.join('')}`)
  chip.dataset.group = String(number)
  chip.title = `Group ${number}: ${countOf(group)}${gems.length > 0 ? `, mostly ${kindName(mainKind(gems))}` : ''}. Click or press ${number}: select it. Twice: go there. Shift-click or Shift+${number}: add what is selected.${rocks.length > 0 ? ' G puts the next gem on its next rock, in the draft.' : ''}`
  chip.classList.toggle('on', group.length === selected.length && group.every((anchor) => selected.includes(anchor)))
  chip.onclick = (event) => (event.shiftKey ? setGroup(number, true) : recallGroup(number))
  return chip
}

function draw(): void {
  const groups = groupList()
  const selected = selection()
  const none = selected.length === 0
  if (groups.length === 0) editing = false
  const bar = $('groups')
  bar.classList.toggle('editing', editing)
  const parts: HTMLElement[] = groups.map(([number, group]) => {
    const chip = chipOf(number, group, selected)
    if (!editing) return chip
    const row = make('div', 'row')
    const [more, replace] = [button('Add selected', () => setGroup(number, true)), button('Replace', () => setGroup(number, false))]
    replace.title = 'Make what is selected this group instead'
    more.disabled = replace.disabled = none
    row.append(chip, more, replace, button('Remove', () => removeGroup(number)))
    return row
  })
  const tools = make('div', 'tools')
  const free = freeGroup()
  const known = groups.some(([, group]) => group.length === selected.length && group.every((anchor) => selected.includes(anchor)))
  if (!none && !known && groups.length < 9) {
    const fresh = button(`+ Group ${free} <kbd>Shift ${free}</kbd>`, () => setGroup(free, false))
    fresh.id = 'group-new'
    fresh.title = `Make what is selected group ${free}`
    tools.append(fresh)
  }
  if (groups.length > 0) {
    const edit = button(editing ? 'Done' : 'Edit', () => {
      editing = !editing
      play.click()
      draw()
    }, editing ? 'on' : '')
    edit.id = 'group-edit'
    edit.title = 'Add to groups, replace or remove them'
    tools.append(edit)
  }
  if (fingers && !ended()) {
    const more = button(isAdding() ? 'Adding: tap gems or rocks' : 'Add', () => setAdding(!isAdding()), isAdding() ? 'on' : '')
    more.id = 'adding'
    more.title = 'While this is on, taps and boxes add gems and rocks to the selection'
    tools.append(more)
  }
  bar.replaceChildren(...parts, ...(tools.childElementCount > 0 ? [tools] : []))
}

addEventListener('pointerdown', (event) => {
  if (fingers || event.pointerType !== 'touch') return
  fingers = true
  draw()
}, true)
on('refresh', draw)
on('start', () => { editing = false })
onSelect(draw)
