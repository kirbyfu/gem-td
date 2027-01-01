// Pictures, sizes and times of the sculptures of Nexus, by type and quality. Needs `mise run dev` running.
// Usage: node shots-gems.mjs [--sheet] [--game] [--packed] [--close] [--strip] [--size] [--time]     (all of them without any)
//        node shots-gems.mjs --look=5,11     or --huge=41: these kinds, large. Pictures go to build/shots/forms/.
import { mkdirSync } from 'node:fs'
process.env.LOOK = 'nexus'
const { launch, openPage } = await import('./page.mjs')
const { blacken } = await import('./silhouettes.mjs')

const OUT = new URL('../build/shots/forms/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const words = process.argv.slice(2)
const names = words.filter((one) => !one.startsWith('--'))
const wants = (one) => !words.some((word) => word.startsWith('--')) || words.includes(one)
const TYPES = [[5, 'Ruby'], [6, 'Sapphire'], [3, 'Emerald'], [4, 'Opal'], [0, 'Amethyst'], [1, 'Aquamarine'], [2, 'Diamond'], [7, 'Topaz']]
const TIERS = ['Chipped', 'Flawed', 'Normal', 'Flawless', 'Perfect', 'Great']
const KINDS = TYPES.flatMap(([type]) => TIERS.map((_, tier) => type * 6 + tier))
/** Pixels of a tile on the sheet, and the size of a cell. */
const [TILE, WIDE, HIGH] = [165, 284, 340]

const bare = (game) => game.page.addStyleTag({ content: '#hud, #toast, #dev, #banner, #luck, header { visibility: hidden !important }' })
/** Puts one gem in the middle of the board, a tile so many pixels wide. */
const one = (game, kind, tile) => game.ask(([kind, tile]) => {
  const { view } = window.gemtd
  const cells = new Uint32Array(5120)
  for (let part = 0; part < 4; part++) cells[(46 + (part >> 1)) * 80 + 30 + (part & 1)] = 3 | part << 4 | kind << 8
  view.setCells(cells)
  view.home()
  view.centre([46 * 80 + 30])
  view.distance = innerHeight / (2 * Math.tan((19 * Math.PI) / 180) * tile)
  return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(view.project(46 * 80 + 30)))))
}, [kind, tile])
const settle = (game) => game.page.waitForTimeout(260)
/** Round the middle of its tile. */
const round = ({ x, y }) => ({ x: x - WIDE / 2, y: y - HIGH * 0.66, width: WIDE, height: HIGH })

async function sheet(browser, name) {
  const game = await openPage(browser, { query: `?seed=1&difficulty=0` })
  await game.page.click('#route-toggle', { force: true })
  await bare(game)
  const shots = []
  for (const kind of KINDS) {
    const at = await one(game, kind, TILE)
    await settle(game)
    shots.push((await game.page.screenshot({ clip: round(at) })).toString('base64'))
  }
  if (game.problems.length) console.log(name, [...new Set(game.problems)].join('\n'))
  await game.page.setViewportSize({ width: 150 + WIDE * 6, height: 84 + HIGH * TYPES.length })
  await game.page.setContent(`<style>body{margin:0;background:#15130f;color:#e8dfd0;font:600 22px 'Barlow Condensed',sans-serif}h1{margin:0;padding:10px 18px 2px;font-size:24px;text-transform:capitalize}
    main{display:grid;grid-template-columns:150px repeat(6,${WIDE}px)}main>*{display:grid;place-items:center}img{display:block}</style><h1>${name}</h1>
    <main><span></span>${TIERS.map((one) => `<span>${one}</span>`).join('')}${TYPES.map(([, type], i) => `<span>${type}</span>${shots.slice(i * 6, i * 6 + 6).map((one) => `<img src="data:image/png;base64,${one}">`).join('')}`).join('')}</main>`)
  await game.page.screenshot({ path: `${OUT}${name}.png` })
  await game.close()
}

/** Some gems in cells of a size, each with its shape from `name`, as pictures for a page. */
async function cells(browser, name, kinds, tile, wide, high, foot) {
  const game = await openPage(browser, { size: [1600, 1500], query: `?seed=1&difficulty=0` })
  await game.page.click('#route-toggle', { force: true })
  await bare(game)
  const shots = []
  for (const kind of kinds) {
    const at = await one(game, kind, tile)
    await settle(game)
    shots.push((await game.page.screenshot({ clip: { x: at.x - wide / 2, y: at.y - high * foot, width: wide, height: high } })).toString('base64'))
  }
  if (game.problems.length) console.log(name, [...new Set(game.problems)].join('\n'))
  await game.close()
  return shots
}
async function montage(browser, rows, wide, high, file, across = rows[0].shots.length) {
  const page = await browser.newPage({ viewport: { width: wide * across, height: rows.length * high } })
  await page.setContent(`<style>body{margin:0;background:#000;color:#e8dfd0;font:600 20px sans-serif}div{position:relative;height:${high}px;white-space:nowrap}img{display:block;float:left}b{position:absolute;left:8px;top:6px;padding:4px 10px;background:#15130f}b:empty{display:none}</style>${rows.map(({ name, shots }) => `<div>${shots.map((one) => `<img src="data:image/png;base64,${one}">`).join('')}<b>${name}</b></div>`).join('')}`)
  await page.screenshot({ path: `${OUT}${file}` })
  await page.close()
}
/** The eight Greats, large. */
async function close(browser, name) {
  const shots = await cells(browser, name, TYPES.map(([type]) => type * 6 + 5), 370, 600, 780, 0.64)
  await montage(browser, [{ name: '', shots: shots.slice(0, 4) }, { name: '', shots: shots.slice(4) }], 600, 780, `${name}-close.png`)
}
/** Great Ruby at four moments, the clock standing still: at rest, half charged, as it fires, and at the other end of its sway. */
async function strip(browser, name) {
  const game = await openPage(browser, { size: [1600, 1500], query: `?seed=1&difficulty=0` })
  await game.page.click('#route-toggle', { force: true })
  await bare(game)
  const at = await one(game, 35, 370)
  await settle(game)
  const shots = []
  for (const [charge, flash, sway] of [[0, 0, -0.5], [0.5, 0, -0.5], [0.2, 1, -0.5], [0, 0, 1]]) {
    await game.ask(([charge, flash, sway]) => {
      const { picture, sim, view } = window.gemtd
      view.loop(null)
      const [gem] = picture.towers.states.values()
      // The time at which it has turned that far.
      const clock = picture.towers.wells.mesh.material.uniforms.uTime
      const pace = 0.55
      clock.value = (Math.asin(sway) - gem.seed * 20 + 2 * Math.PI * Math.ceil((gem.seed * 20 + clock.value * pace) / (2 * Math.PI))) / pace
      Object.assign(gem, { charge, flash, aimed: false })
      view.render(sim, 1, 0)
      return new Promise((done) => requestAnimationFrame(() => { Object.assign(gem, { charge, flash }); view.render(sim, 1, 0); done() }))
    }, [charge, flash, sway])
    shots.push((await game.page.screenshot({ clip: { x: at.x - 300, y: at.y - 500, width: 600, height: 780 } })).toString('base64'))
  }
  if (game.problems.length) console.log(name, [...new Set(game.problems)].join('\n'))
  await game.close()
  await montage(browser, [{ name: 'At rest, half charged, firing, swayed', shots }], 600, 780, `${name}-strip.png`)
}

/** A late maze with these gems in place of those it has, in an order that looks like chance. */
async function play(browser, name) {
  const game = await openPage(browser, { query: '' })
  await game.open('horde')
  await game.ask((kinds) => {
    const { sim, view, game } = window.gemtd
    const cells = Uint32Array.from(game.cells)
    const anchors = [...cells].flatMap((cell, i) => ((cell & 63) === 3 ? [i] : []))
    anchors.forEach((at, i) => { for (const next of [0, 1, 80, 81]) cells[at + next] = (cells[at + next] & 0xff) | kinds[(i * 7) % kinds.length] << 8 })
    view.setCells(cells)
    void sim
  }, KINDS)
  await game.page.waitForTimeout(3200)
  await game.page.screenshot({ path: `${OUT}${name}-game.png` })
  if (game.problems.length) console.log(name, 'game:', [...new Set(game.problems)].join('\n'))
  await game.close()
}

/** The same maze with a Great in place of every gem and rock, as tight as it can get, and how much of each tile of the lane they cover. */
async function packed(browser, name) {
  const game = await openPage(browser, { query: '' })
  await game.open('horde')
  await game.ask(() => {
    const { view, game } = window.gemtd
    const cells = Uint32Array.from(game.cells)
    let count = 0
    const rocks = [...cells].flatMap((cell, i) => ((cell & 63) === 3 || (cell & 63) === 1 ? [i] : []))
    for (const at of rocks) { const kind = (count++ * 3) % 8 * 6 + 5; for (const [part, next] of [0, 1, 80, 81].entries()) cells[at + next] = 3 | part << 4 | kind << 8 }
    view.setCells(cells)
  })
  await game.page.waitForTimeout(3200)
  await game.page.screenshot({ path: `${OUT}${name}-packed.png` })
  await bare(game)
  await blacken(game)
  await game.page.waitForTimeout(400)
  const shot = (await game.page.screenshot()).toString('base64')
  const hidden = await game.ask(async (shot) => {
    const { view, game } = window.gemtd
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob())
    const pen = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true })
    pen.drawImage(image, 0, 0)
    const own = new Set(view.pieces.map(({ anchor }) => anchor))
    const near = (at) => [-82, -81, -80, -79, 80 * 2, 80 * 2 + 1, 80 * 2 - 1, 2, 82, -2, 78].some((step) => own.has(at + step))
    const shares = []
    for (let at = 82; at < 5120 - 82; at++) {
      if ([0, 1, 80, 81].some((next) => (game.cells[at + next] & 15) !== 0) || !near(at)) continue
      const [{ x, y }, wide] = [view.project(at), (view.project(at + 2).x - view.project(at).x) * 0.8]
      if (x < wide || y < wide || x > image.width - wide || y > image.height - wide) continue
      const { data } = pen.getImageData(x - wide / 2, y - wide / 2, wide, wide)
      let dark = 0
      for (let i = 0; i < data.length; i += 4) if (data[i] < 60) dark++
      shares.push(dark / (data.length / 4))
    }
    shares.sort((a, b) => a - b)
    return { gems: own.size, tiles: shares.length, middle: shares[shares.length >> 1], most: shares.at(-1) }
  }, shot)
  console.log(`${name} packed: ${hidden.gems} Greats cover ${Math.round(hidden.middle * 100)} % of a lane tile beside them (median), ${Math.round(hidden.most * 100)} % at most (${hidden.tiles} tiles)`)
  if (game.problems.length) console.log(name, 'packed:', [...new Set(game.problems)].join('\n'))
  await game.close()
}

/** What each covers on the screen, in tiles, and how high and wide it is there. */
async function size(browser, name) {
  const game = await openPage(browser, { query: `?seed=1&difficulty=0` })
  await game.page.click('#route-toggle', { force: true })
  await bare(game)
  // Close by first, as what is far off is drawn with another material.
  await one(game, KINDS[0], TILE)
  await settle(game)
  await blacken(game)
  const rows = []
  for (const kind of KINDS) {
    const at = await one(game, kind, TILE)
    await settle(game)
    const shot = (await game.page.screenshot({ clip: { x: at.x - 200, y: at.y - 250, width: 400, height: 400 } })).toString('base64')
    rows.push(await game.ask(async ([shot, tile]) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob())
      const pen = new OffscreenCanvas(400, 400).getContext('2d')
      pen.drawImage(image, 0, 0)
      const { data } = pen.getImageData(0, 0, 400, 400)
      let [count, left, right, top, bottom] = [0, 400, 0, 400, 0]
      for (let i = 0; i < 160000; i++) if (data[i * 4] < 60) { count++; const [x, y] = [i % 400, Math.floor(i / 400)]; left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y) }
      return { area: count / tile ** 2, high: (bottom - top) / tile, wide: (right - left) / tile, above: (250 - top) / tile }
    }, [shot, TILE]))
  }
  await game.close()
  console.log(`\n${name}: area in tiles (step) / height / width / top above the middle of the tile`)
  TYPES.forEach(([, type], i) => console.log(type.padEnd(9), rows.slice(i * 6, i * 6 + 6).map(({ area, high, wide, above }, k, all) => `${area.toFixed(2)}${k ? ` (${area / all[k - 1].area < 1.15 ? '!' : ''}+${Math.round((area / all[k - 1].area - 1) * 100)}%)` : ''} / ${high.toFixed(2)}${k && high <= all[k - 1].high ? '!' : ''} / ${wide.toFixed(2)} / ${above.toFixed(2)}`).join('  |  ')))
}

/** How long a frame with 150 of these gems takes at 1440p, near and far, the GPU included. */
async function time(browser, name) {
  const game = await openPage(browser, { size: [2560, 1440], query: `?seed=1&difficulty=0` })
  const found = await game.ask(async (kinds) => {
    const { picture, sim, view } = window.gemtd
    const cells = new Uint32Array(5120)
    for (let i = 0; i < 150; i++) for (let part = 0; part < 4; part++) cells[(14 + Math.floor(i / 15) * 4 + (part >> 1)) * 80 + 10 + (i % 15) * 4 + (part & 1)] = 3 | part << 4 | kinds[i % kinds.length] << 8
    view.setCells(cells)
    view.loop(null)
    const gl = picture.renderer.getContext()
    const pixel = new Uint8Array(4)
    const measure = async (distance) => {
      view.home()
      if (distance) view.distance = distance
      const all = []
      for (let i = 0; i < 260; i++) {
        await new Promise(requestAnimationFrame)
        const start = performance.now()
        view.render(sim, 1, 1 / 60)
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
        if (i >= 60) all.push(performance.now() - start)
      }
      return all.sort((a, b) => a - b)[100].toFixed(1)
    }
    return [await measure(0), await measure(22)]
  }, KINDS)
  console.log(`${name}: ${found[0]} ms a frame with the whole board, ${found[1]} ms close by`)
  await game.close()
}

const browser = await launch()
const acts = { '--sheet': sheet, '--game': play, '--close': close, '--packed': packed, '--strip': strip, '--size': size, '--time': time }
const began = Date.now()
for (const name of names.length ? names : ['emblem']) {
  // One gem as large as the screen: --huge=41
  const huge = words.find((word) => word.startsWith('--huge='))
  const look = words.find((word) => word.startsWith('--look='))
  if (look) {
    // Some of them side by side, large: --look=5,11
    const shots = await cells(browser, name, look.slice(7).split(',').map(Number), 440, 700, 900, 0.64)
    await montage(browser, Array.from({ length: Math.ceil(shots.length / 3) }, (_, i) => ({ name: '', shots: shots.slice(i * 3, i * 3 + 3) })), 700, 900, `${name}-look.png`)
  }
  if (huge) await montage(browser, [{ name: '', shots: await cells(browser, name, [Number(huge.slice(7))], 850, 1200, 1400, 0.62) }], 1200, 1400, `${name}-huge.png`)
  for (const [word, act] of Object.entries(acts)) {
    if (!wants(word)) continue
    await act(browser, name)
    console.log(`${name} ${word.slice(2)}: after ${Math.round((Date.now() - began) / 1000)} s`)
  }
}
await browser.close()
