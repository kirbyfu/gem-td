// Renderer, the room that everything mirrors, the lamp, and the picture's finish (bloom, soft edges, grading).
import * as THREE from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import roomFile from '../../../../build/art/jeweller/room.hdr?url'

export const GLOWS = 8
/** What every material shares. */
export const shared = {
  uTime: { value: 0 },
  /** How far everything but the new gems has stepped back while there are any to choose from, 0 to 1. */
  uAside: { value: 0 },
  /** The pool of light under the lamp: middle x, z, reach, how dark it is outside. */
  uPool: { value: new THREE.Vector4(0, 0, 16, 0.16) },
  uGlowAt: { value: Array.from({ length: GLOWS }, () => new THREE.Vector4(0, 0, 0, 1)) },
  uGlowColor: { value: Array.from({ length: GLOWS }, () => new THREE.Vector3()) },
}

/** Fades what lies outside the lamp's pool, and adds the light of attacks. */
export const SHARED_GLSL = /* glsl */`
uniform float uTime; uniform float uAside; uniform vec4 uPool; uniform vec4 uGlowAt[${GLOWS}]; uniform vec3 uGlowColor[${GLOWS}];
float lampPool(vec3 w) { float d = length((w.xz - uPool.xy) * vec2(1.0, 1.15)) / uPool.z; return mix(uPool.w, 1.0, 1.0 - smoothstep(0.35, 1.25, d)); }
/** What has stepped back is dim and has little colour. */
vec3 stepBack(vec3 c, float much) { return mix(c, mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))), c, 0.35) * 0.42, much * uAside); }
vec3 glowLight(vec3 w, vec3 n) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${GLOWS}; i++) {
    vec3 to = uGlowAt[i].xyz - w; float d2 = dot(to, to); float r = uGlowAt[i].w;
    if (d2 < r * r) sum += uGlowColor[i] * max(0.0, dot(n, to) / sqrt(d2 + 0.001) * 0.8 + 0.2) * pow(1.0 - d2 / (r * r), 2.0) / (0.6 + d2);
  }
  // Many at once don't add up to a white fog.
  return sum / (1.0 + 0.55 * max(sum.r, max(sum.g, sum.b)));
}`

const QUAD_VERTEX = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }'
export function pass(fragment: string, uniforms: Record<string, THREE.IUniform>, extra: Partial<THREE.ShaderMaterialParameters> = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader: QUAD_VERTEX, fragmentShader: fragment, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra })
}
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
quad.frustumCulled = false
const flat = new THREE.Scene().add(quad)
const eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
export function run(renderer: THREE.WebGLRenderer, material: THREE.Material, target: THREE.WebGLRenderTarget | null): void {
  quad.material = material
  renderer.setRenderTarget(target)
  renderer.render(flat, eye)
}

export const GRADE = /* glsl */`
vec3 tone(vec3 c) {
  // Highlights roll off by their brightest channel, so that a red stays red.
  c *= 1.06;
  float peak = max(c.r, max(c.g, c.b));
  float over = max(0.0, peak - 0.62);
  float to = peak - over + 0.38 * (over / (over + 0.42));
  vec3 kept = c * (to / max(peak, 1e-4));
  float white = 1.0 - 1.0 / (0.13 * max(0.0, peak - to) + 1.0);
  c = mix(kept, vec3(to), white);
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  // A little weight in the darks, warm lights, cool shadows.
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.32);
  float l = dot(c, vec3(0.3, 0.6, 0.1));
  c += mix(vec3(0.004, 0.006, 0.014), vec3(0.012, 0.004, -0.012), smoothstep(0.1, 0.7, l));
  return c;
}`

export class Light {
  readonly renderer: THREE.WebGLRenderer
  /** The room for metals, and the sharper one that stones look into. */
  room!: THREE.Texture
  gemRoom!: THREE.CubeTexture
  readonly sun = new THREE.DirectionalLight('#ffdcae', 3.6)
  private readonly target: THREE.WebGLRenderTarget
  private readonly mips: THREE.WebGLRenderTarget[]
  private readonly down: THREE.ShaderMaterial
  private readonly up: THREE.ShaderMaterial
  private readonly finish: THREE.ShaderMaterial
  /** Darker before a great moment, and lit up by it. */
  readonly hush = { value: 0 }
  readonly flash = { value: 0 }

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    const r = this.renderer
    r.shadowMap.enabled = true
    r.shadowMap.type = THREE.PCFShadowMap
    r.toneMapping = THREE.NoToneMapping
    r.outputColorSpace = THREE.LinearSRGBColorSpace
    r.info.autoReset = false
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) })
    const half = (): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false })
    this.mips = Array.from({ length: 6 }, half)
    this.down = pass(/* glsl */`
      varying vec2 vUv; uniform sampler2D map; uniform vec2 texel; uniform float first;
      vec3 at(vec2 o) { vec3 c = min(texture2D(map, vUv + o * texel).rgb, vec3(24.0)); return c / mix(1.0, 1.0 + max(c.r, max(c.g, c.b)) * 0.25, first); }
      void main() { vec3 c = at(vec2(0.0)) * 4.0 + at(vec2(1.0)) + at(vec2(-1.0)) + at(vec2(1.0, -1.0)) + at(vec2(-1.0, 1.0)); gl_FragColor = vec4(c / 8.0, 1.0); }`,
      { map: { value: null }, texel: { value: new THREE.Vector2() }, first: { value: 0 } })
    this.up = pass(/* glsl */`
      varying vec2 vUv; uniform sampler2D map; uniform vec2 texel; uniform float share;
      vec3 at(vec2 o) { return texture2D(map, vUv + o * texel).rgb; }
      void main() {
        vec3 c = at(vec2(-2.0, 0.0)) + at(vec2(2.0, 0.0)) + at(vec2(0.0, 2.0)) + at(vec2(0.0, -2.0)) + 2.0 * (at(vec2(1.0)) + at(vec2(-1.0)) + at(vec2(1.0, -1.0)) + at(vec2(-1.0, 1.0)));
        gl_FragColor = vec4(c / 12.0, share);
      }`, { map: { value: null }, texel: { value: new THREE.Vector2() }, share: { value: 0.5 } },
      { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor })
    this.finish = pass(/* glsl */`
      varying vec2 vUv; uniform sampler2D map; uniform sampler2D soft; uniform sampler2D wide; uniform sampler2D depth; uniform mat4 back; uniform vec2 texel; uniform float uTime; uniform vec4 board; uniform float hush; uniform float flash;
      ${GRADE}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        float z = texture2D(depth, vUv).r;
        vec4 w = back * vec4(vec3(vUv, z) * 2.0 - 1.0, 1.0); w /= w.w;
        // Outside the board, and below it, the bench is out of focus.
        vec2 off = max(abs(w.xz) - board.xy, 0.0);
        float blur = smoothstep(0.3, 2.6, length(off) + max(0.0, -w.y - 0.5) * 2.0);
        vec3 c = texture2D(map, vUv).rgb;
        vec3 b0 = texture2D(soft, vUv).rgb, b1 = texture2D(wide, vUv).rgb;
        vec3 disc = vec3(0.0); float sum = 0.0;
        if (blur > 0.01) {
          for (int i = 0; i < 12; i++) { float a = float(i) * 2.39996 + 0.7, r = sqrt((float(i) + 0.5) / 12.0); disc += min(texture2D(soft, vUv + vec2(cos(a), sin(a)) * r * texel * 9.0 * blur).rgb, vec3(6.0)); sum += 1.0; }
          c = mix(c, disc / sum, smoothstep(0.0, 0.35, blur));
        }
        c += max(b1 - 0.10, 0.0) * 0.30 + b1 * 0.05;
        vec2 v = (vUv - 0.5) * vec2(1.0, 0.92);
        c *= 1.0 - smoothstep(0.25, 0.85, length(v) * 1.15) * 0.55;
        // A flash is more light on all there is, not a veil before it.
        c *= (1.0 - hush) * (1.0 + vec3(1.0, 0.92, 0.78) * flash * 7.0);
        c = tone(c);
        c += (hash(vUv * 1000.0 + fract(uTime) * 13.0) - 0.5) * 0.012;
        gl_FragColor = vec4(c, 1.0);
      }`, { map: { value: null }, soft: { value: null }, wide: { value: null }, depth: { value: null }, back: { value: new THREE.Matrix4() }, texel: { value: new THREE.Vector2() }, uTime: shared.uTime, hush: this.hush, flash: this.flash, board: { value: new THREE.Vector4(20.9, 16.9, 0, 0) } })
    const s = this.sun.shadow
    this.sun.castShadow = true
    s.mapSize.set(2048, 2048)
    s.radius = 2.2
    s.bias = -0.0006
    s.normalBias = 0.012
  }

  /** The room: a wooden lounge at night, with a jeweller's lights added. */
  async load(): Promise<void> {
    const hdr = await new HDRLoader().loadAsync(roomFile)
    hdr.mapping = THREE.EquirectangularReflectionMapping
    hdr.wrapS = THREE.RepeatWrapping
    const make = (gem: boolean): THREE.WebGLRenderTarget => {
      const target = new THREE.WebGLRenderTarget(1024, 512, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping })
      target.texture.mapping = THREE.EquirectangularReflectionMapping
      run(this.renderer, pass(/* glsl */`
        varying vec2 vUv; uniform sampler2D map; uniform float gem;
        const float PI = 3.14159265;
        vec3 at(float up, float round) { up = radians(up); round = radians(round); return vec3(cos(up) * sin(round), sin(up), cos(up) * cos(round)); }
        float box(vec3 d, vec3 to, vec2 half_) { vec3 x = normalize(cross(vec3(0.0, 1.0, 0.001), to)), y = cross(to, x); float f = dot(d, to); vec2 p = vec2(dot(d, x), dot(d, y)) / max(f, 0.001); vec2 q = abs(p) - half_; return f > 0.0 ? 1.0 - smoothstep(-0.02, 0.03, max(q.x, q.y)) : 0.0; }
        float spot(vec3 d, vec3 to, float size) { return 1.0 - smoothstep(size * 0.7, size, acos(clamp(dot(d, to), -1.0, 1.0))); }
        void main() {
          float a = (vUv.x - 0.5) * 2.0 * PI, e = (vUv.y - 0.5) * PI;
          vec3 d = vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a));
          vec3 c = min(texture2D(map, vec2(vUv.x + 0.3, vUv.y)).rgb, vec3(30.0));
          c = pow(c, vec3(1.05)) * mix(0.9, 0.75, gem);
          float up = d.y;
          // The lamp: a broad warm shade up to the left. A cool window behind. A strip to the right.
          c += vec3(1.0, 0.86, 0.66) * mix(13.0, 5.0, gem) * box(d, normalize(vec3(-0.62, 0.72, -0.3)), vec2(0.34, 0.24));
          c += vec3(0.62, 0.78, 1.0) * mix(3.6, 5.0, gem) * box(d, normalize(vec3(0.55, 0.42, -0.72)), vec2(0.2, 0.42));
          c += vec3(1.0, 0.9, 0.78) * mix(3.0, 5.0, gem) * box(d, normalize(vec3(0.9, 0.5, 0.42)), vec2(0.09, 0.6));
          if (gem > 0.5) {
            // Rings of small lights for the sparkle, and a glow from below, which is the gold under each stone.
            for (int i = 0; i < 14; i++) { float r = float(i) * 360.0 / 14.0; c += vec3(1.0, 0.96, 0.9) * 26.0 * spot(d, at(38.0 + 9.0 * mod(float(i), 2.0), r + 6.0), 0.055); }
            for (int i = 0; i < 9; i++) { float r = float(i) * 40.0; c += vec3(0.92, 0.96, 1.0) * 22.0 * spot(d, at(68.0, r), 0.06); }
            c += vec3(1.0, 0.95, 0.88) * 0.72 * smoothstep(0.05, 0.5, up) * (1.0 - smoothstep(0.93, 0.98, up));
            c += vec3(0.95, 0.9, 0.84) * 0.42 * smoothstep(0.15, -0.5, up);
            // The one who looks casts a shadow: that is what gives a stone its dark facets.
            float head = 1.0 - smoothstep(0.16, 0.3, acos(dot(d, normalize(vec3(0.0, 0.9, 0.43)))));
            c *= 1.0 - 0.9 * head;
          } else {
            c += vec3(0.9, 0.8, 0.7) * 0.10;
            c *= mix(0.35, 1.0, smoothstep(-0.4, 0.1, up));
          }
          gl_FragColor = vec4(c, 1.0);
        }`, { map: { value: hdr }, gem: { value: gem ? 1 : 0 } }), target)
      return target
    }
    const forGems = make(true)
    const cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
    cube.fromEquirectangularTexture(this.renderer, forGems.texture)
    this.gemRoom = cube.texture
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.room = pmrem.fromEquirectangular(make(false).texture).texture
    this.renderer.setRenderTarget(null)
  }

  resize(width: number, height: number, ratio: number): void {
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(width, height, false)
    this.wide = width * ratio
    this.high = height * ratio
    // On a sharp screen half the pixels are still enough, on a plain one the board would blur.
    this.least = Math.min(1, Math.max(0.5, 0.75 / ratio))
    this.share = Math.max(this.share, this.least)
    this.fit()
  }
  private wide = 1
  private high = 1
  /** The share of the window's pixels that the board is drawn with, each way. */
  share = 1
  private last = 0
  private mean = 16
  private since = 0
  private patience = 4000
  private least = 0.75
  private fit(): void {
    let [w, h] = [Math.round(this.wide * this.share), Math.round(this.high * this.share)]
    this.target.setSize(w, h)
    for (const mip of this.mips) mip.setSize(w = Math.max(2, w >> 1), h = Math.max(2, h >> 1))
  }

  /** Draws with fewer pixels while frames take too long, and tries more again after a while, each time later. */
  keepUp(now: number): void {
    const took = now - this.last
    this.last = now
    // Not the first after a pause, nor one that something else held up.
    if (took <= 0 || took > 120) return
    this.mean += (took - this.mean) * 0.025
    this.since += took
    if (this.mean > 21 && this.share > this.least && this.since > 1800) {
      if (this.since < 4000 && this.share < 1) this.patience = Math.min(60000, this.patience * 2)
      this.share = Math.max(this.least, this.share * 0.85)
    } else if (this.mean < 17.2 && this.share < 1 && this.since > this.patience) this.share = Math.min(1, this.share / 0.85)
    else return
    this.since = 0
    this.mean = 17
    this.fit()
  }

  /** Lights what the camera is aimed at: the lamp goes along with it. */
  aim(x: number, z: number, wide: number): void {
    const reach = Math.min(23, wide * 0.62)
    const step = (reach * 2) / 2048
    // In whole texels, or the shadows' edges crawl when the picture is moved.
    const [sx, sz] = [Math.round(x / step) * step, Math.round(z / step) * step]
    this.sun.position.set(sx - 9, 15, sz - 6)
    this.sun.target.position.set(sx, 0, sz)
    this.sun.target.updateMatrixWorld()
    const c = this.sun.shadow.camera
    if (c.right !== reach) {
      c.left = c.bottom = -reach
      c.right = c.top = reach
      c.near = 2
      c.far = 44
      c.updateProjectionMatrix()
    }
    shared.uPool.value.set(x - wide * 0.02, z - wide * 0.02, Math.max(9, Math.min(34, wide * 0.7)), 0.2 + 0.4 * Math.min(1, wide / 48))
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    const r = this.renderer
    r.info.reset()
    r.setRenderTarget(this.target)
    r.render(scene, camera)
    r.shadowMap.autoUpdate = false
    let from: THREE.Texture = this.target.texture
    let [w, h] = [this.target.width, this.target.height]
    for (const [i, mip] of this.mips.entries()) {
      this.down.uniforms.map!.value = from
      this.down.uniforms.texel!.value.set(1 / w, 1 / h)
      this.down.uniforms.first!.value = i === 0 ? 1 : 0
      run(r, this.down, mip)
      from = mip.texture
      ;[w, h] = [mip.width, mip.height]
    }
    r.autoClear = false
    for (let i = this.mips.length - 1; i > 1; i--) {
      const mip = this.mips[i]!
      this.up.uniforms.map!.value = mip.texture
      this.up.uniforms.texel!.value.set(0.5 / mip.width, 0.5 / mip.height)
      this.up.uniforms.share!.value = 0.62
      run(r, this.up, this.mips[i - 1]!)
    }
    r.autoClear = true
    const f = this.finish.uniforms
    f.map!.value = this.target.texture
    f.soft!.value = this.mips[0]!.texture
    f.wide!.value = this.mips[1]!.texture
    f.depth!.value = this.target.depthTexture
    f.texel!.value.set(1 / this.target.width, 1 / this.target.height)
    f.back!.value.copy(camera.projectionMatrixInverse).premultiply(camera.matrixWorld)
    run(r, this.finish, null)
    r.shadowMap.autoUpdate = true
  }
}
