// Lucky Chance in the page: its levels after the best chances, the choice of a type, a gem that comes true, and saves.
import assert from 'node:assert/strict'
import { NONE } from '../scripts/sim.mjs'
import { COMMAND, Dev, PHASE, sim } from './page.mjs'

const [NORMAL, TOP, WAVE] = [1, 8, 12]
const { quality: PERFECT, wishPrice: PRICE } = sim.luck(1)
const LEVELS = sim.luck(0).levels - 1
const [DIAMOND, RUBY] = [2, 5]
const perfect = (type) => type * 6 + PERFECT
const percent = (level) => `${Math.round((sim.luck(level).rolls / sim.luck(level).of) * 100)}%`

export const lucky = ({ cellOf, placeHand, SMALL }) => {
  /** Takes the pointer off everything that has a card. */
  const aside = (game) => game.page.mouse.move(700, 5)
  const HAND = [0, 1, 2, 3, 4].map((i) => cellOf(17 + 2 * i, 28))
  /** A draft with the best chances and nothing on the board. */
  const save = (seed, luck, gold, more = {}) => ({ v: 5, options: 0, seed, mode: 0, difficulty: NORMAL, wave: WAVE, gold, lives: 15, chances: TOP, kills: 0, hand: [0, 7, 14, 21, 36], placed: [], ready: false, rocks: [], towers: [], ...(luck > 0 && { luck }), ...more })
  /** The first seed whose luck comes at this place of the hand, or with -1 not at all. */
  function seedFor(place) {
    for (let seed = 1; seed < 2000; seed++) {
      const run = sim.start(seed, { difficulty: NORMAL })
      for (const [command, arg] of [[Dev.Draft, WAVE], [Dev.Chances, TOP], [Dev.Luck, LEVELS], [Dev.Gold, PRICE]]) run.dev(command, 0, arg)
      run.command(COMMAND.WISH, 0, RUBY)
      const came = HAND.findIndex((cell) => {
        run.command(COMMAND.PLACE, cell)
        return run.state().lucky
      })
      run.free()
      if (came === place) return seed
    }
    throw new Error('no seed will do')
  }
  const load = async (game, state) => assert.equal(await game.ask((text) => window.gemtd.dev.openText(text), JSON.stringify(state)), true)
  const pick = (type) => `#luck .types button:nth-child(${type + 1})`
  /** How far the left column reaches below the window. */
  const below = (game) => game.ask(() => {
    const shown = [...document.getElementById('round').children].filter((one) => one.offsetHeight > 0)
    return Math.max(...shown.map((one) => one.getBoundingClientRect().bottom)) - innerHeight
  })
  const widest = (game) => game.ask(() => Math.max(...[...document.querySelectorAll('#luck .types button')].map((one) => one.scrollWidth - one.clientWidth)))

  return {
    /** A new run buys better chances by itself, until that is switched off: then the next ones don't either. */
    async autocastDefault(open) {
      const game = await open({ query: '?seed=5&difficulty=0', fresh: true })
      const { page } = game
      const on = () => game.ask(() => window.gemtd.state().autoRaise)
      const begin = (seed) => game.ask((seed) => window.gemtd.begin(seed, 0), seed)
      assert.equal(await on(), true)
      assert.ok(await page.locator('#level.autocast').isVisible())
      // Its sparks run on when the button is written anew.
      const spark = () => game.ask(() => {
        const spark = document.querySelector('.sparks rect')
        return [spark.getAnimations()[0].currentTime, getComputedStyle(spark).strokeDashoffset]
      })
      const [earlier, place] = await spark()
      await page.waitForTimeout(200)
      await game.ask(() => window.gemtd.refresh())
      const [later, next] = await spark()
      assert.ok(later > earlier + 150, 'the sparks started over')
      assert.notEqual(next, place, 'the sparks stand still')
      await placeHand(game)
      await game.ask((keep) => window.gemtd.command(keep, window.gemtd.game.drafted[0]), COMMAND.KEEP)
      assert.equal((await game.state()).level, 0)
      await page.keyboard.press(' ')
      const after = await game.finishWave()
      assert.ok(after.level > 0 && after.gold < after.levelPrice, 'the gold of the wave goes into chances')
      assert.equal(after.dev, false)
      await begin(6)
      assert.equal(await on(), true)
      await page.keyboard.press('Shift+C')
      assert.equal(await on(), false)
      await begin(7)
      assert.equal(await on(), false, 'switched off, it stays off')
      await page.goto(page.url())
      await page.waitForFunction(() => window.gemtd)
      assert.equal(await on(), false)
      await page.click('#level', { button: 'right' })
      await begin(8)
      assert.equal(await on(), true)
      // What the dev mode tries out changes nothing for real runs.
      await game.open('mid', true)
      assert.equal(await on(), false)
      await begin(9)
      assert.equal(await on(), true)
    },
    /** The card of the button: each chance now and after the next level, and the autocast, which a right-click switches. */
    async chancesCard(open) {
      const game = await open()
      const { page } = game
      await game.open('craft')
      assert.equal(await page.locator('#level').getAttribute('title'), null, 'no card of the browser beside ours')
      await page.hover('#level')
      const { level, gold, levelPrice } = await game.state()
      const rows = () => page.locator('#card .odds li').evaluateAll((all) => all.map((row) => [...row.querySelectorAll('b')].map((b) => parseInt(b.textContent))))
      const both = (level) => game.ask((level) => window.gemtd.sim.chances(level).quality.map((share, i) => [share, window.gemtd.sim.chances(level + 1).quality[i]]), level)
      assert.deepEqual(await rows(), await both(level))
      assert.match(await game.text('#card'), /Autocast\s*Off[\s\S]*turns it on/)
      await game.shot('card-chances')
      // It stays while the button is pressed, and then tells of the level after.
      await page.click('#level')
      assert.deepEqual(await rows(), await both(level + 1))
      assert.equal((await game.state()).gold, gold - levelPrice)
      await page.click('#level', { button: 'right' })
      assert.equal(await game.ask(() => window.gemtd.state().autoRaise), true)
      assert.match(await game.text('#card'), /Autocast\s*On[\s\S]*turns it off/)
      await game.shot('card-autocast')
      await page.keyboard.press('Shift+C')
      assert.match(await game.text('#card'), /Autocast\s*Off/)
      // Also when the button is written anew and the pointer leaves before the next frame, which nobody is told of for what is gone.
      const busy = game.ask(() => {
        window.gemtd.refresh()
        for (const until = performance.now() + 150; performance.now() < until;);
      })
      await page.waitForTimeout(40)
      await Promise.all([busy, aside(game)])
      await page.waitForFunction(() => document.getElementById('card').hidden, null, { timeout: 2000 })
    },
    /** The levels: the first with the best chances, the others with the same button and key. */
    async luckLevels(open) {
      const game = await open()
      const { page } = game
      const prices = [sim.luck(1).price, sim.luck(2).price]
      const last = sim.start(1)
      last.dev(Dev.Chances, 0, TOP - 1)
      const toTop = last.state().levelPrice
      last.free()
      await load(game, save(1, 0, toTop + prices[0] + prices[1], { chances: TOP - 1 }))
      assert.ok(await page.locator('#luck').isHidden())
      await page.hover('#level')
      assert.match(await game.text('#card'), /Lucky Chance/)
      await aside(game)
      // Autocast toggle by right-click and Shift+C.
      await page.click('#level', { button: 'right' })
      assert.equal(await game.ask(() => window.gemtd.state().autoRaise), true)
      assert.ok(await page.locator('#level.autocast').isVisible())
      await page.keyboard.press('Shift+C')
      assert.equal(await game.ask(() => window.gemtd.state().autoRaise), false)
      assert.equal(await page.locator('#level.autocast').count(), 0)
      // Also without the gold for it, which is when it is wanted most.
      await game.ask((gold) => window.gemtd.dev.send(gold, 0, 0), Dev.Gold)
      assert.ok(await page.locator('#level.poor').isVisible())
      await page.click('#level', { button: 'right' })
      assert.equal(await game.ask(() => window.gemtd.state().autoRaise), true)
      await page.click('#level', { button: 'right' })
      await game.ask(([gold, much]) => window.gemtd.dev.send(gold, 0, much), [Dev.Gold, toTop + prices[0] + prices[1]])
      await page.keyboard.press('c')
      let state = await game.state()
      assert.deepEqual([state.level, state.luck, state.gold], [TOP, 1, prices[0] + prices[1]])
      assert.match(await game.text('#toast'), /Lucky Chance/)
      assert.match(await game.text('#level'), new RegExp(`Better luck · ${prices[0]} gold`))
      assert.match(await game.text('#odds'), new RegExp(`Luck 1 of ${LEVELS}: ${percent(1)}`))
      await page.waitForTimeout(200)
      await game.shot('luck-levels')
      await page.click('#level')
      assert.equal((await game.state()).luck, 2)
      assert.match(await game.text('#luck'), new RegExp(percent(2)))
      await page.keyboard.press('c')
      state = await game.state()
      assert.deepEqual([state.luck, state.gold], [LEVELS, 0])
      assert.equal(await game.text('#level'), 'Best chances and luck')
      assert.ok(await page.locator('#level').isDisabled())
      await page.keyboard.press('c')
      assert.match(await game.text('#toast'), /already at their best/)
      assert.ok(await page.locator('#hand').isHidden(), 'better chances show nothing of the gems to come')
    },

    /** Choosing with the mouse, a refused place, and the gem that comes true. */
    async luckComes(open) {
      const game = await open()
      const { page } = game
      const seed = seedFor(1)
      await load(game, save(seed, LEVELS, PRICE - 1))
      assert.match(await game.text('#luck p:first-of-type'), /Not enough gold/)
      assert.ok(await page.locator(pick(RUBY)).isDisabled())
      assert.equal(await page.locator('#luck .types button').count(), 8)
      await load(game, save(seed, LEVELS, PRICE + 7))
      assert.equal(await widest(game), 0, 'a name is cut off')
      await page.waitForTimeout(500)
      await game.shot('luck-pick')
      await page.click(pick(RUBY))
      let state = await game.state()
      assert.deepEqual([state.wish, state.lucky, state.gold], [RUBY, false, 7])
      assert.ok(await page.locator('#luck .types').isHidden(), 'one choice a round')
      assert.match(await game.text('#luck'), new RegExp(`Perfect Ruby\\s*${percent(LEVELS)}`))
      const dealt = state.hand
      await game.click(HAND[0])
      await game.click(HAND[0])
      const stop = await game.ask(() => window.gemtd.sim.stops[2])
      await game.click(stop)
      state = await game.state()
      assert.deepEqual([state.placed, state.lucky, state.hand], [1, false, dealt], 'nothing tells before')
      await page.waitForTimeout(300)
      await game.shot('luck-open')
      await game.click(HAND[1])
      state = await game.state()
      assert.deepEqual([state.lucky, state.hand[1], await game.kind(HAND[1])], [true, perfect(RUBY), perfect(RUBY)])
      assert.match(await game.text('#toast'), /Lucky: .*Perfect Ruby instead of .*Flawed Aquamarine/s)
      assert.match(await game.text('#luck'), /Lucky!/)
      assert.equal(await page.locator('.lucky').count(), 1)
      const middle = await page.locator('.lucky b').evaluate((word) => word.getBoundingClientRect().left + word.getBoundingClientRect().width / 2)
      assert.ok(Math.abs(middle - (await game.at(HAND[1])).x) < 12, 'the word is over the gem')
      for (const [i, wait] of [200, 250, 250, 500].entries()) {
        await page.waitForTimeout(wait)
        await game.shot(`luck-came-${i}`)
      }
      await page.waitForFunction(() => !document.querySelector('.lucky'), null, { timeout: 8000 })
      for (const cell of HAND.slice(2)) await game.click(cell)
      state = await game.state()
      assert.deepEqual(state.hand, dealt.with(1, perfect(RUBY)), 'once a round')
      await game.click(HAND[1])
      await page.click('#panel button:has-text("Keep")')
      state = await game.state()
      assert.deepEqual([state.phase, state.wish, await game.kind(HAND[1])], [PHASE.READY, NONE, perfect(RUBY)])
      assert.ok(await page.locator('#luck').isHidden())
    },

    /** Too late after the first gem, a draft without luck, saves in the middle of one, and saves from before. */
    async luckSaves(open) {
      const game = await open()
      const { page } = game
      const before = save(seedFor(3), LEVELS, 1000)
      await load(game, before)
      await game.click(HAND[0])
      assert.match(await game.text('#luck p:first-of-type'), /Only before the first gem/)
      assert.ok(await page.locator(pick(DIAMOND)).isDisabled())
      await page.waitForTimeout(300)
      await game.shot('luck-late')

      // Kept in the middle of a draft, with its rolls: the fourth gem comes true all the same.
      await load(game, before)
      await page.click(pick(RUBY))
      for (const cell of HAND.slice(0, 2)) await game.click(cell)
      const kept = await game.ask(() => window.gemtd.dev.current())
      assert.deepEqual([kept.luck, kept.wish, kept.placed.length], [LEVELS, [RUBY, 0], 2])
      await game.open('early')
      assert.equal((await game.state()).luck, 0)
      await load(game, kept)
      let state = await game.state()
      assert.deepEqual([state.luck, state.wish, state.lucky, state.placed, state.gold], [LEVELS, RUBY, false, 2, 1000 - PRICE])
      for (const cell of HAND.slice(2, 4)) await game.click(cell)
      assert.equal((await game.state()).lucky, true)
      const after = await game.ask(() => window.gemtd.dev.current())
      assert.deepEqual(after.wish, [RUBY, 1])
      await load(game, after)
      state = await game.state()
      assert.deepEqual([state.lucky, state.hand[3]], [true, perfect(RUBY)])
      await game.click(HAND[4])
      assert.equal(await game.kind(HAND[4]), before.hand[4])

      // The draft again has the hand as it was dealt.
      await load(game, before)
      await page.click(pick(RUBY))
      for (const cell of HAND.slice(0, 4)) await game.click(cell)
      await page.keyboard.press('Backquote')
      await page.click('#dev-again')
      state = await game.state()
      assert.deepEqual([state.placed, state.hand, state.wish, state.lucky], [0, before.hand, RUBY, false])
      await page.click('[data-tab="run"]')
      assert.equal(await page.locator('#dev-luck').inputValue(), String(LEVELS))
      await page.fill('#dev-luck', '2')
      await page.keyboard.press('Enter')
      assert.equal((await game.state()).luck, 2)
      await game.shot('luck-dev')
      await page.keyboard.press('Backquote')

      await load(game, save(seedFor(-1), LEVELS, PRICE))
      await page.click(pick(RUBY))
      for (const cell of HAND) await game.click(cell)
      assert.match(await game.text('#luck'), /No luck this time/)
      await page.waitForTimeout(300)
      await game.shot('luck-none')
      await game.click(HAND[0])
      await page.click('#panel button:has-text("Keep")')
      assert.equal((await game.state()).wish, NONE)

      // One from before there was luck has the level that comes with its chances.
      const old = save(1, 0, 5)
      assert.ok(!('luck' in old))
      await load(game, old)
      state = await game.state()
      assert.deepEqual([state.luck, state.wish, state.lucky], [1, NONE, false])
      await load(game, { ...old, chances: 3 })
      assert.equal((await game.state()).luck, 0)
      assert.equal(await game.ask((text) => window.gemtd.dev.openText(text), JSON.stringify({ ...old, wish: 'ruby' })), false)
    },

    /** With a finger in a small window, where the column is at its fullest, and with less motion. */
    async luckSmall(open) {
      const game = await open({ size: SMALL, touch: true })
      const { page } = game
      // The most text over the hand, and many specials to make under it.
      for (const id of ['showroom', 'finale', 'boss']) {
        await game.open(id)
        await game.ask((sends) => { for (const one of sends) window.gemtd.dev.send(...one) }, [[Dev.Chances, 0, TOP], [Dev.Gold, 0, 900]])
        await page.waitForTimeout(250)
        await game.shot(`luck-${id}-720`)
        assert.equal(await widest(game), 0, 'a name is cut off')
        assert.ok(await below(game) <= 0, `${id}: the left column is ${await below(game)} px too long`)
      }
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.reload()
      await page.waitForFunction(() => window.gemtd)
      await load(game, save(seedFor(0), LEVELS, 500))
      await page.tap(pick(RUBY))
      assert.equal((await game.state()).wish, RUBY)
      const { x, y } = await game.at(HAND[0])
      await page.touchscreen.tap(x, y)
      assert.equal(await game.kind(HAND[0]), perfect(RUBY))
      assert.equal(await page.locator('.lucky b').evaluate((word) => getComputedStyle(word).animationName), 'lucky-still')
      await page.waitForTimeout(700)
      await game.shot('luck-came-720')
    },
  }
}
