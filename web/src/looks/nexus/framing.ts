// What the picture and the page have to agree on.
import type { Framing, Look } from '../../look'

/** How much bigger the page is in a large window: the steps of large.css. */
const STEPS = [[3840, 2.4], [3200, 2], [2880, 1.8], [2560, 1.6], [2240, 1.4], [1920, 1.2]] as const
const scaleOf = (width: number, height: number): number => STEPS.find(([least]) => width >= least && height >= (least * 9) / 16)?.[1] ?? 1

/** An upright phone has a strip at the top and a sheet at the bottom: the sums of phone.css. */
const STRIP = 254
const FOOT = 36
const LEAST_SHEET = 190
/** About how much wider than high the board is on the screen. */
const SHAPE = 1.58

function insets(width: number, height: number): ReturnType<Framing['insets']> {
  if (width <= 700 && height >= width) return { left: 0, top: STRIP, right: 0, bottom: FOOT + Math.max(LEAST_SHEET, height - STRIP - FOOT - 0.72 * width) }
  const scale = scaleOf(width, height)
  const [column, bar, foot] = width <= 1020 ? [204, 48, 82] : width <= 1400 ? [224, 48, 82] : [254, 52, 96]
  const [left, top, bottom] = [column * scale, bar * scale, foot * scale]
  // The height sets the size of the board. What is over at the right the panel of a gem can have, up to its width.
  const over = width - left - (height - top - bottom) * SHAPE
  return { left, top, right: Math.max(12, Math.min(over, 270 * scale)), bottom }
}

export const framing: Framing = { fov: 38, tilt: 1.1, rim: 0.7, insets }
/** Seconds from the start of a combine or a special to its flash. Picture and sound land on them. */
export const flash: Look['flash'] = { combine: 0.3, special: 0.6 }
