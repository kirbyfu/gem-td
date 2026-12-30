// Lucky Chance in the left column: the choice of a type before the first gem of a draft, what has become of it, and the
// word over the gem that comes true. The simulation says when there can be a choice, and rolls only when a gem is placed.
import './luck.css'
import { QUALITY_NAMES, refusal, TYPES, KIND_LOOKS } from './content'
import { $, button, make, number } from './dom'
import { command, game, on, sim, view } from './game'
import { iconOf, named } from './icons'
import { Command, NONE, Phase, QUALITIES } from './sim'

/** The chance for each gem at a level of luck, as text. */
export const luckOf = (level: number): string => {
  const { rolls, of } = sim.luck(level)
  return `${Math.round((rolls / of) * 100)}%`
}
/** What a type is wished for as. */
export const wishedKind = (type: number): number => type * QUALITIES + sim.luck(1).quality
/** Pixels under the top of the window that the header needs. */
const HEADER = 84

/** Built once and then only changed, so that a press isn't lost to a redraw. */
const [title, about, types] = [make('h3'), make('p'), make('div', 'types')]
const choices = TYPES.map(({ name, color }, type) => {
  const one = button(`${iconOf(wishedKind(type))}${name}`, () => void command(Command.Wish, 0, type))
  one.style.setProperty('--tint', color)
  types.append(one)
  return one
})
const wished = make('p', 'wished')
$('luck').append(title, about, types, wished)

function draw(): void {
  const { phase, luck, wish, lucky, wishAnswer } = game.state
  const box = $('luck')
  const chosen = wish !== NONE
  box.hidden = luck === 0 || !(phase === Phase.Draft || (phase === Phase.Choose && chosen))
  box.classList.toggle('choosing', !box.hidden && !chosen)
  if (box.hidden) return
  for (const part of [title, about, types]) part.hidden = chosen
  wished.hidden = !chosen
  if (chosen) {
    const kind = wishedKind(wish)
    const [state, text] = lucky ? ['came', 'Lucky! It is in your hand.'] : phase === Phase.Draft ? ['open', `${luckOf(luck)} chance with each gem`] : ['lost', 'No luck this time']
    wished.className = `wished ${state}`
    box.style.setProperty('--tint', KIND_LOOKS[kind]!.color)
    wished.innerHTML = `${iconOf(kind)}<b>${KIND_LOOKS[kind]!.name}</b><span>${text}</span>`
    return
  }
  box.style.removeProperty('--tint')
  const { wishPrice, quality } = sim.luck(luck)
  const able = wishAnswer === 0
  title.innerHTML = `Lucky gem <b>${number(wishPrice)} gold</b>`
  about.textContent = able ? `${luckOf(luck)} for each gem to be ${QUALITY_NAMES[quality]}:` : refusal(wishAnswer)
  box.title = `Pick a type before you place the first gem. Each gem you place then has a ${luckOf(luck)} chance to become a ${QUALITY_NAMES[quality]} one of it, once a round. What isn't used is lost.`
  for (const one of choices) one.disabled = !able
}
on('refresh', draw)

/** The word over a gem that has come true, after `wait` seconds. */
export function cheer(kind: number, x: number, y: number, wait: number): void {
  const at = view.projectTile(x, y, 1.2)
  const word = make('div', 'lucky', '<b>Lucky!</b>')
  word.style.left = `${at.x}px`
  word.style.top = `${Math.max(HEADER, at.y)}px`
  word.style.setProperty('--tint', KIND_LOOKS[kind]!.color)
  word.style.setProperty('--wait', `${wait}s`)
  word.lastElementChild!.addEventListener('animationend', () => word.remove())
  $('leaks').after(word)
}
on('start', () => { for (const word of document.querySelectorAll('.lucky')) word.remove() })

/** What a lucky gem is told as. */
export const luckyNews = (kind: number, dealt: number): string => (kind === dealt ? `Lucky: ${named(kind)}` : `Lucky: ${named(kind)} instead of ${named(dealt)}`)
