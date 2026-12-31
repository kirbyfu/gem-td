// Where the tiles of the board lie in the world: a tile is 1 wide, and the middle of the board is at 0, 0.
import { COLUMNS, middle, ROWS } from './sim'

export const worldX = (column: number): number => column - (COLUMNS - 1) / 2
export const worldZ = (row: number): number => row - (ROWS - 1) / 2

/** The straight walk from stop to stop, tile by tile: what every maze is planned round. A tile where two legs cross is in it twice, and so is a stop. */
export function walk(stops: readonly number[]): { x: number; y: number; across: boolean }[] {
  const tiles: { x: number; y: number; across: boolean }[] = []
  for (let leg = 0; leg + 1 < stops.length; leg++) {
    let [x, y] = middle(stops[leg]!)
    const [toX, toY] = middle(stops[leg + 1]!)
    const across = y === toY
    tiles.push({ x, y, across })
    while (x !== toX || y !== toY) {
      x += Math.sign(toX - x)
      y += Math.sign(toY - y)
      tiles.push({ x, y, across })
    }
  }
  return tiles
}
