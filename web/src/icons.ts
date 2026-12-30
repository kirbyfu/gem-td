// Small pictures of every gem and slate for the page, all in one image. They are drawn once at the start from the models on the
// board, seen from the same angle, so that the two can't differ.
import * as THREE from 'three/webgpu'
import { renderOutput, texture, uv, vec4 } from 'three/tsl'
import { Batch } from './batch'
import { KIND_LOOKS, kindName } from './content'
import type { Spill } from './light'
import { gemMaterial, stoneMaterial } from './materials'
import { KIND_MODELS, SLATE_MODELS, type Models } from './models'
import { FIRST_SLATE, QUALITIES } from './sim'
import { kindColors } from './towers'

const COLUMNS = 10
const ROWS = Math.ceil(KIND_LOOKS.length / COLUMNS)
/** Pixels of one picture: enough for the largest on the page on a screen with three pixels to one. */
const SIZE = 128
/**
 * How much larger than on the board a tier is, beside a Great one that fills its picture. The steps in size stay, but
 * without this small icons of poor gems would vanish.
 */
const LARGER = [1.5, 1.4, 1.2, 1.12, 1.06, 1]
/** A Great gem from side to side, in tiles. */
const GREAT = 1.6
const MARGIN = 0.94
const LIGHT = 0.3

/** The picture of a kind, as markup. The look of `.icon` in style.css says how large it is. */
export const iconOf = (kind: number): string => `<i class="icon" style="--x:${kind % COLUMNS};--y:${Math.floor(kind / COLUMNS)}"></i>`
/** The picture of a rock. */
export const ROCK_ICON = '<i class="icon stone"></i>'
/** The picture of a kind and its name, which stay on one line. */
export const named = (kind: number): string => `<span class="named">${iconOf(kind)}${kindName(kind)}</span>`

/** Draws the pictures. `tilt` is the angle of the game's camera above the floor. */
export async function paintIcons(renderer: THREE.WebGPURenderer, models: Models, spill: Spill, tilt: number): Promise<void> {
  const [width, height] = [COLUMNS * SIZE, ROWS * SIZE]
  const right = new THREE.Vector3(1, 0, 0)
  const up = new THREE.Vector3(0, Math.cos(tilt), -Math.sin(tilt))
  const scene = new THREE.Scene()
  const material = gemMaterial(spill, true)
  const stone = stoneMaterial(spill)
  const at = new THREE.Vector3()
  KIND_LOOKS.forEach(({ special, slate, step }, kind) => {
    const model = models(KIND_MODELS[kind] ?? SLATE_MODELS[kind - FIRST_SLATE]!)
    // Its middle and size as seen from there.
    const seen = new THREE.Box2()
    const points = model.getAttribute('position')
    for (let i = 0; i < points.count; i++) {
      at.fromBufferAttribute(points, i)
      seen.expandByPoint(new THREE.Vector2(at.dot(right), at.dot(up)))
    }
    const { x: wide, y: high } = seen.getSize(new THREE.Vector2())
    const middle = seen.getCenter(new THREE.Vector2())
    const size = MARGIN * (special || slate ? 1 / Math.max(wide, high) : LARGER[step % QUALITIES]! / GREAT)
    at.set(0, 0, 0)
      .addScaledVector(right, (kind % COLUMNS) - (COLUMNS - 1) / 2 - middle.x * size)
      .addScaledVector(up, (ROWS - 1) / 2 - Math.floor(kind / COLUMNS) - middle.y * size)
    const batch = new Batch(model, slate ? stone : material, 1)
    const c = kindColors[kind]!
    batch.begin()
    if (slate) batch.put(at.x, at.y, at.z, 0, size, size, 0, 0, c.r, c.g, c.b, 0.4, 0.2, 0.2, 0.23, 0)
    else batch.put(at.x, at.y, at.z, 0, size, size, 0, 0, c.r, c.g, c.b, LIGHT, 0, 0, 0, kind)
    batch.end()
    scene.add(batch.mesh)
  })
  // From so far away that all are seen from the same side.
  const far = 200
  const camera = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2 * Math.atan(ROWS / 2 / far)), COLUMNS / ROWS, far - 10, far + 10)
  camera.position.set(0, Math.sin(tilt) * far, Math.cos(tilt) * far)
  camera.lookAt(0, 0, 0)

  const drawn = new THREE.RenderTarget(width, height, { type: THREE.HalfFloatType, samples: 4 })
  renderer.setClearColor(0, 0)
  renderer.setRenderTarget(drawn)
  renderer.render(scene, camera)
  // The same tones as on the board (post.ts). At the edges the colour is mixed with nothing, which is taken out again.
  const pixels = new THREE.RenderTarget(width, height, { depthBuffer: false })
  const flat = new THREE.NodeMaterial()
  const raw = texture(drawn.texture, uv())
  flat.fragmentNode = vec4(renderOutput(vec4(raw.rgb.div(raw.a.max(0.001)), 1), THREE.ACESFilmicToneMapping, THREE.SRGBColorSpace).rgb, raw.a)
  renderer.setRenderTarget(pixels)
  new THREE.QuadMesh(flat).render(renderer)
  renderer.setRenderTarget(null)
  const data = await renderer.readRenderTargetPixelsAsync(pixels, 0, 0, width, height) as Uint8Array

  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = [width, height]
  const image = new ImageData(width, height)
  // WebGL counts rows from the bottom.
  const upside = renderer.coordinateSystem === THREE.WebGLCoordinateSystem
  for (let y = 0; y < height; y++) image.data.set(data.subarray(y * width * 4, (y + 1) * width * 4), (upside ? height - 1 - y : y) * width * 4)
  canvas.getContext('2d')!.putImageData(image, 0, 0)
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done))
  if (blob) document.documentElement.style.setProperty('--icons', `url(${URL.createObjectURL(blob)})`)
  drawn.dispose()
  pixels.dispose()
  flat.dispose()
  material.dispose()
  stone.dispose()
}
