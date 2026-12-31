// Checks that the page can be heard: measures what reaches the speakers after real mouse, touch and keyboard
// input, the level of every sound on its own, and the music. Serves the page itself. Usage: [LOOK=jeweller] node sound.mjs [--save] [part...]
// With --save the rendered music and some effects are left as WAVs in build/audio/look (or audio-<look>/look), to listen to.
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const HEARD = -20 // dB, peak
const SILENT = -70

/** The looks that can be measured: where their sounds are, the pitch classes foreign to their key,
 * the share of a sound that may lie on those (recorded strings and bells have overtones and noise there), when their gems flash, and the bars of a section. */
const LOOKS = {
  classic: { sound: '/src/looks/classic/sound.ts', composer: '/src/looks/classic/audio-composer.ts', foreign: [1, 3, 6, 8, 11], flash: { combine: 0.24, special: 0.4 }, bars: 8, off: 0.12, files: 'audio' },
  jeweller: { sound: '/src/looks/jeweller/sound.ts', composer: '/src/looks/jeweller/audio-composer.ts', foreign: [0, 3, 5, 8, 10], flash: { combine: 0.3, special: 0.6 }, bars: 16, off: 0.15, files: 'audio-jeweller' },
  nexus: { sound: '/src/looks/nexus/sound.ts', composer: '/src/looks/nexus/audio-composer.ts', foreign: [1, 3, 5, 8, 10], flash: { combine: 0.3, special: 0.6 }, bars: 16, off: 0.15, files: 'audio-nexus' },
}
const look = process.env.LOOK ?? 'classic'
const own = LOOKS[look]
if (!own) throw new Error(`no sounds of ${look}; there are ${Object.keys(LOOKS).join(', ')}`)

// A cache of its own: a dev server that runs beside it would lose its files while this one fills it.
const server = await createServer({ cacheDir: `node_modules/.vite-sound${look === 'classic' ? '' : `-${look}`}`, server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' })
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
  const visit = async () => {
    await page.goto(`${url}?seed=7&difficulty=1&look=${look}`)
    for (let i = 0; !(await ask('!!window.gemtd')); i++) {
      if (i > 200) throw new Error("the page didn't start")
      await sleep(100)
    }
  }
  await visit()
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
    page, ask, press, visit,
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

async function first() {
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
}

// ---------- A round, with the sound interrupted and muted on the way ----------

async function round() {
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
  await game.page.evaluate(async () => { window.mood = (await import('/src/audio-mood.ts')).mood })
  const before = await game.ask('mood().theme')
  await heard('starting a wave', () => game.button('#main'))
  const during = await game.ask('mood().theme')
  check(before === 'calm' && during === 'wave', `the music is told of ${before}, then ${during}`)
  const told = await game.ask(`(() => {
    const { game } = window.gemtd
    const real = game.state
    const at = (change) => { game.state = { ...real, ...change }; return mood() }
    const all = [at({ wave: 31 }), at({ wave: 52 }), at({ phase: 4 }), at({ phase: 5 }), at({ lives: 2 })]
    game.state = real
    return all.slice(0, 4).map(({ theme }) => theme).join() + (all[4].danger > 0 && mood().danger === 0)
  })()`)
  check(told === 'boss,finale,won,losttrue', `and later of ${told.replace('true', '')} and few lives`)
  await heard('a refused command', () => game.page.keyboard.press('k').then(() => game.page.keyboard.press('u')).then(() => game.page.keyboard.press('u')))
  await game.close()
}

// ---------- Volume, and what the page remembers ----------

async function settings() {
  const set = await open(false)
  const slide = (which, value) => set.ask(`(() => {
    const slider = document.getElementById('${which}-volume')
    slider.value = ${value}
    slider.dispatchEvent(new Event('input'))
  })()`)
  await set.button('#settings-toggle')
  check((await set.label()) === 'Sound on' && await set.ask(`!document.getElementById('settings').hidden`), 'the settings open, and its press alone enables the sound')
  await set.page.screenshot({ path: new URL('../build/sound-settings.png', import.meta.url).pathname })
  await sleep(4000)
  const quiet = await set.peak(() => {}, 3000)
  check(quiet > -45 && quiet < -12, `music alone: ${quiet.toFixed(1)} dB`)
  await slide('music', 0)
  const none = await set.peak(() => {}, 800, 2500)
  check(none < SILENT, `music at 0: ${none.toFixed(1)} dB`)
  await slide('effects', 0)
  const still = await set.peak(set.place, 500, 300)
  check(still < SILENT, `effects at 0 as well, a gem: ${still.toFixed(1)} dB`)
  await slide('effects', 0.8)
  const back = await set.peak(set.place, 500, 300)
  check(back > HEARD, `effects back, a gem: ${back.toFixed(1)} dB`)
  await set.button('#mute')
  await set.visit()
  const kept = await set.ask(`[document.getElementById('mute').textContent, document.getElementById('music-volume').value, document.getElementById('effects-volume').value].join()`)
  check(kept === 'Sound off,0,0.8', `after a reload: ${kept}`)
  await set.button('#mute')
  check((await set.label()) === 'Sound on', `one press turns it on again: "${await set.label()}"`)
  await set.close()

  // ---------- A crowd asked for while the browser forbids sound ----------

  const blocked = await open(false)
  const cost = await blocked.page.evaluate(async (own) => {
    const { play } = await import(own.sound)
    const began = performance.now()
    for (let i = 0; i < 20000; i++) play.fire(i % 22, 3, 0)
    return performance.now() - began
  }, own)
  check(cost < 100, `20000 sounds while blocked take ${cost.toFixed(1)} ms`)
  await blocked.close()
}

// ---------- Rendering without a page to play, faster than real time ----------

async function studio() {
  const page = await browser.newPage()
  page.on('pageerror', (error) => check(false, `page error: ${error}`))
  await page.goto(`${url}src/style.css`)
  await page.evaluate((own) => {
    window.own = own
    const RATE = 48000
    let copies = 0
    // The music's own timer would run beside the rendering, which is far faster than real time.
    window.setInterval = () => 0
    /** Renders what `schedule` plays through a fresh copy of audio.ts. */
    async function render(schedule, seconds = 3) {
      const context = new OfflineAudioContext(2, RATE * seconds, RATE)
      const resume = () => OfflineAudioContext.prototype.resume.call(context)
      Object.defineProperty(context, 'state', { value: 'running' })
      context.resume = async () => {}
      window.AudioContext = function () { return context }
      // Volumes are remembered, but not from one rendering to the next.
      localStorage.clear()
      const audio = await import(`/src/audio.ts?copy=${copies++}`)
      const { loaded, sound } = await import(own.sound)
      await loaded
      let desk
      audio.use({ open: (...given) => (desk = sound.open(...given)) })
      const play = audio.heard(() => desk.effects)
      audio.unlock()
      await new Promise((done) => setTimeout(done))
      schedule(play, (at, act) => void context.suspend(at).then(() => { act(); void resume() }), audio)
      return context.startRendering()
    }
    /** The same with music in a mood that `moodAt` gives for each second. */
    const withMusic = (moodAt, seconds, more = () => {}) => render((play, at, audio) => {
      let now = 0
      audio.conduct(() => ({ intensity: 0, danger: 0, paused: false, seed: 7, ...moodAt(now) }))
      for (let time = 0.05; time < seconds; time += 0.2) at(time, () => { now = time; audio.pump() })
      more(play, (time, act) => at(Math.round(time / 0.2) * 0.2 + 0.1, act), audio)
    }, seconds)

    const peak = (buffer) => Math.max(...[0, 1].map((c) => buffer.getChannelData(c).reduce((max, v) => Math.max(max, Math.abs(v)), 0)))
    /** The buffer without the lows that small speakers can't reproduce. */
    async function audible(buffer) {
      const context = new OfflineAudioContext(2, buffer.length, RATE)
      const source = new AudioBufferSourceNode(context, { buffer })
      const filter = () => new BiquadFilterNode(context, { type: 'highpass', frequency: 300 })
      source.connect(filter()).connect(filter()).connect(context.destination)
      source.start()
      return context.startRendering()
    }
    /** Mean power of a stretch in seconds. */
    function power(buffer, from, to) {
      const [left, right] = [buffer.getChannelData(0), buffer.getChannelData(1)]
      const [first, end] = [Math.round(from * RATE), Math.min(left.length, Math.round(to * RATE))]
      let sum = 0
      for (let i = first; i < end; i++) sum += (left[i] ** 2 + right[i] ** 2) / 2
      return sum / (end - first)
    }
    /** The loudest 100 ms (RMS) of what small speakers can reproduce. */
    async function loudness(buffer) {
      const out = await audible(buffer)
      let best = 0
      for (let from = 0; from + 0.1 <= buffer.duration; from += 0.025) best = Math.max(best, power(out, from, from + 0.1))
      return Math.sqrt(best)
    }
    /**
     * The share of the energy between 200 and `top` Hz that lies on notes foreign to the look's key. The top has to be above
     * the note that a sound plays, or only the noise around it is judged, and else low: overtones may be foreign.
     */
    function foreign(buffer, top = 2000) {
      const SIZE = 16384
      const data = buffer.getChannelData(0)
      const [re, im] = [new Float64Array(SIZE), new Float64Array(SIZE)]
      let inside = 0
      let outside = 0
      for (let start = 0; start + SIZE <= data.length; start += SIZE) {
        for (let i = 0; i < SIZE; i++) {
          const j = parseInt(i.toString(2).padStart(14, '0').split('').reverse().join(''), 2)
          re[j] = data[start + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE))
          im[j] = 0
        }
        for (let half = 1; half < SIZE; half *= 2) {
          for (let k = 0; k < half; k++) {
            const [c, d] = [Math.cos((Math.PI * k) / half), -Math.sin((Math.PI * k) / half)]
            for (let i = k; i < SIZE; i += half * 2) {
              const [x, y] = [re[i + half] * c - im[i + half] * d, re[i + half] * d + im[i + half] * c]
              re[i + half] = re[i] - x
              im[i + half] = im[i] - y
              re[i] += x
              im[i] += y
            }
          }
        }
        for (let i = Math.ceil((200 * SIZE) / RATE); i < (top * SIZE) / RATE; i++) {
          const note = Math.round(69 + 12 * Math.log2((i * RATE) / SIZE / 440)) % 12
          if (own.foreign.includes(note)) outside += re[i] ** 2 + im[i] ** 2
          else inside += re[i] ** 2 + im[i] ** 2
        }
      }
      return outside / (inside + outside)
    }
    /** 16-bit samples as base64, to get them out of the page. */
    function packed(buffer) {
      const [left, right] = [buffer.getChannelData(0), buffer.getChannelData(1)]
      const bytes = new Uint8Array(Int16Array.from({ length: left.length * 2 }, (_, i) => (i % 2 ? right : left)[i >> 1] * 32767).buffer)
      let text = ''
      for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
      return btoa(text)
    }
    Object.assign(window, { render, withMusic, peak, power, loudness, audible, foreign, packed })
  }, own)
  return page
}

const save = process.argv.includes('--save')
const WAVS = new URL(`../build/${own.files}/look/`, import.meta.url)
mkdirSync(WAVS, { recursive: true })
function keepWav(name, base64) {
  if (!base64) return
  const data = Buffer.from(base64, 'base64')
  const head = Buffer.alloc(44)
  head.write('RIFF')
  head.writeUInt32LE(36 + data.length, 4)
  head.write('WAVEfmt ', 8)
  for (const [at, value, size] of [[16, 16, 4], [20, 1, 2], [22, 2, 2], [24, 48000, 4], [28, 192000, 4], [32, 4, 2], [34, 16, 2]]) head.writeUIntLE(value, at, size)
  head.write('data', 36)
  head.writeUInt32LE(data.length, 40)
  writeFileSync(new URL(`${name}.wav`, WAVS), Buffer.concat([head, data]))
}

// ---------- Every sound alone, and a crowd of them ----------

async function effects() {
  // Hundreds of renderings: several pages share the sounds, and one more has the crowds.
  const SHARES = 4
  const measured = await Promise.all(Array.from({ length: SHARES + 1 }, async (_, share) => (await studio()).evaluate(async ({ share, shares, save }) => {
    const types = [0, 1, 2, 3, 4, 5, 6, 7]
    const specials = Array.from({ length: 14 }, (_, i) => 8 + i)
    /** Sounds of moments that matter; those of every shot, which have to stay well below them; and the rest. */
    const important = [
      ...types.map((type) => ['place', type % 6, type, 0]), ['keep', 0], ['combine', 1], ['combine', 5], ['downgrade'], ['special'], ['divine'], ['upgrade'], ['chances'], ['lucky', 2, 0], ['lucky', 5, 0],
      ['refuse'], ['wave'], ['boss'], ['finale'], ['leak'], ['scored'], ['lost'], ['death', 1, 0, 0],
    ]
    const frequent = [...types.map((type) => ['fire', type, 0, 0]), ...specials.map((shape) => ['fire', shape, 0, 0]), ...types.map((type) => ['hit', type, 0])]
    const occasional = [
      ['waveEnd'], ['rocks', 1], ['rocks', 4], ['clear'], ['crit', 0, false, 0], ['crit', 1, false, 0], ['crit', 2, false, 0], ['crit', 2, true, 0], ['stun', 0], ['storm', 20, 0], ['storm', 13, 0], ['gold'], ['level'],
      ['death', 0, 0, 0], ['death', 0, 8, 0], ['death', 0, 30, 0], ['click'],
    ]
    const faint = [['hover']]
    /** Sounds with notes, which have to be the key's. */
    const tonal = ['place', 'keep', 'combine', 'downgrade', 'special', 'divine', 'upgrade', 'chances', 'lucky', 'wave', 'finale', 'scored', 'lost', 'waveEnd', 'gold', 'level', 'crit']
    const rows = []
    const random = Math.random
    let turn = 0
    if (share < shares) for (const [group, sounds] of Object.entries({ important, frequent, occasional, faint })) {
      for (const [name, ...args] of sounds) {
        const order = turn++
        if (order % shares !== share) continue
        const row = { order, group, name: [name, ...args].join(' '), peak: 0, quietest: Infinity, loudest: 0, foreign: 0 }
        // Which of its clips a sound plays, and how far off pitch, is drawn by lot: four fixed draws reach them all.
        for (const draw of tonal.includes(name) ? [0.125, 0.375, 0.625, 0.875] : [0.125, 0.875]) {
          Math.random = () => draw
          const buffer = await render((play, at) => at(0.3, () => play[name](...args)))
          const level = await loudness(buffer)
          row.peak = Math.max(row.peak, peak(buffer))
          row.quietest = Math.min(row.quietest, level)
          row.loudest = Math.max(row.loudest, level)
          if (tonal.includes(name)) row.foreign = Math.max(row.foreign, foreign(buffer, name === 'crit' ? 2500 : 2000)) // Its highest is D7, 2349 Hz.
        }
        Math.random = random
        rows.push(row)
      }
    }
    if (share < shares) return { rows }
    const battle = (play, at) => {
      for (let i = 3; i < 170; i++) at(i / 30, () => {
        for (const shape of [...types, ...specials]) play.fire(shape, 5, 0)
        for (const type of types) play.hit(type, 0)
        play.crit(i % 3, i % 2 === 0, 0); play.stun(0); play.storm(20, 0); play.storm(13, 0); play.gold(); play.level()
        play.death(0, i % 14, 0)
        if (i % 30 === 0 && i > 90) { play.leak(); play.death(1, 0, 0); play.boss(); play.finale(); play.special(); play.upgrade(); play.combine(4); play.place(4, 0, 0) }
      })
    }
    const crowd = await render(battle, 6)
    /** Attacks, each with its hit and a kill for every tenth, at so many a second: how loud it gets. */
    const rates = []
    for (const rate of [5, 20, 100, 500, 2000]) {
      const buffer = await render((play, at) => {
        let owed = 0
        let n = 0
        for (let i = 3; i < 110; i++) at(i / 30, () => {
          for (owed += rate / 30; owed >= 1; owed--, n++) {
            const shape = (n * 5) % 22
            play.fire(shape, 3, 0)
            play.hit(shape % 8, 0)
            if (n % 10 === 0) play.death(0, n % 14, 0)
          }
        })
      }, 4)
      rates.push([rate, Math.sqrt(power(await audible(buffer), 1.5, 3.5)), save && packed(buffer)])
    }
    /** Critical hits alone, mostly small with a middle one in five and a huge one in twenty, at so many a second. */
    const hails = []
    for (const rate of [3, 10, 30, 120]) {
      const buffer = await render((play, at) => {
        let owed = 0
        let n = 0
        for (let i = 3; i < 110; i++) at(i / 30, () => {
          for (owed += rate / 30; owed >= 1; owed--, n++) play.crit(n % 20 === 7 ? 2 : n % 5 === 0 ? 1 : 0, n % 9 === 0, 0)
        })
      }, 4)
      hails.push([rate, Math.sqrt(power(await audible(buffer), 0.5, 3.5)), peak(buffer), save && packed(buffer)])
    }
    return { rows, crowd: peak(crowd), rates, hails, wav: save && packed(crowd) }
  }, { share, shares: SHARES, save })))
  const levels = { ...measured.at(-1), rows: measured.flatMap(({ rows }) => rows).sort((a, b) => a.order - b.order) }
  keepWav('crowd', levels.wav)
  const loudest = Math.max(...levels.rows.filter((row) => row.group === 'frequent').map((row) => db(row.loudest)))
  const FITS = {
    important: (level) => level > -24 && level > loudest + 6,
    frequent: (level) => level > -42,
    occasional: (level) => level > -36 && level < -17,
    faint: (level) => level > -48 && level < -30,
  }
  for (const { group, name, peak, foreign, ...row } of levels.rows) {
    const [low, high] = [db(row.quietest), db(row.loudest)]
    const key = foreign > 0 ? `, ${(foreign * 100).toFixed(1)}% off the key` : ''
    check(FITS[group](low) && FITS[group](high) && peak < 1 && foreign < own.off, `${name}: loudness ${low.toFixed(1)}${high - low < 0.05 ? '' : ` to ${high.toFixed(1)}`} dB, peak ${db(peak).toFixed(1)} dB${key}`)
  }
  check(levels.crowd < 1, `a crowd of sounds peaks at ${db(levels.crowd).toFixed(1)} dB`)
  const crits = levels.rows.filter((row) => row.name.startsWith('crit')).map((row) => [db(row.quietest), db(row.loudest)])
  check(crits.every(([low], i) => i === 0 || low > crits[i - 1][1] + (i < 3 ? 2 : -0.5)), `critical hits grow with their size: ${crits.map((levels) => levels.map((level) => level.toFixed(1)).join(' to ')).join(', ')} dB`)
  const hail = levels.hails.map(([, volume]) => db(volume))
  for (const [rate, , , wav] of levels.hails) keepWav(`crits-${rate}-a-second`, wav)
  check(hail.at(-1) < -24 && hail.at(-1) - hail[1] < 5 && levels.hails.every(([, , peak]) => peak < 0.9),
    `critical hits at ${levels.hails.map(([rate]) => rate).join(', ')} a second are ${hail.map((v) => v.toFixed(1)).join(', ')} dB loud`)
  const volumes = levels.rates.map(([, volume]) => db(volume))
  for (const [rate, , wav] of levels.rates) keepWav(`battle-${rate}-a-second`, wav)
  check(volumes.at(-1) < -21 && volumes.at(-1) - volumes[2] < 4 && volumes.every((v, i) => i === 0 || v > volumes[i - 1] - 1),
    `attacks at ${levels.rates.map(([rate]) => rate).join(', ')} a second are ${volumes.map((v) => v.toFixed(1)).join(', ')} dB loud`)
}

// ---------- Music ----------

async function music() {
  const page = await studio()
  const THEMES = {
    calm: { theme: 'calm' }, 'early wave': { theme: 'wave', intensity: 0.2 }, 'middle wave': { theme: 'wave', intensity: 0.55 },
    'late wave': { theme: 'wave', intensity: 0.95 }, 'late wave, few lives': { theme: 'wave', intensity: 0.95, danger: 0.8 },
    boss: { theme: 'boss' }, finale: { theme: 'finale' }, won: { theme: 'won' }, lost: { theme: 'lost' }, paused: { theme: 'wave', intensity: 0.55, paused: true },
  }
  const SECONDS = save ? 52 : 14
  const loud = {}
  for (const [name, mood] of Object.entries(THEMES)) {
    const { wav, ...row } = await page.evaluate(async ({ mood, seconds, save }) => {
      const buffer = await withMusic(() => mood, seconds)
      return { loud: Math.sqrt(power(await audible(buffer), 5, seconds)), full: Math.sqrt(power(buffer, 5, seconds)), peak: peak(buffer), foreign: foreign(buffer), wav: save && packed(buffer) }
    }, { mood, seconds: SECONDS, save })
    keepWav(`music-${name.replace(/\W+/g, '-')}`, wav)
    loud[name] = db(row.loud)
    check(row.loud > 10 ** (-52 / 20) && db(row.loud) < -22 && row.peak < 0.9 && row.foreign < own.off,
      `music, ${name}: ${db(row.full).toFixed(1)} dB, ${db(row.loud).toFixed(1)} dB on small speakers, peak ${db(row.peak).toFixed(1)} dB, ${(row.foreign * 100).toFixed(1)}% off the key`)
  }
  check(loud.calm < loud['middle wave'] && loud['early wave'] < loud['middle wave'] && loud['middle wave'] < loud['late wave'] && loud['late wave'] < loud.finale, 'the music grows from calm to the finale')
  check(loud.paused < loud['middle wave'] - 5, 'a pause muffles it')

  const changes = await page.evaluate(async () => {
    // Effects off, so that what is left is the music under them.
    const run = (effect) => withMusic(() => ({ theme: 'wave', intensity: 0.95 }), 14, (play, at, audio) => {
      audio.setVolume('effects', 0)
      if (effect) at(6, () => play[effect](1, 0, 0))
    })
    const plain = await run()
    const ratio = (one, from, to) => 10 * Math.log10(power(one, from, to) / power(plain, from, to))
    const ducks = {}
    for (const effect of ['combine', 'special', 'boss', 'leak']) {
      const one = await run(effect)
      ducks[effect] = { before: ratio(one, 4, 6), during: ratio(one, 6.2, 6.5), after: ratio(one, 11.5, 13.5) }
    }
    // The gems are drawn together, then a hush, then the chord.
    const moments = {}
    for (const [name, flash] of Object.entries(own.flash)) {
      const one = await render((play, at) => at(0.3, () => play[name](1)))
      const began = Math.ceil((0.3 * 48000) / 128) * 128 / 48000
      moments[name] = { gather: power(one, began, began + flash - 0.03), hush: power(one, began + flash - 0.004, began + flash + 0.004), chord: power(one, began + flash + 0.015, began + flash + 0.2) }
    }
    // From calm to a wave to a boss: when does the new music come in?
    const turn = await withMusic((now) => ({ theme: now < 5 ? 'calm' : now < 11 ? 'wave' : 'boss', intensity: 0.95 }), 18)
    const heard = await audible(turn)
    const each = Array.from({ length: 17 }, (_, i) => Math.round(10 * Math.log10(power(heard, i + 0.5, i + 1.5) + 1e-9)))

    // 40 minutes of notes, without playing them.
    const { compose } = await import(own.composer)
    const sections = (theme) => Array.from({ length: 95 }, (_, section) => JSON.stringify(Array.from({ length: own.bars }, (_, bar) => compose(7, section, bar, theme).map(({ at, layer, midi }) => [at, layer, midi]))))
    const [calm, wave] = [sections('calm'), sections('wave')]
    const notes = ['calm', 'wave', 'boss', 'finale', 'won', 'lost'].flatMap((theme) => Array.from({ length: 760 }, (_, i) => compose(7, Math.floor(i / own.bars), i % own.bars, theme)).flat())
    return {
      ducks, moments, each,
      distinct: [new Set(calm).size, new Set(wave).size],
      same: JSON.stringify(compose(3, 5, 2, 'wave')) === JSON.stringify(compose(3, 5, 2, 'wave')) && JSON.stringify(compose(3, 5, 2, 'wave')) !== JSON.stringify(compose(4, 5, 2, 'wave')),
      foreign: notes.filter(({ midi, layer }) => midi > 0 && layer !== 'danger' && own.foreign.includes(midi % 12)).length,
    }
  })
  for (const [name, { before, during, after }] of Object.entries(changes.ducks)) {
    check(Math.abs(before) < 3 && during < -6 && after > -3, `${name} ducks the music: ${before.toFixed(1)} dB before, ${during.toFixed(1)} during, ${after.toFixed(1)} after`)
  }
  for (const [name, { gather, hush, chord }] of Object.entries(changes.moments)) {
    const [a, b, c] = [gather, hush, chord].map((power) => db(Math.sqrt(power)))
    check(b < a - 8 && b < c - 12, `${name}: drawn together ${a.toFixed(1)} dB, hush ${b.toFixed(1)}, chord ${c.toFixed(1)}`)
  }
  console.log(`     calm, a wave from 5 s, a boss from 11 s, in dB each second: ${changes.each.join(' ')}`)
  check(changes.distinct.every((n) => n > 90), `of 95 sections, 40 minutes, ${changes.distinct.join(' and ')} are different`)
  check(changes.same, 'a seed always gives the same notes, another seed others')
  check(changes.foreign === 0, `${changes.foreign} notes foreign to the key`)
}

// ---------- All of it ----------

// In parallel: each part has pages of its own.
const parts = { first, round, settings, effects, music }
const chosen = process.argv.slice(2).filter((name) => name !== '--save')
for (const name of chosen) if (!parts[name]) throw new Error(`no part ${name}; there are ${Object.keys(parts).join(', ')}`)
await Promise.all(Object.entries(parts).filter(([name]) => !chosen.length || chosen.includes(name)).map(([, part]) => part()))

await browser.close()
await server.close()
if (failures.length) {
  console.error(`${failures.length} failed`)
  process.exit(1)
}
