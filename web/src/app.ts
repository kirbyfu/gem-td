// The page around the game: the frame loop, the sound button and how a run begins. main.ts brings it in.
import { listen, setMuted, soundState } from './audio'
import './audio-mood'
import './audio-settings'
import { $ } from './dom'
import { advance, command, game, look, refresh, sim, view } from './game'
import './events'
import './coverage'
import { dev, openScenario, openText, SCENARIOS } from './dev'
import { toggleDev } from './dev-panel'
import { drawGuide, guideApi } from './guide'
import { drawStats, runMain } from './hud'
import { drawLive } from './panel'
import { panFromKeys } from './input'
import './groups'
import { placeFilling } from './fill'
import { placePreview } from './preview'
import { placeMarks } from './report'
import { placeLeg } from './route'
import { begin, goOn, showStart, waiting } from './screens'
import { listHistory, takeHistoryHandover } from './history'
import { current, takeOver } from './saved'
import { select, selection } from './selection'
import { watchFrames } from './settings'
import { Command, Option, Phase, TICK, PACE } from './sim'
import './tip'

// ---------- Sound button ----------

const mute = $<HTMLButtonElement>('mute')
const SOUND = {
  on: ['Sound on', 'Turn sound off'],
  off: ['Sound off', 'Turn sound on'],
  blocked: ['Enable sound', 'The browser allows sound after a click, a tap or a key press'],
} as const
function drawMute(): void {
  ;[mute.textContent, mute.title] = SOUND[soundState()]
}
// Any input unblocks sound, often before its click arrives here. A press on "Enable sound" must not then mute it.
let wasBlocked = false
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => (wasBlocked = soundState() === 'blocked'), true)
mute.onclick = () => {
  if (!wasBlocked) setMuted(soundState() !== 'off')
}
listen(drawMute)
drawMute()

// ---------- Frame loop ----------

/** The most ticks in one frame. After a stall the game slows down instead of trying to catch up. */
const MOST_TICKS = 20
/** Seconds between a settled draft and a wave that starts by itself. */
const AUTO_DELAY = 1.2

let last = performance.now()
let owed = 0
let liveAt = 0
let ready = 0

/** Starts the wave when auto-start is on, but not while the player is busy with the board. */
function autoStart(dt: number): void {
  const busy = game.removing || game.moving >= 0 || !$('book').hidden || game.speed === 0
  if (!game.auto || game.state.phase !== Phase.Ready || busy) ready = 0
  else if ((ready += dt) > AUTO_DELAY) {
    ready = 0
    runMain()
  }
}

function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, 0.1)
  last = now
  panFromKeys(dt)
  if (waiting()) ready = 0
  else if (game.state.phase === Phase.Wave) {
    owed += dt * game.speed * PACE
    const ticks = Math.min(Math.floor(owed / TICK), MOST_TICKS)
    owed = Math.min(owed - ticks * TICK, TICK)
    if (ticks > 0) {
      advance(ticks)
      drawStats()
    }
    if (now > liveAt) {
      liveAt = now + 300
      drawLive()
    }
  } else {
    owed = 0
    autoStart(dt)
  }
  placeMarks()
  placeLeg()
  placePreview()
  placeFilling()
  view.speed = game.speed
  view.render(sim, owed / TICK, dt)
  drawGuide()
  watchFrames(now)
}

addEventListener('resize', () => view.resize())
view.resize()
refresh()

// `?seed=7&difficulty=1` goes straight into that run, with `&slates` one with slates; a seed alone is filled in on the start screen.
const params = new URLSearchParams(location.search)
const seed = params.get('seed')
// A page that only changed its look goes on where it was, whatever the address says.
const left = takeOver()
if (left) goOn(left)
else if (takeHistoryHandover()) { /* Reopened history view after changing look. */ }
else if (seed !== null && params.has('difficulty')) begin(Number(seed) >>> 0, Math.min(5, Number(params.get('difficulty')) | 0), params.has('slates') ? Option.Slates : 0)
else showStart(seed ?? '')
// `?dev` opens the dev mode, `?dev=spiral` that scenario too.
if (params.has('dev')) {
  toggleDev(true)
  if (!left) openScenario(params.get('dev')!)
}

await look.picture.warm()
view.render(sim, 0, 0)
drawGuide(true)
document.body.classList.add('drawn')
view.loop(frame)

declare global { interface Window { gemtd: unknown } }
// For the scripts beside this folder and for the console. Nothing in the game reads it.
// `picture` is the look's own: what is in it differs from look to look.
window.gemtd = { sim, view, look, picture: look.picture, game, frame, Command, advance, begin, command, refresh, select, selection, state: () => sim.state(), guide: guideApi, history: { list: listHistory }, dev: { send: dev, current, openScenario, openText, SCENARIOS } }
