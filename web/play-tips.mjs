// What the browser would show for a `title`, on a card of the game: which text, when, where, and that the attributes come back.
import assert from 'node:assert/strict'

const RECIPES = 'What can be made, and of what'
/** A place on the board in both sizes, beside the dialog of the history. */
const FREE = [500, 640]

export const tips = ({ SMALL }) => {
  /** Takes the pointer off everything that has a tip. */
  const aside = async (game) => {
    await game.page.mouse.move(...FREE)
    await gone(game)
  }
  const gone = (game) => game.page.waitForFunction(() => document.getElementById('tip').hidden, null, { timeout: 2000 })
  const shows = (game, text) => game.page.waitForFunction((text) => {
    const tip = document.getElementById('tip')
    return !tip.hidden && tip.style.visibility === '' && tip.textContent.startsWith(text)
  }, text, { timeout: 2000 })
  /** The titles of an element and all it is in, which the browser would show. */
  const titles = (game, selector) => game.page.locator(selector).first().evaluate((element) => {
    const found = []
    for (let one = element; one; one = one.parentElement) if (one.hasAttribute('title')) found.push(one.title)
    return found
  })
  /** That the tip is in the window, and neither on its element nor on the card. */
  async function fits(game, selector) {
    const wrong = await game.page.locator(selector).first().evaluate((element) => {
      const box = (one) => one.getBoundingClientRect()
      const over = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
      const [tip, card] = ['tip', 'card'].map((id) => document.getElementById(id))
      const { left, top, right, bottom } = box(tip)
      return [
        (left < 0 || top < 0 || right > innerWidth || bottom > innerHeight) && 'out of the window',
        over(box(tip), box(element)) && 'on its element',
        !card.hidden && over(box(tip), box(card)) && 'on the card',
      ].filter(Boolean)
    })
    assert.deepEqual(wrong, [], selector)
  }
  /** Keeps the page busy after `act`, so that the pointer leaves before the next frame: nobody is told of that for what is gone. */
  async function leavesAfter(game, act) {
    const busy = game.ask((act) => {
      new Function(act)()
      for (const until = performance.now() + 150; performance.now() < until;);
    }, act)
    await game.page.waitForTimeout(40)
    await Promise.all([busy, game.page.mouse.move(...FREE)])
    await gone(game)
  }

  return {
    async tips(open) {
      const game = await open()
      const { page } = game
      // In a dialog.
      await page.hover('#skins button')
      await shows(game, '')
      assert.equal(await page.locator('#skins button').first().getAttribute('title'), null)
      await fits(game, '#skins button')
      await game.shot('tip-start')
      await game.open('craft')
      await aside(game)

      // After a moment, with the key as a chip and without the browser's own.
      await page.hover('#book-toggle')
      assert.ok(await page.locator('#tip').isHidden(), 'it waits a moment')
      await shows(game, RECIPES)
      assert.equal(await game.text('#tip kbd'), 'V')
      assert.equal(await page.locator('#tip').textContent(), `${RECIPES} V`)
      assert.deepEqual(await titles(game, '#book-toggle'), [])
      await fits(game, '#book-toggle')
      await game.shot('tip-top')
      // The neighbour's comes at once, and the title is back.
      await game.ask(() => {
        const button = document.getElementById('guide-toggle')
        const began = new Promise((done) => button.addEventListener('pointerover', () => done(performance.now()), { once: true }))
        const came = new Promise((done) => new MutationObserver((_, observer) => {
          if (!document.getElementById('tip').textContent.startsWith('Show a maze')) return
          observer.disconnect()
          done(performance.now())
        }).observe(document.getElementById('tip'), { childList: true }))
        window.took = Promise.all([began, came]).then(([began, came]) => came - began)
      })
      await page.hover('#guide-toggle')
      assert.ok(await game.ask(() => window.took) < 100, 'the next one waits')
      assert.equal(await page.locator('#tip').textContent(), 'Show a maze template to build: Off, Spiral, Zigzag G')
      assert.equal(await page.locator('#book-toggle').getAttribute('title'), `${RECIPES} (V)`)
      await page.hover('#cover')
      await shows(game, 'Show how much damage')
      assert.equal(await game.text('#tip kbd'), 'hold Alt')
      // Other words in brackets are text.
      await page.hover('#rocks')
      await shows(game, 'Click or drag over rocks to remove them for free (or right-click)')
      assert.equal(await page.locator('#tip kbd').count(), 0)
      await fits(game, '#rocks')
      await game.shot('tip-rocks')
      await aside(game)
      assert.equal(await page.locator('#rocks').getAttribute('title'), 'Click or drag over rocks to remove them for free (or right-click)')

      // What the odds are, by an icon alone.
      await page.hover('#odds span')
      await shows(game, 'Chipped: ')
      // Written anew under the pointer it stays, and it goes when the pointer leaves unseen.
      await game.ask(() => window.gemtd.refresh())
      await page.waitForTimeout(200)
      await shows(game, 'Chipped: ')
      await leavesAfter(game, 'window.gemtd.refresh()')
      await page.hover('#odds span')
      await shows(game, 'Chipped: ')
      await leavesAfter(game, 'document.getElementById("odds").innerHTML = ""')

      // A text that changes, also to none, and then is what comes back.
      await page.hover('#restart')
      await shows(game, 'Start over')
      await game.ask(() => { document.getElementById('restart').title = '<b>Another</b> (Shift+C)' })
      await shows(game, '<b>Another</b>')
      assert.equal(await game.text('#tip kbd'), 'Shift+C')
      assert.deepEqual(await titles(game, '#restart'), [])
      await game.ask(() => { document.getElementById('restart').title = '' })
      await gone(game)
      await game.ask(() => { document.getElementById('restart').title = 'A third' })
      await shows(game, 'A third')
      await aside(game)
      assert.equal(await page.locator('#restart').getAttribute('title'), 'A third')

      // A press sends it away until the pointer comes again, and so does a key.
      await page.hover('#route-toggle')
      await shows(game, 'Show or hide the way')
      await page.click('#route-toggle')
      await page.waitForTimeout(500)
      assert.ok(await page.locator('#tip').isHidden())
      await aside(game)
      await page.hover('#route-toggle')
      await shows(game, 'Show or hide the way')
      await page.keyboard.press('t')
      await gone(game)

      await page.click('#settings-toggle')
      await page.hover('#quality')
      await shows(game, 'Auto lowers')
      await fits(game, '#quality')
      await game.shot('tip-settings')
      await page.hover('#dev-toggle')
      await shows(game, 'Jump to any situation')
      assert.equal(await game.text('#tip kbd'), '`')
      await page.keyboard.press('Escape')

      // A disabled button, with the pointer on what is in it.
      await game.ask(() => localStorage.setItem('gemtd.history', JSON.stringify([{ id: 'broken', v: 999 }])))
      await page.reload()
      await page.waitForFunction(() => window.gemtd && document.body.classList.contains('drawn'), null, { timeout: 30000 })
      await page.click('#start-history')
      const entry = '#history .broken .entry'
      assert.ok(await page.locator(entry).isDisabled())
      const [title] = await titles(game, entry)
      for (const part of [`${entry} .outcome b`, entry]) {
        const { x, y, height } = await page.locator(part).boundingBox()
        await page.mouse.move(x + 4, y + height / 2)
        await shows(game, title)
        assert.deepEqual(await titles(game, part), [])
        await fits(game, entry)
        if (part === entry) await game.shot('tip-disabled')
        await aside(game)
      }
      assert.deepEqual(await titles(game, entry), [title])
    },

    /** In a small window: at its edges, and beside the card, which goes before it. */
    async tipsPlace(open) {
      const game = await open({ size: SMALL })
      const { page } = game
      await game.open('craft')
      await aside(game)
      for (const selector of ['#settings-toggle', '#mute', '[data-speed="0"]', '#rocks', '#odds span', '#odds span:last-child']) {
        await page.hover(selector)
        await shows(game, '')
        await fits(game, selector)
        if (selector === '#settings-toggle') await game.shot('tip-edge-720')
      }
      // Rows of the recipe book have both.
      await page.click('#book-toggle')
      const rows = page.locator('#book .recipe')
      let [both, count] = [0, await rows.count()]
      assert.ok(count > 5)
      for (let i = 0; i < count; i += 3) {
        await rows.nth(i).hover()
        await page.waitForTimeout(400)
        assert.ok(await page.locator('#card').isVisible() || await page.locator('#tip').isVisible())
        if (!(await page.locator('#tip').isVisible())) continue
        both += await page.locator('#card').isVisible()
        await rows.nth(i).evaluate((row) => row.setAttribute('data-tried', ''))
        await fits(game, '[data-tried]')
        await rows.nth(i).evaluate((row) => row.removeAttribute('data-tried'))
        if (i === 3) await game.shot('tip-recipe-720')
      }
      assert.ok(both > 0, 'no row has both')
      // With a card over and under it there is no room, so only that shows.
      await aside(game)
      await page.hover('#restart')
      await shows(game, '')
      await game.ask(() => {
        const card = document.getElementById('card')
        card.style.cssText = 'transform: none; width: 100%; max-width: none; height: 100%'
        card.hidden = false
      })
      await page.waitForFunction(() => document.getElementById('tip').style.visibility === 'hidden')
      await game.ask(() => {
        const card = document.getElementById('card')
        card.style.cssText = ''
        card.hidden = true
      })
      await shows(game, '')
    },
  }
}
