// A maze like those that players build in late games: a spiral with a way in and a way out, and walls that force most
// legs through it. Its corridors are half a tile wide, so many of its gems stand at half-tile offsets.
import { WIDTH } from './sim.mjs'

/** The middle of the spiral, in cells. A wall is two cells wide and the gap to the next one, so the walls lie three apart. */
const [CX, CY] = [46, 28]
const PITCH = 3

/** Corners of each wall in cells. The first two wind round each other from the middle outwards. */
const WALLS = [
  // Half squares above, and below others that lie one wall to the right.
  [[0, 0], [0, 1], [2, 1], [2, -2], [-2, -2], [-2, 3], [4, 3], [4, -4], [-4, -4], [-4, 0]],
  [[1, 0], [1, -1], [-1, -1], [-1, 2], [3, 2], [3, -3], [-3, -3], [-3, 4]],
].map((wall) => wall.map(([x, y]) => [CX + x * PITCH, CY + y * PITCH]))
// On to the right below waystone 3 and up round it, and from the upper left corner to the edge.
const BELOW = CY + 4 * PITCH
WALLS.push([[CX - 3 * PITCH, BELOW], [66, BELOW], [66, 12], [58, 12], [58, 0]], [[CX - 4 * PITCH, 16], [26, 16], [26, 0]])

/** The same with corridors a whole tile wide, which slates fit in, and a winding less. */
const WIDE = 4
const WIDE_WALLS = [
  [[0, 0], [0, 1], [2, 1], [2, -2], [-2, -2], [-2, 1]],
  [[1, 0], [1, -1], [-1, -1], [-1, 2], [3, 2]],
].map((wall) => wall.map(([x, y]) => [CX + x * WIDE, CY + y * WIDE]))
WIDE_WALLS.push([[CX + 3 * WIDE, CY + 2 * WIDE], [66, CY + 2 * WIDE], [66, 12], [58, 12], [58, 0]], [[CX - 2 * WIDE, CY - 2 * WIDE], [26, CY - 2 * WIDE], [26, 0]])

/** Loose ends and corners that the route doesn't need: gems that touch at a corner close the gap between them. */
const SPARE = [[34, 16], [34, 28], [66, 12], [58, 12], [26, 16]].map(([x, y]) => y * WIDTH + x)

/** Anchors of the gems for some walls, in their order. */
function along(walls) {
  const anchors = []
  const taken = new Set()
  const put = (x, y) => {
    const cells = [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]].map(([x, y]) => y * WIDTH + x)
    if (x < 0 || y < 0 || cells.some((cell) => taken.has(cell))) return
    for (const cell of cells) taken.add(cell)
    anchors.push(cells[0])
  }
  for (const wall of walls) {
    put(...wall[0])
    for (let i = 1; i < wall.length; i++) {
      const [[x, y], [toX, toY]] = [wall[i - 1], wall[i]]
      const [dx, dy] = [Math.sign(toX - x), Math.sign(toY - y)]
      const far = Math.abs(toX - x) + Math.abs(toY - y)
      // An odd way ends half on the corner. The next wall still touches it there.
      for (let at = 2; at <= far; at += 2) put(x + dx * at, y + dy * at)
    }
  }
  return anchors
}

/** Where gems go, the middle first. The first 145 do it, which is all there is by wave 30. */
export const SPIRAL = [...along(WALLS).filter((cell) => !SPARE.includes(cell)), ...SPARE]
/** The same for the wide one. */
export const WIDE_SPIRAL = along(WIDE_WALLS)
