// Scenarios for the beginner maze guide: first-run start screen offer, key G / header / settings cycling,
// mark positions, half-tile snapping, blocked & leg-closing skips, wave & history hiding, phone reachability,
// and 1600x900 polish screenshots (empty and at 100 pieces) in both looks.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { playGame } from '../scripts/bot.mjs'
import { GUIDE_SPIRAL, GUIDE_ZIGZAG } from '../scripts/mazes.mjs'
import { COMMAND, Dev, LOOK, PHASE, recorded, sim } from './page.mjs'

const POLISH = new URL('../build/shots/polish/', import.meta.url).pathname
const PHONE = [390, 844]
const EASY = 0
mkdirSync(POLISH, { recursive: true })

export const guiding = ({ cellOf, SMALL }) => ({
  async guide(open) {
    // 1. First run ever: start screen offers Off / Spiral / Zigzag in one line with mini pictures, fitting 1280x720.
    const first = await open({ size: SMALL, fresh: true })
    {
      const { page } = first
      assert.equal(await page.locator('#start-guide').isVisible(), true, 'first-run start screen must offer the maze guide')
      assert.match(await first.text('#start-guide'), /Show a maze to build/)
      assert.equal(await page.locator('#start-guide .guide-mini').count(), 3, 'all three choices need a small picture')
      const over = await first.ask(() => {
        const start = document.getElementById('start')
        return start.scrollHeight - start.clientHeight
      })
      assert.ok(over <= 0, `start screen overflows 1280x720 by ${over} px with the first-run guide row`)
      // Spiral is chosen already, starts active and the first-run line is gone afterwards.
      const mode = () => first.ask(() => window.gemtd.guide.mode())
      assert.equal(await mode(), 'spiral')
      assert.equal(await page.locator('#start-guide button[data-guide="spiral"]').getAttribute('aria-pressed'), 'true')
      await page.fill('#seed', '7')
      await page.click('#play')
      assert.equal(await first.ask(() => window.gemtd.guide.visible()), true)
      await page.click('#restart')
      await page.click('#ask button:has-text("Start screen")')
      assert.equal(await page.locator('#start-guide').isVisible(), false, 'first-run line should not show after a run has begun')
      // Switched off, it stays off in the next run and on the next visit.
      await page.click('#play')
      await page.keyboard.press('g')
      await page.keyboard.press('g')
      assert.equal(await mode(), 'off')
      await first.ask(() => window.gemtd.begin(8, 0))
      assert.equal(await mode(), 'off')
      await page.reload()
      await page.waitForFunction(() => window.gemtd)
      assert.equal(await mode(), 'off')
    }

    // 2. Main board tests at 1600x900: off state draws nothing, G & button cycle, snapping & building 5 pieces, wave hiding, blocked & leg-closing skips.
    const game = await open({ query: '?seed=12&difficulty=0' })
    const { page } = game

    // Switched off, it draws nothing.
    assert.equal(await game.ask(() => window.gemtd.guide.mode()), 'off')
    assert.equal(await game.ask(() => window.gemtd.guide.visible()), false)
    assert.equal(await game.ask(() => document.getElementById('guide').hidden), true)
    assert.equal((await game.ask(() => window.gemtd.guide.measure())).msPerFrame, 0)

    // Key G cycles Off -> Spiral -> Zigzag -> Off; header button does the same; Controls list has G.
    await page.keyboard.press('g')
    assert.equal(await game.ask(() => window.gemtd.guide.mode()), 'spiral')
    assert.match(await game.text('#guide-toggle'), /Spiral/)
    await page.keyboard.press('g')
    assert.equal(await game.ask(() => window.gemtd.guide.mode()), 'zigzag')
    assert.match(await game.text('#guide-toggle'), /Zigzag/)
    await page.keyboard.press('g')
    assert.equal(await game.ask(() => window.gemtd.guide.mode()), 'off')
    assert.equal(await game.ask(() => document.getElementById('guide').hidden), true)
    await page.click('#guide-toggle')
    assert.equal(await game.ask(() => window.gemtd.guide.mode()), 'spiral')

    // Settings panel shows Maze guide and Controls list includes G.
    await page.click('#settings-toggle')
    assert.match(await game.text('#guide-setting'), /Maze guide\s+Spiral/)
    assert.match(await game.text('#controls-help'), /\bG\b.*Maze guide/s)
    await page.click('#settings-toggle')

    // Marks match the Spiral template and canvas has drawn pixels on the first 5 marks.
    const initial = await game.ask(() => window.gemtd.guide.marks())
    assert.deepEqual(initial.filter((m) => m.rank > 0).map((m) => m.anchor), GUIDE_SPIRAL.slice(0, 5))
    assert.deepEqual(initial.map((m) => m.anchor), GUIDE_SPIRAL)
    const painted = await game.ask(() => {
      const c = document.getElementById('guide')
      const pen = c.getContext('2d')
      const { x, y } = window.gemtd.view.project(window.gemtd.guide.marks()[0].anchor)
      const r = Math.min(devicePixelRatio || 1, 2)
      const data = pen.getImageData(Math.max(0, Math.round((x - 14) * r)), Math.max(0, Math.round((y - 14) * r)), Math.round(28 * r), Math.round(28 * r)).data
      let nonZero = 0
      for (let i = 3; i < data.length; i += 4) if (data[i] > 20) nonZero++
      return nonZero
    })
    assert.ok(painted > 20, `expected painted guide pixels on mark #1, got ${painted}`)

    // Build all five of round 1 by clicking them (with small offsets within half a tile to test snapping).
    for (let i = 0; i < 5; i++) {
      const anchor = GUIDE_SPIRAL[i]
      const pt = await game.ask(([a, off]) => {
        const [mx, my] = [(a % 80) / 2, Math.floor(a / 80) / 2]
        return window.gemtd.view.projectTile(mx + off[0], my + off[1], 0)
      }, [anchor, i % 2 === 1 ? [0.28, -0.22] : [0, 0]])
      await page.mouse.move(pt.x, pt.y)
      assert.equal(await game.ask(() => window.gemtd.view.target), anchor, `hover should snap to mark ${i + 1}`)
      await page.mouse.click(pt.x, pt.y)
    }
    const afterRound = await game.state()
    assert.equal(afterRound.phase, PHASE.CHOOSE)
    assert.deepEqual(afterRound.drafted, GUIDE_SPIRAL.slice(0, 5), 'all five clicked spots must land on exact template anchors')

    // Done spots vanish and the next five become 1..5.
    const nextMarks = await game.ask(() => window.gemtd.guide.marks().filter((m) => m.rank > 0).map((m) => m.anchor))
    assert.deepEqual(nextMarks, GUIDE_SPIRAL.slice(5, 10))

    // Hidden during waves, back in draft.
    await game.click(GUIDE_SPIRAL[0])
    await page.click('#panel button:has-text("Keep")')
    await page.keyboard.press(' ')
    assert.equal((await game.state()).phase, PHASE.WAVE)
    assert.equal(await game.ask(() => window.gemtd.guide.visible()), false)
    assert.equal(await game.ask(() => document.getElementById('guide').hidden), true)
    await game.finishWave()
    assert.equal((await game.state()).phase, PHASE.DRAFT)
    assert.equal(await game.ask(() => window.gemtd.guide.visible()), true)
    assert.equal(await game.ask(() => document.getElementById('guide').hidden), false)

    // Blocked spot steps back and the guide moves on to others.
    const sixth = GUIDE_SPIRAL[5] // (36, 15)
    const blocker = sixth + 80 // overlaps bottom half of sixth at (36, 16)
    await game.ask(([put, cell]) => window.gemtd.dev.send(put, cell, 0xffffffff), [Dev.Put, blocker])
    const afterBlock = await game.ask(() => window.gemtd.guide.marks())
    const blockedEntry = afterBlock.find((m) => m.anchor === sixth)
    assert.ok(blockedEntry && blockedEntry.blocked && blockedEntry.rank === -1, 'overlapped spot must step back')
    assert.equal(afterBlock.find((m) => m.rank === 1)?.anchor, GUIDE_SPIRAL[6], 'guide must advance past blocked spot')

    // Spot that would close a leg because of the player's own maze is skipped.
    // Put a fresh run, turn on Spiral, and build a custom vertical wall at x=26 from y=16..62 so only (26,14) keeps Start->1 open!
    await game.ask(() => window.gemtd.begin(15, 0))
    // Leave only x=26, y=14 open along column x=26 by filling y=0..12 and y=16..62.
    await game.ask((put) => {
      for (let y = 0; y <= 12; y += 2) window.gemtd.dev.send(put, y * 80 + 26, 0xffffffff)
      for (let y = 16; y <= 62; y += 2) window.gemtd.dev.send(put, y * 80 + 26, 0xffffffff)
    }, Dev.Put)
    // Now place GUIDE_SPIRAL[0..9] (y=15, x=46..28) so GUIDE_SPIRAL[10] = (26,14) is next in template order and would close leg 0!
    await game.ask(([put, cells]) => {
      for (const c of cells) window.gemtd.dev.send(put, c, 0xffffffff)
    }, [Dev.Put, GUIDE_SPIRAL.slice(0, 10)])
    const closingSpot = GUIDE_SPIRAL[10]
    assert.equal(closingSpot, 14 * 80 + 26)
    const afterClose = await game.ask(() => window.gemtd.guide.marks())
    const skipped = afterClose.find((m) => m.anchor === closingSpot)
    assert.ok(skipped && skipped.blocked && skipped.rank === -1, 'leg-closing spot must be skipped')
    assert.ok(!afterClose.filter((m) => m.rank > 0).some((m) => m.anchor === closingSpot), 'leg-closing spot must not be numbered 1..5')

    // 3. Guide must not show while viewing a finished run from history.
    await game.ask(() => window.gemtd.begin(8, 5))
    for (let row = 28; (await game.state()).phase !== PHASE.LOST; row -= 2) {
      for (let i = 0; i < 5; i++) await game.click(cellOf(2 + 2 * i, row))
      await game.click(cellOf(2, row))
      await page.click('#panel button:has-text("Keep")')
      await page.keyboard.press(' ')
      await game.finishWave()
    }
    await page.click('#end button:has-text("History")')
    await page.click('#history .entry')
    await page.click('#end button:has-text("Look at the board")')
    assert.equal(await game.ask(() => window.gemtd.guide.visible()), false, 'guide must not show while viewing history')
    assert.equal(await game.ask(() => document.getElementById('guide').hidden), true)
    assert.equal(await page.locator('#guide-toggle').isVisible(), false, 'header guide toggle hidden in history view')
    await page.keyboard.press('g')
    assert.equal(await game.ask(() => window.gemtd.guide.visible()), false, 'key G must not activate guide in history view')
    await page.click('#history-back')
    await page.keyboard.press('Escape')

    // 4. Phone reachability (portrait 390x844): button is reachable and toggles the guide.
    const phone = await open({ size: PHONE, touch: true, query: '?seed=9&difficulty=0' })
    {
      const { page: p } = phone
      const btn = p.locator('#guide-toggle')
      assert.equal(await btn.isVisible(), true, 'Maze guide button must be visible on portrait phone')
      await btn.scrollIntoViewIfNeeded()
      const box = await btn.boundingBox()
      assert.ok(box && box.width >= 28 && box.height >= 24, `phone guide button too small: ${JSON.stringify(box)}`)
      await btn.click()
      assert.equal(await phone.ask(() => window.gemtd.guide.mode()), 'spiral')
      await phone.shot('guide-phone')
    }

    // 5. Polish screenshots at 1600x900: both templates, empty and at 100 pieces, plus draw-time measurement.
    const shots = await open({ size: [1600, 900], query: '?seed=3&difficulty=0' })
    {
      const { page: sp } = shots
      await sp.mouse.move(1595, 895)
      for (const [id, plan] of [['spiral', GUIDE_SPIRAL], ['zigzag', GUIDE_ZIGZAG]]) {
        await shots.ask(() => window.gemtd.begin(3, 0))
        await shots.ask((m) => window.gemtd.guide.set(m), id)
        await sp.waitForTimeout(200)
        const mEmpty = await shots.ask(() => window.gemtd.guide.measure(60))
        console.log(`  guide ${LOOK} ${id} empty: ${mEmpty.count} marks, ${mEmpty.msPerFrame.toFixed(3)} ms/frame`)
        await sp.screenshot({ path: `${POLISH}guide-${LOOK}-${id}-empty.png` })

        // Play 20 rounds (100 pieces) with the bot building this template.
        const run = recorded(3, EASY)
        playGame(run, sim, () => {}, 20, plan)
        await shots.replay(run)
        await shots.ask((m) => window.gemtd.guide.set(m), id)
        await sp.waitForTimeout(200)
        const m100 = await shots.ask(() => window.gemtd.guide.measure(60))
        console.log(`  guide ${LOOK} ${id} 100pc: ${m100.count} marks, ${m100.msPerFrame.toFixed(3)} ms/frame`)
        await sp.screenshot({ path: `${POLISH}guide-${LOOK}-${id}-100.png` })
      }
    }
  },
})
