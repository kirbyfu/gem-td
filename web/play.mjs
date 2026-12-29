// Plays the real page in a headless browser with mouse and keyboard, and takes screenshots.
// Needs `mise run dev` running. Usage: node play.mjs [waves] [output folder]
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { candidates, reach } from '../scripts/bot.mjs'

const waves = Number(process.argv[2] ?? 3)
const out = process.argv[3] ?? '../build/shots'
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium',
  args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=vulkan', '--ignore-gpu-blocklist', '--mute-audio'],
})
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
const problems = []
page.on('console', (message) => ['error', 'warning'].includes(message.type()) && problems.push(message.text()))
page.on('pageerror', (error) => problems.push(String(error.stack ?? error)))
await page.goto('http://localhost:5173/?seed=7')
await page.waitForFunction(() => window.facetfall, null, { timeout: 30000 })
const ask = (fn, arg) => page.evaluate(fn, arg)
console.log('backend:', await ask(() => {
  const { renderer } = window.facetfall.view
  return renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2'
}))
await page.waitForTimeout(600)
await page.screenshot({ path: `${out}/start.png` })

/** The place near the crossing that lengthens the route most, chosen like the bot in scripts/bot.mjs does. */
async function bestCell() {
  const route = await ask(() => [...window.facetfall.sim.route().points])
  const places = candidates(route).map((cell) => ({ cell, off: reach(cell) }))
  return ask((places) => {
    const { sim, view } = window.facetfall
    let best = -1
    let bestScore = -Infinity
    for (const { cell, off } of places) {
      const trial = sim.route(1, cell)
      if (trial.code === 0 && trial.length - 3 * off > bestScore) [best, bestScore] = [cell, trial.length - 3 * off]
    }
    return { cell: best, ...view.project(best) }
  }, places)
}

for (let wave = 1; wave <= waves; wave++) {
  let at
  let level = await ask(() => window.facetfall.state())
  while (level.levelCost > 0 && level.gold >= level.levelCost) {
    await page.keyboard.press('u')
    level = await ask(() => window.facetfall.state())
  }
  for (let i = 0; i < 5; i++) {
    at = await bestCell()
    await page.mouse.move(at.x, at.y, { steps: 3 })
    if (i === 4 && wave <= 2) {
      await page.waitForTimeout(150)
      await page.screenshot({ path: `${out}/wave${wave}-draft.png` })
    }
    await page.mouse.click(at.x, at.y)
    await page.waitForTimeout(40)
  }
  let state = await ask(() => window.facetfall.state())
  if (state.phase !== 1) throw new Error(`expected to choose a gem, phase is ${state.phase}`)
  // Keep the gem that ends up with the highest cut.
  at = await ask(() => {
    const { sim, view } = window.facetfall
    const cells = sim.cells().map((c, cell) => ({ ...c, cell })).filter((c) => c.what === 2)
    cells.sort((a, b) => b.cut + b.gain - a.cut - a.gain)
    return view.project(cells[0].cell)
  })
  await page.mouse.click(at.x, at.y)
  await page.waitForTimeout(100)
  if (wave === 1) await page.screenshot({ path: `${out}/choose.png` })
  await page.keyboard.press(' ')
  await page.waitForTimeout(100)
  await page.keyboard.press(' ')
  state = await ask(() => window.facetfall.state())
  if (state.phase !== 3) throw new Error(`the wave didn't start, phase is ${state.phase}`)
  // Look at the first and the last wave only; the others are played out at once.
  let frame = ''
  if (wave === 1 || wave === waves) {
    // Jump ahead so that the screenshot has something in it.
    await ask(() => {
      const { advance, sim, state } = window.facetfall
      for (let i = 0; i < 400 && sim.shotCount < 3 && state().phase === 3; i++) advance(10)
    })
    await page.waitForTimeout(300)
    await page.screenshot({ path: `${out}/wave${wave}.png` })
    const ms = await ask(() => new Promise((done) => {
      let frames = 0
      const start = performance.now()
      const count = () => (++frames === 60 ? done((performance.now() - start) / 60) : requestAnimationFrame(count))
      requestAnimationFrame(count)
    }))
    frame = `, ${ms.toFixed(1)} ms per frame`
  }
  state = await ask(() => {
    const { advance, state } = window.facetfall
    while (state().phase === 3) advance(30)
    return state()
  })
  console.log(`wave ${wave}: lives ${state.lives}, gold ${state.gold}, route ${state.length / 10}${frame}`)
  if (state.phase >= 4) break
}
await page.waitForTimeout(500)
await page.screenshot({ path: `${out}/end.png` })

// Wall in waystone 2 with the mouse, then hover over and click the last gap.
await page.goto('http://localhost:5173/?seed=7')
await page.waitForFunction(() => window.facetfall)
await page.waitForTimeout(300)
const walls = [[15, 14], [14, 15], [16, 15], [14, 16], [17, 16], [14, 17], [16, 17]]
/** In tiles. */
const click = async (x, y) => {
  const at = await ask((cell) => window.facetfall.view.project(cell), y * 2 * 80 + x * 2)
  await page.mouse.move(at.x, at.y)
  await page.mouse.click(at.x, at.y)
}
for (let i = 0; i < walls.length; i++) {
  await click(...walls[i])
  if (i % 5 === 4) {
    await click(...walls[i])
    await page.keyboard.press(' ')
    await page.keyboard.press(' ')
    await ask(() => { while (window.facetfall.state().phase === 3) window.facetfall.advance(30) })
  }
}
const placed = await ask(() => window.facetfall.state().placed)
await click(15, 18)
await page.waitForTimeout(150)
await page.screenshot({ path: `${out}/blocked.png` })
const after = await ask(() => window.facetfall.state().placed)
const reason = await page.locator('#toast').textContent()
if (placed !== 2 || after !== 2 || !reason.startsWith('That would cut off')) throw new Error(`the last gap: ${placed} placed, then ${after}: ${reason}`)
console.log(`blocked placement refused: "${reason}"`)
await browser.close()
console.log(problems.length ? `console:\n${[...new Set(problems)].join('\n')}` : 'console clean')
