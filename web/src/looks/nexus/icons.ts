// Pictures of all gems, slates and a rock for the page, taken with the board's own models and light and kept in one image.
import * as THREE from 'three'
import { KIND_LOOKS } from '../../content'
import { KINDS } from '../../sim'
import type { Board } from './board'
import { shader, shared, TONE, type Stage } from './engine'
import type { Plates } from './slates'
import type { Batch } from './stock'
import { looks, type Towers } from './towers'

/** Pixels of one, and how many beside each other. */
const [SIZE, WIDE] = [152, 10]
const HIGH = Math.ceil((KINDS + 1) / WIDE)
/** Far from the board, where no shadow falls and no lamp shines. */
const AWAY = 900

/** One element that shows the picture of a kind, or of a rock for the number after the last kind. */
export const iconOf = (kind: number): string => `<i class="icon" style="background:var(--nexus-icons) ${((kind % WIDE) / (WIDE - 1)) * 100}% ${(Math.floor(kind / WIDE) / (HIGH - 1)) * 100}%/${WIDE * 100}% ${HIGH * 100}% no-repeat"></i>`

export async function paintIcons(stage: Stage, towers: Towers, plates: Plates, board: Board): Promise<void> {
  const { renderer } = stage
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(17, 1, 0.1, 60)
  const rock: Batch = board.art.batch('rock2', 1, false)
  const homes = [towers.group, plates.mesh].map((one) => [one, one.parent!] as const)
  scene.add(towers.group, plates.mesh, rock.mesh)
  const raw = new THREE.WebGLRenderTarget(SIZE * WIDE, SIZE * HIGH, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: false })
  const done = new THREE.WebGLRenderTarget(SIZE * WIDE, SIZE * HIGH, { depthBuffer: false, generateMipmaps: false })
  const kept = { time: shared.uTime.value, aside: shared.uAside.value, deep: towers.deep, far: towers.far }
  Object.assign(towers, { frustum: undefined, far: false, deep: 1.25 })
  towers.tile = 400
  shared.uTime.value = 3.1
  shared.uAside.value = 0
  renderer.setClearColor(0x000000, 0)
  renderer.setRenderTarget(raw)
  renderer.clear(true, true)
  raw.scissorTest = true
  for (let kind = 0; kind <= KINDS; kind++) {
    raw.viewport.set((kind % WIDE) * SIZE, (HIGH - 1 - Math.floor(kind / WIDE)) * SIZE, SIZE, SIZE)
    raw.scissor.copy(raw.viewport)
    towers.begin()
    rock.begin()
    plates.batch.begin()
    let [height, high, deep] = [3.1, 0, 2.4]
    if (kind === KINDS) rock.add(new THREE.Vector3(AWAY, 0, 0), 0.86, new THREE.Quaternion(), { r: 0.75, g: 0.7, b: 0.65 }, 0.9)
    else if (KIND_LOOKS[kind]!.slate) { plates.one(kind, AWAY, 0); height = 3.5; deep = 1.1 }
    else {
      const { tier, crystal } = looks[kind]!
      const covers = towers.gems.forms.get(crystal)?.covers
      towers.single(kind, AWAY)
      // A sculpture fills its picture from the foot of the dais to its top, and the small ones stay a little smaller.
      const far = covers ? Math.max([3.7, 3.8, 4.0, 4.2, 4.3, 4.5][tier]!, (0.66 + covers * 0.66) * 2.95) : [5.2, 8.8][tier - 6]!
      high = covers ? covers * 0.42 - 0.30 : [0.46, 0.86][tier - 6]!
      height = high + far * 0.80
      deep = far * 0.62
    }
    rock.end()
    if (!KIND_LOOKS[kind]?.slate) plates.batch.end()
    towers.end()
    camera.position.set(AWAY, height, deep)
    camera.lookAt(AWAY, high, 0)
    camera.updateMatrixWorld()
    renderer.setRenderTarget(raw)
    renderer.render(scene, camera)
  }
  const last = shader('varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', `varying vec2 vUv; uniform sampler2D uFrom; ${TONE} void main() { vec4 c = texture2D(uFrom, vUv); float a = clamp(max(c.a, max(c.r, max(c.g, c.b)) * 0.6), 0.0, 1.0); gl_FragColor = vec4(tone(c.rgb / max(a, 0.02) * 1.15), a); }`, { uFrom: { value: null }, uPixel: { value: new THREE.Vector2() } }, { depthTest: false, depthWrite: false })
  stage.pass(last, raw, done)
  const bytes = new Uint8Array(SIZE * WIDE * SIZE * HIGH * 4)
  await renderer.readRenderTargetPixelsAsync(done, 0, 0, SIZE * WIDE, SIZE * HIGH, bytes)
  renderer.setRenderTarget(null)
  shared.uTime.value = kept.time
  shared.uAside.value = kept.aside
  Object.assign(towers, { deep: kept.deep, far: kept.far })
  for (const [one, home] of homes) home.add(one)
  for (const one of [raw, done, last]) one.dispose()
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = [SIZE * WIDE, SIZE * HIGH]
  const image = new ImageData(canvas.width, canvas.height)
  const line = canvas.width * 4
  for (let y = 0; y < canvas.height; y++) image.data.set(bytes.subarray((canvas.height - 1 - y) * line, (canvas.height - y) * line), y * line)
  canvas.getContext('2d')!.putImageData(image, 0, 0)
  const blob = await new Promise<Blob | null>((made) => canvas.toBlob(made, 'image/webp', 0.93))
  document.documentElement.style.setProperty('--nexus-icons', `url(${URL.createObjectURL(blob!)})`)
}
