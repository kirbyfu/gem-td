// Changing how the game looks: the run goes on in the look that was chosen, without the start screen.
import assert from 'node:assert/strict'
import { COMMAND, PHASE } from './page.mjs'

export const looks = ({ cellOf, placeHand }) => ({
  async looks(open) {
    const game = await open({ query: '?seed=5&difficulty=0&look=nexus' })
    const { page } = game
    const drawn = () => page.waitForFunction(() => window.gemtd && document.body.classList.contains('drawn'), null, { timeout: 30000 })
    const now = () => game.ask(() => document.body.dataset.look)
    const run = () => game.ask(() => {
      const { game, dev } = window.gemtd
      const { phase, placed, wave, gold, lives, hand, dev: own } = game.state
      // Once the hand is done nobody counts it any more.
      return { phase, placed: phase === 0 ? placed : 0, wave, gold, lives, hand, own, seed: game.seed, speed: game.speed, save: dev.current() }
    })
    const starts = () => page.locator('#start').isVisible()
    /** Chooses a look in the settings. `ask` answers the question that comes first. */
    const choose = async (look, ask) => {
      if (!(await page.locator('#settings').isVisible())) await page.click('#settings-toggle')
      const loaded = ask ? undefined : page.waitForEvent('load')
      await page.click(`#looks [data-look=${look}]`)
      if (ask) {
        assert.equal(await page.locator('#ask').isVisible(), true, 'it changes the look without asking')
        await game.shot(`looks-ask-${look}`)
      }
      if (ask === 'no') return page.keyboard.press('Escape')
      if (ask) {
        const confirmed = page.waitForEvent('load')
        await page.click('#ask .go')
        await confirmed
      } else await loaded
      await drawn()
      assert.equal(await now(), look)
      assert.equal(await starts(), false, 'the start screen is in the way')
    }
    await drawn()
    assert.equal(await now(), 'nexus')

    // Before anything has been done: the same hand, and it still isn't a run to keep.
    let before = await run()
    await choose('jeweller')
    assert.deepEqual(await run(), before)
    assert.equal(await game.ask(() => localStorage.getItem('gemtd.run')), null, 'an untouched run was kept')

    // In the middle of a draft, with speed and a group.
    await game.click(cellOf(4, 27))
    await game.click(cellOf(6, 27))
    await page.click('[data-speed="2"]')
    before = await run()
    assert.equal(before.placed, 2)
    await game.shot('looks-jeweller')
    await choose('nexus')
    assert.deepEqual(await run(), before)
    await placeHand(game)
    await game.click((await game.anchors(2))[0])
    await page.click('#panel button:has-text("Keep")')
    before = await run()
    assert.equal(before.phase, PHASE.READY)

    // During a wave it asks, and the wave starts over.
    await page.keyboard.press(' ')
    await game.advance(60)
    await choose('jeweller', 'no')
    assert.equal((await run()).phase, PHASE.WAVE, 'the wave goes on after a no')
    await choose('jeweller', 'yes')
    assert.deepEqual(await run(), before)

    // A dev run stays one, with what the dev mode set.
    await game.open('mid', true)
    before = await run()
    assert.equal(before.own, true)
    await choose('nexus')
    assert.deepEqual(await run(), before)
    assert.equal(await page.locator('#dev-run').isVisible(), true)

    // The setting stays, and a reload by hand does as the address says. With Nexus, as Jeweller would come without a setting too.
    await choose('jeweller')
    await choose('nexus')
    await page.goto(page.url().split('?')[0])
    await drawn()
    assert.deepEqual([await now(), await starts()], ['nexus', true])
    // On the start screen it only changes the picture. The address goes before the setting, for one visit.
    await page.goto(`${page.url()}?look=jeweller`)
    await drawn()
    assert.deepEqual([await now(), await starts()], ['jeweller', true])

    // One that is remembered but is there no longer makes way for the first.
    await game.ask(() => localStorage.setItem('gemtd.look', '"gone"'))
    await page.goto(page.url().split('?')[0])
    await drawn()
    assert.deepEqual([await now(), await starts()], ['jeweller', true])
    await game.ask(() => localStorage.setItem('gemtd.look', '"nexus"'))
    await page.reload()
    await drawn()

    // After a lost run there is nothing to go on with.
    await game.open('lives', true)
    await game.ask((start) => window.gemtd.command(start), COMMAND.START)
    assert.equal((await game.finishWave()).phase, PHASE.LOST)
    await page.keyboard.press('Escape')
    await page.click('#settings-toggle')
    await page.click('#looks [data-look=jeweller]')
    const loaded = page.waitForEvent('load')
    await page.click('#ask .go')
    await loaded
    await drawn()
    assert.deepEqual([await now(), await starts()], ['jeweller', true])

    // On the start screen the choice leaves everything as it is set there.
    const change = async (look) => {
      const loaded = page.waitForEvent('load')
      await page.click(`#skins [data-look=${look}]`)
      await loaded
      await drawn()
      assert.deepEqual([await now(), await starts()], [look, true])
    }
    await page.click('#difficulties button:nth-child(3)')
    await page.click('#slates')
    await change('nexus')
    assert.equal(await page.locator('#difficulties button').nth(2).getAttribute('aria-pressed'), 'true')
    assert.equal(await page.locator('#slates').getAttribute('aria-checked'), 'true')
    // The look that is on already does nothing, least of all begin a run.
    await page.click('#skins .on')
    assert.equal(await starts(), true)
    // A run behind the start screen isn't lost, and is offered instead of begun.
    await page.click('#play')
    await game.click(cellOf(4, 27))
    before = await run()
    await page.click('#restart')
    await page.click('#ask button:nth-of-type(3)')
    await change('jeweller')
    await page.click('#continue')
    assert.deepEqual(await run(), before)
  },
})
