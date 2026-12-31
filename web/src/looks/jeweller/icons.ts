// Pictures of all gems, slates and a rock for the page, taken with the board's own stones and metal and kept in one image.
import * as THREE from 'three'
import { KIND_LOOKS } from '../../content'
import { KINDS } from '../../sim'
import { effort } from './stones'
import { GRADE, pass, run, shared, type Light } from './light'
import { Batch } from './kit'
import type { Plates } from './slates'
import { looks, type Towers } from './towers'

/** Pixels of one, and how many beside each other. */
const [SIZE, WIDE] = [152, 10]
const HIGH = Math.ceil((KINDS + 1) / WIDE)

/** One element that shows the picture of a kind, or of a rock for the number after the last kind. */
export const iconOf = (kind: number): string => `<i class="icon" style="background:var(--jeweller-icons) ${((kind % WIDE) / (WIDE - 1)) * 100}% ${(Math.floor(kind / WIDE) / (HIGH - 1)) * 100}%/${WIDE * 100}% ${HIGH * 100}% no-repeat"></i>`

export async function paintIcons(light: Light, towers: Towers, plates: Plates): Promise<void> {
  const { renderer } = light
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(17, 1, 0.1, 60)
  const homes = [towers.group, plates.mesh].map((one) => [one, one.parent!] as const)
  const sun = new THREE.DirectionalLight('#ffe2ba', 3.4)
  sun.position.set(-5, 8, 1)
  // With shadows like the board's, so that the same programs do.
  sun.castShadow = true
  sun.shadow.mapSize.set(256, 256)
  Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 1, far: 20 })
  sun.shadow.normalBias = 0.02
  const rock = new Batch('rock0', 1, { rock: true })
  scene.add(towers.group, plates.mesh, rock.mesh, sun)
  scene.environment = light.room
  scene.environmentIntensity = 1
  const raw = new THREE.WebGLRenderTarget(SIZE * WIDE, SIZE * HIGH, { type: THREE.HalfFloatType, samples: 4 })
  const done = new THREE.WebGLRenderTarget(SIZE * WIDE, SIZE * HIGH, { depthBuffer: false })
  const kept = { pool: shared.uPool.value.clone(), time: shared.uTime.value, aside: shared.uAside.value }
  shared.uPool.value.set(0, 0, 100, 1)
  shared.uTime.value = 3.1
  shared.uAside.value = 0
  effort.uBounces.value = 5
  effort.uSamples.value = 4
  towers.far = false
  towers.frustum = undefined
  renderer.setClearColor(0x000000, 0)
  renderer.setRenderTarget(raw)
  renderer.clear()
  renderer.autoClear = false
  raw.scissorTest = true
  for (let kind = 0; kind <= KINDS; kind++) {
    const [column, row] = [kind % WIDE, HIGH - 1 - Math.floor(kind / WIDE)]
    raw.viewport.set(column * SIZE, row * SIZE, SIZE, SIZE)
    raw.scissor.copy(raw.viewport)
    towers.begin()
    rock.begin()
    plates.mesh.visible = false
    const slate = KIND_LOOKS[kind]?.slate
    if (kind === KINDS) { rock.put(new THREE.Matrix4(), 2.6, 2.5, 2.5); camera.position.set(0, 3.1, 2.4); camera.lookAt(0, 0.1, 0) }
    else if (slate) { plates.one(kind, 0, 0); camera.position.set(0, 3.5, 1.1); camera.lookAt(0, 0, 0) }
    else {
      const { tier, seat } = looks[kind]!
      towers.put(kind, { anchor: 0, kind, x: 0, z: 0, yaw: -0.32, lean: 0.2, kick: 0, speed: 0, charge: 0.12, flash: 0, aimed: false, own: 0.31, height: 0, scale: 1, back: 0 })
      // Small ones are shown larger than life, but not all alike.
      const far = [3.3, 3.45, 3.6, 3.75, 3.95, 4.6, 7.2][tier]!
      camera.position.set(0, seat + far * 0.86, far * 0.62)
      camera.lookAt(0, seat * 0.62, 0.02)
    }
    camera.updateMatrixWorld()
    towers.end()
    rock.end()
    renderer.setRenderTarget(raw)
    renderer.render(scene, camera)
  }
  renderer.autoClear = true
  run(renderer, pass(`varying vec2 vUv; uniform sampler2D map; ${GRADE} void main() { vec4 c = texture2D(map, vUv); gl_FragColor = vec4(tone(c.rgb / max(c.a, 0.02)), c.a); }`, { map: { value: raw.texture } }), done)
  const bytes = new Uint8Array(SIZE * WIDE * SIZE * HIGH * 4)
  await renderer.readRenderTargetPixelsAsync(done, 0, 0, SIZE * WIDE, SIZE * HIGH, bytes)
  renderer.setRenderTarget(null)
  shared.uPool.value.copy(kept.pool)
  shared.uTime.value = kept.time
  shared.uAside.value = kept.aside
  for (const [one, home] of homes) home.add(one)
  rock.mesh.dispose()
  sun.dispose()
  raw.dispose()
  done.dispose()
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = [SIZE * WIDE, SIZE * HIGH]
  const image = new ImageData(canvas.width, canvas.height)
  const line = canvas.width * 4
  for (let y = 0; y < canvas.height; y++) image.data.set(bytes.subarray((canvas.height - 1 - y) * line, (canvas.height - y) * line), y * line)
  canvas.getContext('2d')!.putImageData(image, 0, 0)
  const blob = await new Promise<Blob | null>((made) => canvas.toBlob(made, 'image/webp', 0.93))
  document.documentElement.style.setProperty('--jeweller-icons', `url(${URL.createObjectURL(blob!)})`)
}
