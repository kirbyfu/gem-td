// Plays the real page in a headless browser with mouse, keyboard and fingers, checks what came of it in the
// simulation, and takes screenshots. Needs `mise run dev` running.
// Usage: node play.mjs [scenario...]     (all of them without a name; screenshots go to build/shots/<look>)
// It plays Jeweller, or the look in `LOOK=`.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { FIRST_SLATE, NONE, ROUNDS } from '../scripts/sim.mjs'
import { PLAN, playGame, playRound } from '../scripts/bot.mjs'
import { SPIRAL } from '../scripts/spiral.mjs'
import { choosing } from './play-choosing.mjs'
import { planning } from './play-rocks.mjs'
import { slating } from './play-slates.mjs'
import { crits } from './play-crits.mjs'
import { stone } from './play-stone.mjs'
import { lucky } from './play-luck.mjs'
import { continuing } from './play-continue.mjs'
import { kinds } from './play-kinds.mjs'
import { coins } from './play-coins.mjs'
import { afflictions } from './play-afflictions.mjs'
import { lanes } from './play-lanes.mjs'
import { looks } from './play-looks.mjs'
import { COMMAND, Dev, launch, LOOK, openPage, PHASE, recorded, readSigns, sim } from './page.mjs'
import { results } from './play-results.mjs'
import { history } from './play-history.mjs'
import { guiding } from './play-guide.mjs'
import { hidden } from './play-hidden.mjs'
import { tips } from './play-tips.mjs'
import { blacken, compare, shapes } from './silhouettes.mjs'

const OUT = new URL(`../build/shots/${LOOK}/`, import.meta.url).pathname
const PAGES = 3
const SMALL = [1280, 720]
const EASY = 0
mkdirSync(OUT, { recursive: true })

const cellOf = (x, y) => y * 2 * 80 + x * 2
/** The first seed from 1 for which `test` answers something. */
function search(test, most = 3000) {
  for (let seed = 1; seed <= most; seed++) {
    const found = test(seed)
    if (found) return found
  }
  throw new Error('no seed will do')
}
/** Plays the bot up to and with round `last`. */
function bot(seed, last, difficulty = EASY, plan = PLAN) {
  const run = recorded(seed, difficulty)
  playGame(run, sim, () => {}, last, plan)
  return run
}
/** Places the rest of the hand with the mouse along the bot's plan. Answers the anchors. */
async function placeHand(game, plan = PLAN) {
  const placed = []
  while ((await game.state()).phase === PHASE.DRAFT) {
    const cell = await game.ask((plan) => plan.find((cell) => window.gemtd.game.cells[cell] === 0 && window.gemtd.sim.route(1, cell).code === 0), plan)
    await game.click(cell)
    placed.push(cell)
    assert.ok(placed.length <= 5, 'clicks on the board place no gems')
  }
  return placed
}
/** Keeps the gem at an anchor as it is, whatever else it could be. */
async function keep(game, anchor) {
  await game.click(anchor)
  await game.page.click('#panel button:has-text("Keep")')
  assert.equal((await game.state()).phase, PHASE.READY)
}

const scenarios = {
  ...choosing({ cellOf, placeHand, SMALL }),
  ...planning({ cellOf, SMALL }),
  ...slating({ cellOf, placeHand, SMALL }),
  ...crits(OUT),
  ...stone({ placeHand, SMALL }),
  ...lucky({ cellOf, placeHand, SMALL }),
  ...continuing({ cellOf, SMALL }),
  ...kinds({ placeHand, SMALL }),
  ...coins({ OUT, SMALL }),
  ...afflictions({ OUT }),
  ...results({ SMALL }),
  ...history({ cellOf, SMALL }),
  ...guiding({ cellOf, SMALL }),
  ...hidden({ cellOf, SMALL }),
  ...tips({ SMALL }),
  ...looks({ cellOf, placeHand }),
  ...lanes(),
  /** The start screen, a chosen difficulty and seed, and starting over. */
  async start(open) {
    const small = await open({ size: SMALL })
    await small.shot('start-720')
    const game = await open()
    const { page } = game
    await game.shot('start')
    assert.ok(await page.locator('#modes button', { hasText: 'Swarm' }).isDisabled())
    await page.click('#difficulties button:has-text("Hard")')
    await page.fill('#seed', '42')
    await page.keyboard.press('Enter')
    assert.deepEqual(await game.ask(() => [window.gemtd.game.seed, window.gemtd.state().difficulty]), [42, 2])
    await game.click(cellOf(20, 10))
    assert.equal((await game.state()).placed, 1)
    await page.click('#restart')
    await game.shot('restart')
    await page.keyboard.press('Escape')
    assert.equal((await game.state()).placed, 1, 'Esc keeps the run')
    await page.click('#restart')
    await page.click('#ask button:has-text("New run")')
    assert.equal((await game.state()).placed, 0)
    assert.notEqual(await game.ask(() => window.gemtd.game.seed), 42)
  },

  /** Combining, downgrading, a special from the board and its upgrade. */
  async craft(open) {
    // A first hand with exactly one pair.
    const pair = search((seed) => {
      const run = sim.start(seed, { difficulty: EASY })
      const { hand } = run.state()
      run.free()
      return new Set(hand).size === 4 && { seed, kind: hand.find((kind, i) => hand.indexOf(kind) !== i), hand }
    })
    const game = await open({ query: `?seed=${pair.seed}&difficulty=0` })
    const { page } = game
    const { x, y } = await game.at(PLAN[2])
    await page.mouse.move(x, y, { steps: 3 })
    await page.waitForTimeout(200)
    await game.shot('draft')
    let placed = await placeHand(game)
    // First a gem without a partner: one press keeps it, though that gives up the pair.
    assert.equal(await game.ask(() => document.getElementById('hint') === null && document.getElementById('note') === null), true, 'removed clutter elements must be gone')
    assert.equal(await game.text('#main'), 'Choose a gem')
    const lone = pair.hand.findIndex((kind) => kind !== pair.kind)
    await game.click(placed[lone])
    assert.equal(await page.locator('#main').isVisible(), false, 'no duplicate gold button in the left column')
    assert.equal(await page.locator('#hud .go:visible').count(), 1, 'exactly one gold button on screen')
    await page.keyboard.press(' ')
    assert.equal((await game.state()).phase, PHASE.READY, 'Space must settle to Ready and not start the wave')
    assert.equal(await game.kind(placed[lone]), pair.hand[lone])
    await game.ask((seed) => window.gemtd.begin(seed, 0), pair.seed)
    placed = await placeHand(game)
    const one = placed[pair.hand.indexOf(pair.kind)]
    await game.click(one)
    assert.equal(await page.locator('#main').isVisible(), false)
    assert.match(await game.text('#panel .go'), /^Combine into\s+Flawed/)
    assert.match(await game.text('#panel .go kbd'), /^Space$/)
    assert.match(await game.text('#panel button:has-text("Keep") kbd'), /^Q$/)
    await page.waitForTimeout(150)
    await game.shot('choose-combine')
    await page.keyboard.press(' ')
    assert.equal((await game.state()).phase, PHASE.READY, 'one Space must not both settle and start the wave')
    assert.equal(await game.kind(one), pair.kind + 1)
    assert.equal((await game.anchors(1)).length, 4)

    // A hand with a gem that is better than Chipped, which needs better chances first.
    const flawed = search((seed) => {
      const run = bot(seed, 4)
      const { hand, phase, placed } = run.state()
      return phase === PHASE.DRAFT && placed === 0 && hand.some((kind) => kind % 6 > 0) && run
    })
    await game.replay(flawed)
    placed = await placeHand(game)
    const { hand } = flawed.state()
    const at = hand.findIndex((kind) => kind % 6 > 0)
    await game.click(placed[at])
    await page.click('#panel button:has-text("Downgrade to")')
    assert.equal(await game.kind(placed[at]), hand[at] - 1)
    assert.equal((await game.state()).phase, PHASE.READY)

    // Three gems kept in different rounds that make a special, and the gold to upgrade it.
    const { run, number } = search(collect)
    await game.replay(run)
    await page.keyboard.press('v')
    await page.hover(`[data-recipe="${number}"]`)
    await page.waitForTimeout(200)
    await game.shot('recipes')
    await page.keyboard.press('v')
    await placeHand(game)
    const { result, from } = sim.recipes()[number]
    const tower = run.towers().find((tower) => from.includes(tower.kind)).cell
    await page.click('#ready button')
    assert.equal(await page.locator('#panel').isVisible(), true, 'the notice shows a gem that can become the special')
    await game.click(tower)
    assert.match(await game.text('#panel'), /Make /)
    await page.waitForTimeout(150)
    await game.shot('special-ready')
    const rocks = (await game.anchors(1)).length
    await page.click('#panel button:has-text("Make ")')
    assert.equal(await game.kind(tower), result)
    assert.equal((await game.anchors(1)).length, rocks + 2, 'the other two gems became rocks')
    assert.equal((await game.state()).phase, PHASE.CHOOSE, 'a special from the board leaves the draft open')
    const { gold } = await game.state()
    await page.waitForTimeout(150)
    await game.shot('upgrade')
    assert.match(await game.text('#upgrade kbd'), /^Q$/)
    await page.click('#upgrade')
    assert.equal(await game.kind(tower), sim.kind(result)[30])
    assert.equal((await game.state()).gold, gold - sim.kind(result)[31])
  },

  /** Rocks: the tool with a click and by dragging, and the right button, in every phase before the wave. */
  async rocks(open) {
    const game = await open()
    const { page } = game
    await game.replay(search((seed) => {
      const run = bot(seed, 9)
      return run.state().phase === PHASE.DRAFT && run.state().placed === 0 && run
    }))
    const count = async () => (await game.anchors(1)).length
    /** Rocks that can be reached with the mouse, and a pair of neighbours among them. */
    const pick = async () => {
      const rocks = await game.ask(() => {
        const { game, view } = window.gemtd
        return [...game.cells].flatMap((cell, i) => {
          const { x, y } = view.project(i)
          return (cell & 63) === 1 && document.elementFromPoint(x, y)?.id === 'view' ? [i] : []
        })
      })
      const first = rocks.find((rock) => rocks.includes(rock + 2) || rocks.includes(rock + 160))
      return { rock: rocks[0], two: [first, rocks.includes(first + 2) ? first + 2 : first + 160] }
    }
    const each = async (phase, name) => {
      const check = async (less, act) => {
        const before = await count()
        await act()
        assert.equal(await count(), before - less, `${name}: rocks after ${act}`)
        assert.equal((await game.state()).phase, phase)
      }
      if (name === 'draft') await page.click('#rocks')
      else await page.keyboard.press('d')
      assert.equal(await game.ask(() => window.gemtd.game.removing), true)
      await game.click(cellOf(3, 29))
      const { x, y } = await game.at((await pick()).rock)
      await page.mouse.move(x, y)
      await page.waitForTimeout(150)
      if (name === 'draft') await game.shot('rocks-tool')
      assert.match(await game.text('#tag'), /^Remove the rock: /)
      await check(1, async () => game.click((await pick()).rock))
      await check(2, async () => game.drag((await pick()).two))
      await page.keyboard.press('Escape')
      assert.equal(await game.ask(() => window.gemtd.game.removing), false)
      await check(1, async () => game.click((await pick()).rock, { button: 'right' }))
      await check(2, async () => game.drag((await pick()).two, { button: 'right' }))
    }
    await each(PHASE.DRAFT, 'draft')
    // Without the tool a click puts the gem in the rock's place.
    const { rock } = await pick()
    const before = await count()
    await game.click(rock)
    assert.equal(await count(), before - 1)
    assert.equal((await game.state()).placed, 1)
    const placed = await placeHand(game)
    await each(PHASE.CHOOSE, 'choose')
    await keep(game, placed[0])
    await each(PHASE.READY, 'ready')
    await game.click((await pick()).rock)
    const left = await count()
    await page.click('#panel button:has-text("Remove")')
    assert.equal(await count(), left - 1)
    await page.keyboard.press(' ')
    assert.equal((await game.state()).phase, PHASE.WAVE)
    assert.equal(await page.locator('#rocks').isVisible(), false)
  },

  /** Boxes, groups, priorities and focus while a wave is on; coverage; waves that start by themselves. */
  async control(open) {
    const game = await open()
    const { page } = game
    const selected = () => game.ask(() => [...window.gemtd.selection()])
    // A late enough wave on foot.
    const run = bot(1, 16)
    await game.replay(run)
    const placed = await placeHand(game)
    await page.click('#auto')
    await keep(game, placed[0])
    await page.waitForFunction(() => window.gemtd.state().phase === 3, null, { timeout: 4000 })
    await page.click('#auto')
    await game.ask(() => {
      const { advance, sim } = window.gemtd
      for (let i = 0; i < 300 && sim.shotCount < 2; i++) advance(10)
    })
    await page.keyboard.press('z')
    assert.equal(await game.ask(() => window.gemtd.game.speed), 0, 'Z pauses')
    await page.keyboard.press('x')
    assert.equal(await game.ask(() => window.gemtd.game.speed), 2, 'X speeds up')
    await page.keyboard.press('Shift+X')
    assert.equal(await game.ask(() => window.gemtd.game.speed), 1, 'Shift+X slows down')
    await page.keyboard.press('z')

    const towers = await game.anchors(3)
    const corners = await game.ask((towers) => {
      const all = towers.map((tower) => window.gemtd.view.project(tower))
      return [Math.min(...all.map((p) => p.x)), Math.min(...all.map((p) => p.y)), Math.max(...all.map((p) => p.x)), Math.max(...all.map((p) => p.y))]
    }, towers)
    await page.mouse.move(corners[0] - 14, corners[1] - 24)
    await page.mouse.down()
    await page.mouse.move((corners[0] + corners[2]) / 2, (corners[1] + corners[3]) / 2, { steps: 5 })
    await page.mouse.move(corners[2] + 14, corners[3] + 14, { steps: 5 })
    await game.shot('box')
    await page.mouse.up()
    assert.deepEqual((await selected()).sort(), towers.toSorted())
    await page.waitForTimeout(150)
    await game.shot('multi-select')

    await page.keyboard.press('Control+1')
    await page.keyboard.press('Escape')
    assert.deepEqual(await selected(), [])
    await game.click(towers[0])
    await page.keyboard.press('Control+2')
    await page.keyboard.down('Shift')
    await game.click(towers[1])
    await page.keyboard.up('Shift')
    assert.equal((await selected()).length, 2, 'Shift adds')
    await page.keyboard.press('Shift+2')
    await page.keyboard.press('1')
    assert.equal((await selected()).length, towers.length)
    await page.keyboard.press('2')
    assert.deepEqual((await selected()).sort(), [towers[0], towers[1]].sort())
    await page.keyboard.press('2')
    await page.waitForTimeout(100)
    assert.ok(await game.ask(() => window.gemtd.view.distance < 40), 'the second press moves the view there')
    await page.keyboard.press('Home')
    // Until the view stands still, however long that takes on a busy machine.
    await page.waitForFunction((tower) => {
      const { x, y } = window.gemtd.view.project(tower)
      const still = window.stood?.x === x && window.stood.y === y
      window.stood = { x, y }
      return still && window.gemtd.view.distance > 40
    }, towers[0], { polling: 80 })

    // The kind there is most of.
    const kinds = await Promise.all(towers.map(game.kind))
    const common = kinds.toSorted((a, b) => kinds.filter((k) => k === b).length - kinds.filter((k) => k === a).length)[0]
    const { x, y } = await game.at(towers[kinds.indexOf(common)])
    await page.mouse.dblclick(x, y)
    assert.equal((await selected()).length, kinds.filter((kind) => kind === common).length)

    await page.keyboard.press('1')
    const records = () => game.ask(() => {
      const { sim } = window.gemtd
      return Array.from({ length: sim.towerCount }, (_, i) => ({ priority: sim.towers[i * 12 + 8], focus: sim.towers[i * 12 + 9] }))
    })
    await page.click('#panel button:has-text("Strongest")')
    assert.ok((await records()).some(({ priority }) => priority === 1))
    const prey = await game.ask(() => {
      const { sim, view } = window.gemtd
      const i = Math.floor(sim.creatureCount / 2)
      return { id: sim.creatures[i * 10], ...view.projectCreature(sim, i) }
    })
    await page.mouse.click(prey.x, prey.y, { button: 'right' })
    const focus = (await records()).filter((record) => record.focus > 0)
    assert.ok(focus.length > 0 && new Set(focus.map((record) => record.focus)).size === 1, 'the selected gems focus one creature')
    await page.waitForTimeout(150)
    await game.shot('focus')
    await page.keyboard.press('s')
    assert.ok((await records()).every((record) => record.focus === 0), 'S forgets the focus')

    await page.keyboard.press('Escape')
    await page.keyboard.down('Alt')
    assert.equal(await game.ask(() => window.gemtd.game.coverage), true)
    await page.waitForTimeout(150)
    await game.shot('coverage')
    await page.keyboard.up('Alt')
    assert.equal(await game.ask(() => window.gemtd.game.coverage), false)
    await page.click('#cover')
    assert.equal(await page.locator('#legend').isVisible(), true)
    await page.click('#cover')
  },

  /** A wave that leaks, its report, then losing and playing the same gems again. */
  async leaks(open) {
    const game = await open()
    const { page } = game
    // The bot's first run that loses some lives to creatures on foot, but not all.
    const { run, until } = search((seed) => {
      const run = recorded(seed, 1)
      let { lives } = run.state()
      for (let round = 1; round < 30; round++) {
        const until = run.log.length
        playRound(run, sim)
        while (run.state().phase === PHASE.WAVE) run.tick(30)
        const state = run.state()
        if (state.lives < lives) return state.phase === PHASE.DRAFT && lives - state.lives > 1 && { run, until }
        lives = state.lives
      }
    })
    await game.replay(run, until)
    const start = run.log.findIndex(([command], i) => i > until && command === COMMAND.START)
    await game.ask((commands) => { for (const [kind, cell, arg] of commands) window.gemtd.command(kind, cell, arg) }, run.log.slice(until, start))
    const { lives } = await game.state()
    await page.click('#main')
    const after = await game.finishWave()
    assert.ok(after.lives < lives)
    assert.match(await game.text('#report'), new RegExp(`got through, −${lives - after.lives} `))
    assert.ok(await page.locator('.leak').count() > 0)
    await page.waitForTimeout(700)
    await game.shot('leak-report')
    await page.setViewportSize({ width: SMALL[0], height: SMALL[1] })
    await page.waitForTimeout(200)
    await game.shot('leak-report-720')
    await page.click('#report .close')
    assert.equal(await page.locator('.leak').count(), 0)

    const seed = await game.ask(() => {
      const { command, game, advance } = window.gemtd
      while (game.state.phase < 4) {
        for (let cell = 5100; game.state.phase === 0; cell--) if (game.cells[cell] === 0 && window.gemtd.sim.route(1, cell).code === 0) command(1, cell)
        command(2, game.drafted[0])
        command(5)
        while (game.state.phase === 3) advance(30)
      }
      return game.seed
    })
    assert.equal((await game.state()).phase, PHASE.LOST)
    await page.waitForTimeout(800)
    await game.shot('lost')
    await page.click('#end button:has-text("Same gems again")')
    assert.deepEqual(await game.ask(() => [window.gemtd.game.seed, window.gemtd.state().wave, window.gemtd.state().phase]), [seed, 0, PHASE.DRAFT])
  },

  /** Walls in waystone 2 and tries the last gap. */
  async blocked(open) {
    const game = await open({ query: '?seed=7&difficulty=0' })
    const walls = [[15, 14], [14, 15], [16, 15], [14, 16], [17, 16], [14, 17], [16, 17]].map(([x, y]) => cellOf(x, y))
    for (const [i, wall] of walls.entries()) {
      await game.click(wall)
      if (i % 5 !== 4) continue
      await keep(game, wall)
      await game.page.keyboard.press(' ')
      await game.finishWave()
    }
    assert.equal((await game.state()).placed, 2)
    await game.click(cellOf(15, 18))
    assert.equal((await game.state()).placed, 2, 'the last gap was filled')
    assert.match(await game.text('#toast'), /^That would cut off waystone/)
    await game.page.waitForTimeout(150)
    await game.shot('blocked')
  },

  /** A busy late wave, the finale and its score, which the start screen then remembers. */
  async finale(open) {
    const run = search((seed) => {
      const run = bot(seed, ROUNDS, EASY, SPIRAL)
      return run.state().phase === PHASE.OVER && run
    })
    const starts = run.log.flatMap(([command], i) => (command === COMMAND.START ? [i] : []))
    const game = await open()
    const { page } = game
    await game.replay(run, starts[46])
    await page.keyboard.press(' ')
    await game.ask(() => {
      const { advance, sim } = window.gemtd
      for (let i = 0; i < 200 && (sim.shotCount < 6 || sim.creatureCount < 8); i++) advance(3)
    })
    await page.waitForTimeout(500)
    await game.shot('late-wave')
    await page.setViewportSize({ width: SMALL[0], height: SMALL[1] })
    await page.waitForTimeout(300)
    await game.shot('late-wave-720')
    await page.setViewportSize({ width: 1600, height: 900 })

    await game.replay(run, starts[ROUNDS - 1])
    assert.match(await game.text('#main'), /^Start the finale/)
    await page.keyboard.press(' ')
    await page.click('[data-speed="8"]')
    await game.advance(600)
    await page.waitForTimeout(400)
    assert.match(await game.text('#score'), /^Score [\d,]+$/)
    await game.shot('finale')
    const { phase, score } = await game.finishWave()
    assert.equal(phase, PHASE.OVER)
    assert.equal(score, run.state().score, 'the page and Node got different scores')
    await page.waitForTimeout(700)
    await game.shot('scored')
    assert.match(await game.text('#end'), /first score on Easy/)
    await page.click('#end button:has-text("Start screen")')
    assert.match(await game.text('#difficulties button:first-child'), new RegExp(`best ${score.toLocaleString('en')}`))
  },

  /** Fingers: placing, the tool for rocks, focus, and two fingers for the view. */
  async touch(open) {
    const game = await open({ size: SMALL, touch: true })
    const { page } = game
    await game.replay(bot(2, 5))
    const cdp = await page.context().newCDPSession(page)
    const finger = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: touchPoints.map(({ x, y }, id) => ({ x, y, id })) })
    /** A finger that takes its time: the browser joins moves that come faster than its frames. */
    const swipe = async (from, to) => {
      await finger('touchStart', from)
      for (const share of [0.3, 0.6, 1, 1]) {
        await finger('touchMove', { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share })
        await page.waitForTimeout(30)
      }
      await finger('touchEnd')
    }
    const before = (await game.state()).placed
    await swipe(await game.at(cellOf(24, 26)), await game.at(cellOf(26, 26)))
    assert.equal((await game.state()).placed, before + 1)
    assert.ok((await game.anchors(2)).includes(cellOf(26, 26)), 'the gem goes where the finger lets go')

    const rocks = await game.anchors(1)
    const first = rocks.find((rock) => rocks.includes(rock + 2))
    await page.tap('#rocks')
    await swipe(await game.at(first), await game.at(first + 2))
    assert.equal((await game.anchors(1)).length, rocks.length - 2)
    await page.waitForTimeout(150)
    await game.shot('touch-720')
    await page.tap('#rocks')

    // A tap on a stop pins its leg, a second one lets go.
    const stop = await game.ask(() => window.gemtd.view.project(window.gemtd.sim.stops[5]))
    await page.touchscreen.tap(stop.x, stop.y)
    assert.match(await game.text('#leg'), /^5 → 6/)
    await page.waitForTimeout(300)
    await game.shot('touch-pinned-720')
    await page.touchscreen.tap(stop.x, stop.y)
    assert.ok(!(await page.locator('#leg').isVisible()))
    assert.equal((await game.state()).placed, before + 1, 'a tap on a stop places nothing')

    const distance = () => game.ask(() => window.gemtd.view.distance)
    const far = await distance()
    await finger('touchStart', { x: 600, y: 400 }, { x: 700, y: 400 })
    await finger('touchMove', { x: 500, y: 400 }, { x: 800, y: 400 })
    await finger('touchEnd')
    assert.ok((await distance()) < far, 'spreading two fingers zooms in')
    assert.equal((await game.state()).placed, before + 1, 'two fingers place nothing')
  },

  /** Five new gems scattered in a full maze have to be found at a glance, until one is kept. */
  async drafted(open) {
    const game = await open()
    const { page } = game
    /** The late spiral with 22 more gems of all tiers and types in place of rocks, and a hand of all tiers with the brightest types. */
    const crowd = () => game.ask(({ put, hand }) => {
      const { dev, view } = window.gemtd
      dev.openScenario('spiral')
      const rocks = view.pieces.filter(({ what }) => what === 1).map(({ anchor }) => anchor)
      for (let i = 0; i < 22; i++) dev.send(put, rocks[8 + i * 5], (i * 13 + 5) % 48)
      ;[12, 43, 26, 46, 16].forEach((kind, i) => dev.send(hand, i, kind))
      return view.pieces.filter(({ what }) => what === 3).length
    }, { put: Dev.Put, hand: Dev.Hand })
    assert.ok(await crowd() >= 40, 'too few gems for a crowd')
    await page.setViewportSize({ width: 1600, height: 900 })
    await page.waitForTimeout(450)
    const away = async () => {
      await page.mouse.move(1590, 890)
      await page.waitForTimeout(250)
    }
    const both = async (name) => {
      await game.shot(`drafted-${name}`)
      await page.setViewportSize({ width: SMALL[0], height: SMALL[1] })
      await page.waitForTimeout(400)
      await game.shot(`drafted-${name}-720`)
      await page.setViewportSize({ width: 1600, height: 900 })
      await page.waitForTimeout(400)
    }
    // Rocks of the maze that a gem can take the place of, one in each part of it, and beside an old gem where there is one.
    for (const [column, row] of [[12, 9], [27, 8], [20, 16], [13, 24], [28, 22]]) {
      const cell = await game.ask(([x, y]) => {
        const { sim, view } = window.gemtd
        const rocks = view.pieces.filter(({ what, anchor }) => what === 1 && sim.route(1, anchor).code === 0)
        const old = view.pieces.filter(({ what }) => what === 3)
        const touches = (rock) => old.some((gem) => Math.abs(gem.x - rock.x) <= 1 && Math.abs(gem.z - rock.z) <= 1)
        const far = (rock) => Math.hypot((rock.anchor % 80) - x, Math.floor(rock.anchor / 80) - y) + (touches(rock) ? 0 : 8)
        return rocks.sort((a, b) => far(a) - far(b))[0].anchor
      }, [column * 2, row * 2])
      const at = await game.at(cell)
      await page.mouse.click(at.x, at.y)
      if (column === 20) {
        await page.waitForTimeout(90)
        await game.shot('drafted-landing')
      }
    }
    const anchors = await game.ask(() => window.gemtd.game?.drafted ?? window.gemtd.state().drafted)
    assert.equal(anchors.length, 5)
    await away()
    await page.waitForTimeout(900)
    await both('all')
    for (const [i, name] of [[1, 'close-a'], [2, 'close-b'], [4, 'close-c']]) {
      await game.ask((anchor) => (window.gemtd.view.home(), window.gemtd.view.centre([anchor]), window.gemtd.view.zoom(0.6)), anchors[i])
      await page.waitForTimeout(150)
      await game.shot(`drafted-${name}`)
    }
    await game.ask(() => window.gemtd.view.home())
    await page.waitForTimeout(100)
    await game.ask(readSigns)
    /** What is drawn at each new gem to tell something, without the large circles of a range, and how strong its outline is. */
    const marks = () => game.ask(async (anchors) => {
      const { picture } = window.gemtd
      for (let i = 0; i < 40; i++) await new Promise(requestAnimationFrame)
      const all = window.signs()
      return anchors.map((anchor) => {
        const own = all.filter(({ x, z, radius }) => x === (anchor % 80) / 2 - 19.5 && z === Math.floor(anchor / 80) / 2 - 15.5 && radius < 1.3)
        return {
          outline: picture.outline.strength.get(anchor) ?? 0,
          // A ring that shows through what stands before it is drawn twice.
          rings: new Set(own.filter(({ kind }) => kind === 0).map(({ radius }) => radius)).size,
          signs: own.map(({ kind, power }) => `${kind} at ${power.toFixed(2)}`).sort(),
        }
      })
    }, anchors)
    /**
     * Which gems the outline is drawn round: reads the shapes that it is made from, and what of the picture it changes. Names whatever
     * lies somewhere else.
     */
    const outlined = () => game.ask(async (anchors) => {
      const { picture, sim, view } = window.gemtd
      for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
      if (!picture.outline.mesh.visible) return { gems: [], stray: 0, lit: 0, strayLight: 0 }
      const at = anchors.map((anchor) => view.project(anchor))
      const beside = view.project(anchors[0] + 2).x - at[0].x
      /** Of pixels, from the bottom up if so: those that are `on`, by the gem they belong to, and how many belong to none. */
      const sort = (wide, high, up, on, reach) => {
        const found = anchors.map(() => 0)
        let stray = 0
        for (let i = 0; i < wide * high; i++) {
          if (!on(i * 4)) continue
          const [x, y] = [((i % wide) + 0.5) / wide * innerWidth, Math.abs(up - (Math.floor(i / wide) + 0.5) / high) * innerHeight]
          const own = at.findIndex((gem) => Math.abs(gem.x - x) < beside * reach && Math.abs(gem.y - y) < beside * (reach + 0.6))
          if (own < 0) stray++
          else found[own]++
        }
        return { found, stray }
      }
      const { mask } = picture.outline
      const shapes = new Uint8Array(mask.width * mask.height * 4)
      await picture.renderer.readRenderTargetPixelsAsync(mask, 0, 0, mask.width, mask.height, shapes)
      const { found, stray } = sort(mask.width, mask.height, 1, (i) => Math.max(shapes[i], shapes[i + 1], shapes[i + 2], shapes[i + 3]) > 128, 0.75)
      // The same moment with and without it.
      const canvas = picture.renderer.domElement
      const [wide, high] = [canvas.width, canvas.height]
      const pen = new OffscreenCanvas(wide, high).getContext('2d', { willReadFrequently: true })
      view.loop(null)
      const [without, with_] = [false, true].map((on) => {
        picture.outline.mesh.material.visible = on
        view.render(sim, 1, 0)
        pen.drawImage(canvas, 0, 0)
        return pen.getImageData(0, 0, wide, high).data
      })
      view.loop(window.gemtd.frame)
      const light = sort(wide, high, 0, (i) => with_[i] + with_[i + 1] + with_[i + 2] - without[i] - without[i + 1] - without[i + 2] > 120, 1.1)
      return { gems: anchors.filter((_, i) => found[i] > (beside * mask.width / innerWidth) ** 2 * 0.2), stray, lit: light.found.filter((count) => count > beside * 2 * (wide / innerWidth) ** 2).length, strayLight: light.stray }
    }, anchors)
    const ALL = { gems: anchors, stray: 0, lit: 5, strayLight: 0 }
    const calm = await marks()
    for (const { outline, rings } of calm) assert.deepEqual({ outline, rings }, { outline: 1, rings: 0 })
    assert.deepEqual(await outlined(), ALL)
    await page.setViewportSize({ width: SMALL[0], height: SMALL[1] })
    assert.deepEqual(await outlined(), ALL, 'the outline is lost with the size of the window')
    await page.setViewportSize({ width: 1600, height: 900 })
    /** Those that nothing was done to or planned for are marked as ever. Answers the rings of each. */
    const same = async (chosen) => {
      const used = await game.ask(() => window.gemtd.view.plan?.used ?? [])
      const now = await marks()
      for (const [i, anchor] of anchors.entries()) if (anchor !== chosen && !used.includes(anchor)) assert.deepEqual(now[i], calm[i], `gem ${i} is marked otherwise`)
      assert.ok(now.every(({ outline }) => outline === 1), 'an outline got weaker')
      assert.ok(now.every(({ rings }) => rings <= 1), 'more than one ring round a gem')
      return now.map(({ rings }) => rings)
    }

    // A card points out its gem, and a gem its card.
    const spotlight = () => game.ask(() => window.gemtd.view.spotlight)
    await page.hover('#hand .gem:nth-child(3)')
    assert.equal(await spotlight(), anchors[2])
    await page.waitForTimeout(200)
    assert.ok((await marks())[2].signs.some((sign) => sign.startsWith('2 ')), 'no brackets round the gem of the card')
    await same(anchors[2])
    await game.shot('drafted-card')
    await away()
    assert.equal(await spotlight(), -1)
    const gem = await game.at(anchors[3])
    await page.mouse.move(gem.x, gem.y)
    await page.waitForTimeout(250)
    assert.equal(await page.locator('#hand .gem.lit').count(), 1)
    assert.ok(await page.locator('#hand .gem:nth-child(4).lit').isVisible())
    await same(anchors[3])
    await game.shot('drafted-gem')
    await away()
    assert.equal(await page.locator('#hand .gem.lit').count(), 0)

    // Selecting one puts one ring round it, and changes nothing about the others: also those that the plan would turn to rock.
    for (const [i, anchor] of anchors.entries()) {
      await game.click(anchor)
      await away()
      assert.equal((await same(anchor))[i], 1)
      if (i === 1) await game.shot('drafted-selected')
      if (i === 1) assert.deepEqual(await outlined(), ALL)
      await page.keyboard.press('Escape')
    }
    await game.click(anchors[1])
    await page.hover('#panel button:has-text("Keep")')
    assert.equal(await game.ask(() => window.gemtd.view.plan.rest.length), 4)
    assert.deepEqual(await same(anchors[1]), [0, 1, 0, 0, 0])
    await page.keyboard.press('Escape')

    await keep(game, anchors[0])
    assert.deepEqual(await outlined(), { gems: [], stray: 0, lit: 0, strayLight: 0 }, 'the outline goes on after the choice')
    await away()
    await page.waitForTimeout(700)
    assert.ok((await marks()).every(({ outline, rings }) => outline === 0 && rings === 0))
    await both('kept')

    // Who asked for less motion gets the same.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.reload()
    await page.waitForFunction(() => window.gemtd)
    await game.ask(readSigns)
    await crowd()
    await page.waitForTimeout(450)
    for (const anchor of anchors) await game.click(anchor)
    await away()
    await page.waitForTimeout(700)
    assert.deepEqual(await outlined(), ALL)
    await game.shot('drafted-calm')
  },

  /** A late maze whose corridors are half a tile wide: which cells are taken, and where one leg of the route goes. */
  async maze(open) {
    const game = await open()
    const { page } = game
    const both = async (name) => {
      for (const [size, end] of [[SMALL, '-720'], [[1600, 900], '']]) {
        await page.setViewportSize({ width: size[0], height: size[1] })
        await page.waitForTimeout(450)
        await game.shot(`maze-${name}${end}`)
      }
    }
    /** Points at a place given in cells, in both sizes. */
    const point = async (x, y, name) => {
      for (const [size, end] of [[SMALL, '-720'], [[1600, 900], '']]) {
        await page.setViewportSize({ width: size[0], height: size[1] })
        await page.waitForTimeout(150)
        const at = await game.ask(([x, y]) => window.gemtd.view.projectTile(x / 2 - 0.5, y / 2 - 0.5), [x, y])
        await page.mouse.move(at.x, at.y)
        await page.waitForTimeout(400)
        await game.shot(`maze-${name}${end}`)
      }
    }
    await game.open('spiral')
    await both('still')
    // On free ground at a half-tile offset, then in a corridor, where the walls take some of the four cells.
    await point(32, 21, 'free')
    await point(36.5, 26.5, 'refused')
    await page.keyboard.press('d')
    await point(38, 33, 'rock-tool')
    await page.keyboard.press('Escape')

    /** The place of a stop on the screen, its number counted from the start. */
    const stopAt = (stop) => game.ask((stop) => window.gemtd.view.project(window.gemtd.sim.stops[stop]), stop)
    const label = async () => ((await page.locator('#leg').isVisible()) ? game.text('#leg') : '')
    const toStop = async (stop) => {
      const { x, y } = await stopAt(stop)
      await page.mouse.move(x, y)
      await page.waitForTimeout(60)
    }
    const away = async () => {
      const { x, y } = await game.at(cellOf(4, 27))
      await page.mouse.move(x, y)
      await page.waitForTimeout(60)
    }
    const pinned = () => game.ask(() => window.gemtd.view.pinned)
    // Every stop tells the leg that leaves it, and together they are the route.
    let sum = 0
    for (let stop = 0; stop < 8; stop++) {
      await toStop(stop)
      const [, from, to, long] = /^(\S+) → (\S+): (\d+)$/.exec(await label())
      assert.deepEqual([from, to], [stop === 0 ? 'Start' : String(stop), stop === 7 ? 'End' : String(stop + 1)])
      sum += Number(long)
    }
    const { length } = await game.state()
    assert.ok(Math.abs(sum - length / 10) <= 4, `the legs are ${sum} long and the route ${length / 10}`)
    await toStop(8)
    assert.match(await label(), /^7 → End/)
    for (const [size, end] of [[SMALL, '-720'], [[1600, 900], '']]) {
      await page.setViewportSize({ width: size[0], height: size[1] })
      await page.waitForTimeout(150)
      await toStop(5)
      await page.waitForTimeout(300)
      await game.shot(`maze-focus${end}`)
    }
    // A click on a stop pins its leg and places nothing; the same stop or Esc lets go of it.
    const click = async (stop) => {
      const { x, y } = await stopAt(stop)
      await page.mouse.click(x, y)
    }
    await click(5)
    assert.equal(await pinned(), 5)
    await away()
    assert.match(await label(), /^5 → 6/)
    await both('pinned')
    await toStop(2)
    assert.match(await label(), /^2 → 3/, 'another stop shows its own leg meanwhile')
    await click(5)
    assert.equal(await pinned(), -1)
    await click(3)
    await page.keyboard.press('Escape')
    assert.equal(await pinned(), -1)
    await click(4)
    await page.keyboard.press('d')
    await toStop(6)
    assert.match(await label(), /^6 → 7/, 'stops answer under the rock tool too')
    const free = await game.at(cellOf(4, 27))
    await page.mouse.click(free.x, free.y)
    assert.equal(await pinned(), -1, 'a click on empty ground lets go')
    await page.keyboard.press('d')
    assert.equal((await game.state()).placed, 0, 'a click on a stop placed a gem')

    // Without the route only the leg that is asked for shows.
    const drawn = () => game.ask(() => window.gemtd.view.route.shown)
    await away()
    assert.ok(await drawn())
    await page.keyboard.press('t')
    assert.ok(!(await drawn()))
    await both('hidden')
    await toStop(5)
    assert.match(await label(), /^5 → 6/)
    assert.ok(!(await drawn()))
    assert.equal(await game.ask(() => localStorage.length > 0 && document.getElementById('route-toggle').getAttribute('aria-pressed')), 'false')
    await page.click('#route-toggle')
    await away()
    assert.ok(await drawn())

    // A place that makes the route longer, and one that would close it.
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
    for (const [name, cell] of Object.entries(spots)) {
      await point(cell % 80 + 1, Math.floor(cell / 80) + 1, name)
      const [trial, alarm] = await game.ask(() => [window.gemtd.view.route.next !== undefined, window.gemtd.view.route.blocked >= 0])
      assert.deepEqual([trial, alarm], [name === 'longer', name === 'blocks'])
    }
    assert.equal(Object.keys(spots).length, 2)
    await page.click('#cover')
    await away()
    await both('coverage')
    await page.click('#cover')
    await placeHand(game, [0, 1, 2, 3, 4].map((i) => cellOf(4 + i * 2, 27) + i % 2))
    await point(4, 60, 'drafted')
    await keep(game, (await game.anchors(2))[0])
    await page.keyboard.press(' ')
    await game.ask(() => { for (let i = 0; i < 24; i++) window.gemtd.advance(20) })
    await both('wave')

    await page.keyboard.press('t')
    await page.reload()
    await page.waitForFunction(() => window.gemtd)
    assert.equal(await page.getAttribute('#route-toggle', 'aria-pressed'), 'false', 'the page forgot that the route is hidden')
  },

  /** Every gem, special and creature on a board made up for the picture. */
  async gallery(open) {
    const game = await open({ query: '?seed=1&difficulty=0' })
    await game.ask(() => (document.getElementById('hud').style.opacity = 0))
    const show = async (name, from, to, wide, zoom) => {
      await game.ask(([from, to, wide, zoom]) => {
        const { view } = window.gemtd
        const cells = new Uint32Array(5120)
        const put = (x, y, what, kind) => { for (let part = 0; part < 4; part++) cells[(y + (part >> 1)) * 80 + x + (part & 1)] = what | part << 4 | kind << 8 }
        const rows = Math.ceil((to - from) / wide)
        for (let kind = from; kind < to; kind++) put(40 + Math.floor(((kind - from) % wide - wide / 2) * 3), 32 + Math.floor((Math.floor((kind - from) / wide) - rows / 2) * 3), 3, kind)
        for (let i = 0; i < 12; i++) put(28 + i * 2, 33 + Math.ceil(rows * 1.5), 1, 0)
        view.setCells(cells)
        view.home()
        view.zoom(zoom / view.distance)
      }, [from, to, wide, zoom])
      await game.page.waitForTimeout(700)
      await game.shot(name)
    }
    // A row for each type of gem, its qualities from left to right.
    await show('gallery-gems', 0, 48, 6, 26)
    await show('gallery-specials', 48, 80, 8, 18)

    await game.ask(() => {
      const { sim, view } = window.gemtd
      view.setCells(new Uint32Array(5120))
      view.focus.z = -1.5
      const effects = [0, 1, 2, 4, 8, 16]
      const wide = [1.5, 1.5, 1.7, 1.2, 1.9, 2.6, 3.4, 4.2]
      const creatures = []
      let x = 9.5
      for (let look = 0; look < 8; look++) {
        x += wide[look] / 2
        for (let row = 0; row < (look > 5 ? 2 : 5); row++) {
          const y = 9 + row * (look > 5 ? 5 : 2.4)
          creatures.push(look * 100 + row + 1, look, x, y - 0.06, x, y, 1 - row * 0.22, effects[look > 5 ? row * 4 : row], look === 7 ? 7 : (look + row) % 7, 0)
        }
        x += wide[look] / 2
      }
      const render = view.render.bind(view)
      view.render = (...frame) => {
        sim.creatures = new Float32Array(creatures)
        sim.creatureCount = creatures.length / 10
        render(...frame)
      }
    })
    await game.page.waitForTimeout(700)
    await game.shot('gallery-creatures')
  },

  /**
   * All 48 basic gems from the usual distance, in order and shuffled, then the specials, then the gems as black silhouettes.
   * The tier has to be plain from the shape alone, which in Nexus is measured. The order of the shuffled ones goes to tiers.txt.
   */
  async tiers(open) {
    const game = await open({ query: '?seed=1&difficulty=0' })
    const { page } = game
    let s = 90210
    const mixed = Array.from({ length: 48 }, (_, kind) => kind).map((kind) => [(s = (s * 48271) % 2147483647), kind]).sort((a, b) => a[0] - b[0]).map(([, kind]) => kind)
    writeFileSync(`${OUT}tiers.txt`, Array.from({ length: 6 }, (_, row) => mixed.slice(row * 8, row * 8 + 8).map((kind) => (kind % 6) + 1).join(' ')).join('\n'))
    const lay = (kinds, wide) => game.ask(([kinds, wide]) => {
      const cells = new Uint32Array(5120)
      kinds.forEach((kind, i) => {
        const [x, y] = [40 + (i % wide - wide / 2) * 4, 32 + (Math.floor(i / wide) - kinds.length / wide / 2) * 4]
        for (let part = 0; part < 4; part++) cells[(y + (part >> 1)) * 80 + x + (part & 1)] = 3 | part << 4 | kind << 8
      })
      window.gemtd.view.setCells(cells)
    }, [kinds, wide])
    const both = async (name) => {
      for (const [size, end] of [[SMALL, '-720'], [[1600, 900], '']]) {
        await page.setViewportSize({ width: size[0], height: size[1] })
        await page.waitForTimeout(350)
        await game.shot(`tiers-${name}${end}`)
      }
    }
    // Every basic kind, plus pairs that combine into the longest names (and specials), must fit inside its card at all sizes.
    const checkFit = async (label) => {
      const over = await game.ask(() => [...document.querySelectorAll('#hand .gem')].flatMap((card) => {
        const box = card.getBoundingClientRect()
        return [...card.querySelectorAll('b, em')].flatMap((el) => {
          const r = el.getBoundingClientRect()
          if (r.width === 0 && r.height === 0) return []
          return r.right > box.right + 0.5 || r.bottom > box.bottom + 0.5 || r.left < box.left - 0.5 || el.scrollWidth > el.clientWidth + 1 ? [`${card.textContent.trim()} (${el.tagName})`] : []
        })
      }))
      assert.deepEqual(over, [], `${label}: text overflows its card`)
    }
    // Check all 48 basic kinds across 10 hands (the first 5 in each, plus pairs that combine).
    const hands = [
      ...Array.from({ length: 10 }, (_, g) => Array.from({ length: 5 }, (_, i) => Math.min(47, g * 5 + i))),
      [9, 9, 7, 7, 10], // Flawless Aquamarine -> Perfect Aquamarine, Flawed Aquamarine -> Normal Aquamarine
    ]
    for (const [size, label] of [[[1600, 900], '1600x900'], [SMALL, '1280x720'], [[390, 844], 'phone']]) {
      await page.setViewportSize({ width: size[0], height: size[1] })
      for (const [idx, hand] of hands.entries()) {
        await game.ask((hand) => {
          const { dev, command } = window.gemtd
          dev.openScenario('early')
          hand.forEach((kind, i) => dev.send(107, i, kind))
          for (let i = 0; i < 5; i++) command(1, 20 * 160 + (6 + i * 2) * 2)
        }, hand)
        assert.equal(await page.locator('#hand .gem').count(), 5)
        await checkFit(`${label} hand ${idx}`)
      }
      // Also check choose phase with a pair ("Flawless Aquamarine" -> "Perfect Aquamarine") and a special ("Paraiba Tourmaline").
      await game.ask(() => {
        const { dev, refresh } = window.gemtd
        dev.openScenario('early')
        // Flawless Aquamarine x2 (combines -> Perfect Aquamarine) + Tourmaline ingredients (Perfect Aquamarine 10, Flawed Opal 25, Flawed Emerald 19)
        ;[9, 9, 10, 25, 19].forEach((k, i) => dev.send(107, i, k))
        for (let i = 0; i < 5; i++) window.gemtd.command(1, 20 * 160 + (6 + i * 2) * 2)
        refresh()
      })
      await checkFit(`${label} choose`)
      // No Roman grades or rank subheaders.
      const grades = await game.ask(() => document.querySelectorAll('#hand [data-grade], #hand .steps, #hand b span').length)
      assert.equal(grades, 0, `${label}: cards must show whole name without grades or steps`)
    }
    await page.setViewportSize({ width: 1600, height: 900 })
    await game.ask(() => {
      const { dev } = window.gemtd
      dev.openScenario('early')
      ;[6, 7, 44, 9, 10].forEach((k, i) => dev.send(107, i, k))
      for (let i = 0; i < 5; i++) window.gemtd.command(1, 20 * 160 + (6 + i * 2) * 2)
    })
    await both('hand')
    await page.keyboard.press('t')
    await game.ask(() => (document.getElementById('hud').style.opacity = 0))
    const all = Array.from({ length: 48 }, (_, kind) => kind)
    await lay(all, 6)
    await both('ordered')
    await lay(mixed, 8)
    await both('shuffled')
    // The two tiers that are most like specials, first, then all specials.
    await lay([4, 5].flatMap((tier) => all.filter((kind) => kind % 6 === tier)).concat(Array.from({ length: 31 }, (_, i) => 48 + i)), 8)
    await both('specials')
    await blacken(game)
    await lay(mixed, 8)
    await both('silhouettes-shuffled')
    await lay(all, 6)
    await both('silhouettes')
    const { areas, step, rise, next, any, nextForm, anyForm, types, typesForm } = compare(await shapes(game))
    const pair = ({ type, low, high, stands, form }) => `${stands} as they stand and ${form} in form (type ${type}, tiers ${low + 1} and ${high + 1})`
    console.log(`     areas in tiles: ${areas.join(' ')}, least step ${step.step} (type ${step.type}, from tier ${step.low + 1})\n     least difference of neighbours: ${pair(next)}, ${pair(nextForm)}\n     of any two: ${pair(any)}, ${pair(anyForm)}\n     least rise in tiles: ${rise.rise} (type ${rise.type}, from tier ${rise.low + 1}); of two types: ${types.stands} as they stand (kinds ${types.a} and ${types.b}) and ${typesForm.form} in form (kinds ${typesForm.a} and ${typesForm.b})`)
    if (LOOK !== 'nexus') return
    // Some room, as they sway. What looks as different as a lotus and a fir still shares 70 % of what the two cover.
    assert.ok(step.step >= 1.1, 'a tier covers hardly more than the one before')
    assert.ok(rise.rise >= -0.03, 'a tier is lower than the one before')
    assert.ok(any.stands >= 0.26 && anyForm.form >= 0.2, 'two tiers look alike')
    assert.ok(types.stands >= 0.26 && typesForm.form >= 0.16, 'two types look alike')
  },

  /** The big moments, frame by frame: a gem placed, a combination, a special and its upgrade, the boss and the finale. */
  async moments(open) {
    const game = await open()
    const { page } = game
    /** Takes the picture out of the page's hands, does something, and photographs it `times` seconds later. */
    const film = async (name, act, times, anchor) => {
      if (anchor !== undefined) await game.ask((anchor) => (window.gemtd.view.home(), window.gemtd.view.centre([anchor])), anchor)
      await game.ask(() => window.gemtd.view.loop(null))
      await act()
      let at = 0
      for (const time of times) {
        await game.ask(async (frames) => {
          const { sim, view } = window.gemtd
          for (let i = 0; i < frames; i++) view.render(sim, 1, 1 / 60)
          await new Promise(requestAnimationFrame)
          view.render(sim, 1, 1 / 60)
        }, Math.round((time - at) * 60) - 1)
        at = time
        await game.shot(`${name}-${String(Math.round(time * 100)).padStart(3, '0')}`)
      }
      await game.ask(() => window.gemtd.view.loop(window.gemtd.frame))
    }
    const command = (kind, cell, arg) => () => game.ask((all) => window.gemtd.command(...all), [kind, cell, arg ?? 0])

    const pair = search((seed) => {
      const run = recorded(seed, EASY)
      for (const cell of PLAN.slice(0, 4)) run.command(COMMAND.PLACE, cell)
      const kinds = PLAN.slice(0, 4).map((cell) => run.cells()[cell] >> 8 & 255)
      const at = kinds.findIndex((kind, i) => kinds.indexOf(kind) !== i)
      return at > 0 && { run, cell: PLAN[at] }
    })
    await game.replay(pair.run)
    await film('moment-place', command(COMMAND.PLACE, PLAN[4]), [0.05, 0.2], PLAN[4])
    await film('moment-combine', command(COMMAND.COMBINE, pair.cell), [0.15, 0.27, 0.45], pair.cell)

    const { run, number } = search(collect)
    await game.replay(run)
    await placeHand(game)
    const tower = run.towers().find((tower) => sim.recipes()[number].from.includes(tower.kind)).cell
    await film('moment-special', command(COMMAND.SPECIAL, tower, number), [0.3, 0.44, 0.7], tower)
    await film('moment-upgrade', command(COMMAND.UPGRADE, tower), [0.15, 0.4], tower)

    await game.open('boss', true)
    await game.ask(() => window.gemtd.view.home())
    const next = async () => {
      await page.keyboard.press(' ')
      await game.ask(() => { while (window.gemtd.sim.creatureCount === 0) window.gemtd.advance(1) })
    }
    await film('moment-boss', next, [0.3, 0.9])
    // Up to its death, in the ticks the page would take.
    await film('moment-boss-dies', () => game.ask(() => {
      const { advance, game, sim, view } = window.gemtd
      while (game.state.phase === 3 && sim.creatureCount > 0) {
        advance(2)
        view.render(sim, 1, 1 / 15)
      }
    }), [0.25, 0.6, 1.4])
    await game.open('finale', true)
    await film('moment-finale', next, [0.5, 1])
  },

  /** The dev mode's scenarios: each opens from the start screen or another one, and its wave starts, ends and starts again. */
  async devscenes(open) {
    const game = await open({ size: SMALL })
    const { page } = game
    const scenes = await game.ask(() => window.gemtd.dev.SCENARIOS)
    await page.keyboard.press('Backquote')
    await game.shot('dev-start-720')
    for (const { id, save } of scenes) {
      const took = await game.ask((id) => {
        const from = performance.now()
        document.querySelector(`[data-scenario=${id}]`).click()
        return performance.now() - from
      }, id)
      assert.ok(took < 700, `${id} took ${took} ms`)
      assert.equal(await page.locator('.dialog:visible').count(), 0, 'a dialog is in the way')
      assert.equal(await page.locator('#dev-run').isVisible(), true)
      const { wave, gold, lives, level, phase, placed, hand, dev } = await game.state()
      const from = save.ready ? PHASE.READY : PHASE.DRAFT
      assert.deepEqual([wave + 1, gold, lives, level, phase, placed, hand, dev], [save.wave, save.gold, save.lives, save.chances, from, 0, save.hand, true])
      const slates = save.towers.filter(([, kind]) => kind >= FIRST_SLATE).length
      assert.deepEqual([(await game.anchors(3)).length, (await game.anchors(1)).length, await game.ask(() => window.gemtd.view.slates.all.size)], [save.towers.length - slates, save.rocks.length, slates])
      const [right, edge] = await game.ask(() => {
        const { view } = window.gemtd
        return [Math.max(view.projectTile(39.5, 0).x, view.projectTile(39.5, 31.5).x), document.getElementById('dev').getBoundingClientRect().left]
      })
      assert.ok(right <= edge, `the panel hides ${right - edge} px of the board`)
      await page.waitForTimeout(350)
      await game.shot(`dev-${id}-720`)
      await page.setViewportSize({ width: 1600, height: 900 })
      await page.waitForTimeout(350)
      await game.shot(`dev-${id}`)
      await page.setViewportSize({ width: SMALL[0], height: SMALL[1] })
      const [low, chip] = await game.ask(() => [document.getElementById('main').getBoundingClientRect().bottom, document.querySelector('#ready .chip')?.offsetHeight ?? 24])
      assert.ok(low < SMALL[1] && chip >= 20, `the left column doesn't fit: ${low}, ${chip}`)
      if (!save.ready) await page.click('#dev-next')
      assert.equal((await game.state()).phase, PHASE.READY)
      await page.keyboard.press(' ')
      await game.advance(60)
      const on = await game.state()
      assert.ok(on.phase === PHASE.WAVE && on.wave === save.wave && on.alive > 0, `${id} doesn't start`)
      // Back to the draft, then the same again.
      if (id === 'boss') await game.shot('dev-wave-720')
      await page.click('#dev-again')
      const again = await game.state()
      assert.deepEqual([again.phase, again.wave + 1, again.gold, again.hand], [from, save.wave, save.gold, save.hand])
    }
    await game.open('early', true)
    await page.keyboard.press(' ')
    await game.advance(100)
    await page.click('#dev-next')
    assert.deepEqual(await game.ask(() => { const { phase, wave, lives } = window.gemtd.state(); return [phase, wave, lives] }), [PHASE.DRAFT, 5, 15])
    // Everything that can be made is there to try.
    await game.open('craft')
    const placed = await placeHand(game)
    const options = await game.ask((cells) => cells.map((cell) => window.gemtd.sim.options(cell)), [...placed, ...await game.anchors(3)])
    assert.ok(options.some((one) => one.combine !== NONE) && options.some((one) => one.downgrade !== NONE) && options.some((one) => one.upgrade !== NONE))
    assert.equal(new Set(options.flatMap((one) => one.recipes)).size, 2, 'a special from the hand and one from the board')
    // Losing, and the way back.
    await game.open('lives', true)
    await page.keyboard.press(' ')
    assert.equal((await game.finishWave()).phase, PHASE.LOST)
    await page.click('#dev-again')
    assert.deepEqual(await game.ask(() => { const { phase, lives } = window.gemtd.state(); return [phase, lives] }), [PHASE.DRAFT, scenes.find(({ id }) => id === 'lives').save.lives])
  },

  /** The dev mode's palette and numbers, saves that outlast a reload, states as text, and no best score. */
  async devtools(open) {
    const game = await open({ query: '?dev&seed=5&difficulty=0' })
    const { page } = game
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    assert.equal(await page.locator('#dev').isVisible(), true)
    assert.equal(await page.locator('#dev-run').isVisible(), false, 'only looking at the panel changes nothing')
    const spot = cellOf(9, 3)
    const kindAt = async (cell) => [await game.ask((cell) => window.gemtd.game.cells[cell] & 15, cell), await game.kind(cell)]
    await page.click('[data-tab=gems]')
    await page.click('[data-brush="46"]')
    assert.match(await game.text('#dev-tool'), /^Perfect Topaz/)
    const { x, y } = await game.at(spot)
    await page.mouse.move(x, y)
    await page.waitForTimeout(300)
    await game.shot('dev-palette')
    await game.click(spot)
    assert.deepEqual(await kindAt(spot), [3, 46])
    assert.equal(await page.locator('#dev-run').isVisible(), true)
    await page.click('[data-brush="77"]')
    await game.click(spot)
    assert.deepEqual(await kindAt(spot), [3, 77], 'a click on a gem replaces it')
    // A gem in the hand, which only holds what can be drawn. With a tool it shows all five, without one only what is placed.
    assert.equal(await page.locator('#hand .gem').count(), 5)
    await page.click('#hand .gem:nth-child(2)')
    assert.match(await game.text('#toast'), /^A hand only holds/)
    await page.click('[data-brush="40"]')
    await page.click('#hand .gem:nth-child(2)')
    assert.equal((await game.state()).hand[1], 40)
    await page.click('[data-brush="40"]')
    assert.equal(await page.locator('#hand').isVisible(), false)
    // The way stays open.
    await page.click('[data-brush="4294967295"]')
    for (const [x, y] of [[15, 14], [14, 15], [16, 15], [14, 16], [17, 16], [14, 17], [16, 17]]) await game.click(cellOf(x, y))
    await game.click(cellOf(15, 18))
    assert.equal((await game.anchors(1)).length, 7)
    assert.match(await game.text('#toast'), /^That would cut off/)
    await page.click('[data-brush="-2"]')
    await game.click(cellOf(14, 15))
    await game.click(cellOf(16, 15), { button: 'right' })
    assert.equal((await game.anchors(1)).length, 5, 'the eraser and the right button take rocks away')
    await page.keyboard.press('Escape')
    await game.click(cellOf(20, 28))
    assert.equal((await game.state()).placed, 1, 'without a tool a click places the hand again')

    await page.click('[data-tab=run]')
    for (const [field, value] of [['gold', 777], ['lives', 3], ['chances', 5]]) {
      await page.fill(`#dev-${field}`, String(value))
      await page.keyboard.press('Enter')
    }
    await page.selectOption('#dev-wave', '30')
    let state = await game.state()
    assert.deepEqual([state.wave, state.gold, state.lives, state.level, state.placed], [29, 777, 3, 5, 0])
    await game.shot('dev-run')
    // Three gems in, saved, and there again after a reload.
    for (const x of [20, 22, 24]) await game.click(cellOf(x, 28))
    const before = await game.ask(() => window.gemtd.dev.current())
    await page.click('[data-tab=scenes]')
    await page.fill('#dev-save input', 'Three <b>placed')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(150)
    await game.shot('dev-saves')
    await page.goto(page.url().split('?')[0])
    await page.waitForFunction(() => window.gemtd && document.body.classList.contains('drawn'))
    assert.equal(await page.locator('#start').isVisible(), true)
    assert.equal(await page.locator('#dev').isVisible(), true, 'the page forgot that the panel is open')
    await page.click('#dev-slots button:has-text("Three <b>placed")')
    assert.equal(await page.locator('#start').isVisible(), false)
    assert.deepEqual(await game.ask(() => window.gemtd.dev.current()), before)
    assert.equal((await game.state()).placed, 3)

    // During a wave the state from before it is copied. Pasted into a report with words around it, it still opens.
    await page.click('#dev-next')
    const ready = await game.ask(() => window.gemtd.dev.current())
    await page.keyboard.press(' ')
    await game.advance(90)
    assert.equal(await page.locator('#dev-when').isVisible(), true)
    await page.click('#dev-copy')
    const text = await game.ask(() => navigator.clipboard.readText())
    assert.deepEqual(JSON.parse(text), ready)
    await page.click('#dev-paste')
    await page.fill('#dev-text textarea', text.slice(0, 80))
    await page.click('#dev-text button')
    assert.match(await game.text('#toast'), /damaged/)
    assert.equal((await game.state()).phase, PHASE.WAVE, 'a broken text left the run alone')
    await page.fill('#dev-text textarea', `It looks odd here: ${text} thanks`)
    await page.click('#dev-text button')
    assert.deepEqual(await game.ask(() => window.gemtd.dev.current()), ready)
    assert.equal((await game.state()).phase, PHASE.READY)
    // What no longer fits is named, and the rest opens.
    const odd = { ...ready, rocks: [...ready.rocks, 0, 1], towers: [...ready.towers, [cellOf(30, 28), 200]] }
    await game.ask((text) => window.gemtd.dev.openText(text), JSON.stringify(odd))
    assert.match(await game.text('#toast'), /no longer fits the rules: rocks \(1\), gems \(1\)$/)
    assert.equal((await game.anchors(1)).length, ready.rocks.length + 1)
    await page.click('#dev-slots .row button:last-child')
    assert.equal(await page.locator('#dev-slots .row').count(), 0)

    // Endless lives, then a score that isn't kept.
    await page.click('[data-tab=run]')
    await page.click('#dev-endless')
    assert.equal(await game.text('#lives'), '∞')
    await page.click('[data-tab=scenes]')
    await page.click('[data-scenario=lives]')
    await page.click('#dev-next')
    await page.keyboard.press(' ')
    state = await game.finishWave()
    assert.deepEqual([state.phase, state.lives], [PHASE.DRAFT, 1])
    await game.open('finale', true)
    await page.keyboard.press(' ')
    state = await game.finishWave()
    assert.ok(state.phase === PHASE.OVER && state.score > 0)
    assert.match(await game.text('#end'), /not kept as a best score/)
    await page.waitForTimeout(300)
    await game.shot('dev-scored')
    await page.click('#end button:has-text("Start screen")')
    assert.equal(await game.ask(() => localStorage.getItem('gemtd.best-2')), null)
    assert.doesNotMatch(await game.text('#difficulties'), /best/)
    await page.click('#play')
    assert.equal((await game.state()).dev, false, 'a new run is an ordinary one')
    // The same mode from the settings.
    await page.click('#settings-toggle')
    await page.click('#dev-toggle')
    assert.equal(await page.locator('#dev').isVisible(), false)
  },

  /** The dev mode with fingers. */
  async devtouch(open) {
    const game = await open({ size: SMALL, touch: true })
    const { page } = game
    await page.tap('#play')
    await page.tap('#settings-toggle')
    await page.tap('#dev-toggle')
    await page.tap('[data-scenario=mid]')
    await page.tap('[data-tab=gems]')
    await page.tap('[data-brush="34"]')
    const spot = cellOf(26, 28)
    const { x, y } = await game.at(spot)
    await page.touchscreen.tap(x, y)
    assert.equal(await game.kind(spot), 34)
    await page.tap('#hand .gem:first-child')
    assert.equal((await game.state()).hand[0], 34)
    await page.tap('[data-brush="-2"]')
    await page.touchscreen.tap(x, y)
    assert.ok(!(await game.anchors(3)).includes(spot))
    await game.shot('dev-touch-720')
  },

  /** How the left column and the panel fit a small window. */
  async small(open) {
    const game = await open({ size: SMALL })
    const { run } = search(collect)
    await game.replay(run)
    const placed = await placeHand(game)
    const overflow = () => game.ask(() => {
      const box = document.getElementById('round').lastElementChild.parentElement.getBoundingClientRect()
      return box.bottom - innerHeight
    })
    await game.click(placed[0])
    await game.page.waitForTimeout(150)
    await game.shot('choose-720')
    assert.ok(await overflow() <= 0, `the left column is ${await overflow()} px too long`)
    await game.click(run.towers()[0].cell)
    await game.page.waitForTimeout(150)
    await game.shot('tower-720')
    await game.page.keyboard.press('v')
    await game.page.waitForTimeout(150)
    await game.shot('recipes-720')
    // Settings panel shows the Controls list generated from the hotkey table.
    await game.page.click('#settings-toggle')
    const controlsText = await game.text('#controls-help')
    assert.match(controlsText, /Space[\s\S]*Q W E R[\s\S]*Shift\+C[\s\S]*Shift\+X/)
    await game.page.click('#settings-toggle')
  },
}

/** Keeps gems of one recipe of chipped gems until the board has all three and 25 gold for the upgrade. */
function collect(seed) {
  const run = recorded(seed, EASY)
  const number = 1
  const { from } = sim.recipes()[number]
  for (let round = 0; round < 12; round++) {
    const { phase, gold, lives } = run.state()
    if (phase !== PHASE.DRAFT || lives < 3) return undefined
    if (run.recipeState()[number] & 128) return gold >= 25 && { run, number }
    const plan = PLAN.filter((cell) => run.cells()[cell] === 0)
    for (let i = 0; run.state().phase === PHASE.DRAFT; i++) run.command(COMMAND.PLACE, plan[i])
    const have = run.towers().map((tower) => tower.kind)
    const cells = run.cells().slice()
    const drafted = [...cells].flatMap((cell, i) => ((cell & 63) === 2 ? [{ cell: i, kind: cell >> 8 & 255 }] : []))
    const pick = drafted.find(({ kind }) => from.includes(kind) && !have.includes(kind))
      ?? drafted.find(({ cell }) => run.options(cell).combine !== NONE) ?? drafted.find(({ kind }) => kind >= 6)
    if (run.options(pick.cell).combine === NONE || from.includes(pick.kind)) run.command(COMMAND.KEEP, pick.cell)
    else run.command(COMMAND.COMBINE, pick.cell)
    run.command(COMMAND.START)
    while (run.state().phase === PHASE.WAVE) run.tick(30)
  }
}

const names = process.argv.slice(2)
for (const name of names) if (!scenarios[name]) throw new Error(`no scenario ${name}; there are ${Object.keys(scenarios).join(', ')}`)
const queue = names.length ? names : Object.keys(scenarios)
const browser = await launch()
const failures = []
const began = performance.now()
await Promise.all(Array.from({ length: Math.min(PAGES, queue.length) }, async () => {
  for (let name = queue.shift(); name; name = queue.shift()) {
    const pages = []
    const started = performance.now()
    let failure
    try {
      await scenarios[name](async (options) => {
        // One page at a time for each scenario.
        await pages.at(-1)?.close()
        const game = await openPage(browser, options)
        game.shot = (shot) => game.page.screenshot({ path: `${OUT}${shot}.png` })
        pages.push(game)
        return game
      })
      const problems = pages.flatMap((page) => page.problems)
      if (problems.length) failure = `console:\n${[...new Set(problems)].join('\n')}`
    } catch (error) {
      failure = error.stack
      await pages.at(-1)?.page.screenshot({ path: `${OUT}failed-${name}.png` }).catch(() => {})
      const problems = pages.flatMap((page) => page.problems)
      if (problems.length) failure += `\nconsole:\n${[...new Set(problems)].join('\n')}`
    }
    await pages.at(-1)?.close()
    console.log(`${failure ? 'FAIL' : 'ok  '} ${name} (${((performance.now() - started) / 1000).toFixed(1)} s)`)
    if (failure) failures.push(`${name}: ${failure}`)
  }
}))
await browser.close()
console.log(`${((performance.now() - began) / 1000).toFixed(1)} s, screenshots in ${OUT}`)
if (failures.length) {
  console.error(failures.join('\n\n'))
  process.exit(1)
}
