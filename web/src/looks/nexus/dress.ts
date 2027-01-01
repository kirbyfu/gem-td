// What the page needs beyond its style: the gem that a wave is weak to, and the order of the title screen.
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

  /** The title screen: the name, the eight crystals in a row under it, and what there is to choose. Built once. */
  function open(start: HTMLElement): void {
    for (const score of start.querySelectorAll('.cards em')) score.classList.toggle('kept', /\d/.test(score.textContent!))
    if (start.querySelector('.gems')) return
    const part = (id: string): HTMLElement => start.querySelector<HTMLElement>(`#${id}`)!
    const gems = make('div', 'gems', TYPES.map(({ name, color }, type) => `<div style="--tint:${color}">${icon(type * QUALITIES + GREAT)}<span>${name}</span></div>`).join(''))
    const [mode, difficulty] = [make('section', 'mode'), make('section', 'difficulty')]
    const [first, second] = start.querySelectorAll('h3')
    mode.append(first!, part('modes'), part('slates'))
    difficulty.append(second!, part('difficulties'))
    const choose = make('div', 'choose')
    choose.append(mode, difficulty)
    start.querySelector('h2')!.after(gems)
    start.querySelector('.choices')!.before(choose)
  }

  return (part, element) => {
    if (part === 'next') weakness(element)
    else if (part === 'start') open(element)
  }
}
