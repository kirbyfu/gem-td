// Ctrl-click: every gem of a kind on the whole board, and how many there are.
import assert from 'node:assert/strict'
import { Dev, PHASE } from './page.mjs'

const [FLAWED_RUBY, PERFECT_RUBY, SILVER] = [31, 34, 51]

export const kinds = ({ placeHand, SMALL }) => ({
  async kinds(open) {
    const game = await open()
    const { page } = game
    const selected = () => game.ask(() => window.gemtd.selection().slice())
    const sorted = (cells) => cells.toSorted((a, b) => a - b)
    const heading = async () => (await game.text('#panel h2')).replaceAll(/\s+/g, ' ')
    const standing = async (kind) => {
      const cells = [...await game.anchors(3), ...await game.anchors(2)]
      const found = await Promise.all(cells.map(game.kind))
      return cells.filter((_, i) => found[i] === kind)
    }
    const press = async (keys, act) => {
      for (const key of keys) await page.keyboard.down(key)
      await act()
      for (const key of keys) await page.keyboard.up(key)
    }
    /** Turns every tenth rock into a gem, so that they stand all over the board. */
    await game.open('spiral')
    await game.ask(({ put, kinds }) => {
      const { dev, game } = window.gemtd
      const rocks = [...game.cells].flatMap((cell, i) => ((cell & 63) === 1 ? [i] : [])).filter((_, i) => i % 10 === 0)
      rocks.forEach((cell, i) => dev.send(put, cell, kinds[i % kinds.length]))
    }, { put: Dev.Put, kinds: [FLAWED_RUBY, FLAWED_RUBY, PERFECT_RUBY] })
    // One of the hand is of the kind too, and counts.
    await game.ask(([hand, kind]) => window.gemtd.dev.send(hand, 0, kind), [Dev.Hand, FLAWED_RUBY])
    assert.equal((await game.state()).phase, PHASE.DRAFT)

    // In the draft, where a plain click places gems. Zoomed in, so that most are off the screen.
    let rubies = await standing(FLAWED_RUBY)
    assert.ok(rubies.length > 5)
    const first = rubies[3]
    await game.ask((cell) => { const { view } = window.gemtd; view.centre([cell]); view.zoom(0.5); view.render(window.gemtd.sim, 1, 0) }, first)
    await press(['Control'], () => game.click(first))
    assert.deepEqual(sorted(await selected()), sorted(rubies), 'not all of the board')
    assert.equal((await selected())[0], first, 'the one clicked comes first')
    assert.equal(await heading(), `${rubies.length} × Flawed Ruby`)
    // Twice in a row isn't a double-click, which means the screen only.
    const { x, y } = await game.at(first)
    await press(['Control'], () => page.mouse.dblclick(x, y))
    assert.equal((await selected()).length, rubies.length)
    await page.keyboard.press('Home')
    await page.waitForTimeout(200)
    await game.shot('kinds')

    // A miss does nothing at all: on empty ground, on a rock, on a waystone and off the board.
    const before = await selected()
    const { placed } = await game.state()
    const empty = await game.ask(() => [...window.gemtd.game.cells.keys()].filter((cell) => window.gemtd.sim.route(1, cell).code === 0 && window.gemtd.game.cells[cell] === 0).slice(40, 43))
    const [rock] = await game.anchors(1)
    const stop = await game.ask(() => window.gemtd.sim.stops[2])
    for (const cell of [...empty, rock, stop]) await press(['Control'], () => game.click(cell))
    for (const keys of [['Control'], ['Control', 'Shift']]) await press(keys, () => page.mouse.click(1540, 860))
    assert.deepEqual([await selected(), (await game.state()).placed, await game.ask(() => window.gemtd.view.pinned)], [before, placed, -1])

    // With Shift others come along; the kinds are then told one by one.
    const perfect = await standing(PERFECT_RUBY)
    await press(['Control', 'Shift'], () => game.click(perfect[0]))
    assert.deepEqual(sorted(await selected()), sorted([...rubies, ...perfect]))
    assert.equal(await heading(), `${rubies.length + perfect.length} gems`)

    // New gems count as soon as they lie there, until they turn to rock.
    const [drafted] = await placeHand(game)
    rubies = await standing(FLAWED_RUBY)
    await press(['Control'], () => game.click(first))
    assert.deepEqual(sorted(await selected()), sorted(rubies))
    assert.ok(rubies.includes(drafted))

    // Tools keep the meaning of a click.
    await page.keyboard.press('Escape')
    await page.keyboard.press('x')
    await press(['Control'], () => game.click(first))
    assert.deepEqual(await selected(), [])
    const rocks = (await game.anchors(1)).length
    await press(['Control'], () => game.click(rock))
    assert.equal((await game.anchors(1)).length, rocks - 1, 'the tool removes with Ctrl too')
    await page.keyboard.press('x')

    // A special that there is only one of, on its own and in a small window, during the wave.
    const cell = perfect.at(-1)
    await game.ask(([put, cell, kind]) => window.gemtd.dev.send(put, cell, kind), [Dev.Put, cell, SILVER])
    await game.ask(([settle]) => (window.gemtd.dev.send(settle), window.gemtd.command(window.gemtd.Command.Start)), [Dev.Settle])
    assert.equal((await game.state()).phase, PHASE.WAVE)
    await page.setViewportSize({ width: SMALL[0], height: SMALL[1] })
    // The page hears of its new size with the next frame.
    await page.waitForTimeout(100)
    await game.click(cell)
    assert.equal(await heading(), 'Silver', 'a plain click counts nothing')
    await press(['Control'], () => game.click(cell))
    assert.deepEqual(await selected(), [cell])
    assert.equal(await heading(), '1 × Silver')
    assert.match(await game.text('#panel'), /The only one on the board/)
    await game.shot('kinds-one-720')
    await game.advance(200)
    rubies = await standing(FLAWED_RUBY)
    await press(['Meta'], () => game.click(rubies[1]))
    assert.deepEqual(sorted(await selected()), sorted(rubies))
    assert.equal(await heading(), `${rubies.length} × Flawed Ruby`)
    await page.waitForTimeout(200)
    await game.shot('kinds-wave-720')
    await page.keyboard.press('Escape')

    // Some browsers on a Mac say it was the right button.
    await page.addInitScript(() => Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' }))
    await page.reload()
    await page.waitForFunction(() => window.gemtd)
    await game.open('spiral')
    const [gem] = await game.anchors(3)
    await press(['Control'], () => game.click(gem, { button: 'right' }))
    assert.deepEqual(sorted(await selected()), sorted(await standing(await game.kind(gem))))
    const there = (await game.anchors(1)).length
    await press(['Control'], () => game.click(rock, { button: 'right' }))
    assert.equal((await game.anchors(1)).length, there, 'it removed a rock')
    await game.click(rock, { button: 'right' })
    assert.equal((await game.anchors(1)).length, there - 1)
  },
})
