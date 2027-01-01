// The basic gems as black shapes on a plain ground, and how much the shapes of types and qualities differ.
const [TYPES, TIERS, GRID, SPAN] = [8, 6, 60, 2]

/** Turns the gems black and hides all else. In Nexus the gems are the sculptures alone, in Jeweller the stones with their settings but not the plates under them. */
export const blacken = (game) => game.ask(() => {
  const { picture } = window.gemtd
  const { scene } = picture.studio ?? picture
  const { group, batches } = picture.towers
  const crystals = [...batches].filter(([name]) => /^\d/.test(name)).map(([, { mesh }]) => mesh)
  const plates = new Set([...batches].filter(([name]) => name.startsWith('base')).map(([, { mesh }]) => mesh))
  const gems = new Set(crystals.length ? crystals : group.children.filter((one) => !plates.has(one)))
  const hide = (one) => { if (!gems.has(one)) one.layers.set(9) }
  for (const one of scene.children) if (one !== group) one.traverse(hide)
  for (const one of group.children) if (!gems.has(one)) one.traverse(hide)
  for (const top of gems) top.traverse(({ material }) => {
    if (!material) return
    material.onBeforeCompile = (made) => { made.fragmentShader = 'void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); }' }
    material.customProgramCacheKey = () => 'silhouette'
    material.needsUpdate = true
  })
  if (scene.background) scene.background.setRGB(0.6, 0.6, 0.6)
  else {
    const { renderer } = picture
    const clear = renderer.setClearColor.bind(renderer)
    renderer.setClearColor = () => clear(0xcccccc, 1)
  }
})

/** How much of each spot round its tile every gem on the board covers, by kind, two tiles wide. */
export async function shapes(game) {
  const picture = (await game.page.screenshot()).toString('base64')
  return game.ask(async ([picture, GRID, SPAN]) => {
    const { view } = window.gemtd
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${picture}`)).blob())
    const canvas = new OffscreenCanvas(GRID, GRID).getContext('2d', { willReadFrequently: true })
    canvas.imageSmoothingQuality = 'high'
    return Object.fromEntries(view.pieces.map(({ anchor, kind }) => {
      const at = view.project(anchor)
      const wide = (view.project(anchor + 2).x - at.x) * SPAN
      canvas.drawImage(image, at.x - wide / 2, at.y - wide * 0.64, wide, wide, 0, 0, GRID, GRID)
      const { data } = canvas.getImageData(0, 0, GRID, GRID)
      const light = Array.from({ length: GRID * GRID }, (_, i) => data[i * 4])
      const ground = light.toSorted((a, b) => b - a)[GRID * 6]
      return [kind, light.map((value) => Math.min(1, Math.max(0, 1.08 - (value / ground) * 1.12)))]
    }))
  }, [picture, GRID, SPAN])
}

const sum = (list) => list.reduce((all, one) => all + one, 0)
/** The share of what two shapes cover together that only one of them covers. */
const apart = (a, b) => sum(a.map((one, i) => Math.abs(one - b[i]))) / sum(a.map((one, i) => Math.max(one, b[i])))
/** The same shape at a size and a place that all have in common, so that one that is only larger or elsewhere counts as equal. */
function levelled(shape) {
  const all = sum(shape)
  const [x, y] = [sum(shape.map((one, i) => one * (i % GRID))) / all, sum(shape.map((one, i) => one * Math.floor(i / GRID))) / all]
  const step = Math.sqrt(all) / 16
  return shape.map((_, i) => shape[Math.round(y + (Math.floor(i / GRID) - GRID / 2) * step) * GRID + Math.round(x + ((i % GRID) - GRID / 2) * step)] ?? 0)
}
const round = (value) => Math.round(value * 100) / 100

/**
 * What the shapes say: the area of each quality in tiles on average, the least step from one to the next within a type in area
 * and in height, and the least difference of two qualities of a type, as they stand and `levelled`, for neighbours and for any
 * two. `types` is the least difference of two gems of different types, of any quality.
 */
export function compare(all) {
  const area = (kind) => sum(all[kind]) * (SPAN / GRID) ** 2
  const height = (kind) => {
    // To a part of a row: the topmost and the lowest one count by how full they are.
    const rows = Array.from({ length: GRID }, (_, y) => Math.min(1, Math.max(...all[kind].slice(y * GRID, y * GRID + GRID))))
    const [top, end] = [rows.findIndex((one) => one > 0.15), rows.findLastIndex((one) => one > 0.15)]
    return (end - top - 1 + rows[top] + rows[end]) * (SPAN / GRID)
  }
  const even = Object.fromEntries(Object.entries(all).map(([kind, shape]) => [kind, levelled(shape)]))
  const pairs = []
  const steps = []
  for (let type = 0; type < TYPES; type++) for (let low = 0; low < TIERS; low++) for (let high = low + 1; high < TIERS; high++) {
    const [a, b] = [type * TIERS + low, type * TIERS + high]
    pairs.push({ type, low, high, stands: round(apart(all[a], all[b])), form: round(apart(even[a], even[b])) })
    if (high === low + 1) steps.push({ type, low, step: round(area(b) / area(a)), rise: round(height(b) - height(a)) })
  }
  const others = []
  for (let a = 0; a < TYPES * TIERS; a++) for (let b = a + 1; b < TYPES * TIERS; b++) {
    if (Math.floor(a / TIERS) !== Math.floor(b / TIERS)) others.push({ a, b, stands: round(apart(all[a], all[b])), form: round(apart(even[a], even[b])) })
  }
  const least = (list, by) => list.toSorted((a, b) => a[by] - b[by])[0]
  const next = pairs.filter(({ low, high }) => high === low + 1)
  return {
    areas: Array.from({ length: TIERS }, (_, tier) => round(sum(Array.from({ length: TYPES }, (_, type) => area(type * TIERS + tier))) / TYPES)),
    step: least(steps, 'step'), rise: least(steps, 'rise'), types: least(others, 'stands'), typesForm: least(others, 'form'), next: least(next, 'stands'), any: least(pairs, 'stands'), nextForm: least(next, 'form'), anyForm: least(pairs, 'form'), pairs, steps,
  }
}
