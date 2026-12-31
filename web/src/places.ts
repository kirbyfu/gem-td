// Where the tiles of the board lie in the world: a tile is 1 wide, and the middle of the board is at 0, 0.
import { COLUMNS, ROWS } from './sim'

export const worldX = (column: number): number => column - (COLUMNS - 1) / 2
export const worldZ = (row: number): number => row - (ROWS - 1) / 2
