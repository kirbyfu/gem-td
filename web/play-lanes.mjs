// The board that mazes are planned on: the straight walk from stop to stop and the Ts of the waystones have to be seen in the ground.
import assert from 'node:assert/strict'

/** How bright each tile of the board is on the screen, or -1 where the page covers it or something stands on it. */
const tiles = async (game) => {
  const picture = (await game.page.screenshot()).toString('base64')
  return game.ask(async (picture) => {
    const { game, view } = window.gemtd
    const image = new Image()
    image.src = `data:image/png;base64,${picture}`
    await image.decode()
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
    const pen = canvas.getContext('2d')
    pen.drawImage(image, 0, 0)
    const { data } = pen.getImageData(0, 0, canvas.width, canvas.height)
    return Array.from({ length: 40 * 32 }, (_, i) => {
      const [x, y] = [i % 40, Math.floor(i / 40)]
      if ([0, 1, 80, 81].some((part) => game.cells[y * 160 + x * 2 + part] !== 0)) return -1
      let sum = 0
      for (let part = 0; part < 25; part++) {
        const at = view.projectTile(x + (part % 5 - 2) * 0.17, y + (Math.floor(part / 5) - 2) * 0.17)
        if (document.elementFromPoint(at.x, at.y)?.tagName !== 'CANVAS') return -1
        const pixel = (Math.round(at.y) * canvas.width + Math.round(at.x)) * 4
        sum += [0.2126, 0.7152, 0.0722].reduce((sum, share, k) => sum + share * (data[pixel + k] / 255) ** 2.2, 0)
      }
      return sum / 25
    })
  }, picture)
}

export const lanes = () => ({
  /** Without the route, on the empty board and in a maze, a tile of the walk is brighter than those beside it, and so is each of a T. */
  async lanes(open) {
    const game = await open({ query: '?seed=5&difficulty=0' })
    const { stops, terrain } = await game.ask(() => ({ stops: window.gemtd.sim.stops.map((cell) => [(cell % 80) / 2, Math.floor(cell / 80) / 2]), terrain: [...window.gemtd.sim.terrain()] }))
    const ground = (x, y) => terrain[y * 160 + x * 2]
    const walk = new Set(stops.slice(1).flatMap(([toX, toY], leg) => {
      const [x, y] = stops[leg]
      const long = Math.max(Math.abs(toX - x), Math.abs(toY - y))
      return Array.from({ length: long + 1 }, (_, i) => (y + (Math.sign(toY - y) * i)) * 40 + x + Math.sign(toX - x) * i)
    }))
    await game.page.keyboard.press('t')
    for (const scenario of ['', 'spiral']) {
      if (scenario) await game.open(scenario, true)
      await game.page.mouse.move(1595, 895)
      await game.page.waitForTimeout(900)
      await game.shot(scenario ? 'lanes-maze' : 'lanes')
      const bright = await tiles(game)
      // The gate and the hearth throw their own light.
      const lit = (x, y) => [stops[0], stops.at(-1)].some(([toX, toY]) => Math.hypot(toX - x, toY - y) < 5)
      const free = (tile) => bright[tile] >= 0 && ground(tile % 40, Math.floor(tile / 40)) === 0 && !walk.has(tile)
      let seen = 0
      for (let tile = 0; tile < bright.length; tile++) {
        const [x, y] = [tile % 40, Math.floor(tile / 40)]
        const stone = ground(x, y) === 2
        if (bright[tile] < 0 || ground(x, y) === 1 || lit(x, y) || !(stone || walk.has(tile))) continue
        const beside = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => (y + dy) * 40 + x + dx).filter(free)
        if (beside.length === 0) continue
        seen++
        for (const other of beside) assert.ok(bright[tile] > bright[other] * 1.4, `${stone ? 'waystone' : 'lane'} at ${x}, ${y} is hard to tell from the ground: ${bright[tile].toFixed(3)} and ${bright[other].toFixed(3)}`)
      }
      assert.ok(seen > (scenario ? 40 : 80), `only ${seen} tiles could be looked at`)
    }
  },
})
