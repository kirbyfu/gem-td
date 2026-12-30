// What creatures suffer from: each effect alone and together, as the game draws it from the usual distance, and real gems
// that cause them.
import assert from 'node:assert/strict'
import { Dev, PHASE } from './page.mjs'

const [SLOW, POISON, BURN, STUN, WEAK, MARKED, LIFTED] = [1, 2, 4, 8, 16, 32, 64]
/** Whoever is near it takes more damage. */
const GREAT_DIAMOND = 17
/** What the columns of the chart have. */
const COLUMNS = [0, SLOW, POISON, BURN, STUN, WEAK, LIFTED, MARKED, SLOW | POISON, SLOW | POISON | BURN, SLOW | BURN | STUN, SLOW | POISON | BURN | STUN | WEAK]
/** Looks in the rows: walker, runner, heavy, mite, glider. */
const LOOKS = [0, 1, 2, 3, 4]
const SIZES = [['', 1600, 900], ['-1440', 2560, 1440], ['-720', 1280, 720]]

/** Puts creatures of our own making in the buffer that the page draws, walking a little, and draws for so many frames. */
const chart = async ({ columns, looks, apart = [3, 5], plate, frames, beads, size = 10 }) => {
  const { sim, view } = window.gemtd
  view.renderer.setAnimationLoop(null)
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
      all.set([1 + row * 100 + column, look, x, y, x + 0.01, y, row % 2 ? 0.6 : 1, bits, plate < 0 ? (row * 3 + column) % 8 : plate, 10], at)
      at += size
    }))
    sim.creatures = all
    sim.creatureCount = columns.length * looks.length
    view.creatures.bars.mesh.material.visible = beads
    view.render(sim, 0, 1 / 60)
    // Copies are sent once a frame of the browser.
    await new Promise(requestAnimationFrame)
  }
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
      for (const [name, plate, beads] of [['bare', 7, false], ['colours', -1, true]]) {
        await game.ask(chart, { columns: COLUMNS, looks: LOOKS, plate, frames: 100, beads })
        await page.screenshot({ path: `${OUT}effects-${name}${end}.png` })
      }
    }
    // The great ones have bigger shapes.
    await page.setViewportSize({ width: 1600, height: 900 })
    await page.waitForTimeout(100)
    await game.ask(chart, { columns: COLUMNS.filter((_, i) => i !== 8 && i !== 10), looks: [5, 6, 7], plate: -1, frames: 100, beads: true, apart: [3.7, 9] })
    await page.screenshot({ path: `${OUT}effects-great.png` })
  },

  /** Real gems in a full maze: what the simulation says of each creature is what is drawn on it. */
  async afflicted(open) {
    const game = await open()
    const { page } = game
    const stage = (id) => game.ask(async ([id, put, settle, great]) => {
      const { dev, sim, game, command, advance, view } = window.gemtd
      view.renderer.setAnimationLoop(null)
      await new Promise(requestAnimationFrame)
      dev.openScenario(id)
      dev.send(settle)
      const with_ = (test) => sim.kinds.findLastIndex((kind, i) => i < 79 && test(kind))
      const kinds = [with_((k) => k.slow > 0 && k.poison > 0), with_((k) => k.burns), with_((k) => k.stunChance > 0), great, with_((k) => k.lifts), with_((k) => k.slow > 0 && k.poison === 0)]
      const rocks = [...game.cells].flatMap((cell, i) => ((cell & 63) === 1 ? [i] : [])).filter((_, i) => i % 6 === 0)
      rocks.forEach((cell, i) => dev.send(put, cell, kinds[i % kinds.length]))
      command(window.gemtd.Command.Start)
      const seen = new Map()
      const shapes = view.creatures.afflictions.shapes
      let wrong = 0
      let best = 0
      for (let i = 0; i < 1500 && game.state.phase === 3; i++) {
        advance(1)
        view.render(sim, 1, 1 / 42)
        let all = 0
        for (let j = 0; j < sim.creatureCount; j++) {
          const bits = sim.creatures[j * 10 + 7]
          for (let bit = 1; bit < 128; bit *= 2) if (bits & bit) (seen.set(bit, (seen.get(bit) ?? 0) + 1), all++)
        }
        // The wind waits until the creature is off the ground.
        if (shapes.n > all || shapes.n < all - sim.creatureCount) wrong++
        best = Math.max(best, all)
        if (i % 20 === 0) await new Promise(requestAnimationFrame)
        if (all >= sim.creatureCount * 2 && all >= 16) break
      }
      view.render(sim, 1, 0)
      return { seen: Object.fromEntries(seen), wrong, best, creatures: sim.creatureCount }
    }, [id, Dev.Put, Dev.Settle, GREAT_DIAMOND])
    for (const id of ['spiral', 'horde']) {
      const said = await stage(id)
      console.log(`     ${id}: ${JSON.stringify(said)}`)
      assert.equal(said.wrong, 0, 'shapes and effects differ')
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

    // For who wants less motion the shapes stand still, and all of them are there.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.reload()
    await page.waitForFunction(() => window.gemtd)
    await game.ask(() => window.gemtd.begin(5, 1))
    await page.addStyleTag({ content: '#hud, #toast { visibility: hidden !important }' })
    await game.ask(chart, { columns: COLUMNS, looks: LOOKS, plate: -1, frames: 30, beads: true })
    await page.screenshot({ path: `${OUT}effects-still.png` })
    const each = COLUMNS.reduce((sum, bits) => sum + [...bits.toString(2)].filter((bit) => bit === '1').length, 0)
    assert.equal(await game.ask(() => window.gemtd.view.creatures.afflictions.shapes.n), each * LOOKS.length)
  },
})
