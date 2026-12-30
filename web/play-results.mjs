// The results at the end of a run, played with real input. Part of play.mjs.
import assert from 'node:assert/strict'
import { OPTION } from '../scripts/sim.mjs'
import { playGame } from '../scripts/bot.mjs'
import { COMMAND, PHASE, recorded, sim } from './page.mjs'

const [EASY, NORMAL] = [0, 1]
const PHONE = [390, 844]
const whole = (text) => Number(text.replace(/[^\d]/g, ''))

/** Plays the bot from seed 1 on until a run ends as wanted, and answers it with the place of its last start. */
function ended(phase, difficulty, extras = 0, fits = () => true) {
  for (let seed = 1; seed < 3000; seed++) {
    const run = recorded(seed, difficulty, extras)
    const { wave, phase: end } = playGame(run, sim)
    if (end === phase && fits(wave)) return { run, last: run.log.findLastIndex(([command]) => command === COMMAND.START) }
  }
  throw new Error('no seed will do')
}

/** The rows of the ranking as they read. */
const rows = (game) => game.page.locator('#end ol button').evaluateAll((all) => all.map((row) => ({
  anchor: Number(row.dataset.anchor), damage: Number(row.querySelector('b').textContent.replace(/,/g, '')), long: row.querySelector('.bar i').getBoundingClientRect().width,
  name: row.querySelector('.name').textContent, cut: row.querySelector('.name').scrollWidth > row.querySelector('.name').clientWidth,
})))
const total = async (game) => whole(await game.text('#end .total b'))

/** Whether these are in the window as they are, without scrolling. */
const inView = (game, ...texts) => game.ask((texts) => texts.filter((text) => {
  const element = [...document.querySelectorAll('#end .hero p, #end .big, #end button')].find((one) => one.textContent.includes(text))
  if (!element) return true
  const { left, top, right, bottom } = element.getBoundingClientRect()
  const box = document.getElementById('end').getBoundingClientRect()
  return !(left >= Math.max(0, box.left) && top >= Math.max(0, box.top) && right <= Math.min(innerWidth, box.right) && bottom <= Math.min(innerHeight, box.bottom))
}), texts)

/** Sums of the ledger: what came in is what went out. */
async function checkGold(game) {
  const { gold } = await game.state()
  const s = await game.ask(() => window.gemtd.sim.stats())
  const [earned, kills, waves, found, spent, chances, upgrades] = await game.page.locator('#end .ledger dd').evaluateAll((all) => all.map((one) => Number(one.textContent.replace(/,/g, ''))))
  assert.equal(earned, kills + waves + found)
  assert.equal(spent, chances + upgrades)
  assert.equal(s.start + earned - spent, gold)
  assert.match(await game.text('#end .ledger p'), new RegExp(`Began with 10, ${gold.toLocaleString('en')} left`))
}

export const results = ({ SMALL }) => ({
  /** A scored run: the ranking adds up to the score, its switch, a look at a gem and back, gold and the chart. */
  async results(open) {
    const { run, last } = ended(PHASE.OVER, NORMAL)
    const game = await open()
    const { page } = game
    await game.replay(run, last)
    await page.keyboard.press(' ')
    await game.finishWave()
    await page.waitForTimeout(250)
    // Before the screenshot, which can take longer than the counting.
    const counted = whole(await game.text('#end .big'))
    await game.shot('results-arriving')
    const score = run.state().score
    assert.ok(counted < score, 'the score counts up')
    // A key shows it all, and starts nothing.
    await page.keyboard.press(' ')
    assert.equal(whole(await game.text('#end .big')), score)
    assert.equal(await page.locator('#end.arriving').count(), 0)
    assert.ok(await page.locator('#end').isVisible())
    await game.shot('results')
    assert.match(await game.text('#end .how'), /damage to The Endless One × 2 for Normal/)
    const damage = Number((await game.text('#end .how')).split(' ')[0].replace(/,/g, ''))
    assert.ok(Math.abs(damage * 2 - score) <= 1.2, `${damage} × 2 is not ${score}`)

    let list = await rows(game)
    assert.equal(list.length, 10)
    assert.ok(list.every(({ damage }, i) => i === 0 || damage <= list[i - 1].damage))
    assert.ok(list.every(({ cut }) => !cut), 'a name is cut off')
    assert.ok(Math.abs(list[4].long / list[0].long - list[4].damage / list[0].damage) < 0.02, 'the bars are in proportion')
    await page.click('#end .more')
    list = await rows(game)
    assert.ok(list.length > 15)
    assert.equal(list.reduce((sum, row) => sum + row.damage, 0), Math.floor(damage))
    assert.equal(await total(game), Math.floor(damage))
    await game.shot('results-all')
    await page.click('#end .more')
    await checkGold(game)

    await page.click('#end .joined button:has-text("Whole run")')
    list = await rows(game)
    assert.ok(await total(game) > damage)
    await game.shot('results-run')

    // The chart, with the mouse and with keys.
    const bars = await page.locator('#end .bars').boundingBox()
    await page.mouse.move(bars.x + bars.width * (29.5 / 51), bars.y + 20)
    assert.match(await game.text('#end output'), /^Wave 30: [\d,]+$/)
    await page.mouse.move(5, 5)
    assert.match(await game.text('#end output'), /^Most: /)
    await page.focus('#end .bars')
    await page.keyboard.press('ArrowRight')
    assert.match(await game.text('#end output'), /^Wave 1: \d+$/)

    // A row shows its gem, the big button brings the screen back as it was.
    await page.click('#end ol li:nth-child(3) button')
    assert.ok(await page.locator('#end').isHidden())
    assert.deepEqual(await game.ask(() => [...window.gemtd.selection()]), [list[2].anchor])
    await page.waitForTimeout(400)
    await game.shot('results-look')
    assert.equal(await game.text('#main').then((text) => text.replace(/\s+/g, ' ')), 'Show the results Space')
    await page.keyboard.press(' ')
    assert.deepEqual((await rows(game)).map(({ anchor }) => anchor), list.map(({ anchor }) => anchor))
    await page.keyboard.press('Escape')
    assert.ok(await page.locator('#end').isHidden())
    await page.click('#main')
    assert.ok(await page.locator('#end').isVisible())

    // The first thing that Tab gets to is in the screen.
    await page.keyboard.press('Escape')
    await page.keyboard.press(' ')
    await page.keyboard.press('Tab')
    assert.ok(await game.ask(() => document.getElementById('end').contains(document.activeElement)))

    await page.setViewportSize({ width: SMALL[0], height: SMALL[1] })
    await page.waitForTimeout(300)
    assert.deepEqual(await inView(game, 'first score', 'New run', 'Same gems again', 'Look at the board'), [])
    assert.ok((await rows(game)).every(({ cut }) => !cut))
    await game.shot('results-720')
    await page.click('#end button:has-text("Same gems again")')
    assert.equal((await game.state()).wave, 0)
    assert.ok(await page.locator('#end').isHidden())
    assert.doesNotMatch(await game.text('#main'), /results/)
  },

  /** A lost run with slates, and a phone. */
  async resultsLost(open) {
    const { run, last } = ended(PHASE.LOST, NORMAL, OPTION.SLATES, (wave) => wave > 15)
    const { wave } = run.state()
    const game = await open()
    const { page } = game
    await game.replay(run, last)
    await page.keyboard.press(' ')
    await game.finishWave()
    await page.waitForTimeout(1700)
    await game.shot('results-lost')
    assert.match(await game.text('#end .big'), new RegExp(`^Wave ${wave}`))
    assert.match(await game.text('#end .how'), /got through and took your last/)
    assert.equal(await page.locator('#end .joined').count(), 0, 'there was no finale')
    assert.match(await game.text('#end .records'), /slate/)
    await checkGold(game)
    if (await page.locator('#end .more').count()) await page.click('#end .more')
    const dealt = await game.ask(() => window.gemtd.sim.dealt())
    assert.equal(await total(game), Math.floor(dealt.reduce((sum, one) => sum + one.damage, 0)))
    assert.equal((await rows(game)).length, dealt.filter(({ damage }) => damage > 0).length)

    const phone = await open({ size: PHONE, touch: true })
    await phone.replay(run, last)
    await phone.ask(() => window.gemtd.command(5))
    await phone.finishWave()
    await phone.page.waitForTimeout(1700)
    await phone.shot('results-phone')
    assert.deepEqual(await inView(phone, 'Wave', 'No score', 'New run', 'Same gems again', 'Look at the board'), [])
    assert.ok((await rows(phone)).every(({ cut }) => !cut))
    const wide = await phone.ask(() => { const { scrollWidth, clientWidth } = document.querySelector('#end .columns'); return scrollWidth - clientWidth })
    assert.ok(wide <= 0, `${wide} px too wide`)
    await phone.page.locator('#end .records').scrollIntoViewIfNeeded()
    await phone.page.waitForTimeout(150)
    await phone.shot('results-phone-2')
    await phone.page.locator('#end ol li:nth-child(1) button').scrollIntoViewIfNeeded()
    await phone.page.tap('#end ol li:nth-child(1) button')
    assert.ok(await phone.page.locator('#end').isHidden())
    assert.equal((await phone.ask(() => window.gemtd.selection())).length, 1)
  },

  /** The history of a run in saves, and runs without one. */
  async resultsSaved(open) {
    const { run, last } = ended(PHASE.OVER, EASY)
    const game = await open()
    const { page } = game
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await game.replay(run, last)
    const text = await game.ask(() => JSON.stringify(window.gemtd.dev.current()))
    const before = await game.ask(() => window.gemtd.sim.stats())
    await game.open('early')
    await game.ask((text) => window.gemtd.dev.openText(text), text)
    assert.deepEqual(await game.ask(() => window.gemtd.sim.stats()), before)
    assert.equal(await game.ask(() => JSON.stringify(window.gemtd.dev.current())), text)
    await page.keyboard.press(' ')
    await game.finishWave()
    // Nothing moves for those who don't want it.
    assert.equal(await page.locator('#end.arriving').count(), 0)
    assert.equal(whole(await game.text('#end .big')), (await game.state()).score)
    assert.equal(await page.locator('#end .since').count(), 0)
    await checkGold(game)

    // Without the history, as saves of the second version are.
    const old = JSON.parse(text)
    delete old.stats
    await game.ask((text) => window.gemtd.dev.openText(text), JSON.stringify({ ...old, v: 2 }))
    await page.keyboard.press(' ')
    await game.finishWave()
    await page.waitForTimeout(300)
    await game.shot('results-since')
    assert.match(await game.text('#end .since'), /^Opened in wave 51 without its history/)
    assert.equal(await page.locator('#end .chart').count(), 0, 'a chart of one wave')
    assert.match(await game.text('#end .ledger p'), new RegExp(`^Opened with ${old.gold.toLocaleString('en')}, `))
    assert.equal(await game.text('#end .records').then((all) => /Gems placed\s+0,/.test(all)), true)

    // A damaged history is refused, and what of it can't be is named.
    assert.equal(await game.ask((text) => window.gemtd.dev.openText(text), JSON.stringify({ ...old, v: 3, stats: ['x'] })), false)
    const stats = [...before.waves.keys()].slice(0, 20).map((i) => (i === 19 ? 200 : 1))
    await game.ask((text) => window.gemtd.dev.openText(text), JSON.stringify({ ...old, v: 3, stats }))
    assert.match(await game.text('#toast'), /no longer fits the rules: the history$/)
  },
})
