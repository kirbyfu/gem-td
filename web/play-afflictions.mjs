// What creatures suffer from: each effect alone and together, as the game draws it from the usual distance, and real gems
// that cause them. Every look tells each effect by signs of its own, which are counted here.
import assert from 'node:assert/strict'
import { Dev, PHASE, readSigns } from './page.mjs'

const [SLOW, POISON, BURN, STUN, WEAK, MARKED, LIFTED] = [1, 2, 4, 8, 16, 32, 64]
const EFFECTS = [SLOW, POISON, BURN, STUN, WEAK, MARKED, LIFTED]
/** Whoever is near it takes more damage. */
const GREAT_DIAMOND = 17
/** What the columns of the chart have. */
const COLUMNS = [0, SLOW, POISON, BURN, STUN, WEAK, LIFTED, MARKED, SLOW | POISON, SLOW | POISON | BURN, SLOW | BURN | STUN, SLOW | POISON | BURN | STUN | WEAK]
/** Looks in the rows: walker, runner, heavy, mite, glider. */
const LOOKS = [0, 1, 2, 3, 4]
const SIZES = [['', 1600, 900], ['-1440', 2560, 1440], ['-720', 1280, 720]]

/** Puts creatures of our own making in the buffer that the page draws, walking a little, and draws for so many frames. */
const chart = async ({ columns, looks, apart = [3, 5], frames, size = 10 }) => {
  const { sim, view } = window.gemtd
  view.loop(null)
  await new Promise(requestAnimationFrame)
  const all = new Float32Array(columns.length * looks.length * size)
  window.walked ??= 0
  for (let frame = 0; frame < frames; frame++) {
    window.walked += 1 / 60
    let at = 0
    looks.forEach((look, row) => columns.forEach((bits, column) => {
      const speed = bits & 8 ? 0 : 0.8
      // To and fro, so that all stay where they are looked for.
      const swing = ((window.walked + row * 0.6) % 3) * speed
      const [x, y] = [3 + column * apart[0] + swing * 0.6, 4 + row * apart[1]]
      all.set([1 + row * 100 + column, look, x, y, x + 0.01, y, row % 2 ? 0.6 : 1, bits, (row * 3 + column) % 8, 10], at)
      at += size
    }))
    sim.creatures = all
    sim.creatureCount = columns.length * looks.length
    view.render(sim, 0, 1 / 60)
    // Copies are sent once a frame of the browser.
    await new Promise(requestAnimationFrame)
  }
}

/** The kinds of signs that the look has for each effect: what one creature with it has and one without hasn't. */
async function legend(game) {
  await game.ask(readSigns)
  const kindsOf = async (bits) => {
    await game.ask(chart, { columns: [bits], looks: [0], frames: 2 })
    return game.ask(() => window.signs().map(({ kind }) => kind))
  }
  const without = await kindsOf(0)
  const legend = {}
  for (const bit of EFFECTS) legend[bit] = (await kindsOf(bit)).filter((kind) => !without.includes(kind))
  const all = Object.values(legend).flat()
  assert.ok(Object.values(legend).every((kinds) => kinds.length > 0), `an effect can't be seen: ${JSON.stringify(legend)}`)
  assert.equal(new Set(all).size, all.length, `two effects have the same sign: ${JSON.stringify(legend)}`)
  return legend
}

export const afflictions = ({ OUT }) => ({
  /** A chart of the effects: columns are effects, rows creatures. */
  async effects(open) {
    const game = await open({ query: '?seed=5&difficulty=1' })
    const { page } = game
    await page.keyboard.press('t')
    await page.addStyleTag({ content: '#hud, #toast { visibility: hidden !important }' })
    for (const [end, width, height] of SIZES) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(100)
      await game.ask(chart, { columns: COLUMNS, looks: LOOKS, frames: 100 })
      await page.screenshot({ path: `${OUT}effects${end}.png` })
    }
    // The great ones have bigger shapes.
    await page.setViewportSize({ width: 1600, height: 900 })
    await page.waitForTimeout(100)
    await game.ask(chart, { columns: COLUMNS.filter((_, i) => i !== 8 && i !== 10), looks: [5, 6, 7], frames: 100, apart: [3.7, 9] })
    await page.screenshot({ path: `${OUT}effects-great.png` })
  },

  /** Real gems in a full maze: what the simulation says of each creature is what is drawn on it. */
  async afflicted(open) {
    const game = await open({ query: '?seed=5&difficulty=1' })
    const { page } = game
    const signs = await legend(game)
    const stage = (id) => game.ask(async ([id, put, settle, great, signs]) => {
      const { dev, sim, game, command, advance, view } = window.gemtd
      view.loop(null)
      await new Promise(requestAnimationFrame)
      dev.openScenario(id)
      dev.send(settle)
      const with_ = (test) => sim.kinds.findLastIndex((kind, i) => i < 79 && test(kind))
      const kinds = [with_((k) => k.slow > 0 && k.poison > 0), with_((k) => k.burns), with_((k) => k.stunChance > 0), great, with_((k) => k.lifts), with_((k) => k.slow > 0 && k.poison === 0)]
      const rocks = [...game.cells].flatMap((cell, i) => ((cell & 63) === 1 ? [i] : [])).filter((_, i) => i % 6 === 0)
      rocks.forEach((cell, i) => dev.send(put, cell, kinds[i % kinds.length]))
      command(window.gemtd.Command.Start)
      const seen = new Map()
      const wrong = new Set()
      let best = 0
      for (let i = 0; i < 1500 && game.state.phase === 3; i++) {
        advance(1)
        view.render(sim, 1, 1 / 42)
        const drawn = window.signs().map(({ kind }) => kind)
        let all = 0
        for (const [bit, kinds] of Object.entries(signs)) {
          let count = 0
          for (let j = 0; j < sim.creatureCount; j++) count += Number((sim.creatures[j * 10 + 7] & bit) !== 0)
          if (count > 0) seen.set(bit, (seen.get(bit) ?? 0) + count)
          all += count
          for (const kind of kinds) {
            const shown = drawn.filter((one) => one === kind).length
            if (shown !== count) wrong.add(`${count} creatures have effect ${bit} and ${shown} the sign ${kind}`)
          }
        }
        best = Math.max(best, all)
        if (i % 20 === 0) await new Promise(requestAnimationFrame)
        if (all >= sim.creatureCount * 2 && all >= 16) break
      }
      view.render(sim, 1, 0)
      return { seen: Object.fromEntries(seen), wrong: [...wrong], best, creatures: sim.creatureCount }
    }, [id, Dev.Put, Dev.Settle, GREAT_DIAMOND, signs])
    for (const id of ['spiral', 'horde']) {
      const said = await stage(id)
      console.log(`     ${id}: ${JSON.stringify(said)}`)
      assert.deepEqual(said.wrong, [], 'signs and effects differ')
      for (const bit of [SLOW, POISON, BURN, WEAK]) assert.ok(said.seen[bit] > 0, `nothing had effect ${bit}`)
      await page.screenshot({ path: `${OUT}afflicted-${id}.png` })
      await game.ask(async () => {
        const { sim, view } = window.gemtd
        const at = Math.floor(sim.creatureCount / 2) * 10
        view.lookAt(sim.creatures[at + 4] - 19.5, sim.creatures[at + 5] - 15.5)
        view.zoom(0.45)
        await new Promise(requestAnimationFrame)
        view.render(sim, 1, 0)
      })
      await page.screenshot({ path: `${OUT}afflicted-${id}-close.png` })
    }
    assert.equal((await game.state()).phase, PHASE.WAVE)

    // Who wants less motion gets all of them too.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.reload()
    await page.waitForFunction(() => window.gemtd)
    await page.addStyleTag({ content: '#hud, #toast { visibility: hidden !important }' })
    await game.ask(readSigns)
    await game.ask(chart, { columns: COLUMNS, looks: LOOKS, frames: 30 })
    await page.screenshot({ path: `${OUT}effects-still.png` })
    const drawn = await game.ask(() => window.signs().map(({ kind }) => kind))
    for (const bit of EFFECTS) for (const kind of signs[bit]) assert.equal(drawn.filter((one) => one === kind).length, COLUMNS.filter((bits) => bits & bit).length * LOOKS.length, `signs of effect ${bit}`)
  },
})
