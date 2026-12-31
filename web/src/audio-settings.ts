// The volumes of music and effects, in the settings panel.
import { play, setVolume, volume } from './audio'
import { $, make } from './dom'
import type { Volume } from './look'

const NAMES: Record<Volume, string> = { music: 'Music', effects: 'Effects' }

for (const which of Object.keys(NAMES) as Volume[]) {
  const label = make('label', '', NAMES[which])
  const slider = Object.assign(document.createElement('input'), { type: 'range', min: '0', max: '1', step: '0.05', id: `${which}-volume` })
  slider.value = String(volume(which))
  slider.oninput = () => {
    setVolume(which, Number(slider.value))
    if (which === 'effects') play.click()
  }
  // Arrow keys move the slider here, not the camera.
  slider.onkeydown = (event) => event.stopPropagation()
  label.append(slider)
  $('settings').append(label)
}
