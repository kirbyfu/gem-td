// Pictures of all that the look Nexus has to show, for the eye, with a few checks of its own. Needs `mise run dev` running.
// Usage: node play-nexus.mjs [scenario...]     (all of them without a name; pictures go to build/shots/nexus-3d)
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
process.env.LOOK = 'nexus'
const { COMMAND, Dev, launch, openPage } = await import('./page.mjs')

const OUT = new URL('../build/shots/nexus-3d/', import.meta.url).pathname
const [LARGE, SMALL] = [[1600, 900], [1280, 720]]
mkdirSync(OUT, { recursive: true })
const cellOf = (x, y) => y * 2 * 80 + x * 2

/** Hides the page and leaves the board. */
const bare = (game) => game.page.addStyleTag({ content: '#hud, #toast, #dev, #banner, #luck, header { visibility: hidden !important }' })
/** Without the route. */
const hide = (game) => game.page.click('#route-toggle', { force: true })
/** The view at a place in tiles from the middle, `far` away; without a place the whole board. */
const aim = (game, x, z, far) => game.ask(([x, z, far]) => {
  const { view } = window.gemtd
  view.home()
  if (far) { view.zoom(far / view.distance); view.focus.x = x; view.focus.z = z }
}, [x, z, far])
/** Takes the picture out of the page's hands, does something, and photographs what is round an anchor so many seconds later. */
async function film(game, name, act, times, { anchor, far = 15, clip } = {}) {
  if (anchor !== undefined) await game.ask(([anchor, far]) => { const { view } = window.gemtd; view.home(); view.centre([anchor]); view.zoom(far / view.distance) }, [anchor, far])
  await game.page.waitForTimeout(250)
  await game.ask(() => window.gemtd.view.loop(null))
  await act()
  let at = 0
  for (const time of times) {
    await game.ask(async (frames) => {
      const { sim, view } = window.gemtd
      for (let i = 0; i < frames; i++) view.render(sim, 1, 1 / 60)
      await new Promise(requestAnimationFrame)
      view.render(sim, 1, 1 / 60)
    }, Math.max(0, Math.round((time - at) * 60) - 1))
    at = time
    await game.page.screenshot({ path: `${OUT}${name}-${String(Math.round(time * 100)).padStart(3, '0')}.png`, clip: clip ?? { x: 480, y: 170, width: 740, height: 560 } })
  }
  await game.ask(() => window.gemtd.view.loop(window.gemtd.frame))
}
/** Lets a wave run as it would, so that what moves and fades is where it belongs. */
const live = (game, ticks, step = 2) => game.ask(([ticks, step]) => {
  const { advance, sim, view } = window.gemtd
  for (let i = 0; i < ticks; i += step) { advance(step); view.render(sim, 1, step / 42) }
}, [ticks, step])
const start = (game) => game.ask((start) => window.gemtd.command(start), COMMAND.START)
/** Creatures of our own in place of the simulation's, each frame anew: [look, x, y, bits, colour, health]. */
const creatures = (game, all) => game.ask((all) => {
  const { sim, view } = window.gemtd
  const data = new Float32Array(all.flatMap(([look, x, y, bits, colour, health], i) => [i + 1, look, x - 0.05, y, x, y, health, bits, colour, 0]))
  window.render ??= view.render.bind(view)
  view.render = (...frame) => { sim.creatures = data; sim.creatureCount = all.length; window.render(...frame) }
}, all)
/** Kinds in rows on an empty board. */
const lay = (game, kinds, wide, apart = 2) => game.ask(([kinds, wide, apart]) => {
  const cells = new Uint32Array(5120)
  kinds.forEach((kind, i) => {
    const [x, y] = [Math.round(40 + (i % wide - wide / 2) * apart * 2), Math.round(32 + (Math.floor(i / wide) - kinds.length / wide / 2) * apart * 2)]
    for (let part = 0; part < 4; part++) cells[(y + (part >> 1)) * 80 + x + (part & 1)] = 3 | part << 4 | kind << 8
  })
  window.gemtd.view.setCells(cells)
}, [kinds, wide, apart])
const range = (from, to) => Array.from({ length: to - from }, (_, i) => from + i)

const scenarios = {
  /** Every gem and special close up, and the page's pictures of them, small and large. */
  async gallery(open) {
    const game = await open({ query: '?seed=1&difficulty=0' })
    await hide(game)
    await bare(game)
    await lay(game, range(0, 48), 8, 1.5)
    await aim(game, 0, 0, 17)
    await game.page.waitForTimeout(600)
    await game.shot('gallery-gems')
    await lay(game, range(48, 79), 8, 1.6)
    await aim(game, 0, 0, 13)
    await game.page.waitForTimeout(600)
    await game.shot('gallery-specials')
    await game.ask(() => {
      const { look } = window.gemtd
      const row = (size) => `<div style="display:flex;flex-wrap:wrap;gap:6px;padding:8px">${Array.from({ length: 92 }, (_, kind) => look.icon(kind)).slice(0, size > 40 ? 91 : 92).concat(look.rockIcon).map((icon) => `<span class="big" style="width:${size}px;height:${size}px">${icon}</span>`).join('')}</div>`
      document.body.insertAdjacentHTML('beforeend', `<div style="position:fixed;inset:0;background:#15100d;z-index:99"><style>.big .icon{display:block;width:100%;height:100%}</style>${row(16)}${row(24)}${row(96)}</div>`)
    })
    await game.shot('gallery-icons')
  },
  /** All basic gems from the usual distance, in order and shuffled, then the specials. */
  async tiers(open) {
    const game = await open({ query: '?seed=1&difficulty=0' })
    await hide(game)
    await bare(game)
    let s = 90210
    const mixed = range(0, 48).map((kind) => [(s = (s * 48271) % 2147483647), kind]).sort((a, b) => a[0] - b[0]).map(([, kind]) => kind)
    for (const [name, kinds, wide] of [['colour', range(0, 48), 6], ['shuffled', mixed, 8], ['specials', range(48, 79), 8]]) {
      await lay(game, kinds, wide)
      for (const [size, end] of [[SMALL, '-720'], [LARGE, '']]) {
        await game.page.setViewportSize({ width: size[0], height: size[1] })
        await game.page.waitForTimeout(400)
        await game.shot(`tiers-${name}${end}`)
      }
    }
  },
  /** The aids for building a maze: the route and its legs, a place that is good, bad, longer or blocks, rocks, coverage, fliers. */
  async maze(open) {
    const game = await open()
    const { page } = game
    await game.open('spiral')
    const point = async (cell, name) => {
      const at = await game.ask(([x, y]) => window.gemtd.view.projectTile(x, y), [(cell % 80) / 2, Math.floor(cell / 80) / 2])
      await page.mouse.move(at.x, at.y)
      await page.waitForTimeout(450)
      await game.shot(`maze-${name}`)
    }
    const away = () => page.mouse.move(1595, 895)
    const spots = await game.ask(() => {
      const { sim, state } = window.gemtd
      const { length } = state()
      const found = {}
      for (let cell = 0; cell < 5120 && !(found.longer && found.blocks); cell++) {
        const route = sim.route(1, cell)
        if (route.code === 0 && route.length > length + 60) found.longer ??= cell
        if ((route.code & 255) === 5) found.blocks ??= cell
      }
      return found
    })
    await point(cellOf(6, 24), 'free')
    await point(spots.longer, 'longer')
    await point(spots.blocks, 'blocks')
    await page.keyboard.press('d')
    await point((await game.anchors(1))[40], 'rock-tool')
    await page.keyboard.press('Escape')
    const stop = await game.ask(() => window.gemtd.sim.stops[5])
    await page.waitForTimeout(100)
    await point(stop, 'focus')
    await page.setViewportSize({ width: SMALL[0], height: SMALL[1] })
    await page.waitForTimeout(300)
    await point(stop, 'focus-720')
    await page.setViewportSize({ width: LARGE[0], height: LARGE[1] })
    await away()
    await page.keyboard.press('t')
    await page.waitForTimeout(300)
    await game.shot('maze-hidden')
    await page.keyboard.press('t')
    await page.click('#cover')
    await away()
    await page.waitForTimeout(300)
    await game.shot('maze-coverage')
    await page.click('#cover')
    await game.ask(() => { window.gemtd.view.showFlight = true; Object.defineProperty(window.gemtd.view, 'showFlight', { value: true, writable: false }) })
    await page.waitForTimeout(300)
    await game.shot('maze-flight')
  },
  /** New gems among many old ones: placing, previews, one pointed at, chosen, and when it is over. */
  async drafted(open) {
    const game = await open()
    const { page } = game
    await game.ask(({ put, hand }) => {
      const { dev, view } = window.gemtd
      dev.openScenario('spiral')
      const rocks = view.pieces.filter(({ what }) => what === 1).map(({ anchor }) => anchor)
      for (let i = 0; i < 22; i++) dev.send(put, rocks[8 + i * 5], (i * 13 + 5) % 48)
      ;[12, 12, 26, 46, 16].forEach((kind, i) => dev.send(hand, i, kind))
    }, { put: Dev.Put, hand: Dev.Hand })
    const rocks = await game.ask(() => window.gemtd.view.pieces.filter(({ what }) => what === 1).map(({ anchor }) => anchor))
    const away = async () => { await page.mouse.move(1595, 895); await page.waitForTimeout(900) }
    const hand = [20, 38, 60, 75, 90].map((i) => rocks[i])
    const first = await game.at(hand[0])
    await page.mouse.move(first.x, first.y)
    await page.waitForTimeout(350)
    await game.shot('drafted-ghost')
    for (const cell of hand) await game.ask(([place, cell]) => window.gemtd.command(place, cell, 0), [COMMAND.PLACE, cell])
    await away()
    assert.deepEqual(await game.ask(() => { const { picture } = window.gemtd; return [picture.drafted.size, Math.round(picture.studio && picture.beasts ? 1 : 0)] }), [5, 1])
    await game.shot('drafted-all')
    await page.hover('#hand .gem:nth-child(3)')
    await page.waitForTimeout(500)
    await game.shot('drafted-card')
    await game.click(hand[0])
    await page.waitForTimeout(300)
    if (await page.locator('#main').isVisible()) await page.hover('#main')
    await page.waitForTimeout(300)
    await game.shot('drafted-plan')
    await page.setViewportSize({ width: SMALL[0], height: SMALL[1] })
    await page.waitForTimeout(500)
    await game.shot('drafted-plan-720')
    await page.setViewportSize({ width: LARGE[0], height: LARGE[1] })
    await game.click(hand[2])
    await page.click('#panel button:has-text("Keep")')
    await away()
    assert.equal(await game.ask(() => window.gemtd.picture.drafted.size), 0)
    await game.click(await game.ask(() => window.gemtd.view.pieces.filter(({ what, kind }) => what === 3 && window.gemtd.sim.kinds[kind].hasteRadius > 0)[0].anchor))
    await page.waitForTimeout(300)
    await game.shot('drafted-aura')
  },
  /** Each change to a gem, frame by frame. */
  async moments(open) {
    const game = await open()
    await game.open('mid', true)
    await bare(game)
    const free = cellOf(6, 24)
    const next = async (kinds) => {
      await game.open('mid')
      await game.ask(([kinds, hand]) => kinds.forEach((kind, i) => window.gemtd.dev.send(hand, i, kind)), [kinds, Dev.Hand])
      for (let i = 0; i < 4; i++) await game.ask(([place, cell]) => window.gemtd.command(place, cell, 0), [COMMAND.PLACE, free + i * 4])
      await game.page.waitForTimeout(900)
    }
    const command = (kind, cell, arg = 0) => () => game.ask((all) => { if (!window.gemtd.command(...all)) throw new Error("refused") }, [kind, cell, arg])
    await next([14, 14, 20, 3, 33])
    await film(game, 'moment-place', command(COMMAND.PLACE, free + 16), [0.08, 0.3, 0.45], { anchor: free + 8 })
    await film(game, 'moment-combine', command(COMMAND.COMBINE, free), [0.15, 0.27, 0.36, 0.6], { anchor: free + 4 })
    await next([14, 14, 20, 3, 33])
    await command(COMMAND.PLACE, free + 16)()
    await film(game, 'moment-keep', command(COMMAND.KEEP, free + 8), [0.1, 0.35, 0.6], { anchor: free + 8 })
  },
  /** The Stone of God, from its plan to its light. */
  async stone(open) {
    const game = await open()
    const { page } = game
    await game.open('stone')
    const kinds = await Promise.all((await game.anchors(3)).map(async (cell) => [cell, await game.kind(cell)]))
    const perfect = kinds.filter(([, kind]) => kind < 48 && kind % 6 === 4 && kinds.filter(([, other]) => other === kind).length === 1)
    const [chosen] = perfect[0]
    for (let i = 0; i < 5; i++) await game.ask(([place, cell]) => window.gemtd.command(place, cell, 0), [COMMAND.PLACE, cellOf(4 + i * 2, 27)])
    await game.click(chosen)
    await page.hover('#panel button:has-text("Make Stone of God")')
    await page.waitForTimeout(500)
    await game.shot('stone-plan')
    await game.ask(() => window.gemtd.view.loop(null))
    await page.click('#panel button:has-text("Make Stone of God")')
    await film(game, 'stone-made', () => {}, [0.3, 0.55, 0.7, 1, 1.6, 2.6], { clip: { x: 0, y: 0, width: 1600, height: 900 } })
    await bare(game)
    await game.ask((cell) => { const { view } = window.gemtd; view.home(); view.centre([cell]); view.zoom(7 / view.distance) }, chosen)
    await page.waitForTimeout(3000)
    await game.shot('stone-close')
  },
  /** Every creature with everything that can hold it, close up and from the usual distance, then the two great ones. */
  async effects(open) {
    const game = await open({ query: '?seed=5&difficulty=1' })
    await hide(game)
    await bare(game)
    const bits = [0, 1, 2, 4, 8, 16, 32, 64, 7]
    await creatures(game, bits.flatMap((bits, i) => range(0, 6).map((look) => [look, 11.5 + i * 2.2, 9 + look * 2.3, bits, (look * 3 + i) % 8, look % 2 ? 0.6 : 0.95])))
    await aim(game, 0, -0.5, 20)
    await game.page.waitForTimeout(900)
    await game.shot('effects-close')
    await aim(game, 0, 0)
    await game.page.waitForTimeout(400)
    await game.shot('effects-far')
    // The same numbers as before, which the picture would take for the same creatures.
    await game.ask(() => window.gemtd.picture.beasts.reset())
    await creatures(game, [[6, 16, 15, 0, 7, 1], [7, 23, 15, 0, 7, 1]])
    await aim(game, 0, -0.8, 9)
    await game.page.waitForTimeout(900)
    await game.shot('effects-great')
    await creatures(game, [[6, 16, 15, 7, 7, 0.5], [7, 23, 15, 63, 7, 0.4]])
    await game.page.waitForTimeout(700)
    await game.shot('effects-great-held')
  },
  /** Fights as they are played: late, in a crowd, the boss, the finale. */
  async fights(open) {
    const game = await open()
    for (const [id, ticks] of [['spiral', 700], ['horde', 900], ['boss', 700], ['finale', 700]]) {
      await game.open(id, true)
      await start(game)
      await live(game, ticks)
      await game.page.waitForTimeout(250)
      await game.shot(`fight-${id}`)
    }
    await game.page.setViewportSize({ width: SMALL[0], height: SMALL[1] })
    await game.open('horde', true)
    await start(game)
    await live(game, 900)
    await game.shot('fight-horde-720')
  },
  /** Numbers of critical hits: readable, and none over another. */
  async crits(open) {
    const game = await open()
    await game.open('spiral', true)
    await start(game)
    await live(game, 500)
    await game.ask(() => window.gemtd.view.loop(null))
    let most = 0
    for (const wanted of [1, 2, 3, 4, 5]) {
      const count = await game.ask(async (wanted) => {
        const { advance, picture, sim, view } = window.gemtd
        for (let i = 0; i < 500 && sim.creatureCount > 0 && picture.numbers.many < wanted; i++) { advance(1); view.render(sim, 1, 1 / 42) }
        for (let i = 0; i < 3; i++) { view.render(sim, 1, 1 / 42); await new Promise(requestAnimationFrame) }
        view.render(sim, 1, 1 / 42)
        return picture.numbers.many
      }, wanted)
      if (count > most) await game.shot('crits')
      most = Math.max(most, count)
    }
    assert.ok(most > 0, 'no critical hit shows a number')
  },
  /** Slates in the floor: all kinds, one selected with what it reaches, laying one, and creatures over them. */
  async slates(open) {
    const game = await open()
    const { page } = game
    await game.open('slates')
    await page.waitForTimeout(500)
    await game.shot('slates')
    const [anchor] = await game.ask(() => [...window.gemtd.view.slates.all.keys()])
    await game.click(anchor)
    await page.waitForTimeout(400)
    await game.shot('slates-selected')
    await page.keyboard.press('Escape')
    await game.open('slates', true)
    await live(game, 420)
    await game.shot('slates-wave')
    await game.ask(() => {
      const { view } = window.gemtd
      const all = [...view.slates.all.values()]
      view.home()
      view.zoom(12 / view.distance)
      view.focus.x = all[0].x
      view.focus.z = all[0].z
    })
    await live(game, 60)
    await game.shot('slates-close')
  },
}

Object.assign(scenarios, {
  /** Gems of each sort from near by, as when the player zooms in. */
  async close(open) {
    const game = await open({ query: '?seed=1&difficulty=0' })
    await hide(game)
    await bare(game)
    for (const [name, kinds] of [['low', [0, 7, 12, 19, 24, 31, 36, 43]], ['high', [4, 11, 16, 23, 28, 35, 40, 47]], ['specials', [48, 52, 56, 60, 64, 68, 72, 78]]]) {
      await lay(game, kinds, 4, 2)
      await aim(game, 0, -0.3, 12)
      await game.page.waitForTimeout(500)
      await game.shot(`close-${name}`)
    }
  },
  /** A creature gets through, then the last life goes. */
  async lost(open) {
    const game = await open()
    await game.open('early', true)
    await game.ask((lives) => { const { dev, view } = window.gemtd; dev.send(lives, 0, 2); for (const { anchor, what } of view.pieces) if (what === 3) dev.send(106, anchor, 0) }, Dev.Lives)
    await start(game)
    await game.ask(() => window.gemtd.view.loop(null))
    let last = 2
    for (const name of ['leak', 'lost']) {
      last = await game.ask((last) => {
        const { advance, sim, state, view } = window.gemtd
        for (let i = 0; i < 12000 && state().lives >= last; i++) { advance(1); if (i % 12 === 0) view.render(sim, 1, 1 / 30) }
        return state().lives
      }, last)
      for (const frames of [6, 14, 40]) {
        await game.ask(async (frames) => { const { sim, view } = window.gemtd; for (let i = 0; i < frames; i++) view.render(sim, 1, 1 / 60); await new Promise(requestAnimationFrame); view.render(sim, 1, 1 / 60) }, frames)
        await game.shot(`${name}-${frames}`)
      }
      if (last === 0) break
    }
    assert.equal(last, 0)
  },
  /** The last one steps out of the gate, and stands in the thick of it. */
  async endless(open) {
    const game = await open()
    await game.open('finale', true)
    await bare(game)
    await start(game)
    await live(game, 60)
    await game.shot('endless-gate')
    await live(game, 700)
    await game.shot('endless-fight')
    await game.ask(() => { const { picture, view } = window.gemtd; const [one] = picture.beasts.all.values(); view.home(); view.lookAt(one.x, one.z); view.zoom(16 / view.distance) })
    await live(game, 20)
    await game.shot('endless-close')
  },
})

const names = process.argv.slice(2)
for (const name of names) if (!scenarios[name]) throw new Error(`no scenario ${name}; there are ${Object.keys(scenarios).join(', ')}`)
const browser = await launch()
const failures = []
for (const name of names.length ? names : Object.keys(scenarios)) {
  const pages = []
  const began = performance.now()
  let failure = ''
  try {
    await scenarios[name](async (options) => {
      const game = await openPage(browser, options)
      game.shot = (shot) => game.page.screenshot({ path: `${OUT}${shot}.png` })
      pages.push(game)
      return game
    })
  } catch (error) { failure = error.stack }
  const problems = [...new Set(pages.flatMap((page) => page.problems))]
  for (const page of pages) await page.close()
  if (problems.length) failure += `\nconsole:\n${problems.join('\n').slice(0, 3000)}`
  console.log(`${failure ? 'FAIL' : 'ok  '} ${name} (${((performance.now() - began) / 1000).toFixed(1)} s)`)
  if (failure) failures.push(`${name}: ${failure}`)
}
await browser.close()
if (failures.length) {
  console.error(failures.join('\n\n'))
  process.exit(1)
}
