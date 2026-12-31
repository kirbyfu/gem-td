// The models that Blender makes (tools/art), by name. Each is one mesh, whose vertices carry what it is made of:
// docs/ASSETS.md, "What the vertices carry".
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import creatures from '../../../../build/art/creatures.glb?url'
import gems from '../../../../build/art/gems.glb?url'
import props from '../../../../build/art/props.glb?url'
import slates from '../../../../build/art/slates.glb?url'
import specials from '../../../../build/art/specials.glb?url'
import { QUALITY_NAMES, SLATES, SPECIALS, TYPES } from '../../content'

export type Models = (name: string) => THREE.BufferGeometry

/** Model names in the order of the kinds that stand: gems by type and quality, then specials with their upgrades. */
export const KIND_MODELS: readonly string[] = [
  ...TYPES.flatMap(({ name }) => QUALITY_NAMES.map((quality) => `${name}_${quality}`.toLowerCase())),
  // One without upgrades, the Stone of God, has no number.
  ...SPECIALS.flatMap(({ forms }) => forms.map((_, step) => `${(forms[0][0]).toLowerCase().replaceAll(' ', '_')}${forms.length > 1 ? `_${step}` : ''}`.replace('uranium_238', 'uranium'))),
]
/** In the order of the slates, which follow those. */
export const SLATE_MODELS: readonly string[] = SLATES.map(({ name }) => `slate_${name}`.toLowerCase().replace(' ', '_'))
/** By look. */
export const CREATURE_MODELS = ['walker', 'runner', 'heavy', 'small', 'flier', 'great_flier', 'boss', 'finale'] as const

export async function loadModels(): Promise<Models> {
  const loader = new GLTFLoader()
  const found = new Map<string, THREE.BufferGeometry>()
  await Promise.all([gems, specials, slates, creatures, props].map(async (url) => {
    const { scene } = await loader.loadAsync(url)
    scene.traverse((object) => { if (object instanceof THREE.Mesh) found.set(object.name, object.geometry as THREE.BufferGeometry) })
  }))
  return (name) => {
    const geometry = found.get(name)
    if (!geometry) throw new Error(`There is no model ${name}`)
    return geometry
  }
}
