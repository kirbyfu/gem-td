// Generates and checks the two beginner maze templates (Spiral and Zigzag) against the simulation, then writes web/src/mazes.ts.
// Both encapsulate waystones 1 (15,4), 3 (31,16) and 5 (23,4), forcing six of the eight legs through the maze.
// Half-tile corridors (pitch 3 cells = 1.5 tiles) are used because whole-tile ones (pitch 4) fall short of the 778.6-tile
// yardstick at 150 pieces (Spiral pitch 4 maxes out at 654.2 tiles; Zigzag pitch 4 reaches 761.6).
// Usage: node scripts/mazes.mjs [--check]
import { writeFileSync } from 'node:fs'
import { COMMAND, load, NONE, WIDTH } from './sim.mjs'
import { SPIRAL as OLD_SPIRAL } from './spiral.mjs'

const MARKS = [25, 50, 75, 100, 150, 200]
const DEV_SETTLE = 108

/** Places solid, gap-free straight walls of 2x2 pieces along polylines of cell anchors. */
function buildWalls(segments) {
  const anchors = []
  const taken = new Set()
  const canPut = (x, y) => {
    if (x < 0 || y < 0 || x > 78 || y > 62) return false
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) if (taken.has((y + dy) * WIDTH + (x + dx))) return false
    return true
  }
  const put = (x, y) => {
    if (!canPut(x, y)) return false
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) taken.add((y + dy) * WIDTH + (x + dx))
    anchors.push(y * WIDTH + x)
    return true
  }
  for (const seg of segments) {
    for (let i = 0; i < seg.length; i++) {
      if (i === 0) {
        put(...seg[0])
        continue
      }
      const [[x, y], [toX, toY]] = [seg[i - 1], seg[i]]
      const [dx, dy] = [Math.sign(toX - x), Math.sign(toY - y)]
      const far = Math.abs(toX - x) + Math.abs(toY - y)
      for (let at = 2; at <= far; at += 2) put(x + dx * at, y + dy * at)
      if (far % 2 === 1) put(toX, toY)
    }
  }
  return anchors
}

/** Double-walled spiral built from the outer capsule inward, then wrapping one more outer turn past 150 pieces. */
const SPIRAL_WALLS = [
  // Capsule roof below waystones 1 & 5 (from the middle outward so wave 1 stands centrally), then left wall to the top edge.
  [[46, 15], [28, 15]],
  [[26, 14], [26, 0]],
  [[48, 15], [58, 15]],
  // Right and bottom capsule: separates waystone 4, wraps waystone 3, and closes the bottom.
  [[58, 0], [58, 12], [66, 12]],
  [[66, 14], [66, 38]],
  [[64, 39], [38, 39]],
  // Outer ring of the spiral (wall A right & bottom, wall B left & top).
  [[58, 17], [58, 35]],
  [[56, 36], [40, 36]],
  [[37, 37], [37, 19]],
  [[39, 18], [55, 18]],
  // Second ring inward.
  [[55, 20], [55, 32]],
  [[53, 33], [43, 33]],
  [[40, 34], [40, 22]],
  [[42, 21], [52, 21]],
  // Inner core with exact half-tile turns.
  [[52, 23], [52, 29]],
  [[50, 30], [48, 30]],
  [[46, 29], [46, 27]],
  [[43, 31], [43, 25]],
  [[45, 24], [47, 24]],
  [[49, 25], [49, 27]],
  // Outer spiral wrap (pieces 142..209) continuing cleanly down the left, under the bottom, and up the right past waystone 4.
  [[34, 17], [34, 41]],
  [[36, 42], [69, 42]],
  [[69, 40], [69, 4]],
  [[66, 10], [66, 2]],
  [[68, 1], [72, 1]],
  [[72, 3], [72, 21]],
]

/** Vertical zigzag encapsulating waystones 1, 3 and 5, adding teeth from right to left and extending above waystone 2. */
const ZIGZAG_WALLS = [
  // Roof under waystones 1 & 5 (from the middle outward) and left wall to the top edge.
  [[46, 12], [26, 12], [26, 0]],
  [[48, 12], [55, 12]],
  // Right barrier separating waystone 4, wrapping waystone 3, and starting the floor.
  [[58, 0], [58, 12], [66, 12], [66, 43], [52, 43]],
  // Main vertical teeth across the central arena (pitch 3, exact half-tile U-turns at y=14 and y=42).
  [[55, 14], [55, 40]],
  [[52, 41], [52, 15]],
  [[50, 43], [46, 43]],
  [[49, 14], [49, 40]],
  [[46, 41], [46, 15]],
  [[44, 43], [40, 43]],
  [[43, 14], [43, 40]],
  [[40, 41], [40, 15]],
  [[38, 43], [34, 43]],
  [[37, 14], [37, 40]],
  [[34, 41], [34, 15]],
  // Continuation left above waystone 2 (y=12..27) past 200 pieces.
  [[32, 27], [28, 27]],
  [[31, 14], [31, 24]],
  [[28, 25], [28, 15]],
  [[26, 27], [22, 27]],
  [[24, 12], [22, 12]],
  [[25, 14], [25, 24]],
  [[22, 25], [22, 15]],
  [[20, 27], [16, 27]],
  [[20, 12], [16, 12]],
  [[19, 14], [19, 24]],
  [[16, 25], [16, 15]],
]

export const GUIDE_SPIRAL = buildWalls(SPIRAL_WALLS)
export const GUIDE_ZIGZAG = buildWalls(ZIGZAG_WALLS)

/** Verifies every anchor can be placed in order via real draft placements without ever closing a leg, and records milestone lengths. */
function check(sim, name, anchors) {
  const run = sim.start(1)
  const lengths = {}
  let inHand = 0
  for (let i = 0; i < anchors.length; i++) {
    const anchor = anchors[i]
    if (inHand === 5) {
      // Turn the five placed gems into rocks and start the next draft.
      if (run.dev(DEV_SETTLE) !== 0) throw new Error(`${name}: settle failed at ${i}`)
      if (run.dev(101, 0, Math.min(52, Math.floor(i / 5) + 1)) !== 0) throw new Error(`${name}: next draft failed at ${i}`)
      inHand = 0
    }
    const code = run.command(COMMAND.PLACE, anchor)
    if (code !== 0) {
      run.free()
      throw new Error(`${name}: anchor #${i + 1} (${anchor % WIDTH},${Math.floor(anchor / WIDTH)}) refused with code ${code}`)
    }
    inHand++
    const count = i + 1
    if (MARKS.includes(count) || count === anchors.length) lengths[count] = +(run.route().length / 10).toFixed(1)
  }
  run.free()
  return lengths
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const sim = await load()
  const rows = [
    ['Old spiral', OLD_SPIRAL, check(sim, 'Old spiral', OLD_SPIRAL)],
    ['Spiral', GUIDE_SPIRAL, check(sim, 'Spiral', GUIDE_SPIRAL)],
    ['Zigzag', GUIDE_ZIGZAG, check(sim, 'Zigzag', GUIDE_ZIGZAG)],
  ]
  const header = ['Template', 'Pieces', ...MARKS.map(String)].map((s, i) => (i === 0 ? s.padEnd(12) : s.padStart(7))).join(' ')
  console.log(header)
  for (const [name, list, len] of rows) {
    console.log([name.padEnd(12), String(list.length).padStart(7), ...MARKS.map((m) => (len[m] !== undefined ? len[m].toFixed(1) : '–').padStart(7))].join(' '))
  }
  if (!process.argv.includes('--check')) {
    const out = new URL('../web/src/mazes.ts', import.meta.url)
    const fmt = (list) => {
      const lines = []
      for (let i = 0; i < list.length; i += 16) lines.push('      ' + list.slice(i, i + 16).join(', ') + ',')
      return lines.join('\n')
    }
    const source = `// Maze templates generated and checked against the simulation by scripts/mazes.mjs.
// Each template encapsulates waystones 1, 3 and 5 with solid walls and half-tile corridors so six legs walk the maze.

export type GuideId = 'spiral' | 'zigzag'
export type GuideMode = 'off' | GuideId

export interface MazeTemplate {
  id: GuideId
  name: string
  about: string
  /** Anchors (y * 80 + x) in the order to build them. */
  anchors: readonly number[]
}

export const MAZES: readonly MazeTemplate[] = [
  {
    id: 'spiral',
    name: 'Spiral',
    about: 'Winds round waystones 1, 3 and 5 from the outside in',
    anchors: [
${fmt(GUIDE_SPIRAL)}
    ],
  },
  {
    id: 'zigzag',
    name: 'Zigzag',
    about: 'Switches back and forth inside waystones 1, 3 and 5',
    anchors: [
${fmt(GUIDE_ZIGZAG)}
    ],
  },
]
`
    writeFileSync(out, source)
    console.log(`\nWrote ${out.pathname}`)
  }
}
