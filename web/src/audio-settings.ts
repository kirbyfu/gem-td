// The small arrow beside the sound button: how loud music and effects are.
import { play, setVolume, volume, type Volume } from './audio'
import './audio-settings.css'
import { $, button, make } from './dom'

const NAMES: Record<Volume, string> = { music: 'Music', effects: 'Effects' }

const box = make('div')
box.id = 'sound-settings'
box.hidden = true
for (const which of Object.keys(NAMES) as Volume[]) {
  const label = make('label', '', NAMES[which])
  const slider = Object.assign(document.createElement('input'), { type: 'range', min: '0', max: '1', step: '0.05', id: `${which}-volume` })
  slider.value = String(volume(which))
  slider.oninput = () => {
    setVolume(which, Number(slider.value))
    if (which === 'effects') play.click()
  }
  label.append(slider)
  box.append(label)
}

const more = button('▾', () => show(!!box.hidden))
more.id = 'sound-more'
more.title = 'Volume of music and effects'
more.setAttribute('aria-label', more.title)
more.setAttribute('aria-expanded', 'false')
more.setAttribute('aria-controls', box.id)
function show(open: boolean): void {
  box.hidden = !open
  more.setAttribute('aria-expanded', String(open))
  more.classList.toggle('on', open)
}

const mute = $('mute')
const pair = make('div', 'joined')
mute.replaceWith(pair)
pair.append(mute, more)
// Not in the header, which scrolls and would cut it off on a small screen.
$('hud').append(box)

addEventListener('pointerdown', (event) => {
  if (!box.hidden && !box.contains(event.target as Node) && event.target !== more) show(false)
}, true)
for (const element of [box, more]) {
  element.addEventListener('keydown', (event) => {
    // Arrow keys move the slider here, not the camera. Space presses the button, not the game's main one.
    event.stopPropagation()
    if (event.key !== 'Escape' || box.hidden) return
    show(false)
    more.focus()
  })
}
