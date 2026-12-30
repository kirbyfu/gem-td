// The parts of the board that never change.
import * as THREE from 'three/webgpu'
import { waystoneShape } from './shapes'
import { COLUMNS, LEGS, middle, ROWS, WIDTH } from './sim'

/** Height of a waystone. The route and the marks on the ground run just above it. */
export const TILE = 0.1

export const worldX = (column: number): number => column - (COLUMNS - 1) / 2
export const worldZ = (row: number): number => row - (ROWS - 1) / 2

/** A number on a dark disc, lying flat. */
function label(text: string, color: string): THREE.Mesh {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const pen = canvas.getContext('2d')!
  pen.fillStyle = '#0b101c'
  pen.beginPath()
  pen.arc(64, 64, 62, 0, Math.PI * 2)
  pen.fill()
  pen.fillStyle = color
  pen.font = '700 96px ui-sans-serif, system-ui, sans-serif'
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillText(text, 64, 70)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  )
}

/** The floor: where building is possible, and the straight walk between the stops. */
function groundTexture(terrain: Uint8Array, stops: readonly number[]): THREE.CanvasTexture {
  const size = 48
  const canvas = document.createElement('canvas')
  canvas.width = COLUMNS * size
  canvas.height = ROWS * size
  const pen = canvas.getContext('2d')!
  // Everything on the bare board is whole tiles: only gems go in between.
  const tiles = Array.from({ length: COLUMNS * ROWS }, (_, i) => ({ x: i % COLUMNS, y: Math.floor(i / COLUMNS) }))
  const kind = (x: number, y: number): number => terrain[y * 2 * WIDTH + x * 2]!
  const straight = new Set<number>()
  for (let leg = 0; leg < LEGS; leg++) {
    let [x, y] = middle(stops[leg]!)
    const [toX, toY] = middle(stops[leg + 1]!)
    while (x !== toX || y !== toY) {
      straight.add(y * COLUMNS + x)
      x += Math.sign(toX - x)
      y += Math.sign(toY - y)
    }
  }
  for (const { x, y } of tiles) {
    const shade = (x + y) % 2 === 0 ? 0 : 5
    const [red, green, blue] = kind(x, y) !== 0 ? [66, 62, 66] : straight.has(y * COLUMNS + x) ? [66, 78, 100] : [40, 50, 68]
    pen.fillStyle = `rgb(${red! + shade} ${green! + shade} ${blue! + shade})`
    pen.fillRect(x * size, y * size, size, size)
    pen.fillStyle = 'rgb(0 0 0 / 17%)'
    pen.fillRect((x + 0.5) * size - 1, y * size, 2, size)
    pen.fillRect(x * size, (y + 0.5) * size - 1, size, 2)
    pen.strokeStyle = 'rgb(0 0 0 / 30%)'
    pen.lineWidth = 2
    pen.strokeRect(x * size, y * size, size, size)
  }
  // Light the waystones spill on the floor around them.
  pen.fillStyle = pen.shadowColor = '#c98a3e'
  pen.shadowBlur = 0.9 * size
  const waystones = (): void => {
    for (const { x, y } of tiles) if (kind(x, y) === 2) pen.fillRect(x * size, y * size, size, size)
  }
  waystones()
  pen.shadowBlur = 0
  // Dark under the waystones, so that the point of the stem stands out.
  pen.fillStyle = '#33291f'
  waystones()
  // The start is a hole in the floor, lit from below.
  const [x, y] = middle(stops[0]!).map((n) => (n + 0.5) * size) as [number, number]
  const glow = pen.createRadialGradient(x, y, 0, x, y, 1.5 * size)
  glow.addColorStop(0, '#0a0614')
  glow.addColorStop(0.45, '#2a1450')
  glow.addColorStop(0.75, '#8d55f0')
  glow.addColorStop(1, 'rgb(141 85 240 / 0%)')
  pen.fillStyle = glow
  pen.fillRect(x - 1.5 * size, y - 1.5 * size, 3 * size, 3 * size)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/** The lamp at the end of the route: it dims as lives are lost. */
export class Lamp {
  readonly group = new THREE.Group()
  private readonly ball = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 16), new THREE.MeshBasicMaterial({ color: '#ffd89a' }))
  private readonly light = new THREE.PointLight('#ffb45e', 60, 22, 1.6)
  /** Share of the lives left. */
  strength = 1

  constructor(x: number, z: number) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.75, 0.9, 8), new THREE.MeshStandardMaterial({ color: '#7d879c', roughness: 0.85, flatShading: true }))
    base.position.set(x, 0.45, z)
    base.castShadow = true
    this.ball.position.set(x, 1.35, z)
    this.light.position.set(x, 2.4, z)
    this.group.add(base, this.ball, this.light)
  }

  flicker(clock: number): void {
    const flicker = 0.94 + Math.sin(clock * 7) * 0.03 + Math.sin(clock * 17.3) * 0.03
    const strength = 0.25 + 0.75 * this.strength
    this.light.intensity = 60 * strength * flicker
    this.ball.scale.setScalar((0.6 + 0.4 * strength) * (0.98 + 0.02 * flicker))
  }
}

/** Ground, waystones and the numbers on them. Everything but the end, which is a `Lamp`. */
export function buildBoard(terrain: Uint8Array, stops: readonly number[]): THREE.Group {
  const group = new THREE.Group()
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(COLUMNS, ROWS).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: groundTexture(terrain, stops), roughness: 0.75 }),
  )
  ground.receiveShadow = true
  const slab = new THREE.Mesh(new THREE.BoxGeometry(COLUMNS + 1, 1, ROWS + 1), new THREE.MeshStandardMaterial({ color: '#1a2130', roughness: 0.9 }))
  slab.position.y = -0.52
  group.add(ground, slab)

  const shape = waystoneShape(TILE)
  const glow = new THREE.MeshStandardMaterial({ color: '#b98a45', emissive: '#ff9f3d', emissiveIntensity: 0.4, roughness: 0.6 })
  for (let i = 0; i < stops.length - 1; i++) {
    const [column, row] = middle(stops[i]!)
    const [nextColumn, nextRow] = middle(stops[i + 1]!)
    if (i > 0) {
      const mark = new THREE.Mesh(shape, glow)
      mark.position.set(worldX(column), 0, worldZ(row))
      mark.rotation.y = -Math.atan2(nextRow - row, nextColumn - column)
      mark.receiveShadow = true
      group.add(mark)
    }
    const number = label(i === 0 ? '▶' : String(i), i === 0 ? '#c9a4ff' : '#ffd89a')
    number.position.set(worldX(column), TILE + 0.05, worldZ(row))
    number.renderOrder = 2
    group.add(number)
  }
  return group
}
