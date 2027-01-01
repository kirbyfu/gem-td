// What the page needs beyond its style: the gem that a wave is weak to, and the case of the title screen.
import { Phase, QUALITIES, type Sim } from '../../sim'
import { TYPES } from '../../content'
import { make } from '../../dom'
import type { Look } from '../../look'

const PERFECT = 4
const GREAT = 5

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
    if (part === 'next') weakness(element)
    else if (part === 'start') open(element)
  }
}
