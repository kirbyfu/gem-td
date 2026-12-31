// Pictures of gems for the page, which the look makes.
import { kindName } from './content'
import { look } from './game'

/** The picture of a gem or slate, as markup. */
export const iconOf = (kind: number): string => look.icon(kind)
/** The picture of a rock. */
export const ROCK_ICON = look.rockIcon
/** The picture of a kind and its name, which stay on one line. */
export const named = (kind: number): string => `<span class="named">${iconOf(kind)}${kindName(kind)}</span>`
