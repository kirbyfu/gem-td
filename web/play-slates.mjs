// Scenarios of play.mjs about slates: runs with and without them, making, moving, a wave over them, and saves.
import assert from 'node:assert/strict'
import { FIRST_SLATE, OPTION } from '../scripts/sim.mjs'
import { Dev, PHASE, sim } from './page.mjs'

const [HOLD, AIR, ANCIENT] = [FIRST_SLATE, FIRST_SLATE + 1, FIRST_SLATE + 2]
const PLAIN = 1
const all = sim.slates()
const base = all.filter(({ parts }) => parts.length === 0)

export const slating = ({ cellOf, placeHand, SMALL }) => {
  const HAND = [0, 1, 2, 3, 4].map((i) => cellOf(5 + 2 * i, 21))
  const spot = (i) => cellOf(4 + 3 * (i % 5), 25 + 3 * Math.floor(i / 5))
  const laid = (game) => game.ask(() => [...window.gemtd.view.slates.all.values()].map(({ anchor, kind, moves }) => ({ anchor, kind, moves })))
  const selected = (game) => game.ask(() => [...window.gemtd.selection()])
  /** Begins a run on Easy from the start screen. */
  async function begin(game, slates) {
    const { page } = game
    if ((await page.locator('#slates').getAttribute('aria-checked') === 'true') !== slates) await page.click('#slates')
    await page.click('#difficulties button:has-text("Easy")')
    await page.fill('#seed', '42')
    await page.keyboard.press('Enter')
    assert.equal((await game.state()).options, slates ? OPTION.SLATES : 0)
  }
  /** The next draft, with these gems, all placed with the mouse. */
  async function draft(game, kinds, wave = 3) {
    const hand = [...kinds, 0, 6, 12, 18, 24].slice(0, 5)
    // The rocks of the last hand make way for this one.
    await game.ask(([cells, erase]) => { for (const cell of cells) if (window.gemtd.game.cells[cell] !== 0) window.gemtd.dev.send(erase, cell) }, [HAND, Dev.Erase])
    await game.ask((sends) => { for (const one of sends) window.gemtd.dev.send(...one) }, [[Dev.Draft, 0, wave], ...hand.map((kind, i) => [Dev.Hand, i, kind])])
    await placeHand(game, HAND)
    assert.equal((await game.state()).phase, PHASE.CHOOSE)
  }
  const both = async (game, name) => {
    for (const [size, end] of [[SMALL, '-720'], [[1600, 900], '']]) {
      await game.page.setViewportSize({ width: size[0], height: size[1] })
      await game.page.waitForTimeout(250)
      await game.shot(`${name}${end}`)
    }
  }
  /** Takes up the selected slate and clicks a place. */
  const move = async (game, to) => {
    await game.page.click('#move')
    await game.click(to)
  }

  return {
    /** The switch on the start screen: remembered, with scores of its own, and nothing of slates in a run without. */
    async slatesSwitch(open) {
      const game = await open()
      const { page } = game
      assert.equal(await page.locator('#slates').getAttribute('aria-checked'), 'false', 'slates are off unless asked for')
      await game.ask(() => localStorage.setItem('gemtd.best', '{"0-0":111,"0-0-slates":222}'))
      await page.click('#slates')
      assert.match(await game.text('#difficulties'), /best 222/)
      await page.click('#slates')
      assert.match(await game.text('#difficulties'), /best 111/)
      await begin(game, false)
      assert.ok(await page.locator('#slate-run').isHidden())
      const { gem, beside: [beside] } = { gem: base[0].gem, beside: base[0].with }
      await draft(game, [gem, beside])
      assert.doesNotMatch(await game.text('#hand'), /Slate/)
      await page.keyboard.press('r')
      assert.ok(await page.locator('#book-slates').isHidden())
      await page.click('#restart')
      await page.click('#ask button:has-text("Start screen")')
      await begin(game, true)
      assert.ok(await page.locator('#slate-run').isVisible())
      await page.click('#restart')
      assert.match(await game.text('#ask'), /Easy with slates/)
      await page.click('#ask button:has-text("New run")')
      assert.equal((await game.state()).options, OPTION.SLATES, 'a restart keeps the choice')
      await page.reload()
      await page.waitForFunction(() => window.gemtd)
      assert.equal(await page.locator('#slates').getAttribute('aria-checked'), 'true', 'the choice is remembered')
      await page.setViewportSize({ width: SMALL[0], height: SMALL[1] })
      await page.waitForTimeout(200)
      await game.shot('slates-start-720')
    },

    /** Every slate of the first tier out of two gems, in the ways there are to do it. */
    async slatesMake(open) {
      const game = await open()
      const { page } = game
      await begin(game, true)
      for (const [i, recipe] of base.entries()) {
        await draft(game, [recipe.gem, recipe.with[0]])
        const at = HAND[i % 2]
        await game.click(at)
        assert.match(await game.text('#hand'), /→.*Slate/s)
        const { plan, name } = await game.ask(([kind]) => ({ plan: window.gemtd.view.links.plan, name: kind }), [recipe.result])
        assert.equal(plan.result, name)
        assert.deepEqual(plan.used.toSorted((a, b) => a - b), [HAND[0], HAND[1]])
        if (i === 0) await both(game, 'slates-plan')
        if (i === 1) {
          // Exactly these two, and the second as the place.
          await page.keyboard.press('Escape')
          await game.click(HAND[1])
          await page.keyboard.down('Shift')
          await game.click(HAND[0])
          await page.keyboard.up('Shift')
          await page.click('#panel .action button')
        } else if (i === 2) await page.keyboard.press(' ')
        else await page.keyboard.press('l')
        assert.equal((await game.state()).phase, PHASE.READY)
        const place = i === 1 ? HAND[1] : at
        assert.deepEqual(await selected(game), [place])
        assert.equal(await game.ask((cell) => window.gemtd.game.cells[cell] & 15, place), 0, 'its tile is open')
        assert.deepEqual((await laid(game)).find(({ anchor }) => anchor === place), { anchor: place, kind: recipe.result, moves: 1 })
        await move(game, spot(i))
        assert.deepEqual(await selected(game), [spot(i)], 'it stays selected')
        assert.equal((await laid(game)).find(({ anchor }) => anchor === spot(i)).moves, 0)
      }
      const now = await laid(game)
      assert.deepEqual(now.map(({ kind }) => kind).toSorted((a, b) => a - b), base.map(({ result }) => result))
      assert.match(await game.text('#panel'), /stays here now/)
      await page.keyboard.press('Escape')
      // The rocks that are left over from the last hand hide nothing.
      await page.waitForTimeout(700)
      await both(game, 'slates-base')
      await page.keyboard.press('r')
      await page.locator('#book-slates .recipe').first().scrollIntoViewIfNeeded()
      await both(game, 'slates-book')
    },

    /** A combined one of two that lie there and of the four gems of one draft; places that are refused; Esc and the right button. */
    async slatesMove(open) {
      const game = await open()
      const { page } = game
      await begin(game, true)
      const [hold, air] = all
      await draft(game, [hold.gem, hold.with[0], air.gem, air.with[0]])
      await game.click(HAND[2])
      const offers = await game.ask((cell) => window.gemtd.sim.offers([cell]).map(({ result }) => result), HAND[2])
      assert.deepEqual(offers.slice(0, 2), [ANCIENT, AIR])
      await page.click('#panel .action:nth-of-type(1) button')
      const [four] = await laid(game)
      assert.equal(four.kind, ANCIENT)
      await game.ask((sends) => { for (const one of sends) window.gemtd.dev.send(...one) }, [[Dev.Put, spot(0), HOLD], [Dev.Put, spot(1), AIR]])
      await game.click(spot(1))
      assert.match(await game.text('#panel'), /Make.*Ancient Slate/s)
      await page.keyboard.press('Shift+4')
      await page.click('#panel .action button')
      assert.deepEqual((await laid(game)).map(({ kind }) => kind), [ANCIENT, ANCIENT])
      assert.deepEqual(await selected(game), [spot(1)])

      await page.keyboard.press('m')
      const near = four.anchor + 2
      const to = await game.at(near)
      await page.mouse.move(to.x, to.y)
      assert.equal(await game.text('#tag'), 'Too near one like it')
      await game.click(near)
      assert.equal((await laid(game)).length, 2)
      assert.ok((await laid(game)).some(({ anchor, moves }) => anchor === spot(1) && moves === 1), 'a refused move costs nothing')
      const rock = (await game.anchors(1))[0]
      const under = await game.at(rock)
      await page.mouse.move(under.x, under.y)
      assert.equal(await game.text('#tag'), 'No room here')
      await both(game, 'slates-refused')
      await page.keyboard.press('Escape')
      assert.deepEqual(await game.ask(() => [window.gemtd.game.moving, ...window.gemtd.selection()]), [-1, spot(1)], 'Esc only puts it down')
      await page.keyboard.press('m')
      await game.click(spot(3), { button: 'right' })
      assert.equal(await game.ask(() => window.gemtd.game.moving), -1)
      await page.keyboard.press('m')
      const free = await game.at(spot(3))
      await page.mouse.move(free.x, free.y)
      await both(game, 'slates-moving')
      await game.click(spot(3))
      assert.deepEqual(await selected(game), [spot(3)])
      await page.keyboard.press('Escape')
      await page.keyboard.press('4')
      assert.deepEqual(await selected(game), [spot(3)], 'its group follows it')
      await page.keyboard.press('m')
      assert.equal(await game.ask(() => window.gemtd.game.moving), -1, 'it moves once')
    },

    /** A wave over one of every slate, a move in the middle of it, and the report. */
    async slatesWave(open) {
      const game = await open()
      const { page } = game
      await game.open('slates')
      await page.waitForTimeout(600)
      await both(game, 'slates-board')
      await page.keyboard.press(' ')
      assert.equal((await game.state()).phase, PHASE.WAVE)
      const over = async () => game.ask(() => {
        const { sim, view } = window.gemtd
        const near = (i) => [...view.slates.all.keys()].filter((anchor) => Math.hypot(anchor % 80 / 2 - sim.creatures[i * 10 + 4], Math.floor(anchor / 80) / 2 - sim.creatures[i * 10 + 5]) < 1.4).length
        return Array.from({ length: sim.creatureCount }, (_, i) => near(i)).reduce((sum, n) => sum + n, 0)
      })
      for (let i = 0; i < 200 && await over() < 5; i++) await game.advance(10)
      await page.waitForTimeout(120)
      await both(game, 'slates-wave')
      const [one] = await laid(game)
      await game.click(one.anchor)
      await page.keyboard.press('m')
      await game.click(cellOf(20, 24))
      assert.deepEqual(await selected(game), [cellOf(20, 24)], 'moved during a wave')
      await game.finishWave()
      const damage = await game.ask((first) => {
        const { towers, towerCount } = window.gemtd.sim
        return Array.from({ length: towerCount }, (_, i) => [towers[i * 12 + 1], towers[i * 12 + 5]]).filter(([kind]) => kind >= first)
      }, FIRST_SLATE)
      assert.ok(damage.filter(([, done]) => done > 0).length >= 5, `few slates did anything: ${JSON.stringify(damage)}`)
      await page.waitForTimeout(300)
      await game.shot('slates-report')
    },

    /** Slates in saves, in text of the first version, and in the palette. */
    async slatesSave(open) {
      const game = await open()
      const { page } = game
      await game.open('slates')
      const before = await laid(game)
      await game.click(before[4].anchor)
      await move(game, cellOf(20, 24))
      const moved = await laid(game)
      const text = await game.ask(() => JSON.stringify(window.gemtd.dev.current()))
      await game.open('early')
      assert.equal((await game.state()).options, 0)
      assert.equal((await laid(game)).length, 0)
      await game.ask((text) => window.gemtd.dev.openText(text), text)
      const byAnchor = (list) => list.toSorted((a, b) => a.anchor - b.anchor)
      assert.deepEqual(byAnchor(await laid(game)), byAnchor(moved))
      assert.equal((await game.state()).options, OPTION.SLATES)
      const old = JSON.parse(text)
      delete old.options
      Object.assign(old, { v: 1, towers: old.towers.filter(([, kind]) => kind < FIRST_SLATE).map((tower) => tower.slice(0, 5)) })
      assert.ok(await game.ask((text) => window.gemtd.dev.openText(text), JSON.stringify(old)), 'a save of the first version')
      assert.equal((await game.state()).options, 0)
      await game.ask((text) => window.gemtd.dev.openText(text), text)

      await page.keyboard.press('Backquote')
      await page.click('[data-tab="gems"]')
      const brush = page.locator(`#dev-slates [data-brush="${HOLD}"]`)
      await brush.scrollIntoViewIfNeeded()
      await brush.click()
      await page.waitForTimeout(200)
      const place = cellOf(10, 16)
      await game.click(place)
      assert.ok((await laid(game)).some(({ anchor, kind }) => anchor === place && kind === HOLD))
      await game.shot('slates-palette')
      await page.click('#dev-kinds [data-brush="-2"]')
      await game.click(place)
      assert.ok(!(await laid(game)).some(({ anchor }) => anchor === place), 'the eraser takes slates')
      assert.equal((await game.state()).difficulty, PLAIN)
    },
  }
}
