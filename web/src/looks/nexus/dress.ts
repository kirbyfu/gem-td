// What the page needs beyond its style: qualities as steps, the gem that a wave is weak to, the order of the title screen.
import { BASIC, Phase, QUALITIES, type Sim } from '../../sim'
import { KIND_LOOKS, QUALITY_NAMES, SPECIALS, TYPES } from '../../content'
import { make } from '../../dom'
import type { Look } from '../../look'

const PERFECT = 4
const GREAT = 5

const steps = (many: number, of = QUALITIES): string => `<span class="steps">${Array.from({ length: of }, (_, i) => `<i${i < many ? ' class="on"' : ''}></i>`).join('')}</span>`

/** What a piece is, under its name: a word, which the style shows, and steps. */
function rank(kind: number): readonly [word: string, steps: string] {
  const { special, slate, shape, step, grand } = KIND_LOOKS[kind]!
  if (grand) return ['There is only one', '']
  if (slate) return [step ? 'Combined slate' : 'Slate', '']
  if (special) return ['Special', steps(step + 1, SPECIALS[shape - TYPES.length]!.forms.length)]
  return ['', steps(step + 1)]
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
    const kind = Number(element.dataset.kind ?? -1)
    if (part === 'next') weakness(element)
    else if (part === 'start') open(element)
    else if (part === 'card' && kind >= 0 && kind < BASIC) {
      const { shape, step } = KIND_LOOKS[kind]!
      const name = element.querySelector('b')!
      // The quality has a line of its own. The text stays the same.
      name.innerHTML = `<span>${QUALITY_NAMES[step]} </span>${TYPES[shape]!.name}`
      element.append(make('span', 'steps', steps(step + 1).replace(/^<span[^>]*>|<\/span>$/g, '')))
    } else if (part === 'panel' && kind >= 0) {
      const [word, marks] = rank(kind)
      const line = make('div', 'rank', marks)
      line.dataset.word = word
      element.querySelector('.gem-name')?.append(line)
    }
  }
}
