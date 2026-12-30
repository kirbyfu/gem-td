// What happens to the picture after it is drawn: bloom, grading, and the moods of big moments.
import * as THREE from 'three/webgpu'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { dot, float, mix, pass, renderOutput, screenUV, smoothstep, uniform, vec3, vec4 } from 'three/tsl'

export class Post {
  /** 0 to 1: the light goes out of the board for a breath before a flash. */
  readonly hush = uniform(0)
  /** Added light over the whole picture. */
  readonly flash = uniform(0)
  private readonly pipeline: THREE.RenderPipeline

  constructor(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.Camera) {
    const drawn = pass(scene, camera, { samples: 4 }).getTextureNode()
    // Only what is brighter than anything the moon lights.
    const glow = bloom(drawn, 0.55, 0.45, 0.85)
    glow.smoothWidth.value = 0.6
    glow.setResolutionScale(0.25)
    const lit = drawn.rgb.add(glow.rgb)
    const grey = dot(lit, vec3(0.3, 0.59, 0.11))
    const off = screenUV.sub(0.5).length()
    const vignette = smoothstep(0.95, 0.35, off).mul(0.32).add(0.68)
    // Cold shadows, warm lights.
    const toned = mix(vec3(grey), lit, float(1.14).sub(this.hush.mul(0.5))).max(0).mul(mix(vec3(0.93, 0.98, 1.1), vec3(1.03, 1, 0.96), smoothstep(0.02, 0.6, grey)))
    const mood = toned.mul(vignette).mul(float(1).sub(this.hush.mul(0.5))).add(this.flash.mul(vec3(0.5, 0.52, 0.6)))
    this.pipeline = new THREE.RenderPipeline(renderer, renderOutput(vec4(mood, 1), THREE.ACESFilmicToneMapping, THREE.SRGBColorSpace))
    this.pipeline.outputColorTransform = false
  }

  render(): void { this.pipeline.render() }
}
