// Scenarios of play.mjs for the history of finished runs: recording, reloading, inspecting boards, read-only guards,
// keeping in-progress runs intact, look switching, bound of 30 with protected bests, and broken/old records.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { Dev, LOOK, PHASE } from './page.mjs'

const POLISH = new URL('../build/shots/polish/', import.meta.url).pathname
const PHONE = [390, 844]
mkdirSync(POLISH, { recursive: true })

/** Reads all key figures from the visible results dialog so live and history views can be compared verbatim. */
const readResults = (game) => game.ask(() => {
  const end = document.getElementById('end')
  return {
    big: end.querySelector('.hero .big')?.textContent?.trim() ?? '',
    how: end.querySelector('.hero .how')?.textContent?.trim() ?? '',
    total: end.querySelector('.total b')?.textContent?.trim() ?? '',
    rows: [...end.querySelectorAll('ol button')].map((row) => ({
      anchor: Number(row.dataset.anchor),
      name: row.querySelector('.name')?.textContent?.trim() ?? '',
      damage: row.querySelector('b')?.textContent?.trim() ?? '',
    })),
    ledger: [...end.querySelectorAll('.ledger dd')].map((dd) => dd.textContent?.trim() ?? ''),
    records: [...end.querySelectorAll('.records dd')].map((dd) => dd.textContent?.trim() ?? ''),
  }
})

/** Reads anchors, kinds, levels, kills and damage of every tower plus all rock anchors on the board. */
const readBoard = (game) => game.ask(() => {
  const { sim, game } = window.gemtd
  const towers = Array.from({ length: sim.towerCount }, (_, i) => {
    const at = i * 12
    return {
      anchor: sim.towers[at],
      kind: sim.towers[at + 1],
      damage: Math.round(sim.towers[at + 5]),
      kills: sim.towers[at + 6],
      level: sim.towers[at + 7],
    }
  }).sort((a, b) => a.anchor - b.anchor)
  const rocks = [...game.cells].flatMap((cell, i) => ((cell & 63) === 1 ? [i] : []))
  return { towers, rocks }
})

const reload = async (game) => {
  await game.page.reload()
  await game.page.waitForFunction(() => window.gemtd && document.body.classList.contains('drawn'), null, { timeout: 30000 })
}

/** Finds `count` buildable open cells whose centres are visible on the canvas (not covered by HUD or waystones). */
const freeCells = (game, count = 5) => game.ask((count) => {
  const { game, sim, view } = window.gemtd
  const found = []
  for (let y = 10; y < 56 && found.length < count; y += 2) {
    for (let x = 10; x < 70 && found.length < count; x += 2) {
      const cell = y * 80 + x
      if (game.cells[cell] !== 0 || sim.route(1, cell).code !== 0) continue
      const { x: px, y: py } = view.project(cell)
      if (document.elementFromPoint(px, py)?.id === 'view') found.push(cell)
    }
  }
  return found
}, count)

export const history = ({ cellOf, SMALL }) => ({
  async history(open) {
    const game = await open()
    const { page } = game
    const shot = (name) => page.screenshot({ path: `${POLISH}history-${LOOK}-${name}.png` })
    const stored = () => game.ask(() => JSON.parse(localStorage.getItem('gemtd.history') ?? '[]'))

    // 1. Empty state from start screen, and Esc back.
    await page.click('#start-history')
    assert.equal(await page.locator('#history').isVisible(), true)
    assert.match(await game.text('#history'), /No finished runs yet/)
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('#start').isVisible(), true)

    // 2. Finish dev scenario 'finale' and capture live results + board.
    await game.open('finale', true)
    await page.keyboard.press(' ')
    const finaleEnd = await game.finishWave()
    assert.equal(finaleEnd.phase, PHASE.OVER)
    // Skip score counting animation with Space.
    await page.keyboard.press(' ')
    const finaleResults = await readResults(game)
    const finaleBoard = await readBoard(game)
    assert.ok(finaleBoard.towers.length > 0 && finaleBoard.rocks.length > 0)
    assert.equal((await stored()).length, 1, 'finished dev finale recorded once')
    assert.equal((await stored())[0].dev, true)

    // Looking at the board and reopening results must not record a duplicate.
    await page.click('#end button:has-text("Look at the board")')
    await page.keyboard.press(' ')
    assert.equal(await page.locator('#end').isVisible(), true)
    assert.equal((await stored()).length, 1, 'reopening results must not duplicate record')
    assert.equal(await page.locator('#end button:has-text("History")').isVisible(), true)

    // 3. Finish a real (non-dev) lost run on Absurd and capture live results + board.
    await game.ask(() => window.gemtd.begin(8, 5))
    for (let tries = 0; (await game.state()).phase !== PHASE.LOST; tries++) {
      assert.ok(tries < 10, 'run did not lose in time')
      const spots = await freeCells(game, 5)
      for (const cell of spots) await game.click(cell)
      await game.click(spots[0])
      await page.click('#panel button:has-text("Keep")')
      await page.keyboard.press(' ')
      await game.finishWave()
    }
    await page.keyboard.press(' ')
    const lostResults = await readResults(game)
    const lostBoard = await readBoard(game)
    assert.equal((await stored()).length, 2, 'real lost run recorded once')
    assert.equal((await stored())[0].dev, false)
    assert.equal((await stored())[0].phase, PHASE.LOST)

    // 4. Reload: must not duplicate, both records appear newest first.
    await reload(game)
    assert.equal((await stored()).length, 2, 'reload at end must not duplicate')
    await page.click('#start-history')
    assert.equal(await page.locator('#history .history-list li').count(), 2)
    const firstRowText = await page.locator('#history .history-list li').nth(0).innerText()
    const secondRowText = await page.locator('#history .history-list li').nth(1).innerText()
    assert.match(firstRowText, /Absurd/)
    assert.doesNotMatch(firstRowText, /\bDev\b/)
    assert.match(secondRowText, /Normal/)
    assert.match(secondRowText, /\bDev\b/)
    assert.ok((await page.locator('#history .history-list li').nth(1).locator('.top-gems .icon').count()) === 3, 'three best gems shown as pictures')
    await page.waitForTimeout(150)
    await shot('list')

    // 5. Open the dev finale run from history and compare every number and piece.
    await page.locator('#history .history-list li').nth(1).locator('.entry').click()
    assert.equal(await page.locator('#end').isVisible(), true)
    assert.deepEqual(await readResults(game), finaleResults, 'history results match live finale results')
    assert.deepEqual(await readBoard(game), finaleBoard, 'history board matches live finale board')
    await page.waitForTimeout(150)
    await shot('results')

    // Look at the board: verify bar, selection, panel stats, coverage, route, groups, and read-only guards.
    await page.click('#end button:has-text("Look at the board")')
    assert.equal(await page.locator('#end').isHidden(), true)
    assert.equal(await page.locator('#history-bar').isVisible(), true)
    assert.match(await game.text('#history-bar span'), /^From \d+ \w+, Normal · Dev$/)
    assert.equal(await page.locator('#dev-run').isVisible(), true, 'dev run keeps its Dev mark')

    // Select top gem on board, check panel stats and absence of mutating buttons.
    const topTower = finaleBoard.towers.toSorted((a, b) => b.damage - a.damage)[0]
    await game.click(topTower.anchor)
    assert.equal(await page.locator('#panel').isVisible(), true)
    const panelText = await game.text('#panel')
    assert.ok(panelText.includes(topTower.damage.toLocaleString('en')), 'panel shows final damage')
    assert.ok(panelText.includes(`${topTower.level}, ${topTower.kills.toLocaleString('en')}`), 'panel shows final level and kills')
    assert.equal(await page.locator('#panel #upgrade, #panel #move, #panel .choice').count(), 0, 'no upgrade/move/priority controls in history')
    await page.waitForTimeout(200)
    await shot('board')

    // Grouping works in history view.
    await page.keyboard.press('Shift+Digit1')
    await page.keyboard.press('Escape')
    assert.deepEqual(await game.ask(() => [...window.gemtd.selection()]), [])
    await page.keyboard.press('Digit1')
    assert.deepEqual(await game.ask(() => [...window.gemtd.selection()]), [topTower.anchor])

    // Coverage and Route toggles work.
    await page.click('#cover')
    assert.equal(await page.locator('#legend').isVisible(), true)
    await page.click('#cover')
    await page.keyboard.press('t')
    assert.equal(await game.ask(() => window.gemtd.view.route.shown), false)
    await page.keyboard.press('t')
    assert.equal(await game.ask(() => window.gemtd.view.route.shown), true)

    // Try mutating: Space opens results (not wave), commands/dev/right-click/Backquote do nothing.
    await page.keyboard.press(' ')
    assert.equal(await page.locator('#end').isVisible(), true, 'Space opens results, not a wave')
    assert.notEqual((await game.state()).phase, PHASE.WAVE)
    await page.click('#end button:has-text("Look at the board")')
    await game.click(finaleBoard.rocks[0], { button: 'right' })
    await page.keyboard.press('Backquote')
    assert.equal(await page.locator('#dev').isVisible(), false, 'dev panel cannot open in history view')
    assert.equal(await game.ask((c) => window.gemtd.command(c), 5), false, 'commands refused in history view')
    assert.equal(await game.ask((g) => window.gemtd.dev.send(g, 0, 99999), Dev.Gold), false, 'dev commands refused in history view')
    assert.deepEqual(await readBoard(game), finaleBoard, 'board unchanged after mutation attempts')

    // Esc once clears selection, Esc again returns to the History list.
    await page.keyboard.press('Escape')
    assert.deepEqual(await game.ask(() => [...window.gemtd.selection()]), [])
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('#history').isVisible(), true)

    // 6. Open the real lost run: verify exact match, NO Dev mark, NO best score written.
    const bestBefore = await game.ask(() => localStorage.getItem('gemtd.best-2'))
    await page.locator('#history .history-list li').nth(0).locator('.entry').click()
    assert.deepEqual(await readResults(game), lostResults, 'history results match live lost results')
    assert.deepEqual(await readBoard(game), lostBoard, 'history board matches live lost board')
    assert.equal(await game.ask(() => localStorage.getItem('gemtd.best-2')), bestBefore, 'viewing history writes no best score')
    await page.click('#end button:has-text("Look at the board")')
    assert.equal(await page.locator('#dev-run').isVisible(), false, 'real run from history shows no Dev mark')
    assert.equal(await game.text('#lives'), '0', 'lost run shows 0 lives in header')
    assert.match(await game.text('#history-bar span'), /^From \d+ \w+, Absurd$/)
    await page.click('#history-back')
    assert.equal(await page.locator('#history').isVisible(), true)
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('#start').isVisible(), true)

    // 7. In-progress mid-wave run behind Start screen survives History untouched!
    await page.click('#difficulties button:has-text("Easy")')
    await page.fill('#seed', '19')
    await page.click('#play')
    const liveSpots = await freeCells(game, 5)
    for (const cell of liveSpots) await game.click(cell)
    await game.click(liveSpots[0])
    await page.click('#panel button:has-text("Keep")')
    await game.click(liveSpots[0])
    await page.keyboard.press('Shift+Digit3')
    await page.keyboard.press(' ')
    await game.advance(180)
    await page.keyboard.press('z')
    const midWaveBefore = await game.ask(() => ({
      state: window.gemtd.sim.state(),
      carry: window.gemtd.sim.carry(),
      alive: window.gemtd.sim.creatureCount,
      selected: [...window.gemtd.selection()],
    }))
    assert.equal(midWaveBefore.state.phase, PHASE.WAVE)
    assert.ok(midWaveBefore.alive > 0)

    await page.click('#restart')
    await page.click('#ask button:has-text("Start screen")')
    const runRawBefore = await game.ask(() => localStorage.getItem('gemtd.run'))
    assert.ok(runRawBefore, 'kept run flushed on start screen')
    await page.click('#start-history')
    await page.locator('#history .history-list li').nth(1).locator('.entry').click()
    await page.click('#end button:has-text("Look at the board")')
    // Make a temporary group in history view; must not pollute live run's groups.
    await game.click(finaleBoard.towers[0].anchor)
    await page.keyboard.press('Shift+Digit5')
    await page.click('#history-back')
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('#continue').isVisible(), true)
    assert.equal(await game.ask(() => localStorage.getItem('gemtd.run')), runRawBefore, 'gemtd.run untouched by history')
    await page.click('#continue')
    const midWaveAfter = await game.ask(() => ({
      state: window.gemtd.sim.state(),
      carry: window.gemtd.sim.carry(),
      alive: window.gemtd.sim.creatureCount,
      selected: [...window.gemtd.selection()],
    }))
    assert.deepEqual(midWaveAfter, midWaveBefore, 'mid-wave run continued unchanged after viewing history')
    // Group 3 still works, temporary group 5 is gone.
    await page.keyboard.press('Escape')
    await page.keyboard.press('Digit5')
    assert.deepEqual(await game.ask(() => [...window.gemtd.selection()]), [], 'temporary history group did not leak')
    await page.keyboard.press('Digit3')
    assert.deepEqual(await game.ask(() => [...window.gemtd.selection()]), [liveSpots[0]], 'live run group preserved')

    // 8. Changing look while viewing history preserves gemtd.run and reopens the history board.
    await page.click('#restart')
    await page.click('#ask button:has-text("Start screen")')
    await page.click('#start-history')
    await page.locator('#history .history-list li').nth(1).locator('.entry').click()
    await page.click('#end button:has-text("Look at the board")')
    const otherLook = LOOK === 'nexus' ? 'jeweller' : 'nexus'
    await page.click('#settings-toggle')
    const reloaded = page.waitForEvent('load')
    await page.click(`#looks [data-look=${otherLook}]`)
    await reloaded
    await page.waitForFunction(() => window.gemtd && document.body.classList.contains('drawn'), null, { timeout: 30000 })
    assert.equal(await game.ask(() => document.body.dataset.look), otherLook)
    assert.equal(await page.locator('#history-bar').isVisible(), true, 'reopened history board after look switch')
    assert.equal(await game.ask(() => localStorage.getItem('gemtd.run')), runRawBefore, 'gemtd.run untouched across look switch in history')
    // Switch back to the test's look.
    await page.click('#settings-toggle')
    const backLoaded = page.waitForEvent('load')
    await page.click(`#looks [data-look=${LOOK}]`)
    await backLoaded
    await page.waitForFunction(() => window.gemtd && document.body.classList.contains('drawn'), null, { timeout: 30000 })
    await page.click('#history-back')
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('#continue').isVisible(), true, 'kept run still offered after look switch in history')

    // 9. Bound of 30 with best score of each difficulty never pushed out.
    const existing = await stored()
    const baseWon = existing.find((r) => r.phase === PHASE.OVER)
    const baseLost = existing.find((r) => r.phase === PHASE.LOST)
    await game.ask(({ baseWon, baseLost }) => {
      const now = Date.now()
      const bestEasy = { ...baseWon, id: 'best-easy', dev: false, difficulty: 0, options: 0, score: 999999, scored: 999999, at: now - 100000 }
      const filler = Array.from({ length: 32 }, (_, i) => ({
        ...baseLost, id: `fill-${i}`, dev: false, difficulty: 0, options: 0, at: now - 50000 + i * 1000,
      }))
      localStorage.setItem('gemtd.history', JSON.stringify([bestEasy, ...filler]))
    }, { baseWon, baseLost })
    // Finish one more run to trigger writing & bounding.
    await game.open('finale', true)
    await page.keyboard.press(' ')
    await game.finishWave()
    const bounded = await stored()
    assert.equal(bounded.length, 30, 'history is bounded to 30 records')
    assert.ok(bounded.some((r) => r.id === 'best-easy'), 'best score on Easy was never pushed out')
    assert.equal(bounded.some((r) => r.id === 'fill-0'), false, 'oldest non-best entry was evicted')
    assert.equal(bounded.some((r) => r.id === 'fill-31'), true, 'newest entries are kept')

    // 10. Broken / other-version records stay as lines without crashing, and refused old-save parts are reported.
    await game.ask(({ baseWon }) => {
      const now = Date.now()
      const future = { v: 99, id: 'future-1', at: now - 1000, difficulty: 2, options: 0, dev: false, phase: 4, wave: 52, score: 42000, top: baseWon.top }
      const oldSave = { ...baseWon, id: 'old-save-1', at: now - 2000, save: { ...baseWon.save, v: 3 } }
      const badRock = { ...baseWon, id: 'refused-1', at: now - 3000, save: { ...baseWon.save, rocks: [...baseWon.save.rocks, 0, 1] } }
      localStorage.setItem('gemtd.history', JSON.stringify([future, oldSave, badRock, baseWon]))
    }, { baseWon })
    await reload(game)
    await page.click('#start-history')
    assert.equal(await page.locator('#history .history-list li').count(), 4)
    assert.equal(await page.locator('#history .history-list li.broken').count(), 2)
    assert.equal(await page.locator('#history .history-list li[data-id="future-1"] .entry').isDisabled(), true)
    assert.match(await page.locator('#history .history-list li[data-id="future-1"]').innerText(), /42,000/)
    assert.match(await page.locator('#history .history-list li[data-id="future-1"]').innerText(), /newer version/)
    assert.match(await page.locator('#history .history-list li[data-id="old-save-1"]').innerText(), /before the new rules/)

    // Opening a save with a refused rock reports what was refused (not hidden).
    await page.locator('#history .history-list li[data-id="refused-1"] .entry').click()
    assert.match(await game.text('#toast'), /no longer fits the rules: rocks \(1\)/)
    assert.match(await game.text('#end .since'), /no longer fits the rules in part: rocks \(1\)/)
    await page.keyboard.press('Escape')

    // Deleting one valid row preserves the broken records.
    await page.locator('#history .history-list li[data-id="refused-1"] .delete').click()
    assert.equal(await page.locator('#history .history-list li').count(), 3)
    assert.equal(await page.locator('#history .history-list li[data-id="future-1"]').count(), 1, 'broken record not thrown away')

    // 11. Phone screenshots (list, results, board) and 720p check.
    await page.setViewportSize({ width: SMALL[0], height: SMALL[1] })
    await page.waitForTimeout(200)
    await shot('list-720')

    await page.setViewportSize({ width: PHONE[0], height: PHONE[1] })
    await page.waitForTimeout(250)
    await shot('list-phone')
    await page.locator('#history .history-list li:not(.broken) .entry').first().click()
    await page.waitForTimeout(200)
    await shot('results-phone')
    await page.click('#end button:has-text("Look at the board")')
    await page.waitForTimeout(250)
    await shot('board-phone')
  },
})
