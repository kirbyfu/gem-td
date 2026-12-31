// The board: a slab of dark honed stone with brass and a way of paler stone let into it, what stands on it for good, and the bench it lies on.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import magnifier from '../../../../build/art/jeweller/magnifying_glass_01.glb?url'
import pliers from '../../../../build/art/jeweller/pliers.glb?url'
import screwdriver from '../../../../build/art/jeweller/flathead_screwdriver.glb?url'
import { KIND_LOOKS } from '../../content'
import { walk, worldX, worldZ } from '../../places'
import { CELLS, COLUMNS, HEIGHT, LEGS, middle, ROWS, What, whatOf, kindOf, WIDTH } from '../../sim'
import type { Piece } from '../../view'
import { still } from './fx'
import { shared, SHARED_GLSL } from './light'
import { Batch, image } from './kit'

const TEXELS = 64
const matrix = new THREE.Matrix4()
const at = (x: number, y: number, z: number, yaw = 0, size = 1, high = size): THREE.Matrix4 =>
  matrix.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(size, high, size))

/** Brass in red, engraved lines in green, and in blue the straight walk from stop to stop, by the tone of each of its tiles. */
function inlay(stopsAt: readonly number[]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = COLUMNS * TEXELS
  canvas.height = ROWS * TEXELS
  const pen = canvas.getContext('2d')!
  pen.fillStyle = '#000'
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.globalCompositeOperation = 'lighter'
  const line = (color: string, wide: number, draw: () => void): void => {
    pen.strokeStyle = color
    pen.lineWidth = wide * TEXELS
    pen.beginPath()
    draw()
    pen.stroke()
  }
  // The squares: fine cuts, with a tick of brass where every fourth line crosses. The walk goes over them, each tile a piece of its own.
  line('#005c00', 0.02, () => {
    for (let i = 1; i < COLUMNS; i++) { pen.moveTo(i * TEXELS, 0); pen.lineTo(i * TEXELS, canvas.height) }
    for (let i = 1; i < ROWS; i++) { pen.moveTo(0, i * TEXELS); pen.lineTo(canvas.width, i * TEXELS) }
  })
  pen.fillStyle = '#480000'
  for (let x = 4; x < COLUMNS; x += 4) for (let y = 4; y < ROWS; y += 4) {
    pen.save(); pen.translate(x * TEXELS, y * TEXELS); pen.rotate(Math.PI / 4); pen.fillRect(-3, -3, 6, 6); pen.restore()
  }
  // An astrolabe behind it all: circles, degrees and the eight names.
  const [mx, my] = [canvas.width / 2, canvas.height / 2]
  const circle = (r: number, color: string, wide: number): void => line(color, wide, () => pen.arc(mx, my, r * TEXELS, 0, Math.PI * 2))
  for (const [r, c, w] of [[14.6, '#380000', 0.05], [14.35, '#280000', 0.02], [13.25, '#300000', 0.03], [9.0, '#300000', 0.03], [8.8, '#200000', 0.02], [5.2, '#300000', 0.03]] as const) circle(r, c, w)
  for (let i = 0; i < 360; i++) {
    const a = (i * Math.PI) / 180
    const deep = i % 10 === 0 ? 0.75 : i % 5 === 0 ? 0.45 : 0.24
    line(i % 10 === 0 ? '#340000' : '#200000', i % 10 === 0 ? 0.03 : 0.018, () => { pen.moveTo(mx + Math.cos(a) * 14.35 * TEXELS, my + Math.sin(a) * 14.35 * TEXELS); pen.lineTo(mx + Math.cos(a) * (14.35 - deep) * TEXELS, my + Math.sin(a) * (14.35 - deep) * TEXELS) })
  }
  pen.fillStyle = '#3a0000'
  pen.font = `600 ${0.52 * TEXELS}px "Jeweller Capitals"`
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  const names = ['Amethystus', 'Beryllus', 'Adamas', 'Smaragdus', 'Opalus', 'Rubinus', 'Sapphirus', 'Topazius']
  names.forEach((name, i) => {
    const middle_ = (i / 8) * Math.PI * 2 - Math.PI / 2 + Math.PI / 8
    const letters = [...name.toUpperCase()]
    letters.forEach((letter, k) => {
      const a = middle_ + (k - (letters.length - 1) / 2) * 0.042
      pen.save(); pen.translate(mx + Math.cos(a) * 9.65 * TEXELS, my + Math.sin(a) * 9.65 * TEXELS); pen.rotate(a + Math.PI / 2); pen.fillText(letter, 0, 0); pen.restore()
    })
  })
  // A border of two lines and a fret of diamonds.
  for (const [inset, wide, c] of [[0.35, 0.06, '#c00000'], [0.55, 0.016, '#700000'], [1.05, 0.016, '#700000']] as const) line(c, wide, () => pen.rect(inset * TEXELS, inset * TEXELS, canvas.width - inset * 2 * TEXELS, canvas.height - inset * 2 * TEXELS))
  const lozenge = (x: number, y: number, flip: boolean): void => {
    pen.beginPath()
    const [a, b] = flip ? [0.12, 0.28] : [0.28, 0.12]
    pen.moveTo((x - a) * TEXELS, y * TEXELS); pen.lineTo(x * TEXELS, (y - b) * TEXELS); pen.lineTo((x + a) * TEXELS, y * TEXELS); pen.lineTo(x * TEXELS, (y + b) * TEXELS); pen.fill()
  }
  pen.fillStyle = '#7a0000'
  for (let x = 1.4; x < COLUMNS - 1; x += 0.744) { lozenge(x, 0.8, false); lozenge(x, ROWS - 0.8, false) }
  for (let y = 1.4; y < ROWS - 1; y += 0.7475) { lozenge(0.8, y, true); lozenge(COLUMNS - 0.8, y, true) }
  // The walk is set last, through all of that: light and dark pieces in turn, so that they can be counted, with half tiles as a scratch.
  pen.globalCompositeOperation = 'source-over'
  const way = walk(stopsAt)
  for (const { x, y } of way) { pen.fillStyle = (x + y) % 2 ? '#000098' : '#0000ff'; pen.fillRect(x * TEXELS, y * TEXELS, TEXELS, TEXELS) }
  pen.globalCompositeOperation = 'lighter'
  const stroke = (color: string, wide: number, ...[ax, ay, bx, by]: [number, number, number, number]): void => line(color, wide, () => { pen.moveTo(ax * TEXELS, ay * TEXELS); pen.lineTo(bx * TEXELS, by * TEXELS) })
  const seen = new Map<number, boolean>()
  way.forEach(({ x, y, across }, i) => {
    const known = seen.get(y * COLUMNS + x)
    const [before, after] = [way[i - 1], way[i + 1]]
    seen.set(y * COLUMNS + x, across)
    if (known === undefined) {
      line('#00b000', 0.045, () => pen.rect(x * TEXELS, y * TEXELS, TEXELS, TEXELS))
      stroke('#002c00', 0.02, x + 0.5, y + 0.03, x + 0.5, y + 0.97)
      stroke('#002c00', 0.02, x + 0.03, y + 0.5, x + 0.97, y + 0.5)
    } else if (known !== across && before?.across === across && after?.across === across) {
      // Where two legs cross: four pieces that meet in a brass lozenge.
      stroke('#007000', 0.03, x, y, x + 1, y + 1)
      stroke('#007000', 0.03, x + 1, y, x, y + 1)
      pen.fillStyle = '#ff0000'
      lozenge(x + 0.5, y + 0.5, false)
    }
    // Ticks of brass on both sides of each joint, as on a rule.
    if (!before || before.across !== across || (before.x === x && before.y === y)) return
    const [mx, my] = [(x + before.x + 1) / 2, (y + before.y + 1) / 2]
    for (const side of [-1, 1]) {
      if (across) stroke('#b00000', 0.03, mx, my + side * 0.5, mx, my + side * 0.34)
      else stroke('#b00000', 0.03, mx + side * 0.5, my, mx + side * 0.34, my)
    }
  })
  const map = new THREE.CanvasTexture(canvas)
  map.anisotropy = 12
  return map
}

export class Board {
  readonly group = new THREE.Group()
  private readonly rocks: Batch[]
  private readonly hatch: Batch
  private readonly watch: Batch
  readonly start: readonly [number, number]
  readonly end: readonly [number, number]
  private rockSpots: { anchor: number; x: number; z: number; which: number; yaw: number; size: number; high: number }[] = []
  /** Share of the lives left. */
  private readonly lives = { value: 1 }
  /** Where the squares are lit for building: x, z and how much. */
  readonly pointer = { value: new THREE.Vector3(0, 0, 0) }
  /** 1 between waves, less in one, when creatures matter more. */
  private readonly clear = { value: 1 }
  /** For each cell what stands on it in red, and ground on which nothing may in green. */
  private readonly cells = new THREE.DataTexture(new Uint8Array(CELLS * 4), WIDTH, HEIGHT)
  /** When rocks were set down, or will be. */
  private readonly drops = new Map<number, number>()
  far = false
  private wasFar = false
  private changed = true
  /** How the tool for removing rocks is held: over which one, or -1; -2 without it. */
  private tool = -2
  /** Tools that are still on their way. */
  readonly lying: Promise<void>[] = []
  /** How far the hatch is open. */
  open = 0

  constructor(stops: readonly number[], terrain: Uint8Array) {
    terrain.forEach((what, i) => { this.cells.image.data![i * 4 + 1] = what === 1 ? 255 : 0 })
    const slab = new THREE.MeshPhysicalMaterial({ roughness: 0.42, metalness: 0, specularIntensity: 0.3, envMapIntensity: 0.3 })
    const uniforms = { ...shared, tMarble: { value: image('marble', true) }, tMarbleR: { value: image('marble-r') }, tCells: { value: this.cells }, uPointer: this.pointer, uClear: this.clear, tInlay: { value: inlay(stops) }, tDetail: { value: image('detail') } }
    slab.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorld;').replace('#include <project_vertex>', '#include <project_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', /* glsl */`#include <common>
          varying vec3 vWorld; uniform sampler2D tMarble; uniform sampler2D tMarbleR; uniform sampler2D tInlay; uniform sampler2D tDetail; uniform sampler2D tCells; uniform vec3 uPointer; uniform float uClear; ${SHARED_GLSL}
          vec2 cellAt(vec2 c) { return texelFetch(tCells, ivec2(clamp(c, vec2(0.0), vec2(79.0, 63.0))), 0).rg; }
          float brass, cut, walk, wear;`)
        .replace('#include <color_fragment>', /* glsl */`
          vec2 w = vWorld.xz, q = w * 0.085, r = mat2(0.8, 0.6, -0.6, 0.8) * w * 0.052 + 0.37;
          vec3 marble = texture2D(tMarble, q).rgb, other = texture2D(tMarble, r).rgb;
          vec2 board = w / vec2(${COLUMNS}.0, ${ROWS}.0) + 0.5; board.y = 1.0 - board.y;
          vec3 lines = texture2D(tInlay, board).rgb;
          brass = smoothstep(0.12, 0.42, lines.r) * smoothstep(0.0, 0.7, lines.r + 0.25); cut = lines.g; walk = smoothstep(0.15, 0.5, lines.b);
          vec3 wornV = texture2D(tDetail, mat2(0.83, 0.56, -0.56, 0.83) * w * 0.063).rgb; wear = wornV.b;
          float vein = smoothstep(0.24, 0.62, dot(marble, vec3(0.33))) * 0.55 + smoothstep(0.3, 0.7, dot(other, vec3(0.33))) * 0.35;
          // Free ground is a grey slate that is plain to see beside the beds under gems and rocks.
          vec3 stone = mix(vec3(0.022, 0.034, 0.058), vec3(0.060, 0.084, 0.130), vein) * (0.8 + 0.45 * wear);
          // The walk from stop to stop is set in a paler stone.
          stone = mix(stone, mix(vec3(0.098, 0.103, 0.109), vec3(0.170, 0.175, 0.182), vein) * (0.86 + 0.22 * wear) * (0.55 + 0.45 * lines.b), walk);
          stone *= 1.0 - smoothstep(0.02, 0.22, cut) * 0.5;
          vec2 cellP = (w + vec2(${COLUMNS / 2}.0, ${ROWS / 2}.0)) * 2.0, cell = floor(cellP), within = cellP - cell;
          vec2 here = cellAt(cell); float cellPx = max(fwidth(cellP.x), fwidth(cellP.y));
          // Ground that has to stay clear is hatched with fine lines.
          float hatch = abs(fract((w.x + w.y) * 4.0) - 0.5) * 2.0; stone *= 1.0 - here.g * (0.28 + 0.22 * smoothstep(0.55, 0.8, hatch) * clamp(1.0 - cellPx * 2.0, 0.0, 1.0));
          float bed = step(0.2, here.r), rim = 0.0; vec2 near = min(within, 1.0 - within), side = sign(within - 0.5);
          if (bed > 0.5) {
            float wide = max(0.085, cellPx * 0.9);
            float freeX = 1.0 - step(0.2, cellAt(cell + vec2(side.x, 0.0)).r), freeY = 1.0 - step(0.2, cellAt(cell + vec2(0.0, side.y)).r);
            rim = max(freeX * (1.0 - smoothstep(wide * 0.6, wide, near.x)), freeY * (1.0 - smoothstep(wide * 0.6, wide, near.y)));
            stone = mix(vec3(0.007, 0.008, 0.011), stone * 0.2 * (1.0 - walk * 0.7), 0.35); brass = 0.0;
          } else {
            // The bed is sunk: its edge throws a shade on the free side.
            float freeX = step(0.2, cellAt(cell + vec2(side.x, 0.0)).r), freeY = step(0.2, cellAt(cell + vec2(0.0, side.y)).r);
            stone *= 1.0 - 0.45 * max(freeX * smoothstep(0.16, 0.0, near.x), freeY * smoothstep(0.16, 0.0, near.y));
          }
          vec2 tile = abs(fract(w) - 0.5), halves = abs(fract(w * 2.0) - 0.5);
          float grid = max(1.0 - smoothstep(0.0, 0.035, 0.5 - max(tile.x, tile.y)), 0.5 * (1.0 - smoothstep(0.0, 0.05, 0.5 - max(halves.x, halves.y)))) * (1.0 - bed) * uPointer.z * smoothstep(7.0, 0.5, length(w - uPointer.xy));
          rim *= mix(0.35, 1.0, uClear); brass = max(brass, rim);
          diffuseColor.rgb = mix(stone, vec3(0.52, 0.37, 0.18) * (0.75 + 0.35 * wornV.b), brass);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.44 + 0.05 * wornV.r - walk * 0.04 + vein * 0.1, 0.34 + wornV.g * 0.2, brass);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = brass;')
        .replace('#include <opaque_fragment>', /* glsl */`
          outgoingLight *= lampPool(vWorld);
          outgoingLight += glowLight(vWorld, vec3(0.0, 1.0, 0.0)) * (diffuseColor.rgb * 1.3 + 0.012) + vec3(0.62, 0.46, 0.24) * grid * 0.5 + vec3(0.30, 0.21, 0.10) * rim * 0.8;
          outgoingLight = stepBack(outgoingLight, 0.45);
          #include <opaque_fragment>`)
    }
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(COLUMNS, ROWS).rotateX(-Math.PI / 2), slab)
    ground.receiveShadow = true
    // What lies under other things is drawn after them, so that no pixel is lit twice.
    ground.renderOrder = 1
    this.group.add(ground)
    this.bench()

    const place = (anchor: number): [number, number] => { const [x, y] = middle(anchor); return [worldX(x), worldZ(y)] }
    this.start = place(stops[0]!)
    this.end = place(stops[LEGS]!)
    this.hatch = this.add('hatch', 1)
    this.watch = this.add('watch', 1)
    const stop = this.add('stop', 7)
    stop.begin()
    for (let i = 1; i < LEGS; i++) {
      const [x, z] = place(stops[i]!)
      const [nx, nz] = place(stops[i + 1]!)
      stop.put(at(x, 0, z, Math.atan2(nx - x, nz - z)))
      this.group.add(this.numeral(i, x, z))
    }
    stop.end()

    // The frame.
    const frame = this.add('frame', 160)
    frame.begin()
    const [halfX, halfZ] = [COLUMNS / 2, ROWS / 2]
    // Its section grows away from the board along -y in Blender, which is +z here.
    for (let i = 0; i < COLUMNS; i++) {
      frame.put(at(-halfX + i, 0, halfZ, 0))
      frame.put(at(halfX - i, 0, -halfZ, Math.PI))
    }
    for (let i = 0; i < ROWS; i++) {
      frame.put(at(halfX, 0, halfZ - i, Math.PI / 2))
      frame.put(at(-halfX, 0, -halfZ + i, -Math.PI / 2))
    }
    frame.end()
    const corner = this.add('corner', 4)
    corner.begin()
    const [cx, cz] = [halfX, halfZ]
    corner.put(at(-cx, 0, cz, 0)); corner.put(at(cx, 0, cz, Math.PI / 2)); corner.put(at(cx, 0, -cz, Math.PI)); corner.put(at(-cx, 0, -cz, -Math.PI / 2))
    corner.end()

    this.rocks = Array.from({ length: 16 }, (_, i) => this.add(`rock${i % 8}${i < 8 ? '' : '~'}`, 400, true))
    this.group.add(this.gauge())
  }

  private add(name: string, most: number, rock = false): Batch {
    const batch = new Batch(name, most, { rock })
    this.group.add(batch.mesh)
    return batch
  }

  /** On dark enamel, big enough to be read from where the whole board is in view. */
  private numeral(i: number, x: number, z: number): THREE.Mesh {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 160
    const pen = canvas.getContext('2d')!
    pen.fillStyle = '#c9a05a'
    pen.beginPath(); pen.arc(80, 80, 79, 0, 7); pen.fill()
    pen.fillStyle = '#0b0a0c'
    pen.beginPath(); pen.arc(80, 80, 68, 0, 7); pen.fill()
    pen.fillStyle = '#f7ead0'
    pen.font = '600 124px "Jeweller Sans"'
    pen.textAlign = 'center'
    pen.textBaseline = 'middle'
    pen.fillText(String(i), 80, 86)
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 8
    const material = new THREE.MeshBasicMaterial({ map, color: '#c8c8c8', transparent: true })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.86).rotateX(-Math.PI / 2), material)
    mesh.position.set(x, 0.056, z)
    return mesh
  }

  /** The bench: walnut, a leather mat, and tools that lie about. */
  private bench(): void {
    const wood = image('walnut', true)
    wood.repeat.set(9, 7)
    const top = new THREE.Mesh(new THREE.PlaneGeometry(150, 110).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: wood, color: '#6d4a38', roughness: 0.62, envMapIntensity: 0.5 }))
    top.position.y = -1.0
    const hide = image('leather', true)
    const grain = image('leather-n')
    for (const map of [hide, grain]) map.repeat.set(12, 10)
    const mat = new THREE.Mesh(new THREE.BoxGeometry(50, 0.16, 41), new THREE.MeshStandardMaterial({ map: hide, normalMap: grain, color: '#6c4a40', roughness: 0.6, envMapIntensity: 0.5 }))
    mat.position.y = -0.93
    mat.renderOrder = 2
    top.renderOrder = 3
    for (const mesh of [top, mat]) {
      mesh.receiveShadow = true
      this.pooled(mesh.material as THREE.MeshStandardMaterial)
      this.group.add(mesh)
    }
    // Tools by Poly Haven: they lie flat and out of focus.
    for (const [file, x, z, yaw, size] of [[magnifier, 25.2, 4.6, 0.32, 42], [pliers, 24.6, -3.4, -0.45, 42], [screwdriver, -25.4, 3, 0.2, 40]] as const) {
      this.lying.push(new GLTFLoader().loadAsync(file).then(({ scene }) => {
        scene.traverse((one) => {
          if (!(one instanceof THREE.Mesh)) return
          one.castShadow = one.receiveShadow = true
          const material = one.material as THREE.MeshStandardMaterial
          material.color.multiplyScalar(0.3)
          material.envMapIntensity = 0.5
          this.pooled(material)
        })
        const lying = new THREE.Group()
        scene.rotation.x = -Math.PI / 2
        scene.scale.setScalar(size)
        lying.add(scene)
        lying.position.set(x, -0.35, z)
        lying.rotation.y = yaw
        this.group.add(lying)
      }))
    }
    const lie = (name: string, x: number, z: number, yaw: number, size: number): void => {
      const batch = this.add(name, 1)
      batch.begin(); batch.put(at(x, -0.85, z, yaw, size)); batch.end()
    }
    lie('tweezers', -27.5, -6, 0.35, 1.5); lie('driver', 28.5, -10, -0.5, 1.25); lie('dish', 28.6, 13, 0, 1.3); lie('loupe', -26, 9, 0, 1.7)
    const weights = this.add('weight', 6)
    weights.begin()
    for (const [x, z, s] of [[24, 13.6, 1.3], [25.7, 15.4, 1.0], [24.0, 16.4, 0.75], [-24.5, -14, 1.2], [-26, -12.4, 0.9]] as const) weights.put(at(x, -0.85, z, x, s))
    weights.end()
  }
  /** Fades outside the lamp's pool like all the rest. */
  pooled(material: THREE.MeshStandardMaterial): void {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorldAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvWorldAt = (modelMatrix * vec4(transformed, 1.0)).xyz;')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWorldAt; ${SHARED_GLSL}`).replace('#include <opaque_fragment>', 'outgoingLight *= lampPool(vWorldAt);\n#include <opaque_fragment>')
    }
    material.customProgramCacheKey = () => 'pooled'
  }

  /** The lives that are left, as an arc of ruby round the dial of the watch, with a notch for each twelfth. */
  private gauge(): THREE.Mesh {
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...shared, lives: this.lives },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`varying vec2 vP; uniform float uTime, lives;
        void main() {
          float r = length(vP), px = fwidth(vP.x), at = fract(atan(vP.x, -vP.y) / 6.2831853 + 1.0);
          float band = smoothstep(0.60 - px, 0.60, r) * smoothstep(0.80 + px, 0.80, r); if (band < 0.01) discard;
          float notch = smoothstep(0.0, px * 1.5 / r, abs(fract(at * 12.0 + 0.5) - 0.5) * 0.52 - 0.008);
          float on = step(at, lives) * notch, low = step(lives, 0.35);
          vec3 lit = vec3(0.85, 0.05, 0.06) * (0.75 + 0.5 * smoothstep(0.62, 0.72, r)) * (1.0 + low * 0.6 * sin(uTime * 7.0));
          gl_FragColor = vec4(mix(vec3(0.02, 0.014, 0.012), lit, on), band);
        }`,
    })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9).rotateX(-Math.PI / 2), material)
    mesh.position.set(this.end[0], 0.134, this.end[1])
    mesh.renderOrder = 1
    return mesh
  }

  reset(): void { this.drops.clear() }
  /** Lets a rock come down, in `wait` seconds. Until then none is there. */
  drop(anchor: number, wait: number): void { if (!still) this.drops.set(anchor, shared.uTime.value + wait) }

  /** Takes over what stands on the board. */
  read(cells: Uint32Array, pieces: readonly Piece[]): void {
    const data = this.cells.image.data!
    for (let i = 0; i < CELLS; i++) {
      const what = whatOf(cells[i]!)
      data[i * 4] = what === What.Empty ? 0 : what === What.Rock ? 128 : 255
      data[i * 4 + 2] = what === What.Empty ? 0 : KIND_LOOKS[kindOf(cells[i]!)]?.shape ?? 0
    }
    this.cells.needsUpdate = true
    this.rockSpots = pieces.filter(({ what }) => what === What.Rock).map(({ anchor, x, z }) => {
      const mix = (Math.imul(anchor + 1, 2654435761) >>> 0) / 4294967296
      return { anchor, x, z, which: Math.floor(mix * 8), yaw: ((mix * 977) % 1) * 6.28, size: 0.94 + ((mix * 313) % 1) * 0.12, high: 0.75 + ((mix * 71) % 1) * 0.5 }
    })
    this.changed = true
  }
  private layRocks(): void {
    const now = shared.uTime.value
    for (const batch of this.rocks) batch.begin()
    for (const { anchor, x, z, which, yaw, size, high } of this.rockSpots) {
      const fell = this.drops.get(anchor)
      let up = 0
      if (fell !== undefined) {
        const share = (now - fell) / 0.16
        if (share < 0) continue
        if (share >= 1) this.drops.delete(anchor)
        else up = (1 - share * share) * 0.7
      }
      const [r, g, b] = this.tool === -2 ? [1, 1, 1] : anchor === this.tool ? [7.5, 1.7, 0.7] : [2.2, 1.35, 0.95]
      this.rocks[which + (this.far ? 8 : 0)]!.put(at(x, up, z, yaw, size, high), r, g, b)
    }
    for (const batch of this.rocks) batch.end()
  }

  draw(dt: number, lives: number, waving: boolean, tool: number, building: boolean, target: readonly [number, number] | undefined): void {
    this.lives.value += (lives - this.lives.value) * (1 - Math.exp(-dt * 4))
    this.clear.value += ((waving ? 0 : 1) - this.clear.value) * (1 - Math.exp(-dt * 5))
    const p = this.pointer.value
    if (target) { p.x = target[0]; p.y = target[1] }
    p.z += ((building && target ? 1 : 0) - p.z) * (1 - Math.exp(-dt * 9))
    if (this.changed || this.drops.size > 0 || tool !== this.tool || this.far !== this.wasFar) {
      this.tool = tool
      this.wasFar = this.far
      this.changed = false
      this.layRocks()
    }
    this.open *= Math.exp(-dt * 1.4)
    this.hatch.begin()
    this.hatch.put(at(this.start[0], 0, this.start[1]), 1, 1, 1, 0, 0, 0, 0, Math.min(1, 0.15 + this.open * 1.4))
    this.hatch.end()
    this.watch.begin()
    this.watch.put(at(this.end[0], 0, this.end[1], -0.35))
    this.watch.end()
  }
}
