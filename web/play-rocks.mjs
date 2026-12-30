// Scenarios of play.mjs about rocks in the selection and in groups, and the gems that go on them.
import assert from 'node:assert/strict'
import { Dev, PHASE } from './page.mjs'
import { ROCK } from './src/save.ts'

export const planning = ({ cellOf, SMALL }) => {
  const HAND = [31, 6, 12, 42, 24]
  /** A row of rocks with a gem under each end, on free ground of the scenario `craft`. */
  const row = [0, 1, 2, 3, 4, 5, 6].map((i) => cellOf(5 + i, 22))
  const gems = [cellOf(5, 24), cellOf(11, 24)]
  async function board(game) {
    await game.open('craft')
    const codes = await game.ask((sends) => sends.map((one) => window.gemtd.dev.send(...one)), [
      ...row.map((cell) => [Dev.Put, cell, ROCK]), ...gems.map((cell, i) => [Dev.Put, cell, [6, 12][i]]), ...HAND.map((kind, i) => [Dev.Hand, i, kind]),
    ])
    assert.ok(codes.every(Boolean), 'the board was refused')
  }
  const selected = (game) => game.ask(() => [...window.gemtd.selection()])
  const chips = (game) => game.ask(() => [...document.querySelectorAll('#groups .group')].map((chip) => [...chip.querySelectorAll('b, span')].map((part) => part.textContent).join(' ')))
  const whats = (game, cells) => game.ask((cells) => cells.map((cell) => window.gemtd.game.cells[cell] & 15), cells)
  const labels = (game) => game.ask(() => document.querySelectorAll('#filling > div').length)
  const shift = async (game, act) => {
    await game.page.keyboard.down('Shift')
    await act()
    await game.page.keyboard.up('Shift')
  }
  /** Drags a box that begins beside the first cell and ends beside the last. */
  async function box(game, from, to) {
    const [a, b] = [await game.at(from), await game.at(to)]
    const [right, down] = [Math.sign(b.x - a.x) || 1, Math.sign(b.y - a.y) || 1]
    await game.page.mouse.move(a.x - right * 20, a.y - down * 20)
    await game.page.mouse.down()
    await game.page.mouse.move(b.x + right * 14, b.y + down * 14, { steps: 6 })
    await game.page.mouse.up()
  }
  async function both(game, name) {
    await game.page.mouse.move(700, 5)
    for (const [size, end] of [[SMALL, '-720'], [[1600, 900], '']]) {
      await game.page.setViewportSize({ width: size[0], height: size[1] })
      await game.page.waitForTimeout(250)
      await game.shot(`${name}${end}`)
    }
  }

  return {
    /** Rocks marked during a wave take the gems of the next draft. */
    async planned(open) {
      const game = await open()
      const { page } = game
      await board(game)
      await game.ask((settle) => window.gemtd.dev.send(settle), Dev.Settle)
      await page.keyboard.press(' ')
      assert.equal((await game.state()).phase, PHASE.WAVE)
      await game.click(row[3])
      assert.deepEqual(await selected(game), [row[3]])
      await shift(game, async () => {
        await game.click(row[1])
        await game.click(row[5])
        await game.click(row[1])
        await game.click(row[0])
      })
      const order = [row[3], row[5], row[0]]
      assert.deepEqual(await selected(game), order, 'Shift takes a rock out again, and the order stays')
      assert.match(await game.text('#panel'), /3 rocks[\s\S]*In the next draft, G puts a gem on each/)
      assert.equal(await page.locator('#fill').count(), 0)
      await page.keyboard.press('Shift+4')
      assert.deepEqual(await chips(game), ['4 3'])
      await page.keyboard.press('g')
      assert.match(await game.text('#toast'), /in the next draft/)
      await both(game, 'plan-wave')
      // A gem and two rocks: what is made of gems ignores the rocks.
      await game.click(gems[0])
      await shift(game, () => game.click(row[6]))
      assert.match(await game.text('#panel'), /Attacks first[\s\S]*Rock/)
      await page.keyboard.press('Shift+5')
      assert.deepEqual(await chips(game), ['4 3', '5 1 1'])
      await page.keyboard.press('Escape')
      assert.deepEqual(await selected(game), [])

      await game.finishWave()
      assert.equal((await game.state()).phase, PHASE.DRAFT)
      await page.keyboard.press('4')
      assert.deepEqual(await selected(game), order)
      assert.equal(await labels(game), 3)
      await both(game, 'plan-draft')
      await page.keyboard.press('g')
      assert.deepEqual(await whats(game, order), [2, 1, 1], 'one press, one gem')
      assert.deepEqual([await selected(game), await chips(game)], [order.slice(1), ['4 2', '5 1 1']])

      // One that is refused goes to the end of the row. No rule does that to a rock yet, so the answer is made up here.
      await game.ask((cell) => {
        const { sim } = window.gemtd
        const real = sim.command
        sim.command = (kind, at, arg) => (at === cell ? 5 | (2 << 8) : real.call(sim, kind, at, arg))
        window.allow = () => { sim.command = real }
      }, row[5])
      await page.keyboard.press('g')
      assert.match(await game.text('#toast'), /cut off waystone 2 from waystone 3/)
      assert.deepEqual([await selected(game), (await game.state()).placed], [[row[0], row[5]], 1])
      await page.keyboard.press('g')
      assert.deepEqual(await whats(game, order), [2, 1, 2], 'the next press fills the next rock')
      await game.ask(() => window.allow())
      await page.keyboard.press('g')
      assert.deepEqual([await selected(game), await chips(game), (await game.state()).placed], [[], ['5 1 1'], 3], 'an empty group goes')
      await page.keyboard.press('4')
      await page.keyboard.press('g')
      assert.match(await game.text('#toast'), /Select the rocks/)
      assert.equal((await game.state()).placed, 3)

      // By hand onto a rock of a group: its place doesn't come to mean the gem.
      await game.click(row[6])
      assert.deepEqual(await chips(game), ['5 1'])
      await page.keyboard.press('5')
      assert.deepEqual(await selected(game), [gems[0]])
      // A gem of the draft that turns to rock leaves its group and doesn't come back as a rock.
      await game.click(row[3])
      await shift(game, () => game.click(row[0]))
      await page.keyboard.press('Shift+6')
      await page.keyboard.press('Escape')
      await shift(game, () => game.click(row[1]))
      await page.click('#fill')
      assert.equal((await game.state()).phase, PHASE.CHOOSE)
      await game.click(row[3])
      await page.keyboard.press('k')
      assert.deepEqual(await whats(game, [row[3], row[0]]), [3, 1])
      assert.deepEqual(await chips(game), ['5 1', '6 1'])
    },

    /** What a box takes, and rocks that are removed. */
    async rockbox(open) {
      const game = await open()
      const { page } = game
      await board(game)
      await box(game, row[0], gems[1])
      assert.deepEqual((await selected(game)).toSorted((a, b) => a - b), gems, 'gems win')
      await box(game, row[6], row[2])
      assert.deepEqual(await selected(game), [6, 5, 4, 3, 2].map((i) => row[i]), 'only rocks, from where the box began')
      assert.equal((await game.state()).placed, 0)
      await shift(game, () => box(game, row[0], gems[1]))
      assert.deepEqual((await selected(game)).length, 7, 'rocks go on being collected')
      await both(game, 'plan-box')
      assert.equal(await labels(game), 5, 'no more labels than gems')
      await page.keyboard.press('Shift+1')
      // The tool still removes, and what it took is in no group.
      await page.keyboard.press('x')
      await game.click(row[6])
      await page.keyboard.press('Escape')
      assert.deepEqual(await chips(game), ['1 6'])
      await page.keyboard.press('1')
      for (let i = 0; i < 5; i++) await page.keyboard.press('g')
      assert.equal((await game.state()).phase, PHASE.CHOOSE)
      assert.deepEqual([await chips(game), (await selected(game)).length], [['1 1'], 1])
      await page.keyboard.press('g')
      assert.match(await game.text('#toast'), /in the next draft/)
      await page.keyboard.press('Delete')
      assert.deepEqual([await chips(game), await selected(game)], [[], []])

      // In a full maze: the marks among rocks on all sides.
      await game.open('spiral')
      const rocks = await game.anchors(1)
      await shift(game, async () => { for (let i = 0; i < 7; i++) await game.click(rocks[40 + i * 6]) })
      assert.deepEqual([(await selected(game)).length, (await game.state()).placed], [7, 0])
      await both(game, 'plan-maze')
    },

    /** The same with fingers. */
    async rocktouch(open) {
      const game = await open({ size: SMALL, touch: true })
      const { page } = game
      const tap = async (cell) => {
        const { x, y } = await game.at(cell)
        await page.touchscreen.tap(x, y)
      }
      await board(game)
      await tap(cellOf(20, 28))
      assert.equal((await game.state()).placed, 1)
      await page.tap('#adding')
      await tap(row[2])
      await tap(row[4])
      await tap(row[6])
      assert.deepEqual([await selected(game), (await game.state()).placed], [[row[2], row[4], row[6]], 1])
      await page.tap('#group-new')
      assert.deepEqual(await chips(game), ['1 3'])
      await page.waitForTimeout(200)
      await game.shot('plan-touch-720')
      await page.tap('#adding')
      await page.keyboard.press('Escape')
      await page.tap('[data-group="1"]')
      await page.tap('#fill')
      await page.tap('#fill')
      assert.deepEqual(await whats(game, [row[2], row[4], row[6]]), [2, 2, 1])
      assert.deepEqual([await selected(game), await chips(game)], [[row[6]], ['1 1']])
    },
  }
}
