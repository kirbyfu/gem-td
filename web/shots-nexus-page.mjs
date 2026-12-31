// Pictures of the page of Nexus in its main states and sizes, for the eye. Needs `mise run dev` running.
// Usage: node shots-nexus-page.mjs [state...] [--size=1600x900,390x844] [--contrast]     (pictures go to build/shots/nexus/page-*.png)
import { mkdirSync } from 'node:fs'
process.env.LOOK = 'nexus'
const { COMMAND, Dev, launch, openPage } = await import('./page.mjs')

const OUT = new URL('../build/shots/nexus/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const cellOf = (x, y) => y * 160 + x * 2
const place = (game, count = 5) => game.ask(([place, cells]) => { for (const cell of cells) window.gemtd.command(place, cell, 0) }, [COMMAND.PLACE, Array.from({ length: count }, (_, i) => cellOf(6 + i * 2, 27))])
const start = (game) => game.ask((start) => window.gemtd.command(start), COMMAND.START)
const hand = (game, kinds) => game.ask(([kinds, hand]) => kinds.forEach((kind, i) => window.gemtd.dev.send(hand, i, kind)), [kinds, Dev.Hand])
const tower = async (game, i = 0) => game.ask((anchor) => { const { view } = window.gemtd; return view.projectTile((anchor % 80) / 2 + 0.5, Math.floor(anchor / 80) / 2 + 0.5) }, (await game.anchors(3)).at(i))
const click = async (game, at) => game.page.mouse.click(at.x, at.y)

/** Presses on what stands on the board until it is a gem and not a rock. */
const select = async (game) => {
  for (let i = 0; i < 40; i++) {
    await click(game, await tower(game, i))
    await game.page.waitForTimeout(80)
    if (await game.ask(() => document.querySelector('#panel')?.offsetParent !== null && document.querySelector('#panel table') !== null)) return
  }
  console.log('no gem could be selected')
}
/** Text whose contrast to what is really behind it is below 4.5: the page is pictured without its text, and the median of what is there compared. */
async function contrast(game) {
  await game.page.addStyleTag({ content: '*, *::before, *::after { animation-play-state: paused !important; transition: none !important }' })
  const texts = await game.ask(() => [...document.querySelectorAll('#hud *, dialog *, #start *')].filter((one) => one.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && [...one.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())).map((one) => {
    const range = document.createRange()
    range.selectNodeContents(one)
    const { x, y, width, height } = range.getBoundingClientRect()
    let opacity = 1
    for (let up = one; up; up = up.parentElement) opacity *= Number(getComputedStyle(up).opacity)
    const top = document.elementFromPoint(x + width / 2, y + height / 2)
    return { name: `${one.id || one.className || one.parentElement.id || one.tagName}: ${one.textContent.trim().slice(0, 24)}`, x, y, width, height, opacity, color: getComputedStyle(one).color, seen: !!top && (one.contains(top) || top.contains(one)) }
  }).filter(({ width, height, seen, x, y }) => seen && width > 0 && height > 0 && x >= 0 && y >= 0))
  await game.page.addStyleTag({ content: '*, *::before, *::after { color: transparent !important; text-shadow: none !important; -webkit-text-fill-color: transparent !important }' })
  const bare = (await game.page.screenshot()).toString('base64')
  return game.ask(async ([texts, bare]) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${bare}`)).blob())
    const canvas = new OffscreenCanvas(image.width, image.height)
    const pen = canvas.getContext('2d', { willReadFrequently: true })
    pen.drawImage(image, 0, 0)
    const linear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    const light = ([r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
    return texts.map((text) => {
      const { data } = pen.getImageData(text.x, text.y, Math.max(1, text.width), Math.max(1, text.height))
      const all = []
      for (let i = 0; i < data.length; i += 4) all.push([data[i], data[i + 1], data[i + 2]])
      all.sort((a, b) => light(a) - light(b))
      const behind = all[Math.floor(all.length / 2)]
      const [r, g, b, a = 1] = text.color.match(/[\d.]+/g).map(Number)
      const front = [r, g, b].map((v, i) => v * a * text.opacity + behind[i] * (1 - a * text.opacity))
      const [low, high] = [light(front), light(behind)].sort((x, y) => x - y)
      return { name: text.name, ratio: (high + 0.05) / (low + 0.05) }
    }).filter(({ ratio }) => ratio < 4.5).map(({ name, ratio }) => `${name} ${ratio.toFixed(1)}`)
  }, [texts, bare])
}

const states = {
  start: async () => {},
  continue: async (game) => { await game.ask(() => window.gemtd.begin(5, 1)); await place(game, 2); await game.page.reload(); await game.page.waitForFunction(() => window.gemtd && document.body.classList.contains('drawn')) },
  draft: async (game) => { await game.open('spiral'); await hand(game, [12, 13, 26, 46, 16]); await place(game, 1) },
  choose: async (game) => { await game.open('craft'); await place(game); const at = await game.at((await game.anchors(2))[0]); await click(game, at) },
  luck: async (game) => { await game.open('craft'); await game.ask(([chances, gold]) => { const { dev } = window.gemtd; dev.send(gold, 0, 5000); dev.send(chances, 0, 8) }, [Dev.Chances, Dev.Gold]) },
  wave: async (game) => { await game.open('horde', true); await start(game); await game.advance(300); await select(game) },
  report: async (game) => { await game.open('mid', true); await start(game); await game.finishWave() },
  recipes: async (game) => { await game.open('craft'); await place(game); await game.page.keyboard.press('r') },
  settings: async (game) => { await game.open('mid'); await game.page.click('#settings-toggle') },
  dev: async (game) => { await game.open('mid'); await game.page.keyboard.press('Backquote'); await game.page.click('[data-tab=gems]') },
  results: async (game) => { await game.open('finale', true); await start(game); await game.finishWave(); await game.page.waitForTimeout(1700) },
  lost: async (game) => { await game.open('lives', true); await start(game); await game.finishWave(); await game.page.waitForTimeout(1700) },
  ask: async (game) => { await game.open('mid'); await game.page.click('#restart') },
}
const sizes = (process.argv.find((one) => one.startsWith('--size='))?.slice(7) ?? '1600x900').split(',').map((one) => one.split('x').map(Number))
const names = process.argv.slice(2).filter((one) => !one.startsWith('--'))
const browser = await launch()
const queue = (names.length ? names : Object.keys(states)).flatMap((name) => sizes.map((size) => [name, size]))
await Promise.all(Array.from({ length: 3 }, async () => {
  for (let next = queue.shift(); next; next = queue.shift()) {
    const [name, size] = next
    const game = await openPage(browser, { size, touch: size[0] < 700 })
    try {
      await states[name](game)
      await game.page.mouse.move(size[0] / 2, size[1] / 2)
      await game.page.waitForTimeout(600)
      await game.page.screenshot({ path: `${OUT}page-${name}-${size.join('x')}.png` })
      const small = await game.ask(() => [...document.querySelectorAll('#hud *')].filter((one) => one.offsetParent && [...one.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(one).fontSize) > 0 && parseFloat(getComputedStyle(one).fontSize) < 12).map((one) => `${one.id || one.className}: ${one.textContent.slice(0, 20)}`))
      if (small.length) console.log(name, size.join('x'), 'below 12 px:', small)
      if (process.argv.includes('--contrast')) console.log(name, size.join('x'), 'contrast below 4.5:', await contrast(game))
      if (game.problems.length) console.log(name, [...new Set(game.problems)].join('\n'))
    } catch (error) { console.log('FAIL', name, size.join('x'), error.message) }
    await game.close()
  }
}))
await browser.close()
