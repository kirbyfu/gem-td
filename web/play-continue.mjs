// Scenarios of play.mjs about the run that the browser keeps: real reloads in every phase, and what "Continue" brings back.
import assert from 'node:assert/strict'
import { NONE, OPTION, ROUNDS } from '../scripts/sim.mjs'
import { playGame, playRound } from '../scripts/bot.mjs'
import { SPIRAL } from '../scripts/spiral.mjs'
import { COMMAND, Dev, PHASE, recorded, sim } from './page.mjs'

const EASY = 0
const PHONE = [390, 844]

export const continuing = ({ cellOf, SMALL }) => {
  const HAND = [0, 1, 2, 3, 4].map((i) => cellOf(5 + 2 * i, 28))
  /** A real run that the bot has played up to and with round `last`. */
  const played = (seed, last, extras = 0) => {
    const run = recorded(seed, EASY, extras)
    playGame(run, sim, () => {}, last, SPIRAL)
    assert.equal(run.state().phase, PHASE.DRAFT, 'the bot lost')
    return run
  }
  const reload = async (game) => {
    await game.page.reload()
    await game.page.waitForFunction(() => window.gemtd && document.body.classList.contains('drawn'))
  }
  const offered = (game) => game.page.locator('#continue').isVisible()
  /** Everything about the run in the page, with the numbers that a save leaves out. */
  const whole = (game) => game.ask(() => {
    const { sim, dev } = window.gemtd
    return { save: dev.current(), carry: sim.carry(), state: sim.state(), stats: sim.counts(), dealt: sim.dealt() }
  })
  /** The same without the gems of a draft that is over, which nothing reads. */
  const settled = ({ state, ...rest }) => ({ ...rest, state: state.phase < PHASE.READY ? state : { ...state, placed: 0, drafted: Array(5).fill(NONE) } })
  /** What is comparable between the page and a run in Node. */
  const outcome = (run) => { const { phase, wave, gold, lives, kills, hand, tick, score } = run.state(); return { phase, wave, gold, lives, kills, hand, tick, score, carry: run.carry() } }
  const outcomeOf = async (game) => { const { state: { phase, wave, gold, lives, kills, hand, tick, score }, carry } = await whole(game); return { phase, wave, gold, lives, kills, hand, tick, score, carry } }
  const kept = (game) => game.ask(() => JSON.parse(localStorage.getItem('gemtd.run')))
  /** Places a hand out of the way, keeps its first gem and starts the wave, with the mouse and keys. */
  const round = async (game, cells) => {
    for (const cell of cells) await game.click(cell)
    await game.click(cells[0])
    await game.page.click('#panel button:has-text("Keep")')
    assert.equal((await game.state()).phase, PHASE.READY)
  }

  return {
    /** In a draft with some gems placed: the offer, and everything as it was, also for what comes after. */
    async continueDraft(open) {
      const game = await open({ size: SMALL })
      const { page } = game
      assert.equal(await offered(game), false, 'there is nothing to continue yet')
      const run = played(3, 21, OPTION.SLATES)
      await game.replay(run)
      const free = await game.ask((cells) => cells.filter((cell) => window.gemtd.game.cells[cell] === 0 && window.gemtd.sim.route(1, cell).code === 0), [...SPIRAL, ...HAND, ...HAND.map((cell) => cell - 480)])
      for (const cell of free.slice(0, 3)) {
        await game.click(cell)
        assert.equal(run.command(COMMAND.PLACE, cell), 0)
      }
      // A group of gems and one of rocks, and the speed.
      const groups = [[1, run.towers().slice(0, 3).map(({ cell }) => cell)], [4, (await game.anchors(1)).slice(5, 9).toReversed()]]
      for (const [number, group] of groups) {
        await game.ask((group) => window.gemtd.select(group), group)
        await page.keyboard.press(`Shift+Digit${number}`)
      }
      await page.click('[data-speed="4"]')
      await page.keyboard.press('z')
      // Buying chances by itself, which the next wave then does here and in Node.
      assert.equal(await game.ask((command) => window.gemtd.sim.command(command, 0, 1), COMMAND.AUTO_RAISE), 0)
      assert.equal(run.command(COMMAND.AUTO_RAISE, 0, 1), 0)
      const before = await whole(game)
      assert.equal(before.state.placed, 3)
      assert.equal(before.state.autoRaise, true)
      assert.equal(before.state.dev, false)
      await reload(game)
      assert.ok(await offered(game))
      const text = await game.text('#continue')
      assert.match(text, /Continue: wave 22/)
      assert.match(text, new RegExp(`Easy with slates · ${before.state.lives} (life|lives) · ${before.state.gold} gold$`))
      assert.equal(await page.evaluate(() => document.activeElement.id), 'continue')
      for (const [name, [width, height]] of Object.entries({ '-720': SMALL, '': [1600, 900], '-phone': PHONE, '-phone-wide': [PHONE[1], PHONE[0]] })) {
        await page.setViewportSize({ width, height })
        await page.waitForTimeout(250)
        await game.shot(`continue-start${name}`)
        const { left, right, top, bottom, over } = await game.ask(() => {
          const { left, right, top, bottom } = document.getElementById('continue').getBoundingClientRect()
          const start = document.getElementById('start')
          return { left, right, top, bottom, over: start.scrollHeight - start.clientHeight }
        })
        assert.ok(left >= 0 && right <= width && top >= 0 && bottom <= height, `the offer is off a screen of ${width}x${height}`)
        if (height >= 720 && width > 1000) assert.ok(over <= 0, `the start screen is ${over} px too high for ${width}x${height}`)
      }
      await page.setViewportSize({ width: SMALL[0], height: SMALL[1] })
      await page.keyboard.press('Enter')
      assert.equal(await page.locator('.dialog:visible').count(), 0)
      assert.deepEqual(await whole(game), before)
      assert.equal(await page.locator('#dev-run').isVisible(), false)
      assert.deepEqual((await kept(game)).groups, groups)
      assert.equal(await page.locator('[data-speed="4"]').getAttribute('class'), 'on')
      await page.keyboard.press('Digit4')
      assert.deepEqual(await game.ask(() => [...window.gemtd.selection()]), groups[1][1])
      await page.waitForTimeout(250)
      await game.shot('continue-draft-720')
      await page.keyboard.press('Escape')
      // The rest of the round, beside the run in Node that never stopped.
      for (const cell of free.slice(3, 5)) {
        await game.click(cell)
        assert.equal(run.command(COMMAND.PLACE, cell), 0)
      }
      await game.click(free[1])
      await page.click('#panel button:has-text("Keep")')
      await page.keyboard.press(' ')
      assert.equal(run.command(COMMAND.KEEP, free[1]), 0)
      run.command(COMMAND.START)
      await game.finishWave(1)
      while (run.state().phase === PHASE.WAVE) run.tick(1)
      assert.deepEqual(await outcomeOf(game), outcome(run))
    },

    /** Before a wave and in the middle of one: it starts over, and ends as it would have. Behind Restart it just goes on. */
    async continueWave(open) {
      const game = await open({ size: SMALL, touch: true })
      const { page } = game
      const run = played(5, 14)
      await game.replay(run)
      await round(game, HAND)
      for (const cell of HAND) run.command(COMMAND.PLACE, cell)
      run.command(COMMAND.KEEP, HAND[0])
      const ready = settled(await whole(game))
      await reload(game)
      assert.match(await game.text('#continue'), /wave 15/)
      await page.tap('#continue')
      assert.deepEqual(settled(await whole(game)), ready)

      await page.keyboard.press(' ')
      await game.advance(300)
      assert.ok((await game.state()).alive > 0)
      // From Restart and back it is the same wave, not one from before it.
      await page.keyboard.press('z')
      await page.click('#restart')
      const during = await whole(game)
      await page.click('#ask button:has-text("Start screen")')
      await game.shot('continue-restart-720')
      await page.click('#continue')
      assert.deepEqual(await whole(game), during)
      assert.equal(during.state.phase, PHASE.WAVE)

      await reload(game)
      await page.click('#continue')
      assert.deepEqual(settled(await whole(game)), ready, 'the wave starts over')
      await page.waitForTimeout(250)
      await game.shot('continue-ready-720')
      await page.keyboard.press(' ')
      await game.finishWave(1)
      run.command(COMMAND.START)
      while (run.state().phase === PHASE.WAVE) run.tick(1)
      assert.deepEqual(await outcomeOf(game), outcome(run))
    },

    /** A real run stays real and its score counts, the finale interrupted once. After it there is nothing to continue. */
    async continueScore(open) {
      const game = await open()
      const { page } = game
      const run = played(4, ROUNDS - 1)
      await game.replay(run)
      await reload(game)
      assert.match(await game.text('#continue'), /Continue: the finale/)
      await page.click('#continue')
      const from = run.log.length
      playRound(run, sim, SPIRAL)
      const act = (log) => game.ask((log) => {
        const { sim, refresh } = window.gemtd
        for (const [command, cell, arg] of log) if ((Array.isArray(cell) ? sim.make(command, cell, arg) : sim.command(command, cell, arg)) !== 0) throw new Error(`refused: ${command}`)
        refresh()
      }, log)
      const log = run.log.slice(from)
      assert.equal(log.at(-1)[0], COMMAND.START)
      await act(log.slice(0, -1))
      await act(log.slice(-1))
      await game.advance(400)
      assert.ok((await game.state()).score > 0)
      await reload(game)
      await page.click('#continue')
      assert.deepEqual(await game.ask(() => { const { phase, dev, score } = window.gemtd.state(); return [phase, dev, score] }), [PHASE.READY, false, 0])
      await page.keyboard.press(' ')
      await game.finishWave(1)
      while (run.state().phase === PHASE.WAVE) run.tick(1)
      const { score, phase } = run.state()
      assert.equal(phase, PHASE.OVER)
      assert.deepEqual(await outcomeOf(game), outcome(run))
      assert.match(await game.text('#end'), /Your first score on Easy/)
      assert.deepEqual(await game.ask(() => JSON.parse(localStorage.getItem('gemtd.best-2'))), { '0-0': score })
      await page.waitForTimeout(300)
      await game.shot('continue-scored')
      assert.equal(await kept(game), null)
      await reload(game)
      assert.equal(await offered(game), false)
      assert.match(await game.text('#difficulties'), /best/)
    },

    /** A dev run stays one, with endless lives, and so does a real one that the dev mode touched in a wave. */
    async continueDev(open) {
      const game = await open({ size: SMALL })
      const { page } = game
      await game.open('lives', true)
      await game.ask((endless) => window.gemtd.dev.send(endless, 0, 1), Dev.Endless)
      await reload(game)
      assert.match(await game.text('#continue'), /endless lives · .* · dev run/)
      await game.shot('continue-dev-720')
      await page.click('#continue')
      const { dev, endless, phase } = await game.state()
      assert.deepEqual([dev, endless, phase], [true, true, PHASE.READY])
      assert.equal(await page.locator('#dev-run').isVisible(), true)
      assert.equal(await game.text('#lives'), '∞')

      await game.ask(() => window.gemtd.begin(8, 1))
      await round(game, HAND)
      await page.keyboard.press(' ')
      await game.advance(60)
      assert.equal((await game.state()).dev, false)
      // Refused, but that marks a run too.
      assert.equal(await game.ask((lives) => window.gemtd.dev.send(lives, 0, 0), Dev.Lives), false)
      await reload(game)
      await page.click('#continue')
      const after = await game.state()
      assert.deepEqual([after.dev, after.endless, after.difficulty, after.phase], [true, false, 1, PHASE.READY])
    },

    /** Losing ends it. */
    async continueLost(open) {
      const game = await open()
      const { page } = game
      await game.ask(() => window.gemtd.begin(8, 5))
      for (let row = 28; (await game.state()).phase !== PHASE.LOST; row -= 2) {
        assert.ok(row > 18, 'the run is not lost')
        await round(game, [0, 1, 2, 3, 4].map((i) => cellOf(2 + 2 * i, row)))
        await page.keyboard.press(' ')
        await game.ask(() => window.dispatchEvent(new Event('pagehide')))
        assert.ok(await kept(game))
        await game.finishWave()
      }
      assert.equal(await page.locator('#end').isVisible(), true)
      assert.equal(await kept(game), null)
      await page.click('#end button:has-text("Start screen")')
      assert.equal(await offered(game), false)
      await reload(game)
      assert.equal(await offered(game), false)
      assert.equal(await game.text('#play'), 'Play')
    },

    /** Another run takes its place, but only once something is done in it. A page on its start screen takes nothing away. */
    async continueReplace(open) {
      const game = await open()
      const { page } = game
      const run = played(5, 6)
      await game.replay(run)
      await reload(game)
      assert.match(await game.text('#continue'), /wave 7/)
      // Begun and left as it was.
      await page.click('#difficulties button:has-text("Hard")')
      await page.fill('#seed', '42')
      await page.keyboard.press('Enter')
      assert.deepEqual(await game.ask(() => [window.gemtd.game.seed, window.gemtd.state().wave]), [42, 0])
      await page.waitForTimeout(700)
      await page.click('#restart')
      await page.click('#ask button:has-text("Start screen")')
      assert.match(await game.text('#continue'), /wave 7/)
      await page.click('#continue')
      assert.deepEqual(await outcomeOf(game), outcome(run))

      // Another page beside it, on its start screen.
      const other = await page.context().newPage()
      await other.goto(page.url())
      await other.waitForFunction(() => window.gemtd)
      assert.match(await other.locator('#continue').innerText(), /wave 7/)
      await page.bringToFront()
      await round(game, HAND)
      await page.keyboard.press(' ')
      await game.finishWave()
      await page.waitForTimeout(700)
      assert.match(await other.locator('#continue').innerText(), /wave 8/)
      const text = await game.ask(() => localStorage.getItem('gemtd.run'))
      await other.close({ runBeforeUnload: true })
      await page.waitForTimeout(200)
      assert.equal(await game.ask(() => localStorage.getItem('gemtd.run')), text)

      await page.click('#restart')
      await page.click('#ask button:has-text("New run")')
      await reload(game)
      assert.match(await game.text('#continue'), /wave 8/)
      await page.click('#play')
      await game.click(HAND[0])
      await reload(game)
      assert.match(await game.text('#continue'), /Continue: wave 1\n/)
      // An address with a run in it goes straight into that one.
      await page.goto(`${page.url().split('?')[0]}?seed=7&difficulty=2`)
      await page.waitForFunction(() => window.gemtd)
      assert.deepEqual(await game.ask(() => [window.gemtd.game.seed, window.gemtd.state().placed, document.getElementById('start').hidden]), [7, 0, true])
    },

    /** What is damaged or too old isn't offered, what no longer fits is named, and without storage the game goes on. */
    async continueDamaged(open) {
      const game = await open()
      const { page } = game
      await game.replay(played(5, 6))
      await reload(game)
      const good = await kept(game)
      const put = async (value) => {
        await game.ask((text) => localStorage.setItem('gemtd.run', text), typeof value === 'string' ? value : JSON.stringify(value))
        await reload(game)
      }
      const { save } = good
      for (const bad of [
        '{', '5', '[]', 'null', JSON.stringify(good).slice(0, 300), { ...good, save: undefined }, { ...good, save: { ...save, v: 3 } }, { ...good, save: { ...save, v: 99 } },
        { ...good, save: { ...save, towers: [[1]] } }, { ...good, save: { ...save, wave: 200 } }, { ...good, save: { ...save, difficulty: 9 } }, { ...good, carry: [1, null] }, { ...good, dev: 1 },
      ]) {
        // As if another page had written it. The start screen looks again.
        await game.ask((text) => {
          localStorage.setItem('gemtd.run', text)
          dispatchEvent(new StorageEvent('storage'))
        }, typeof bad === 'string' ? bad : JSON.stringify(bad))
        assert.equal(await offered(game), false, `offered: ${JSON.stringify(bad).slice(0, 80)}`)
      }
      await put('{"id":')
      assert.equal(await offered(game), false)
      await page.click('#play')
      await game.click(HAND[0])
      assert.equal((await game.state()).placed, 1)

      // Written again as the page goes, so that has to be over first.
      await reload(game)
      await put({ ...good, groups: [[1, 5], 'x', [2, ['a', 9]]], speed: 77, save: { ...save, rocks: [...save.rocks, 0, 1], towers: [...save.towers, [cellOf(30, 28), 200]] } })
      await page.click('#continue')
      assert.match(await game.text('#toast'), /The game has changed since. This no longer fits the rules: rocks \(1\), gems \(1\)$/)
      await game.shot('continue-changed')
      const { dev, wave, phase } = await game.state()
      assert.deepEqual([dev, wave, phase], [false, 6, PHASE.DRAFT])
      await round(game, HAND)

      await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked') } }))
      await reload(game)
      assert.equal(await offered(game), false)
      await page.click('#play')
      await round(game, HAND)
      await page.click('#restart')
      await page.click('#ask button:has-text("Start screen")')
      assert.equal(await offered(game), false)
    },
  }
}
