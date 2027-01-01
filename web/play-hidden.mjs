// Placing a gem is the roll: whole drafts in which the page must not tell beforehand what comes, by pointer, keys and finger.
import assert from 'node:assert/strict'
import { ROCK } from './src/save.ts'
import { COMMAND, Dev, PHASE, sim } from './page.mjs'

/** Two hands without a kind in common. Both have gems with auras, ones that only see fliers and high qualities. */
const HANDS = [[24, 4, 31, 46, 12], [3, 28, 16, 9, 40]]
const PHONE = [390, 844]

export const hidden = ({ cellOf, SMALL }) => {
  const SPOTS = [5, 7, 9, 11, 13].map((x) => cellOf(x, 22))
  /** All that the page says and marks: every text and attribute, and what the look reads to draw. */
  const told = (game) => game.ask(() => {
    const { view } = window.gemtd
    const { ghost, filling, ranges, aura, plan, spotlight, hover, target, building } = view
    return { page: document.body.outerHTML, view: JSON.stringify({ ghost, filling, ranges, aura, plan, spotlight, hover, target, building, highlight: [...view.highlight], selected: view.selected }) }
  })
  const deal = (game, hand, from) => game.ask(([command, hand, from]) => {
    for (let i = from; i < hand.length; i++) window.gemtd.dev.send(command, i, hand[i])
  }, [Dev.Hand, hand, from])
  const cards = (game) => game.ask(() => [...document.querySelectorAll('#hand .gem')].map((card) => Number(card.dataset.kind)))

  /** Whatever is still to come, the page is the same. `point` does again what a player does before placing. */
  async function tellsNothing(game, placed, point) {
    const seen = []
    for (const hand of HANDS) {
      await deal(game, hand, placed)
      await point()
      // Time for the card by the pointer, and for the word over the last gem and the toast to go.
      await game.page.waitForFunction(() => !document.querySelector('.float, #toast.show'))
      await game.page.waitForTimeout(200)
      seen.push(await told(game))
    }
    const pieces = seen.map(({ page, view }) => [...page.split(/(?=<)/), view])
    assert.deepEqual(pieces[0].filter((piece, at) => piece !== pieces[1][at]), [], `the page tells gem ${placed + 1} before it is placed`)
    assert.equal(pieces[0].length, pieces[1].length)
    const state = await game.state()
    assert.deepEqual([state.placed, state.hand.slice(placed)], [placed, HANDS[1].slice(placed)], 'the simulation holds them all along')
    assert.deepEqual(await cards(game), state.hand.slice(0, placed))
    assert.equal(await game.page.locator('#hand').isVisible(), placed > 0)
    assert.ok(await game.page.locator('#card').isHidden())
  }
  /** Once it has landed, its card and a word over it say what it is. */
  async function tellsIt(game, placed) {
    const { hand, drafted } = await game.state()
    assert.deepEqual(await cards(game), hand.slice(0, placed + 1))
    // The newest word comes first in the page.
    assert.equal(await game.kind(drafted[placed]), hand[placed])
    assert.equal(await game.page.locator('.float.reveal').first().textContent(), await game.page.locator('#hand .gem b').last().textContent())
  }
  async function byPointer(game, name, touch) {
    await game.open('craft')
    for (const [i, cell] of SPOTS.entries()) {
      const { x, y } = await game.at(cell)
      await tellsNothing(game, i, async () => {
        if (touch) return
        await game.page.mouse.move(x + 90, y + 60)
        await game.page.mouse.move(x, y)
      })
      if (!touch) {
        assert.ok(await game.ask(() => { const { ranges, ghost, aura } = window.gemtd.view; return ranges.length === 0 && !ghost && !aura }))
        assert.match(await game.text('#tag'), /^[+−±]\d+$/, 'only what it does to the way')
      }
      if (i === 2) {
        await game.shot(`${name}-mid`)
        // Notes when the name and the card come, by the page's own clock, however slow the machine is.
        if (!touch) await game.ask(() => {
          const came = (window.came = {})
          new MutationObserver(() => {
            if (document.querySelector('.float.reveal')) came.name ??= performance.now()
            if (came.name && !document.getElementById('card').hidden) came.card ??= performance.now()
          }).observe(document.body, { childList: true, subtree: true, attributes: true })
        })
      }
      if (touch) await game.page.touchscreen.tap(x, y)
      else await game.page.mouse.click(x, y)
      await tellsIt(game, i)
      if (i === 2) {
        await game.page.waitForTimeout(200)
        await game.shot(`${name}-landed`)
        if (touch) continue
        await game.page.locator('#card').waitFor()
        const { name: named, card } = await game.ask(() => window.came)
        assert.ok(card - named > 1100, 'the card leaves room for the name')
      }
    }
    assert.equal((await game.state()).phase, PHASE.CHOOSE)
    assert.equal((await cards(game)).length, 5)
  }
  async function byRocks(game, name, touch) {
    await game.open('craft')
    await game.ask((sends) => { for (const one of sends) window.gemtd.dev.send(...one) }, SPOTS.map((cell) => [Dev.Put, cell, ROCK]))
    if (touch) await game.page.tap('#adding')
    else await game.page.keyboard.down('Shift')
    for (const cell of SPOTS) {
      const { x, y } = await game.at(cell)
      if (touch) await game.page.touchscreen.tap(x, y)
      else await game.page.mouse.click(x, y)
    }
    if (!touch) {
      await game.page.keyboard.up('Shift')
      await game.page.mouse.move(700, 5)
    }
    for (let i = 0; i < SPOTS.length; i++) {
      await tellsNothing(game, i, async () => {})
      const labels = await game.ask(() => [...document.querySelectorAll('#filling > div')].map((one) => one.textContent).reverse())
      assert.deepEqual(labels, ['1 Space', '2', '3', '4', '5'].slice(0, 5 - i))
      assert.match(await game.text('#fill'), /^Place on next rock\s*(Space)?$/)
      assert.deepEqual(await game.ask(() => [window.gemtd.view.filling, window.gemtd.view.ranges]), [SPOTS[i], []])
      if (i === 2) await game.shot(`${name}-rocks`)
      if (touch) await game.page.tap('#fill')
      else await game.page.keyboard.press(' ')
      await tellsIt(game, i)
    }
  }

  /** Fixes the quality, which a busy machine would change between two looks at the page. */
  async function steady(game) {
    await game.ask(() => { localStorage['gemtd.quality'] = '1' })
    await game.page.reload()
    await game.page.waitForFunction(() => window.gemtd)
    return game
  }

  /** A run in which the next level of chances, bought after two gems, betters one that is still to come. */
  function bettered() {
    for (let seed = 1; seed < 500; seed++) {
      const run = sim.start(seed, { difficulty: 0 })
      run.dev(Dev.Gold, 0, 5000)
      for (const cell of SPOTS.slice(0, 2)) run.command(COMMAND.PLACE, cell)
      const before = run.state().hand
      while (run.state().levelPrice > 0) run.command(COMMAND.RAISE_CHANCES)
      const { hand } = run.state()
      run.free()
      if (hand.some((kind, i) => i > 1 && kind !== before[i])) return seed
    }
    throw new Error('no seed will do')
  }

  return {
    async hidden(open) {
      const game = await steady(await open())
      await byPointer(game, 'hidden')
      await byRocks(game, 'hidden')
    },
    async hiddenPhone(open) {
      const game = await steady(await open({ size: PHONE, touch: true }))
      await byPointer(game, 'hidden-phone', true)
      await byRocks(game, 'hidden-phone', true)
    },
    /** Better chances in the draft count for what is still to come, but show nothing of it. */
    async hiddenChances(open) {
      const game = await open({ size: SMALL, query: `?seed=${bettered()}&difficulty=0` })
      const { page } = game
      await game.ask((gold) => window.gemtd.dev.send(gold, 0, 5000), Dev.Gold)
      for (const cell of SPOTS.slice(0, 2)) await game.click(cell)
      const { x, y } = await game.at(SPOTS[2])
      await page.mouse.move(x, y)
      await page.waitForFunction(() => !document.querySelector('.float'))
      const shown = () => game.ask(() => {
        const { ghost, filling, ranges, aura } = window.gemtd.view
        return [document.getElementById('hand').outerHTML, document.getElementById('tag').outerHTML, document.getElementById('main').outerHTML, document.getElementById('card').hidden, JSON.stringify({ ghost, filling, ranges, aura })]
      })
      const [before, { hand }] = [await shown(), await game.state()]
      assert.match(await page.locator('#level').getAttribute('title'), /Counts for the gems still to be placed/)
      while ((await game.state()).levelPrice > 0) {
        await page.keyboard.press('c')
        assert.match(await game.text('#toast'), /^(Better chances for the gems still to be placed: level \d|The best chances)/)
        assert.deepEqual(await shown(), before)
        assert.equal(await page.locator('.float').count(), 0)
      }
      const after = await game.state()
      assert.notDeepEqual(after.hand, hand)
      assert.deepEqual(after.hand.slice(0, 2), hand.slice(0, 2))
      await game.shot('hidden-chances-720')
      for (const [i, cell] of SPOTS.slice(2).entries()) {
        await game.click(cell)
        await tellsIt(game, i + 2)
      }
      assert.deepEqual((await game.state()).hand, after.hand)
    },
  }
}
