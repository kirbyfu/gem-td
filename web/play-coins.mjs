// Gold as it comes in: what the numbers on the board add up to is what was paid, at any speed and in any crowd.
import assert from 'node:assert/strict'
import { Dev, PHASE } from './page.mjs'

const [DIED, GOLD_FOUND] = [10, 22]

export const coins = ({ SMALL }) => ({
  async coins(open) {
    const game = await open()
    const { page } = game
    /** Adds up in the page what the events pay and what the numbers have shown when they are drawn. */
    const watch = () => game.ask(([died, found]) => {
      const { picture, sim, view } = window.gemtd
      const { coins } = picture
      const book = (window.book = { paid: 0, kills: 0, found: 0, most: 0, sums: new Map() })
      const take = sim.takeEvents.bind(sim)
      sim.takeEvents = () => {
        const count = take()
        for (let i = 0; i < count * 8; i += 8) {
          if (sim.events[i] === died) (book.paid += sim.events[i + 6], book.kills++)
          if (sim.events[i] === found) (book.paid += sim.events[i + 6], book.found++)
        }
        return count
      }
      const draw = coins.draw.bind(coins)
      coins.draw = () => {
        draw()
        const now = picture.numbers.clock.value
        const live = coins.shown.filter((one) => one.until > now)
        for (const one of live) book.sums.set(`${coins.shown.indexOf(one)} ${one.since}`, one.value)
        book.most = Math.max(book.most, live.length)
      }
    }, [DIED, GOLD_FOUND])
    const book = () => game.ask(() => {
      const { paid, kills, found, most, sums } = window.book
      const said = { paid, kills, found, most, numbers: sums.size, shown: [...sums.values()].reduce((sum, value) => sum + value, 0) }
      Object.assign(window.book, { paid: 0, kills: 0, found: 0, most: 0 })
      sums.clear()
      return said
    })
    const start = async (id, speed) => {
      await game.open(id, true)
      await page.click('[data-speed="1"]')
      // Gems that find gold are among them.
      await game.ask((put) => {
        const { dev, game, sim } = window.gemtd
        const kinds = sim.kinds.flatMap(({ goldChance }, kind) => (goldChance > 0 && kind < 79 ? [kind] : []))
        const rocks = [...game.cells].flatMap((cell, i) => ((cell & 63) === 1 ? [i] : [])).filter((_, i) => i % 9 === 0)
        rocks.forEach((cell, i) => dev.send(put, cell, kinds[i % kinds.length]))
      }, Dev.Put)
      await page.keyboard.press('Escape')
      await book()
      const { gold } = await game.state()
      // Before the wave, so that nothing is paid unseen.
      await page.click(`[data-speed="${speed}"]`)
      await page.keyboard.press(' ')
      assert.equal((await game.state()).phase, PHASE.WAVE)
      return gold
    }
    await watch()
    /** Until so many numbers are on their way up. */
    const rising = (count) => page.waitForFunction((count) => {
      const { coins, numbers } = window.gemtd.picture
      return coins.shown.filter((one) => one.until > numbers.clock.value + 0.25 && numbers.clock.value - one.since > 0.1).length >= count
    }, count, { polling: 'raf', timeout: 60000 })

    for (const speed of [1, 8]) {
      const gold = await start('horde', speed)
      if (speed === 1) {
        // To the thick of it, and on from there at its own pace.
        await game.ask(() => { for (let i = 0; i < 3000 && window.book.kills < 5; i++) (window.gemtd.advance(1), i % 2 && window.gemtd.view.render(window.gemtd.sim, 1, 1 / 30)) })
        for (const part of ['a', 'b', 'c']) {
          await rising(1)
          await game.shot(`coins-1x${part}`)
          await page.waitForTimeout(700)
        }
        await page.setViewportSize({ width: SMALL[0], height: SMALL[1] })
        await page.waitForTimeout(100)
        await rising(1)
        await game.shot('coins-1x-720')
        await page.setViewportSize({ width: 1600, height: 900 })
        await page.click('[data-speed="4"]')
      }
      else {
        await page.waitForFunction(() => window.book.kills > 9, null, { polling: 30, timeout: 60000 })
        await rising(1)
        await game.shot('coins-8x')
      }
      await page.waitForFunction(() => window.gemtd.state().phase !== 3, null, { timeout: 90000 })
      await page.waitForTimeout(200)
      const { paid, shown, most, numbers, kills, found } = await book()
      console.log(`     ${speed}x: ${kills} kills and ${found} finds paid ${paid}, told by ${numbers} numbers, at most ${most} at once`)
      assert.ok(kills > 15 && found > 0)
      assert.equal(shown, paid, 'the numbers add up to something else than was paid')
      assert.equal((await game.state()).gold - gold, paid)
      assert.ok(most <= 14 && numbers <= kills + found - (speed === 8 ? 5 : 0))
      assert.equal(await page.locator('.float:has-text("gold")').count(), 0)
    }

    // All at once from all over the board, more than there is room for.
    const heap = await game.ask(() => {
      const { picture, view, sim } = window.gemtd
      view.loop(null)
      picture.coins.clear()
      let paid = 0
      for (let i = 0; i < 300; i++) (paid += 1 + i % 4, picture.coins.add((i * 7) % 38 - 19, 0.5, (i * 11) % 30 - 15, 1 + i % 4, 0.38))
      view.render(sim, 1, 0)
      return [paid, picture.coins.shown.reduce((sum, one) => sum + one.value, 0)]
    })
    assert.equal(heap[1], heap[0])

    // Film of one, close by.
    await page.reload()
    await page.waitForFunction(() => window.gemtd)
    await watch()
    await start('early', 1)
    const at = await game.ask(() => {
      const { advance, game, picture, sim, view } = window.gemtd
      view.loop(null)
      for (let i = 0; i < 20000 && game.state.phase === 3; i++) {
        advance(1)
        view.render(sim, 1, 1 / 60)
        const one = picture.coins.shown.find((one) => one.until > picture.numbers.clock.value)
        if (one) return view.projectTile(one.x + 19.5, one.z + 15.5)
      }
      throw new Error('nobody died')
    })
    for (const [i, frames] of [0, 4, 8, 14, 20].entries()) {
      await game.ask((frames) => {
        const { advance, picture, sim, view } = window.gemtd
        for (let i = 0; i < frames; i++) (i % 2 && advance(1), view.render(sim, 1, 1 / 60))
        view.render(sim, 1, 0)
      }, frames)
      await page.screenshot({ path: new URL(`../build/shots/coins-film-${i}.png`, import.meta.url).pathname, clip: { x: at.x - 120, y: at.y - 110, width: 240, height: 180 } })
    }

    // Off, apart from the damage numbers, and it stays off.
    await page.click('#settings-toggle')
    await page.click('#coins')
    assert.match(await game.text('#coins'), /Off/)
    assert.match(await game.text('#numbers'), /Crits/)
    await page.reload()
    await page.waitForFunction(() => window.gemtd)
    assert.deepEqual(await game.ask(() => [window.gemtd.picture.coins.on, window.gemtd.picture.numbers.on]), [false, true])
  },
})
