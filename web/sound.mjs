// Checks that the page can be heard: measures what reaches the speakers after real mouse, touch and keyboard
// input, then the level of every sound on its own. Serves the page itself. Usage: node sound.mjs
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const HEARD = -20 // dB, peak
const SILENT = -70

const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' })
await server.listen()
const url = server.resolvedUrls.local[0]
// Playwright mutes the browser's output, which is after the point measured here. No autoplay flags: the
// browser's own rules are what is being tested.
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium',
  args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=vulkan', '--ignore-gpu-blocklist'],
})
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
const db = (x) => 20 * Math.log10(Math.max(x, 1e-6))
const failures = []
function check(ok, text) {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`)
  if (!ok) failures.push(text)
}

/** Runs in the page before its scripts: listens in on whatever is connected to the output. */
function tap() {
  const connect = AudioNode.prototype.connect
  window.heard = { peak: 0 }
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioDestinationNode && this.context instanceof AudioContext) {
      window.heard.context = this.context
      const analyser = new AnalyserNode(this.context, { fftSize: 8192 })
      const samples = new Float32Array(8192)
      connect.call(this, analyser)
      setInterval(() => {
        analyser.getFloatTimeDomainData(samples)
        for (const v of samples) window.heard.peak = Math.max(window.heard.peak, Math.abs(v))
      }, 40)
    }
    return connect.call(this, to, ...rest)
  }
}

async function open(touch) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: touch, isMobile: touch })
  const page = await context.newPage()
  page.on('pageerror', (error) => check(false, `page error: ${error}`))
  await page.addInitScript(tap)
  const cdp = await context.newCDPSession(page)
  // Playwright's own evaluate counts as a user gesture and would unblock the sound by itself.
  const ask = async (expression) => {
    const { result, exceptionDetails } = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, userGesture: false })
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    return result.value
  }
  await page.goto(`${url}?seed=7&difficulty=1`)
  for (let i = 0; !(await ask('!!window.gemtd')); i++) {
    if (i > 200) throw new Error("the page didn't start")
    await sleep(100)
  }
  const finger = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  const press = async ({ x, y }) => {
    if (!touch) return page.mouse.click(x, y)
    await finger('touchStart', { x, y })
    await sleep(60)
    await finger('touchEnd')
  }
  const middle = (selector) => ask(`(() => {
    const box = document.querySelector('${selector}').getBoundingClientRect()
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  })()`)
  return {
    page, ask, press,
    button: async (selector) => press(await middle(selector)),
    /** A buildable cell on the route that no part of the HUD covers. */
    place: async () => press(await ask(`(() => {
      const { sim, view, Command } = window.gemtd
      for (const cell of new Set(sim.route().points)) {
        const at = view.project(cell)
        if (document.elementFromPoint(at.x, at.y)?.id === 'view' && sim.route(Command.Place, cell).code === 0) return at
      }
      throw new Error('nowhere to build')
    })()`)),
    label: () => ask(`document.getElementById('mute').textContent`),
    state: () => ask('window.heard.context?.state'),
    /** The peak in dB while `act` runs and shortly after, once earlier sounds have died away. */
    peak: async (act, after = 500, before = 0) => {
      await sleep(before)
      await ask('void (window.heard.peak = 0)')
      await act()
      await sleep(after)
      return db(await ask('window.heard.peak'))
    },
    close: () => context.close(),
  }
}

// ---------- The very first input, of every kind ----------

const firsts = [
  ['mouse on the board', false, (game) => game.place()],
  ['finger on the board', true, (game) => game.place()],
  ['mouse on a speed button', false, (game) => game.button('[data-speed="2"]')],
  ['finger on a speed button', true, (game) => game.button('[data-speed="2"]')],
  ['mouse on Enable sound, then a gem', false, async (game) => { await game.button('#mute'); await game.place() }],
  ['finger on Enable sound, then a gem', true, async (game) => { await game.button('#mute'); await game.place() }],
  ['keyboard', false, (game) => game.page.keyboard.press('u')],
]
for (const [name, touch, act] of firsts) {
  const game = await open(touch)
  const label = await game.label()
  check(label === 'Enable sound', `before any input the button says "${label}"`)
  const peak = await game.peak(() => act(game))
  const [state, after] = [await game.state(), await game.label()]
  check(state === 'running' && after === 'Sound on' && peak > HEARD, `first input, ${name}: ${state}, "${after}", ${peak.toFixed(1)} dB`)
  await game.close()
}

// ---------- A round, with the sound interrupted and muted on the way ----------

const game = await open(false)
const heard = async (name, act, after) => {
  const peak = await game.peak(act, after)
  check(peak > HEARD, `${name}: ${peak.toFixed(1)} dB`)
}
for (let i = 1; i <= 3; i++) await heard(`gem ${i}`, game.place)

await game.ask('void window.heard.context.suspend()')
await sleep(200)
check((await game.label()) === 'Enable sound', `when the browser stops the sound the button says "${await game.label()}"`)
await heard('gem 4, after the browser stopped the sound', game.place)
check((await game.label()) === 'Sound on', `then the button says "${await game.label()}"`)

await game.button('#mute')
check((await game.label()) === 'Sound off', `muted, the button says "${await game.label()}"`)
const muted = await game.peak(game.place, 500, 500)
check(muted < SILENT, `gem 5, muted: ${muted.toFixed(1)} dB`)
await game.button('#mute')
check((await game.label()) === 'Sound on', `unmuted, the button says "${await game.label()}"`)

await game.press(await game.ask(`(() => {
  const { sim, view } = window.gemtd
  return view.project(sim.cells().findIndex((cell) => (cell & 63) === 2))
})()`))
await heard('keeping a gem', () => game.page.keyboard.press('k'))
await heard('removing a rock', () => game.page.keyboard.press('x').then(async () => game.press(await game.ask(`(() => {
  const { sim, view } = window.gemtd
  return view.project(sim.cells().findIndex((cell) => (cell & 63) === 1))
})()`))))
await heard('starting a wave', () => game.button('#main'))
await heard('a refused command', () => game.page.keyboard.press('k').then(() => game.page.keyboard.press('u')).then(() => game.page.keyboard.press('u')))
await game.close()

// ---------- Every sound alone, and a crowd of them ----------

const page = await browser.newPage()
await page.goto(`${url}src/style.css`)
const levels = await page.evaluate(async () => {
  const RATE = 48000
  let copies = 0
  /** Renders what `schedule` plays through a fresh copy of audio.ts. */
  async function render(schedule) {
    const context = new OfflineAudioContext(2, RATE * 3, RATE)
    const resume = () => OfflineAudioContext.prototype.resume.call(context)
    Object.defineProperty(context, 'state', { value: 'running' })
    context.resume = async () => {}
    window.AudioContext = function () { return context }
    const audio = await import(`/src/audio.ts?copy=${copies++}`)
    audio.unlock()
    await new Promise((done) => setTimeout(done))
    schedule(audio.play, (at, act) => void context.suspend(at).then(() => { act(); void resume() }))
    return context.startRendering()
  }
  const peak = (buffer) => Math.max(...[0, 1].map((c) => buffer.getChannelData(c).reduce((max, v) => Math.max(max, Math.abs(v)), 0)))
  /** The loudest 100 ms (RMS) of what small speakers can reproduce. */
  async function loudness(buffer) {
    const context = new OfflineAudioContext(2, buffer.length, RATE)
    const source = new AudioBufferSourceNode(context, { buffer })
    const filter = () => new BiquadFilterNode(context, { type: 'highpass', frequency: 300 })
    source.connect(filter()).connect(filter()).connect(context.destination)
    source.start()
    const out = await context.startRendering()
    const [left, right] = [out.getChannelData(0), out.getChannelData(1)]
    let best = 0
    for (let from = 0; from + RATE / 10 <= left.length; from += RATE / 40) {
      let sum = 0
      for (let i = from; i < from + RATE / 10; i++) sum += (left[i] ** 2 + right[i] ** 2) / 2
      best = Math.max(best, sum / (RATE / 10))
    }
    return Math.sqrt(best)
  }
  const types = [0, 1, 2, 3, 4, 5, 6, 7]
  /** Sounds of moments that matter; those of every shot, which have to stay well below them; and the rest. */
  const important = {
    place: [0, 0, 0], keep: [0], combine: [1], downgrade: [], special: [], upgrade: [], chances: [],
    refuse: [], wave: [], finale: [], leak: [], scored: [], lost: [],
  }
  const frequent = [...types.map((type) => ['fire', type, 0, 0]), ...[0, 5].map((type) => ['hit', type, 0])]
  const occasional = [['rock', 0], ['clear'], ['crit', 0], ['stun', 0], ['storm', 0], ['gold'], ['level'], ['death', 0, 0, 0]]
  const rows = []
  const measure = async (group, name, args) => {
    const buffer = await render((play, at) => at(0.3, () => play[name](...args)))
    rows.push({ group, name: [name, ...(['fire', 'hit'].includes(name) ? [args[0]] : [])].join(' '), peak: peak(buffer), loudness: await loudness(buffer) })
  }
  for (const [name, args] of Object.entries(important)) await measure('important', name, args)
  for (const [name, ...args] of frequent) await measure('frequent', name, args)
  for (const [name, ...args] of occasional) await measure('occasional', name, args)
  const crowd = await render((play, at) => {
    for (let i = 3; i < 80; i++) at(i / 30, () => {
      for (const type of types) { play.fire(type, 5, 0); play.hit(type, 0) }
      play.crit(0); play.stun(0); play.storm(0); play.gold(); play.level()
      play.death(0, i % 14, 0)
      if (i % 30 === 0) { play.leak(); play.death(1, 0, 0); play.wave(); play.finale(); play.special(); play.upgrade(); play.combine(4); play.place(4, 0, 0) }
    })
  })
  return { rows, crowd: peak(crowd) }
})
const loudest = Math.max(...levels.rows.filter((row) => row.group === 'frequent').map((row) => db(row.loudness)))
for (const { group, name, peak, loudness } of levels.rows) {
  const level = db(loudness)
  const ok = group === 'important' ? level > -24 && level > loudest + 6 : group === 'frequent' ? level > -42 : level > -36 && level < -20
  check(ok && peak < 1, `${name}: loudness ${level.toFixed(1)} dB, peak ${db(peak).toFixed(1)} dB`)
}
check(levels.crowd < 1, `a crowd of sounds peaks at ${db(levels.crowd).toFixed(1)} dB`)

await browser.close()
await server.close()
if (failures.length) {
  console.error(`${failures.length} failed`)
  process.exit(1)
}
