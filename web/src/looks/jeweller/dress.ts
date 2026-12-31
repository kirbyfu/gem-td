// What the page needs beyond its style: grades in Roman numbers, the gem that a wave is weak to, the case of the title screen.
import { BASIC, Phase, QUALITIES, type Sim } from '../../sim'
import { KIND_LOOKS, QUALITY_NAMES, SPECIALS, TYPES } from '../../content'
import { make } from '../../dom'
import type { Look } from '../../look'

const GRADES = ['I', 'II', 'III', 'IV', 'V', 'VI'] as const
const PERFECT = 4
const GREAT = 5

/** The name of a gem with its quality in a part of its own, which the style sets on a line of its own. The text stays the same. */
function parted(kind: number): string {
  const { shape, step } = KIND_LOOKS[kind]!
  return `<span>${QUALITY_NAMES[step]} </span>${TYPES[shape]!.name}`
}

const FORMS = ['first', 'second', 'third'] as const
/** What a piece is, under its name. */
function rank(kind: number): string {
  const { special, slate, shape, step, grand } = KIND_LOOKS[kind]!
  if (grand) return 'The one there is'
  if (slate) return step ? 'Combined slate' : 'Slate'
  if (special) return `Special, ${FORMS[step]} of ${SPECIALS[shape - TYPES.length]!.forms.length === 2 ? 'two' : 'three'}`
  return `Grade ${GRADES[step]}`
}

export function dressOf(sim: Sim, icon: Look['icon']): NonNullable<Look['dress']> {
  /** The gem that hurts what comes most. Creatures without a colour have none. */
  function weakness(element: HTMLElement): void {
    const { phase, wave } = sim.state()
    const { colour } = sim.wave(phase >= Phase.Wave ? wave : wave + 1)
    const type = TYPES.findIndex((_, type) => sim.kinds[type * QUALITIES]!.damageType === colour)
    const line = element.querySelector('.dot')?.parentElement
    if (!line || type < 0) return
    const { name, color } = TYPES[type]!
    line.className = 'weak'
    line.style.setProperty('--tint', color)
    // As it was worded: "weak to yellow: Topaz".
    const text = line.textContent!.replace(name, '')
    line.innerHTML = `${icon(type * QUALITIES + PERFECT)}<span>${text}<b>${name}</b></span>`
  }

  /** The title screen: an open case, with the eight gems in its lid and what there is to choose below. Built once. */
  function open(start: HTMLElement): void {
    for (const score of start.querySelectorAll('.cards em')) score.classList.toggle('kept', /\d/.test(score.textContent!))
    if (start.querySelector('.lid')) return
    const [box, lid, tray] = [make('div', 'case'), make('div', 'lid'), make('div', 'tray')]
    const gems = make('div', 'gems', TYPES.map(({ name, color }, type) => `<div style="--tint:${color}">${icon(type * QUALITIES + GREAT)}<span>${name}</span></div>`).join(''))
    const inLid = new Set(['about', 'continue', 'or'])
    const title = start.querySelector('h2')!
    title.innerHTML = 'Gem <i></i>TD'
    tray.append(...[...start.children].filter((one) => one !== title && !inLid.has(one.id)))
    lid.append(title, ...start.children, gems)
    box.append(lid, tray)
    start.append(box)
  }

  return (part, element) => {
    const kind = Number(element.dataset.kind ?? -1)
    if (part === 'next') weakness(element)
    else if (part === 'start') open(element)
    else if (part === 'card' && kind >= 0 && kind < BASIC) {
      element.dataset.grade = GRADES[KIND_LOOKS[kind]!.step]
      element.querySelector('b')!.innerHTML = parted(kind)
    } else if (part === 'panel' && kind >= 0) element.querySelector<HTMLElement>('.gem-name span')?.setAttribute('data-rank', rank(kind))
  }
}
