// Scenarios of play.mjs about choosing gems: which go together, control groups, and the buffs that gems give each other.
import assert from 'node:assert/strict'
import { Dev, PHASE } from './page.mjs'

const [MALACHITE, SILVER] = [48, 51]
const [CHIPPED_EMERALD, CHIPPED_AQUAMARINE, CHIPPED_OPAL] = [18, 6, 24]

export const choosing = ({ cellOf, placeHand, SMALL }) => {
  /** Free ground far from the board of the scenario `craft`, for the hand and for towers put there. */
  const HAND = [0, 1, 2, 3, 4].map((i) => cellOf(5 + 2 * i, 21))
  const spot = (i) => cellOf(5 + 2 * (i % 5), 24 + 2 * Math.floor(i / 5))

  /** The scenario `craft` with this hand, and towers at `spot(0)` and on. */
  async function board(game, hand, towers = []) {
    await game.open('craft')
    const codes = await game.ask(([sends]) => sends.map((one) => window.gemtd.dev.send(...one)), [[
      ...towers.map((kind, i) => [Dev.Put, spot(i), kind]), ...hand.map((kind, i) => [Dev.Hand, i, kind]),
    ]])
    assert.ok(codes.every(Boolean), 'the board was refused')
  }
  const selected = (game) => game.ask(() => [...window.gemtd.selection()])
  /** What the board shows of the action. */
  const plan = (game) => game.ask(() => window.gemtd.view.plan)
  const sorted = (cells) => cells.toSorted((a, b) => a - b)
  const shift = async (game, act) => {
    await game.page.keyboard.down('Shift')
    await act()
    await game.page.keyboard.up('Shift')
  }
  const aside = (game) => game.page.mouse.move(700, 5)
  async function both(game, name) {
    for (const [size, end] of [[SMALL, '-720'], [[1600, 900], '']]) {
      await game.page.setViewportSize({ width: size[0], height: size[1] })
      await game.page.waitForTimeout(250)
      await game.shot(`${name}${end}`)
    }
  }
  /** Drags a box round gems with the mouse. */
  async function box(game, cells) {
    const places = await Promise.all(cells.map(game.at))
    const [xs, ys] = [places.map(({ x }) => x), places.map(({ y }) => y)]
    await game.page.mouse.move(Math.min(...xs) - 22, Math.min(...ys) - 26)
    await game.page.mouse.down()
    await game.page.mouse.move(Math.max(...xs) + 18, Math.max(...ys) + 16, { steps: 6 })
    await game.page.mouse.up()
  }

  return {
    /** Which drafted gems combine: the marks before it happens, a chosen pair of four alike, and where the result stands. */
    async choose(open) {
      const game = await open()
      const { page } = game
      const [ruby, better, best, topaz] = [31, 32, 33, 42]
      await board(game, [ruby, ruby, ruby, ruby, topaz])
      // While drafting, Shift chooses and never places.
      await game.click(HAND[0])
      await game.click(HAND[1])
      await shift(game, async () => {
        await game.click(HAND[0])
        await game.click(HAND[1])
        await game.click(HAND[3])
      })
      assert.deepEqual(await selected(game), [HAND[0], HAND[1]])
      assert.equal((await game.state()).placed, 2, 'Shift placed a gem')
      assert.match(await game.text('#panel'), /Combines after placing/)
      await page.keyboard.press('Escape')
      await game.click(spot(0))
      await page.keyboard.press('Escape')
      const old = (await game.anchors(3))[0]
      await game.click(old)
      await shift(game, () => box(game, [HAND[0], HAND[1]]))
      assert.deepEqual(sorted(await selected(game)), sorted([old, HAND[0], HAND[1]]), 'a box with Shift adds drafted gems to a tower')
      await page.keyboard.press('Escape')
      const drafted = [HAND[0], HAND[1], spot(0), HAND[2], HAND[3]]
      await placeHand(game, HAND)
      assert.deepEqual(sorted(await game.anchors(2)), sorted(drafted))
      const [a, b, c, d, rest] = drafted

      // One gem: all four would go, and the board says so.
      await game.click(b)
      let shown = await plan(game)
      assert.deepEqual([shown.used[0], sorted(shown.used), shown.rest, shown.result], [b, sorted([a, b, c, d]), [rest], best])
      assert.match(await game.text('#becomes'), /Flawless Ruby/)
      assert.equal(await page.locator('#panel .uses .icon').count(), 4)
      assert.equal(await page.locator('#main').isVisible(), false, 'gold button moves to panel in Choose')
      await aside(game)
      await both(game, 'choose-four')
      // Pointing at another button shows what that would do.
      await page.hover('#panel button:has-text("Keep")')
      shown = await plan(game)
      assert.deepEqual([shown.used, shown.rest.length], [[b], 4])
      assert.ok(await page.locator('#becomes').isHidden(), 'a gem that is kept needs no word')
      await page.hover('#hand .gem:nth-child(5)')
      assert.equal((await plan(game)).used[0], rest, 'a card shows its own gem')
      await aside(game)
      assert.equal((await plan(game)).used.length, 4)

      // Two of them: a pair, of just these.
      await shift(game, () => game.click(d))
      shown = await plan(game)
      assert.deepEqual([shown.used, shown.result, shown.rest.length], [[b, d], better, 3])
      await aside(game)
      await both(game, 'choose-two')
      // A click on the other one, or on its picture, moves the result there.
      await game.click(d)
      assert.deepEqual((await plan(game)).used, [d, b])
      await page.click('#panel .tiles button:nth-child(2)')
      assert.deepEqual((await plan(game)).used, [b, d])
      assert.equal((await selected(game)).length, 2)
      await shift(game, () => game.click(d))
      assert.deepEqual(await selected(game), [b], 'Shift takes a selected gem out')
      const at = await game.at(a)
      await shift(game, () => page.mouse.dblclick(at.x, at.y))
      assert.deepEqual(sorted(await selected(game)), sorted([a, b, c, d]), 'Shift and a double click add all of a kind')
      assert.deepEqual([(await plan(game)).used[0], (await plan(game)).result], [b, best])
      await shift(game, async () => {
        await game.click(a)
        await game.click(c)
      })
      await page.keyboard.press(' ')
      assert.equal((await game.state()).phase, PHASE.READY)
      assert.equal(await game.kind(b), better, 'the pair stands where the first gem did')
      assert.equal((await game.ask((cells) => cells.filter((cell) => (window.gemtd.game.cells[cell] & 15) === 1), [a, c, d, rest])).length, 4)

      // A drafted gem with towers: what is missing, and adding it.
      await board(game, [CHIPPED_EMERALD, 0, 1, 2, 3], [CHIPPED_AQUAMARINE, CHIPPED_OPAL, CHIPPED_OPAL])
      await placeHand(game, HAND)
      await game.click(HAND[0])
      await shift(game, () => game.click(spot(0)))
      assert.match(await game.text('#panel'), /Malachite/)
      await aside(game)
      await both(game, 'choose-part')
      await page.click('#panel .part button:has-text("Add")')
      assert.equal((await plan(game)).result, MALACHITE)
      // The other opal instead of the one that was offered.
      const [, , taken] = await selected(game)
      const other = taken === spot(1) ? spot(2) : spot(1)
      await shift(game, async () => {
        await game.click(taken)
        await game.click(other)
      })
      assert.deepEqual((await plan(game)).used, [HAND[0], spot(0), other])
      await aside(game)
      await both(game, 'choose-special')
      await page.keyboard.press(' ')
      assert.equal(await game.kind(HAND[0]), MALACHITE)
      assert.ok((await game.anchors(3)).includes(taken) && !(await game.anchors(3)).includes(other), 'the wrong opal went')
      assert.equal((await game.state()).phase, PHASE.READY, 'a special with a drafted gem is the keep')

      // Two towers that are alike.
      await board(game, [0, 1, 2, 3, 4], [CHIPPED_OPAL, CHIPPED_OPAL])
      await game.click(spot(0))
      await shift(game, () => game.click(spot(1)))
      assert.equal(await plan(game), undefined)
      await game.shot('choose-alike-towers')
    },

    /** Hover cards on board gems, hand cards, downgrade/combine/special/upgrade buttons, and phone reachability. */
    async cards(open) {
      const game = await open()
      const { page } = game
      const cardBox = () => game.ask(() => {
        const el = document.getElementById('card')
        if (!el || el.hidden) return null
        const { left, right, top, bottom } = el.getBoundingClientRect()
        return { left, right, top, bottom, text: el.innerText, pe: getComputedStyle(el).pointerEvents, have: el.querySelectorAll('.have').length, miss: el.querySelectorAll('.miss').length }
      })
      // Board has Flawed Ruby (31) drafted + Chipped Amethyst (0) tower; downgrading Flawed Ruby -> Chipped Ruby (30) completes Star Ruby's Chipped Ruby + Chipped Amethyst (only Flawed Ruby missing since the drafted one is gone).
      await board(game, [31, 31, 6, 12, 18], [0, MALACHITE])
      await game.click(HAND[0])
      // Hover a hand card during Draft: immediate card, inside viewport, doesn't cover the hand card.
      const handEl = page.locator('#hand .gem:first-child')
      await handEl.hover()
      const hc = await cardBox()
      assert.ok(hc, 'hand card hover should show #card')
      assert.equal(hc.pe, 'none')
      assert.match(hc.text, /Flawed Ruby[\s\S]*Star Ruby/)
      assert.ok(hc.left >= 0 && hc.top >= 0 && hc.right <= 1600 && hc.bottom <= 900, 'card left the screen')
      await aside(game)
      assert.equal(await cardBox(), null)

      // Place the hand and hover a gem on the board: appears after ~120 ms and does not cover the gem.
      await placeHand(game, HAND.slice(1))
      const gemPt = await game.at(HAND[0])
      await page.mouse.move(gemPt.x, gemPt.y)
      await page.waitForTimeout(220)
      const bc = await cardBox()
      assert.ok(bc, 'board gem hover should show #card after delay')
      assert.match(bc.text, /Flawed Ruby[\s\S]*Star Ruby/)
      assert.ok(bc.right < gemPt.x - 10 || bc.left > gemPt.x + 10 || bc.bottom < gemPt.y - 10 || bc.top > gemPt.y + 10, 'card must not cover the hovered gem')
      assert.ok(bc.left >= 0 && bc.top >= 0 && bc.right <= 1600 && bc.bottom <= 900)

      // Select the drafted Flawed Ruby and hover Downgrade: shows Chipped Ruby as result, counting Chipped Ruby itself as lit.
      await game.click(HAND[0])
      // The selected gem still says what it is, but its card mustn't lie over the buttons of the panel, nor on the name of the result.
      await page.waitForTimeout(220)
      const sc = await cardBox()
      assert.match(sc?.text ?? '', /Flawed Ruby[\s\S]*Star Ruby/)
      const covered = await game.ask(() => {
        const card = document.getElementById('card').getBoundingClientRect()
        return ['panel', 'becomes'].filter((id) => {
          const box = document.getElementById(id).getBoundingClientRect()
          return box.width > 0 && card.right > box.left && card.left < box.right && card.bottom > box.top && card.top < box.bottom
        })
      })
      assert.deepEqual(covered, [])
      await game.shot('card-selected')
      await aside(game)
      assert.equal(await cardBox(), null)
      // No action button's text may collide with its hotkey label.
      const kbdOverlap = await game.ask(() => {
        const hits = []
        for (const btn of document.querySelectorAll('#panel .action button')) {
          const kbd = btn.querySelector('kbd')
          if (!kbd) continue
          const kb = kbd.getBoundingClientRect()
          const range = document.createRange()
          for (const node of btn.childNodes) {
            if (node === kbd) continue
            range.selectNodeContents(node)
            for (const r of range.getClientRects()) {
              if (r.width > 0 && r.height > 0 && r.right > kb.left - 1 && r.left < kb.right && r.bottom > kb.top && r.top < kb.bottom) hits.push(btn.innerText)
            }
          }
        }
        return hits
      })
      assert.deepEqual(kbdOverlap, [], `panel button text collides with <kbd>: ${kbdOverlap.join('; ')}`)
      await page.hover('#panel button:has-text("Downgrade to")')
      const dc = await cardBox()
      assert.ok(dc, 'downgrade button must show result hover card')
      assert.match(dc.text, /^Chipped Ruby[\s\S]*Star Ruby/)
      assert.ok(dc.have >= 2 && dc.miss >= 1, `expected Chipped Ruby + Chipped Amethyst lit and Flawed Ruby missing, got have=${dc.have} miss=${dc.miss}`)
      // Hover Combine button: shows Normal Ruby as result (part of Red Crystal).
      await page.hover('#panel button:has-text("Combine into")')
      const cc = await cardBox()
      assert.ok(cc && /Normal Ruby[\s\S]*Red Crystal/.test(cc.text), 'combine button must show result hover card')
      // Select Malachite tower and hover Upgrade: shows Vivid Malachite and what it upgrades into.
      await game.click(spot(1))
      await page.hover('#upgrade')
      const uc = await cardBox()
      assert.ok(uc && /Vivid Malachite[\s\S]*Upgrades to[\s\S]*Mighty Malachite/.test(uc.text), 'upgrade button must show result hover card')
      await aside(game)

      // On a phone during Choose, selecting a gem makes the gold button reachable without scrolling.
      await page.setViewportSize({ width: 390, height: 844 })
      await page.waitForTimeout(150)
      await page.click('#hand .gem:first-child')
      const goldRect = await game.ask(() => {
        const btn = document.querySelector('#panel .go')
        if (!btn) return null
        const { top, bottom } = btn.getBoundingClientRect()
        return { top, bottom, scrollTop: document.getElementById('panel').scrollTop }
      })
      assert.ok(goldRect && goldRect.top >= 0 && goldRect.bottom <= 844 && goldRect.scrollTop === 0, `phone gold button not reachable without scrolling: ${JSON.stringify(goldRect)}`)
    },

    /** Specials in the middle of a wave that keeps running: by the notice and a key, the recipe book, and a button. */
    async wavecraft(open) {
      const game = await open()
      const { page } = game
      const set = [CHIPPED_EMERALD, CHIPPED_AQUAMARINE, CHIPPED_OPAL]
      await board(game, [0, 1, 2, 3, 4], [...set, ...set, 42, 12, 36])
      await page.keyboard.press('Backquote')
      await page.click('#dev-next')
      await page.keyboard.press('Backquote')
      await page.keyboard.press(' ')
      await game.advance(60)
      const special = async (kind) => (await Promise.all((await game.anchors(3)).map(game.kind))).filter((one) => one === kind).length
      const before = [await special(MALACHITE), await special(SILVER)]
      assert.equal((await game.state()).phase, PHASE.WAVE)
      await page.waitForTimeout(200)
      const chip = page.locator('#ready button', { hasText: 'Malachite' })
      await chip.hover()
      assert.equal((await plan(game)).result, MALACHITE)
      await game.shot('wave-ready')
      await chip.click()
      assert.equal((await selected(game)).length, 3)
      // Duplicate ready chip for what the panel already offers is hidden.
      assert.equal(await page.locator('#ready button', { hasText: 'Malachite' }).count(), 0, 'duplicate ready chip must be hidden')
      const [first] = await selected(game)
      await aside(game)
      await both(game, 'wave-special')
      await page.keyboard.press('q')
      assert.equal(await game.kind(first), MALACHITE)
      await page.keyboard.press('v')
      const row = page.locator('.recipe.ready', { hasText: 'Malachite' })
      await row.locator('h3').hover()
      assert.equal((await plan(game)).used.length, 3)
      await page.waitForTimeout(150)
      await game.shot('wave-recipes')
      await row.locator('h3').click()
      assert.equal((await selected(game)).length, 3, 'a ready recipe selects its gems')
      assert.equal(await page.locator('#book').isVisible(), false)
      await page.click('#panel button:has-text("Make ")')
      const topaz = spot(6)
      await game.click(topaz)
      await page.click('#panel button:has-text("Make ")')
      assert.equal(await game.kind(topaz), SILVER)
      assert.deepEqual([await special(MALACHITE), await special(SILVER)], [before[0] + 2, before[1] + 1])
      assert.equal((await game.state()).phase, PHASE.WAVE, 'all of that was in the wave')
    },

    /** Control groups by keys and by mouse, without Ctrl, in a small window and beside the dev mode. */
    async groups(open) {
      const game = await open()
      const { page } = game
      const chips = () => game.ask(() => [...document.querySelectorAll('#groups .group')].map((chip) => chip.textContent))
      const chip = (number) => page.locator(`[data-group="${number}"]`)
      await board(game, [0, 1, 2, 3, 4], [6, 6, 12, 12, 18, 24])
      await page.keyboard.press('Shift+1')
      assert.match(await game.text('#toast'), /Select the gems or rocks for group 1/)
      await game.click(spot(0))
      await page.keyboard.press('Shift+1')
      assert.deepEqual(await chips(), ['11'], 'Shift and a digit make a group')
      await game.click(spot(1))
      await page.keyboard.press('Shift+1')
      await page.keyboard.press('Escape')
      await page.keyboard.press('1')
      assert.deepEqual(sorted(await selected(game)), [spot(0), spot(1)])
      // The place of the key counts, not the letter on it: 1 on a French keyboard.
      await page.keyboard.press('Escape')
      await game.ask(() => dispatchEvent(new KeyboardEvent('keydown', { key: '&', code: 'Digit1' })))
      assert.equal((await selected(game)).length, 2)
      // Twice so soon has moved the view.
      await page.keyboard.press('Home')
      await page.waitForTimeout(100)
      await game.click(spot(2))
      await page.keyboard.press('Control+1')
      assert.deepEqual(await chips(), ['11'], 'Ctrl replaces')

      // The same with the mouse.
      await game.click(spot(3))
      await page.click('#group-new')
      assert.deepEqual(await chips(), ['11', '21'])
      assert.ok(await chip(2).evaluate((one) => one.classList.contains('on')))
      await game.click(spot(4))
      await shift(game, () => chip(2).click())
      assert.deepEqual(await chips(), ['11', '22'])
      await chip(2).click()
      assert.deepEqual(sorted(await selected(game)), [spot(3), spot(4)])
      await page.waitForTimeout(500)
      await page.keyboard.press('Home')
      const far = await game.ask(() => window.gemtd.view.distance)
      const { x, y } = await chip(2).evaluate((one) => { const box = one.getBoundingClientRect(); return { x: box.x + 9, y: box.y + 9 } })
      await page.mouse.dblclick(x, y)
      assert.ok(await game.ask(() => window.gemtd.view.distance) < far, 'the second click moves the view there')
      await page.keyboard.press('Home')
      await page.waitForTimeout(100)
      await game.click(spot(5))
      await page.click('#group-edit')
      await both(game, 'groups-edit')
      const row = (number) => page.locator('#groups .row', { has: chip(number) })
      await row(1).locator('button:has-text("Replace")').click()
      await row(2).locator('button:has-text("Add selected")').click()
      assert.deepEqual(await chips(), ['11', '23'])
      await chip(1).click()
      assert.deepEqual(await selected(game), [spot(5)])
      await row(1).locator('button:has-text("Remove")').click()
      assert.deepEqual(await chips(), ['23'])
      await page.click('#group-edit')

      // Every group there can be, the report on a wave and the dev mode, all at once in a small window.
      await page.keyboard.press('Escape')
      for (let i = 0; i < 9; i++) {
        await game.click(spot(i % 6))
        await page.keyboard.press(`Control+${i + 1}`)
      }
      await game.ask((settle) => window.gemtd.dev.send(settle), Dev.Settle)
      await page.keyboard.press(' ')
      await game.finishWave()
      for (const dev of [false, true]) {
        if (dev) await page.keyboard.press('Backquote')
        await game.click(spot(0))
        await both(game, dev ? 'groups-dev' : 'groups-all')
        await page.setViewportSize({ width: SMALL[0], height: SMALL[1] })
        const [bar, report, left, right] = await game.ask((dev) => ['groups', 'report', 'round', dev ? 'dev' : 'panel'].map((id) => {
          const { left, right, top, bottom } = document.getElementById(id).getBoundingClientRect()
          return { left, right, top, bottom }
        }), dev)
        const apart = (a, b) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top
        for (const [name, one, other] of [['report', bar, report], ['left column', bar, left], ['right side', bar, right], ['right side and the report', report, right]]) assert.ok(apart(one, other), `the groups and the ${name} overlap${dev ? ' with the dev mode open' : ''}`)
        assert.ok(bar.bottom <= SMALL[1] && bar.right <= SMALL[0])
        await page.setViewportSize({ width: 1600, height: 900 })
      }
    },

    /** The values a gem really has, where they come from, and whom an aura reaches. */
    async buffs(open) {
      const game = await open()
      const { page } = game
      const [aquamarine, chipped, perfect, black, lone] = [spot(0), spot(1), spot(2), spot(5), cellOf(14, 30)]
      await board(game, [CHIPPED_OPAL, 0, 1, 2, 3], [CHIPPED_AQUAMARINE, CHIPPED_OPAL, 28])
      await game.ask(([sends]) => { for (const one of sends) window.gemtd.dev.send(...one) }, [[[Dev.Put, black, 65], [Dev.TowerKills, aquamarine, 30], [Dev.Put, lone, 12]]])
      const aura = () => game.ask(() => window.gemtd.view.aura)
      await game.click(aquamarine)
      const text = (await game.text('#panel')).replace(/\s+/g, ' ')
      assert.match(text, /Damage 8–12\.8 \+60%/)
      assert.match(text, /3\.38 a second 2\.5 base/)
      assert.match(text, /Perfect Opal: \+35% attack speed/)
      assert.match(text, /Black Opal: \+30% damage/)
      assert.match(text, /Level 3: \+30% damage/)
      assert.doesNotMatch(text, /Chipped Opal: /, 'a covered buff counts for nothing')
      // Selecting a gem does not clutter the board with buff arrows or rings.
      await aside(game)
      assert.equal(await aura(), undefined, 'selecting a gem should not show buff arrows or rings')
      await both(game, 'buffs')
      // Pointing at a buff line in the panel marks its source with one quiet ring and no arrow.
      await page.hover('#panel .buffs li:has-text("Perfect Opal")')
      let shown = await aura()
      assert.deepEqual(shown.sources, [])
      assert.deepEqual(shown.reached.map(({ anchor }) => anchor), [perfect])
      await page.hover('#panel .buffs li:has-text("Black Opal")')
      shown = await aura()
      assert.deepEqual(shown.sources, [])
      assert.deepEqual(shown.reached.map(({ anchor }) => anchor), [black])
      await aside(game)
      assert.equal(await aura(), undefined)
      await game.click(lone)
      assert.equal(await page.locator('#panel .buffs').count(), 0)
      assert.doesNotMatch(await game.text('#panel'), /No buffs/)
      await game.click(perfect)
      assert.match(await game.text('#panel'), /Its aura reaches 3 gems\./)
      assert.match((await game.text('#panel')).replace(/\s+/g, ' '), /\+35% attack speed within 5\.5/)
      assert.doesNotMatch(await game.text('#panel'), /less wait/)
      // Hovering an aura gem rings whom it reaches; moving off hides them.
      const atPerfect = await game.at(perfect)
      await page.mouse.move(atPerfect.x, atPerfect.y)
      assert.deepEqual(sorted((await aura()).reached.map(({ anchor }) => anchor)), sorted([aquamarine, chipped, black]))
      await both(game, 'aura')
      await aside(game)
      assert.equal(await aura(), undefined)
      await game.click(chipped)
      assert.match(await game.text('#panel'), /, but all have as much from others/)
      // An opal that is still to be placed tells nothing of its aura. Drafted, it tells whom it would reach before it is kept.
      await page.keyboard.press('Escape')
      const { x, y } = await game.at(HAND[1])
      await page.mouse.move(x, y)
      assert.match(await game.text('#tag'), /^[+−±]\d+$/)
      assert.equal(await aura(), undefined)
      await page.waitForTimeout(150)
      await game.shot('aura-placing')
      await game.click(HAND[1])
      await game.click(HAND[1])
      assert.match(await game.text('#panel'), /Its aura would reach 3 gems/)
      await aside(game)
      await page.waitForTimeout(150)
      await game.shot('aura-drafted')
      // Aura rings never show while a multi-gem plan is shown.
      await board(game, [CHIPPED_OPAL, CHIPPED_OPAL, 0, 1, 2], [CHIPPED_AQUAMARINE])
      await placeHand(game, HAND)
      await game.click(HAND[0])
      const atOpal = await game.at(HAND[0])
      await page.mouse.move(atOpal.x, atOpal.y)
      assert.ok((await plan(game)).used.length > 1)
      assert.equal(await aura(), undefined, 'aura rings must not mix with a multi-gem plan')
    },

    /** Fingers: the Add switch, boxes, moving the result, and the bar of groups. */
    async choosetouch(open) {
      const game = await open({ size: SMALL, touch: true })
      const { page } = game
      const tap = async (cell) => {
        const { x, y } = await game.at(cell)
        await page.touchscreen.tap(x, y)
      }
      await board(game, [31, 31, 31, 42, 0], [6, 6])
      await tap(HAND[0])
      await tap(HAND[1])
      await page.tap('#adding')
      await tap(HAND[0])
      await tap(HAND[1])
      await tap(HAND[2])
      assert.deepEqual([(await selected(game)).length, (await game.state()).placed], [2, 2], 'with Add on a tap on free ground places nothing')
      // A box round both towers, begun on free ground in the draft.
      const cdp = await page.context().newCDPSession(page)
      const finger = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: touchPoints.map((point) => ({ ...point, id: 0 })) })
      const [from, to] = [await game.at(spot(0)), await game.at(spot(1))]
      const start = { x: from.x - 24, y: from.y - 24 }
      await finger('touchStart', start)
      for (const share of [0.3, 0.7, 1, 1]) {
        await finger('touchMove', { x: start.x + (to.x + 18 - start.x) * share, y: start.y + (to.y + 16 - start.y) * share })
        await page.waitForTimeout(30)
      }
      await finger('touchEnd')
      assert.deepEqual(sorted(await selected(game)), sorted([HAND[0], HAND[1], spot(0), spot(1)]))
      await page.tap('#adding')
      await tap(cellOf(16, 28))
      assert.equal((await game.state()).placed, 3, 'without it a tap places again')
      await tap(HAND[3])
      await tap(HAND[4])
      assert.equal((await game.state()).phase, PHASE.CHOOSE)
      await tap(HAND[0])
      await page.tap('#adding')
      await tap(HAND[1])
      await page.tap('#adding')
      assert.equal((await plan(game)).used.length, 2)
      await tap(HAND[1])
      assert.deepEqual((await plan(game)).used, [HAND[1], HAND[0]])
      await page.waitForTimeout(200)
      await game.shot('choose-touch-720')
      await page.tap('#panel button:has-text("Combine into")')
      assert.equal(await game.kind(HAND[1]), 32)
      await tap(spot(0))
      await page.tap('#group-new')
      await tap(spot(1))
      await page.tap('#group-edit')
      await page.tap('#groups .row button:has-text("Add selected")')
      await page.tap('#group-edit')
      await page.tap('[data-group="1"]')
      assert.equal((await selected(game)).length, 2)
      await page.tap('#group-edit')
      await page.tap('#groups .row button:has-text("Remove")')
      assert.equal(await page.locator('#groups .group').count(), 0)
    },
  }
}
