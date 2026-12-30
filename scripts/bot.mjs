// A simple player. It builds rings round two waystones, which every creature has to walk into and out of again,
// keeps the gem that adds most, makes specials when they are worth their gems, and spends its gold. In a run with slates
// it makes those it can and lays them where the most gems reach.
import { COMMAND, FIRST_SLATE, OPTION, PHASE, WIDTH, CELLS, NONE } from './sim.mjs'

/** Tiles of the waystones that get rings, the first one first. */
const CENTRES = [[31, 16], [15, 16]]
/** Rings, counted in tiles from the centre. The ones between them stay free to walk in. */
const RADII = [2, 4, 6]
/** Chance levels to buy before expensive upgrades. */
const LEVELS_FIRST = 4
const CHEAP_UPGRADE = 50
/** Kinds below are `type * QUALITIES + quality`. */
const QUALITIES = 6
const FIRST_SPECIAL = 48

const anchorAt = (x, y) => y * 2 * WIDTH + x * 2

/** The tiles of a ring, except the one that is its way through: left and right in turn, so that each ring has to be walked half round. */
function ring([cx, cy], radius, index) {
  const tiles = []
  const gapX = index % 2 === 0 ? cx - radius : cx + radius
  for (let y = cy - radius; y <= cy + radius; y++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) === radius && !(x === gapX && y === cy)) tiles.push([x, y])
    }
  }
  const angle = ([x, y]) => Math.atan2(y - cy, x - cx)
  return tiles.sort((a, b) => angle(a) - angle(b)).map(([x, y]) => anchorAt(x, y))
}

/** Where gems go, in order. */
export const PLAN = CENTRES.flatMap((centre) => RADII.flatMap((radius, i) => ring(centre, radius, i)))

const toCentre = (cell) => Math.hypot((cell % WIDTH) / 2 - CENTRES[0][0], Math.floor(cell / WIDTH) / 2 - CENTRES[0][1])
/** How far a cell is from where a plan has its best places. Another plan than the bot's own begins there. */
const toMiddle = (cell, plan) => (plan === PLAN ? toCentre(cell) : Math.hypot((cell % WIDTH) - (plan[0] % WIDTH), Math.floor(cell / WIDTH) - Math.floor(plan[0] / WIDTH)))

/** Places the next gem at the first free place of the plan, then on rocks from the middle outwards. Answers the anchor. */
export function placeNext(run, plan) {
  const cells = run.cells().slice()
  const free = plan.filter((cell) => (cells[cell] & 15) === 0)
  const rocks = plan.filter((cell) => (cells[cell] & 63) === 1)
  rocks.sort((a, b) => toMiddle(a, plan) - toMiddle(b, plan))
  for (const cell of [...free, ...rocks]) if (run.command(COMMAND.PLACE, cell) === 0) return cell
  for (let cell = 0; cell < CELLS; cell++) if (run.command(COMMAND.PLACE, cell) === 0) return cell
  throw new Error('no room for a gem')
}

/** How much a tower is worth, from its columns alone (listed at `sim_kind` in sim/exports.blood). */
export function worth(k) {
  const attacks = k[2] > 0 ? 1 / k[2] : 0
  const several = Math.min(k[7], 5) * 0.7 + 0.3 + Math.min(Math.max(k[8], k[51] * 0.7), 3) * 0.8
  const hit = ((k[0] + k[1]) / 2) * attacks * (1 + k[15] * (k[16] - 1)) * several
  const links = [0, 1, 2, 3].reduce((sum, i) => sum + (k[61 + 2 * i] + k[62 + 2 * i]) / 2, 0)
  // A chain that starts at its target comes once an attack, others from everything that is hit.
  const chains = links * k[57] * attacks * (k[58] === 1 ? 1 : Math.min(k[7], 5) * 0.7 + 0.3)
  const lasting = k[14] * 3 + k[12] * 0.7 + k[53] * 3 + k[20] * k[19] * attacks * (1 + k[21] * 0.5)
  const reach = Math.min(k[3], 9) / 5
  const sees = k[4] === 3 ? 1 : k[4] === 1 ? 0.8 : 0.3
  return (hit + chains + lasting) * reach * sees * (1 + k[9] * 0.8 + k[17] * 2 + k[22] * 1.5 + k[23] * 2 + k[25] * 2 + k[27] * 2)
}

const tables = new WeakMap()
/** Worth by kind, and the recipes. */
function tablesOf(sim) {
  if (!tables.has(sim)) tables.set(sim, { worths: Array.from({ length: FIRST_SLATE }, (_, kind) => worth(sim.kind(kind))), recipes: sim.recipes() })
  return tables.get(sim)
}

/** What a gem adds to recipes whose other gems are partly there. */
function promise({ worths, recipes }, state, kind) {
  let best = 0
  recipes.forEach(({ result, from, types, quality }, number) => {
    if (types > 0) {
      const type = Math.floor(kind / QUALITIES)
      if (kind >= FIRST_SPECIAL || kind % QUALITIES !== quality || state[number] & (256 << type)) return
      const have = 1 + [...Array(8).keys()].filter((i) => state[number] & (256 << i)).length
      if (have <= types) best = Math.max(best, worths[result] * 0.3 * (have / types) ** 2)
      return
    }
    const at = from.indexOf(kind)
    if (at < 0 || state[number] & (1 << at)) return
    let have = 1
    for (let i = 0; i < from.length; i++) if (state[number] & (1 << i)) have++
    best = Math.max(best, worths[result] * 0.3 * (have / from.length) ** 2)
  })
  return best
}

/** Slates of a kind that are worth the gem that could be kept instead. */
const MOST_ALIKE = 2
const withSlates = (run) => (run.state().extras & OPTION.SLATES) !== 0

/** Makes a slate of drafted gems if there is one worth it, and says so. */
function makeSlate(run, drafted) {
  const have = run.towers().map((tower) => tower.kind)
  const offer = drafted.flatMap((cell) => run.offers([cell])).find(({ command, result }) => command === COMMAND.SLATE && have.filter((kind) => kind === result).length < MOST_ALIKE)
  if (!offer) return false
  if (run.make(COMMAND.SLATE, offer.used, offer.arg) !== 0) throw new Error("the bot's slate was refused")
  return true
}

/** Combines slates that lie on the board, then lays those that can still move on the part of the route that most gems reach. */
function laySlates(run) {
  for (let again = true; again;) {
    again = false
    for (const { cell } of run.towers().filter((tower) => tower.kind >= FIRST_SLATE && tower.ready)) {
      const offer = run.offers([cell]).find((one) => one.command === COMMAND.SLATE)
      if (!offer) continue
      run.make(COMMAND.SLATE, offer.used, offer.arg)
      again = true
      break
    }
  }
  for (const { cell, kind } of run.towers().filter((tower) => tower.kind >= FIRST_SLATE && tower.moves > 0)) {
    const laid = run.towers().filter((tower) => tower.kind >= FIRST_SLATE).map((tower) => tower.cell)
    const { points } = run.route()
    const coverage = run.coverage().slice()
    const apart = (a, b) => Math.max(Math.abs((a % WIDTH) - (b % WIDTH)), Math.abs(Math.floor(a / WIDTH) - Math.floor(b / WIDTH)))
    const best = points.map((point, i) => [point, coverage[i]]).filter(([point, reach]) => point < CELLS && reach > 0).sort((a, b) => b[1] - a[1])
      .find(([point]) => laid.every((other) => apart(other, point) >= 2) && run.lay(kind, point, cell) === 0)
    if (best) run.command(COMMAND.MOVE, cell, best[0])
  }
}

/** Kinds on the board that count as towers. */
const stock = (run) => new Set(run.towers().map((tower) => tower.kind))

/** Settles the draft with whatever is worth most now. */
function choose(run, sim, drafted) {
  const t = tablesOf(sim)
  const cells = run.cells().slice()
  const early = run.state().wave < 2
  const have = stock(run)
  // Recipe bits count drafted gems too, but of those only one stays.
  const kept = t.recipes.map(({ from, types, quality }) => types > 0
    ? [...Array(8).keys()].reduce((bits, type) => bits | (have.has(type * QUALITIES + quality) ? 256 << type : 0), 0)
    : from.reduce((bits, kind, i) => bits | (have.has(kind) ? 1 << i : 0), 0))
  let best = { score: -1 }
  const consider = (score, ...command) => { if (score > best.score) best = { score, command } }
  for (const cell of drafted) {
    const kind = (cells[cell] >> 8) & 255
    const options = run.options(cell)
    // Nothing flies before wave 4.
    const value = (k) => (early && sim.kind(k)[4] === 2 ? 0 : t.worths[k] + promise(t, kept, k))
    consider(value(kind), COMMAND.KEEP, cell)
    if (options.combine !== NONE) consider(value(options.combine), COMMAND.COMBINE, cell)
    for (const number of options.recipes) consider(gain(t, number) + 1, COMMAND.SPECIAL, cell, number)
  }
  const code = run.command(...best.command)
  if (code !== 0) throw new Error(`the bot's choice was refused: ${best.command} gave ${code}`)
}

/** What a special is worth beyond the gems it uses up. Drafted ones would have been lost anyway, so this is careful. */
const gain = ({ worths, recipes }, number) => {
  const { result, from, types, quality } = recipes[number]
  // Of any types, the average one.
  const some = types / 8 * [...Array(8).keys()].reduce((sum, type) => sum + (types > 0 ? worths[type * QUALITIES + quality] : 0), 0)
  return worths[result] - (from.reduce((sum, kind) => sum + worths[kind], 0) + some) * 0.4
}

/** Makes the specials that towers alone allow, each at the gem nearest to the middle. */
function craft(run, sim, plan) {
  const t = tablesOf(sim)
  for (let again = true; again;) {
    again = false
    const towers = run.towers().sort((a, b) => toMiddle(a.cell, plan) - toMiddle(b.cell, plan))
    for (const { cell } of towers) {
      const number = run.options(cell).recipes.find((n) => gain(t, n) > 0)
      if (number === undefined) continue
      run.command(COMMAND.SPECIAL, cell, number)
      again = true
      break
    }
  }
}

function spend(run) {
  for (;;) {
    const { gold, level, levelPrice } = run.state()
    const upgrades = run.towers().map(({ cell }) => ({ cell, ...run.options(cell) })).filter((o) => o.upgrade !== NONE).sort((a, b) => a.price - b.price)
    const next = upgrades[0]
    if (next && next.price <= gold && (next.price <= CHEAP_UPGRADE || level >= LEVELS_FIRST)) run.command(COMMAND.UPGRADE, next.cell)
    else if (levelPrice > 0 && levelPrice <= gold && !(next && level >= LEVELS_FIRST)) run.command(COMMAND.RAISE_CHANCES)
    else return
  }
}

/** Another `plan` than the bot's own lists anchors from the middle outwards. */
export function playRound(run, sim, plan = PLAN) {
  spend(run)
  const drafted = []
  while (run.state().phase === PHASE.DRAFT) drafted.push(placeNext(run, plan))
  const slates = withSlates(run)
  // Not before there are a few gems for the creatures to be held up in front of.
  if (!(slates && run.towers().length >= 4 && makeSlate(run, drafted))) choose(run, sim, drafted)
  if (slates) laySlates(run)
  craft(run, sim, plan)
  spend(run)
  run.command(COMMAND.START)
}

/** Plays until the run is over or wave `last` is. `log` gets the state after every wave. */
export function playGame(run, sim, log = () => {}, last = Infinity, plan = PLAN) {
  for (;;) {
    playRound(run, sim, plan)
    let state = run.state()
    while (state.phase === PHASE.WAVE) {
      run.tick(30)
      state = run.state()
    }
    log(state)
    if (state.phase >= PHASE.OVER || state.wave >= last) return state
  }
}
