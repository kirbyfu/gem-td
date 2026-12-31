// Which gems go into what has just been made, from the events that tell of it. A look draws them on their way.
import { KIND_LOOKS } from './content'
import { look, sim, view } from './game'
import type { Batch } from './look'
import { Event, EVENT, FIRST_SLATE, QUALITIES } from './sim'

/** The gems that `count` events put into another, and how long that takes. `view` still has the board from before. */
export function fusionOf(all: Float32Array, count: number): Pick<Batch, 'parts' | 'wait'> {
  const { combine, special: grandly } = look.flash
  let wait = 0
  const parts: number[] = []
  for (let i = 0; i < count; i++) {
    const at = i * EVENT
    const made = all[at]
    if (made === Event.SlateMade && view.stands(all[at + 6]!)) {
      wait = KIND_LOOKS[all[at + 1]!]!.step === 1 ? grandly : combine
      slateParts(all, count, all[at + 1]!, all[at + 6]!, parts)
    }
    if (made !== Event.Combined && made !== Event.SpecialMade) continue
    const special = made === Event.SpecialMade
    wait = special || KIND_LOOKS[all[at + 1]!]!.grand ? grandly : combine
    const own = view.kindAt(all[at + 7]!)
    const recipe = special ? sim.recipes[all[at + 6]!]! : undefined
    if (recipe?.types) {
      // Any gems of a quality. Those it takes turn to rock before the rest of the draft.
      for (let j = 0; j < count && parts.length < recipe.types - 1; j++) if (all[j * EVENT] === Event.Rocked && all[j * EVENT + 1]! % QUALITIES === recipe.quality) parts.push(all[j * EVENT + 7]!)
      continue
    }
    const kinds = recipe ? [...recipe.from] : Array<number>(all[at + 1]! - own > 1 ? 4 : 2).fill(own)
    // The gem that becomes the new one stays where it is.
    kinds.splice(Math.max(0, kinds.indexOf(own)), 1)
    // The others are among those that turned to rock.
    for (let j = 0; j < count; j++) {
      const which = all[j * EVENT] === Event.Rocked ? kinds.indexOf(all[j * EVENT + 1]!) : -1
      if (which < 0) continue
      kinds.splice(which, 1)
      parts.push(all[j * EVENT + 7]!)
    }
  }
  return { parts, wait }
}

/** The same for a slate, whose recipe leaves a choice. One made of slates that lie on the board has no gems to draw in. */
function slateParts(all: Float32Array, count: number, kind: number, from: number, parts: number[]): void {
  const slotsOf = (slate: number): number[][] => {
    const { gem, beside, parts: two } = sim.slates[slate - FIRST_SLATE]!
    return two.length > 0 ? two.flatMap(slotsOf) : [[gem], beside]
  }
  const slots = slotsOf(kind)
  const fill = (gem: number): boolean => {
    const slot = slots.findIndex((able) => able.includes(gem))
    if (slot >= 0) slots.splice(slot, 1)
    return slot >= 0
  }
  fill(view.kindAt(from))
  for (let j = 0; j < count; j++) if (all[j * EVENT] === Event.Rocked && fill(all[j * EVENT + 1]!)) parts.push(all[j * EVENT + 7]!)
}
