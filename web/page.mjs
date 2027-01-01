// What the scripts that play the page share: the browser, a page in a given run, and runs played ahead in Node.
import { chromium } from 'playwright-core'
import { load, COMMAND, PHASE } from '../scripts/sim.mjs'
import { Dev } from './src/save.ts'

export const URL = process.env.PAGE ?? 'http://localhost:5173/'
/** The look that the pages have, if the script doesn't change it. */
export const LOOK = process.env.LOOK ?? 'jeweller'

export const launch = (...args) => chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium',
  args: ['--enable-features=Vulkan', '--use-angle=vulkan', '--ignore-gpu-blocklist', '--mute-audio', ...args],
})

/** The simulation in Node, for finding seeds and playing ahead. */
export const sim = await load()

/** A run in Node that writes down everything done to it, as [command, cell, arg] or [0, ticks]. */
export function recorded(seed, difficulty, extras = 0) {
  const run = sim.start(seed, { difficulty, extras })
  const log = []
  return {
    ...run, log, seed, difficulty, extras,
    make: (kind, cells, arg = 0) => {
      const code = run.make(kind, cells, arg)
      if (code === 0) log.push([kind, cells, arg])
      return code
    },
    command: (kind, cell = 0, arg = 0) => {
      const code = run.command(kind, cell, arg)
      if (code === 0) log.push([kind, cell, arg])
      return code
    },
    tick: (count = 1) => {
      run.tick(count)
      log.push([0, count])
    },
  }
}

/** Lets the page answer `signs()`: what Jeweller and Nexus draw to tell things, by its number in `Sign` in their signs.ts. Rings are 0. */
export const readSigns = () => {
  window.signs = () => window.gemtd.picture.signs.meshes.flatMap(({ geometry }) => {
    const [a, b, d] = ['a', 'b', 'd'].map((name) => geometry.getAttribute(name))
    return Array.from({ length: geometry.instanceCount }, (_, i) => ({ kind: b.getZ(i), x: a.getX(i), z: a.getZ(i), power: b.getW(i), radius: d.getX(i) }))
  })
}

export async function openPage(browser, { size = [1600, 900], touch = false, query = '', fresh = false } = {}) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: touch })
  // As if chosen in the settings before, so that it outlasts reloads.
  await context.addInitScript((look) => { try { localStorage['gemtd.look'] ??= JSON.stringify(look) } catch { /* A scenario may forbid storage. */ } }, LOOK)
  // `Auto` would draw fewer pixels once the machine is busy, in the middle of whatever is compared. QUALITY=3 plays with the fewest.
  await context.addInitScript((quality) => { try { localStorage['gemtd.quality'] ??= quality } catch { /* As above. */ } }, process.env.QUALITY ?? '1')
  // Without what helps a new player: buying chances by itself would spend the gold that the scenarios count on, and the
  // maze guide pulls clicks to its spots. `fresh` leaves both as a first visit has them.
  if (!fresh) await context.addInitScript(() => { try { localStorage['gemtd.autocast'] ??= 'false'; localStorage['gemtd.guide'] ??= '"off"' } catch { /* As above. */ } })
  const page = await context.newPage()
  const problems = []
  page.on('console', (message) => ['error', 'warning'].includes(message.type()) && problems.push(message.text()))
  page.on('pageerror', (error) => problems.push(String(error.stack ?? error)))
  await page.goto(URL + query)
  await page.waitForFunction(() => window.gemtd, null, { timeout: 30000 })
  const ask = (fn, arg) => page.evaluate(fn, arg)
  const game = {
    page, ask, problems,
    state: () => ask(() => window.gemtd.state()),
    /** Does what a recorded run did, up to entry `until`. */
    replay: ({ seed, difficulty, extras, log }, until = log.length) => ask(({ seed, difficulty, extras, log }) => {
      const { sim, game, begin, refresh } = window.gemtd
      begin(seed, difficulty, extras)
      for (const [command, cell, arg] of log) {
        if (command === 0) sim.tick(cell)
        else if ((Array.isArray(cell) ? sim.make(command, cell, arg) : sim.command(command, cell, arg)) !== 0) throw new Error(`the replay was refused: ${command} at ${cell}`)
        sim.takeEvents()
      }
      game.drafted = []
      refresh()
    }, { seed, difficulty, extras, log: log.slice(0, until) }),
    /** Opens a scenario of the dev mode, and skips its draft if asked to. */
    open: (id, skip = false) => ask(([id, skip, settle]) => {
      if (!window.gemtd.dev.openScenario(id)) throw new Error(`no scenario ${id}`)
      if (skip) window.gemtd.dev.send(settle)
    }, [id, skip, Dev.Settle]),
    /** Where the gem or rock anchored at a cell is on the screen. */
    at: (anchor) => ask((anchor) => window.gemtd.view.project(anchor), anchor),
    async click(anchor, options) {
      const { x, y } = await game.at(anchor)
      await page.mouse.move(x, y)
      await page.mouse.click(x, y, options)
    },
    /** Presses at the first anchor and lets go at the last. */
    async drag(anchors, options) {
      const [first, ...rest] = await Promise.all(anchors.map(game.at))
      await page.mouse.move(first.x, first.y)
      await page.mouse.down(options)
      for (const { x, y } of rest) await page.mouse.move(x, y, { steps: 4 })
      await page.mouse.up(options)
    },
    /** Anchors of everything of one sort: 1 rocks, 2 drafted, 3 towers. */
    anchors: (what) => ask((what) => [...window.gemtd.game.cells].flatMap((cell, i) => ((cell & 63) === what ? [i] : [])), what),
    kind: (anchor) => ask((anchor) => window.gemtd.game.cells[anchor] >> 8 & 255, anchor),
    advance: (ticks) => ask((ticks) => window.gemtd.advance(ticks), ticks),
    /** Runs the wave to its end. The tick goes on counting up to the end of a step, so take steps of 1 to compare it. */
    finishWave: (step = 30) => ask((step) => {
      const { advance, game } = window.gemtd
      while (game.state.phase === 3) advance(step)
      return game.state
    }, step),
    text: (selector) => page.locator(selector).innerText(),
    close: () => context.close(),
  }
  return game
}
export { COMMAND, Dev, PHASE }
