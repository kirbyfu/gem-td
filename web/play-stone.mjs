// The Stone of God in the page: how its recipe shows, both ways to it, its making, and saves of before it was there.
import assert from 'node:assert/strict'
import { FIRST_SLATE } from '../scripts/sim.mjs'
import { Dev, PHASE } from './page.mjs'

const STONE = 79
const PERFECT = 4
const isPerfect = (kind) => kind < 48 && kind % 6 === PERFECT

export const stone = ({ placeHand, SMALL }) => ({
  async stone(open) {
    const game = await open()
    const { page } = game
    const icons = () => page.locator('#panel .among .types .have').count()
    const make = '#panel button:has-text("Make Stone of God")'
    const kindsOf = (anchors) => Promise.all(anchors.map(game.kind))
    await game.open('stone')

    // Four of the five types stand; the book and a gem's panel say so.
    await page.keyboard.press('v')
    const row = page.locator('.recipe', { hasText: 'Stone of God' })
    assert.match(await row.innerText(), /4 of 5 Perfects/)
    await row.scrollIntoViewIfNeeded()
    await row.hover()
    await page.waitForTimeout(200)
    await game.shot('stone-book')
    await page.keyboard.press('v')
    const before = await game.anchors(3)
    const standing = (await Promise.all(before.map(async (cell) => [cell, await game.kind(cell)]))).filter(([, kind]) => isPerfect(kind))
    assert.equal(standing.length, 5)
    const twins = standing.filter(([, kind]) => standing.filter(([, other]) => other === kind).length === 2).map(([cell]) => cell)
    const [chosen] = standing.find(([cell]) => !twins.includes(cell))
    await game.click(chosen)
    assert.match(await game.text('#panel'), /4 of 5 Perfects/)
    assert.equal(await icons(), 4)
    assert.equal(await page.locator(make).count(), 0)
    await page.waitForTimeout(200)
    await game.shot('stone-progress')
    await page.setViewportSize({ width: SMALL[0], height: SMALL[1] })
    await page.waitForTimeout(200)
    await game.shot('stone-progress-720')
    await page.setViewportSize({ width: 1600, height: 900 })
    await page.waitForTimeout(100)

    // The fifth is in the hand. With it the stone can be made where any of them stands.
    await page.keyboard.press('Escape')
    const hand = await placeHand(game)
    assert.equal((await game.state()).phase, PHASE.CHOOSE)
    await page.waitForTimeout(200)
    await game.shot('stone-ready')
    await game.click(chosen)
    await page.hover(make)
    await page.waitForTimeout(300)
    await game.shot('stone-plan')
    const rocks = (await game.anchors(1)).length
    await page.click(make)
    assert.equal(await game.kind(chosen), STONE)
    const gone = standing.filter(([cell]) => cell !== chosen)
    const rest = (await Promise.all(gone.map(([cell]) => game.ask((cell) => window.gemtd.game.cells[cell] & 63, cell)))).filter((what) => what === 3)
    assert.equal(rest.length, 1, 'one of the two of a type stays')
    assert.equal((await game.state()).phase, PHASE.READY, 'the fifth was drafted, which ends the draft')
    assert.equal((await game.anchors(1)).length, rocks + 3 + hand.length)
    for (const [i, wait] of [300, 250, 300, 500, 900].entries()) {
      await page.waitForTimeout(wait)
      await game.shot(`stone-made-${i}`)
    }
    await page.waitForTimeout(3500)
    await game.click(chosen)
    await page.waitForTimeout(300)
    await game.shot('stone-panel')
    assert.match(await game.text('#panel'), /the same to all[^]*\+50% damage within 7.5/)
    await game.ask((cell) => { const { view } = window.gemtd; view.centre([cell]); view.zoom(9 / view.distance) }, chosen)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(500)
    await game.shot('stone-close')
    // Those behind it, away from the camera, must stay in sight in a tight maze.
    await game.ask(({ cell, put }) => {
      const { dev } = window.gemtd
      for (const [i, off] of [[0, -160], [1, -158], [2, -162], [3, 2], [4, -2], [5, 160]]) dev.send(put, cell + off, i * 6 + 4)
    }, { cell: chosen, put: Dev.Put })
    await page.waitForTimeout(400)
    await game.shot('stone-tight')
    await game.ask(() => window.gemtd.view.home())
    await page.keyboard.press(' ')
    await game.advance(240)
    await page.waitForTimeout(700)
    await game.shot('stone-wave')

    // Four Perfects alike in one draft, or five types: a drafted gem has the choice.
    await game.open('early')
    await game.ask((sends) => { for (const one of sends) window.gemtd.dev.send(...one) }, [10, 10, 10, 10, 0].map((kind, i) => [Dev.Hand, i, kind]))
    const four = await placeHand(game)
    assert.deepEqual(await kindsOf(four), [10, 10, 10, 10, 0])
    await game.click(four[1])
    await page.waitForTimeout(200)
    await game.shot('stone-four')
    await page.click('#panel button:has-text("Stone of God")')
    assert.equal(await game.kind(four[1]), STONE)
    assert.equal((await game.anchors(3)).filter((cell) => four.includes(cell)).length, 1)
    assert.equal((await game.state()).phase, PHASE.READY)

    // Slates had other numbers in the saves of version 4.
    const old = await game.ask((first) => {
      const { save } = window.gemtd.dev.SCENARIOS.find(({ id }) => id === 'slates')
      return { ...save, v: 4, stats: undefined, towers: save.towers.map(([cell, kind, ...rest]) => [cell, kind >= first ? kind - 1 : kind, ...rest]) }
    }, FIRST_SLATE)
    assert.equal(await game.ask((text) => window.gemtd.dev.openText(text), JSON.stringify(old)), true)
    assert.equal(await game.ask(() => window.gemtd.view.slates.all.size), 12)
  },
})
