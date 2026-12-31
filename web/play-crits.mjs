// Critical hits, as film: a small, a middle and a huge one frame by frame, then a late maze full of Diamonds. Each number
// has to stand over the gem that dealt it, also when another of its kind is next to that.
import assert from 'node:assert/strict'
import { Dev, PHASE } from './page.mjs'

const SIZES = [['', 1600, 900], ['-720', 1280, 720]]
const TIMES = [0, 40, 80, 160, 300, 600]
/** What hits, with the gems whose hits are usual at that stage beside it. `kill` waits for a blow that kills. */
const SHOTS = [
  { name: 'small', wave: 10, gems: [12, 1, 19], size: 0 },
  { name: 'middle', wave: 26, gems: [68, 35, 29, 23], size: 1 },
  { name: 'huge', wave: 38, gems: [72, 34, 22, 40], size: 2 },
  { name: 'kill', wave: 14, gems: [17, 34, 22, 9], size: 2, kill: true },
]
const GREAT_DIAMOND = 17

/**
 * Keeps in the page which gem each critical hit came from, as the simulation says. `crits` answers the numbers of critical hits
 * that show, `misplaced` where one is wrong. A number has its place at the top of its gem, and is `aside` and `lift` pixels from there.
 */
const watchDealers = () => {
  const { numbers } = window.gemtd.picture
  const dealt = new Set()
  const take = window.gemtd.sim.takeEvents.bind(window.gemtd.sim)
  window.gemtd.sim.takeEvents = () => {
    const count = take()
    const e = window.gemtd.sim.events
    for (let i = 0; i < count * 8; i += 8) if (e[i] === 20) dealt.add(e[i + 5] * 160 + e[i + 4] * 2)
    return count
  }
  window.crits = () => numbers.shown.filter((one) => !one.gold && one.until > numbers.clock.value)
  window.misplaced = () => {
    const { view } = window.gemtd
    const header = document.querySelector('header').getBoundingClientRect().bottom
    const wrong = []
    for (const one of window.crits()) {
      const [column, row] = [(one.gem % 80) / 2, Math.floor(one.gem / 80) / 2]
      const place = view.projectTile(one.x + 19.5, one.z + 15.5, one.y)
      if (!dealt.has(one.gem)) wrong.push(`${one.gem} dealt nothing`)
      if (one.x !== column - 19.5 || one.z !== row - 15.5) wrong.push(`${one.gem}: the number is elsewhere`)
      if (Math.abs(one.aside) > one.wide * 0.5) wrong.push(`${one.gem}: not over its gem`)
      // Under it means below the middle of its tile.
      const middle = view.projectTile(column, row).y - place.y
      if (one.lift > 0 ? one.lift < one.high / 2 : -one.lift - one.high / 2 < middle) wrong.push(`${one.gem}: over the gem itself, ${one.lift} from its top with ${middle} to its middle`)
      const top = place.y - one.lift - one.high / 2
      if (place.y > header && top < header) wrong.push(`${one.gem}: ${header - top} pixels under the header`)
    }
    return wrong
  }
}

export const crits = (OUT) => ({
  async crits(open) {
    const game = await open()
    const { page } = game
    /** An empty board with gems beside the route, and its wave on its way. */
    const stage = (wave, gems) => game.ask(({ wave, gems, put }) => {
      const { dev, sim, command } = window.gemtd
      const said = dev.openText(JSON.stringify({ v: 4, options: 0, seed: 5, mode: 0, difficulty: 1, wave, gold: 0, lives: 15, chances: 1, kills: 0, hand: [0, 6, 12, 18, 24], placed: [], ready: true, rocks: [], towers: [] }))
      if (!said) throw new Error('the board was refused')
      const { points } = sim.route()
      let from = 45
      const cells = gems.map((kind) => {
        for (; from < points.length; from++) {
          for (const off of [-3 * 80, 2 * 80, -4 * 80, 3 * 80]) if (points[from] < 5120 && sim.route(put, points[from] + off).code === 0 && dev.send(put, points[from] + off, kind)) return (from += 3, points[from - 3] + off)
        }
        throw new Error('no room beside the route')
      })
      // Another of the same kind right beside the first.
      const twin = [2, -2, 160, -160].map((off) => cells[0] + off).find((cell) => !cells.includes(cell) && sim.route(put, cell).code === 0 && dev.send(put, cell, gems[0]))
      if (twin === undefined) throw new Error('no room for a second one')
      command(window.gemtd.Command.Start)
      return [cells[0], twin, ...cells.slice(1)]
    }, { wave, gems, put: Dev.Put })

    /** Plays on without the page's clock until such a hit lands; answers where on the screen. */
    const wait = ({ size, kill }, close, cells) => game.ask(({ size, kill, close, cells }) => {
      const { advance, game, picture, sim, view } = window.gemtd
      view.loop(null)
      const { numbers } = picture
      numbers.clear()
      const forces = []
      for (let i = 0; i < 6000 && game.state.phase === 3; i++) {
        advance(1)
        // Struck in this step: it hasn't been drawn yet.
        const struck = window.crits().filter((one) => one.struck === numbers.clock.value)
        const one = struck.find((one) => numbers.sizeOf(one.force) === size && (!kill || one.kill))
        for (const one of struck) forces.push(`${Math.round(one.value)}: ${one.force.toFixed(2)}`)
        if (one) {
          if (close === 'edge') view.lookAt(one.x, one.z + view.distance * 0.3)
          else if (close) view.lookAt(one.x, one.z)
          view.render(sim, 1, 0)
          // Placed again, for where it is seen from now.
          if (close) (numbers.place(one), view.render(sim, 1, 0))
          if (!cells.slice(0, 2).includes(one.gem)) throw new Error('not one of the two')
          return { ...view.projectTile(one.x + 19.5, one.z + 15.5), under: one.lift < 0 }
        }
        view.render(sim, 1, 1 / 30)
      }
      throw new Error(`no such critical hit, only ${forces.join(', ')}`)
    }, { size, kill, close, cells })

    const film = async (name, clip) => {
      let at = 0
      for (const time of TIMES) {
        const frames = Math.round((time - at) * 0.06)
        await game.ask(async (frames) => {
          const { advance, sim, view } = window.gemtd
          for (let i = 0; i < frames; i++) {
            if (i % 2) advance(1)
            view.render(sim, i % 2 ? 0.5 : 1, 1 / 60)
          }
          await new Promise(requestAnimationFrame)
          view.render(sim, 1, 0)
        }, frames)
        at = time
        assert.deepEqual(await game.ask(() => window.misplaced()), [])
        await page.screenshot({ path: `${OUT}crit-${name}-${String(time).padStart(3, '0')}.png`, clip })
      }
    }
    await game.ask(watchDealers)
    // Only the board is to be judged.
    await page.addStyleTag({ content: '#hud, #toast { visibility: hidden !important }' })
    for (const shot of SHOTS) {
      for (const [end, width, height, close] of [['-close', 1600, 900, true], ...(shot.name === 'huge' ? [['-edge', 1600, 900, 'edge']] : []), ...SIZES]) {
        await page.setViewportSize({ width, height })
        const cells = await stage(shot.wave, shot.gems)
        await game.ask(({ cells, close }) => {
          const { view } = window.gemtd
          view.home()
          if (close) (view.centre(cells.slice(0, 1)), view.zoom(0.6))
        }, { cells, close })
        const at = await wait(shot, close, cells)
        if (close === 'edge') assert.equal(at.under, true, `at ${at.y} of the picture, right under the header, the number is over its gem`)
        const [w, h] = close ? [640, 480] : [400, 300]
        await film(shot.name + end, { x: Math.max(0, Math.min(width - w, at.x - w / 2)), y: Math.max(0, Math.min(height - h, at.y - h * 0.6)), width: w, height: h })
      }
    }
  },

  async critcrowd(open) {
    const game = await open()
    const { page } = game
    const fill = () => game.ask(({ put, great }) => {
      const { dev, game } = window.gemtd
      dev.openScenario('spiral')
      const rocks = [...game.cells].flatMap((cell, i) => ((cell & 63) === 1 ? [i] : [])).filter((_, i) => i % 5 === 0).slice(0, 24)
      let made = 0
      for (const cell of rocks) made += Number(dev.send(put, cell, [great, great - 1, 72, great - 2][made % 4]))
      return made
    }, { put: Dev.Put, great: GREAT_DIAMOND })
    await game.ask(watchDealers)
    /** The most numbers at once, and the most that lie over each other, while the page plays for a while. */
    const watch = (frames) => game.ask(async (frames) => {
      const { picture, view } = window.gemtd
      const seen = { most: 0, overlaps: 0, total: 0, wrong: [], gems: new Set() }
      const boxOf = (one) => {
        const { x, y } = view.projectTile(one.x + 19.5, one.z + 15.5, one.y)
        return { gem: one.gem, x: x + one.aside, y: y - one.lift, wide: one.wide, high: one.high }
      }
      for (let i = 0; i < frames; i++) {
        await new Promise(requestAnimationFrame)
        // Those that are fading count no longer.
        const now = window.crits().filter((one) => one.until > picture.numbers.clock.value + 0.1).map(boxOf)
        seen.most = Math.max(seen.most, now.length)
        seen.total += now.length
        seen.wrong.push(...window.misplaced())
        for (const one of now) seen.gems.add(one.gem)
        for (const one of now) for (const other of now) if (one.gem < other.gem && Math.abs(one.x - other.x) < (one.wide + other.wide) / 2 && Math.abs(one.y - other.y) < (one.high + other.high) / 2) seen.overlaps++
      }
      return { ...seen, gems: [...seen.gems] }
    }, frames)
    const start = async (speed) => {
      assert.ok((await fill()) >= 20, 'too few Diamonds')
      await page.keyboard.press(' ')
      if ((await game.state()).phase !== PHASE.WAVE) await game.ask((settle) => (window.gemtd.dev.send(settle), window.gemtd.command(window.gemtd.Command.Start)), Dev.Settle)
      await page.click(`[data-speed="${speed}"]`)
    }
    for (const speed of [1, 8]) {
      for (const [end, width, height] of SIZES) {
        await page.setViewportSize({ width, height })
        await start(1)
        await game.ask(() => { for (let i = 0; i < 400 && window.gemtd.picture.numbers.many === 0; i++) window.gemtd.advance(5); window.gemtd.advance(150) })
        await page.click(`[data-speed="${speed}"]`)
        // Pictures early on: at 8x the wave is soon over.
        const parts = [await watch(20)]
        for (const part of ['a', 'b']) {
          await page.screenshot({ path: `${OUT}crit-crowd-${speed}x${part}${end}.png` })
          parts.push(await watch(part === 'a' ? 15 : 55))
        }
        const sum = (of) => parts.reduce((all, part) => all + of(part), 0)
        const seen = { most: Math.max(...parts.map((part) => part.most)), total: sum((part) => part.total), overlaps: sum((part) => part.overlaps), wrong: parts.flatMap((part) => part.wrong), gems: new Set(parts.flatMap((part) => part.gems)).size }
        console.log(`     ${speed}x${end}: at most ${seen.most} numbers, ${(seen.total / 90).toFixed(1)} on average, ${seen.overlaps} overlaps in 90 frames, of ${seen.gems} gems`)
        assert.deepEqual(seen.wrong, [])
        assert.ok(seen.total > 0 && seen.most <= 9 && seen.overlaps === 0)
      }
    }
    // Off, and it stays off after a reload.
    await page.click('#settings-toggle')
    await page.click('#numbers')
    assert.match(await game.text('#numbers'), /Off/)
    await page.click('#settings-toggle')
    await start(8)
    assert.equal((await watch(60)).most, 0)
    await page.reload()
    await page.waitForFunction(() => window.gemtd)
    assert.equal(await game.ask(() => window.gemtd.picture.numbers.on), false)
    await game.ask(() => localStorage.removeItem('gemtd.numbers'))

    // Less motion: a number keeps its size and its place.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.reload()
    await page.waitForFunction(() => window.gemtd)
    await start(1)
    const calm = await game.ask(() => {
      const { advance, picture, sim, view } = window.gemtd
      view.loop(null)
      for (let i = 0; i < 3000 && picture.numbers.many === 0; i++) (advance(1), view.render(sim, 1, 1 / 30))
      const sizes = new Set()
      // The first glyph drawn is one of the number that comes first.
      const [place, beside] = ['a', 'b'].map((name) => picture.numbers.mesh.geometry.getAttribute(name).array)
      const [first] = picture.numbers.shown
      for (let i = 0; i < 20; i++) {
        view.render(sim, 1, 1 / 60)
        if (picture.numbers.shown[0] === first) sizes.add(`${place[3]} ${beside[0]} ${beside[1]}`)
      }
      return sizes.size
    })
    assert.equal(calm, 1, 'a number moves although less motion was asked for')
  },
})
