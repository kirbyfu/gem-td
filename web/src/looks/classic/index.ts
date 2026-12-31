// The first look: glowing gems on dark slate, drawn with WebGPU. docs/LOOKS.md tells what a look has to bring.
import './style.css'
import './audio-settings.css'
import './luck.css'
import './results.css'
import './dev.css'
import './select.css'
import { COMBINE_FLASH, SPECIAL_FLASH } from './audio-effects'
import { iconOf, ROCK_ICON } from './icons'
import { loadModels } from './models'
import { moments } from './moments'
import { ClassicPicture, framing } from './picture'
import { sound } from './sound'
import { set } from './stage'
import type { Look, Stage } from '../../look'

const models = loadModels()

export async function open(stage: Stage): Promise<Look> {
  const picture = new ClassicPicture(stage, await models)
  await picture.renderer.init()
  set(stage, picture)
  return { framing, picture, moments, sound, icon: iconOf, rockIcon: ROCK_ICON, flash: { combine: COMBINE_FLASH, special: SPECIAL_FLASH } }
}
