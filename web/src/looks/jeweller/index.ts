// Jeweller: cut stones in gold on a board of dark stone, at a workbench.
import './style.css'
// The licences of the fonts go with them into the build.
import './fonts/OFL-cormorant.txt?url&no-inline'
import './fonts/OFL-sans.txt?url&no-inline'
import type { Look, Moments, Stage } from '../../look'
import { dressOf } from './dress'
import { feelOf } from './feel'
import { flash, framing } from './framing'
import { hearOf } from './hear'
import { iconOf } from './icons'
import { JewellerPicture } from './picture'
import { KINDS } from '../../sim'
import { sound } from './sound'

/** Each moment for the eye, then for the ear. */
function both(seen: Moments, heard: Partial<Moments>): Moments {
  return Object.fromEntries(Object.entries(seen).map(([name, see]) => {
    const hear = heard[name as keyof Moments] as ((...all: unknown[]) => void) | undefined
    return [name, hear ? (...all: unknown[]) => { (see as (...all: unknown[]) => void)(...all); hear(...all) } : see]
  })) as unknown as Moments
}

export async function open(stage: Stage): Promise<Look> {
  const picture = await JewellerPicture.open(stage)
  const look: Look = {
    framing, picture, moments: both(feelOf(picture), hearOf(stage)), sound, flash,
    icon: iconOf,
    // It comes after the last kind.
    rockIcon: iconOf(KINDS),
    dress: dressOf(stage.sim, (kind) => iconOf(kind)),
  }
  return look
}
