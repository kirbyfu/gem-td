// Grey-box geometry. Milestone 3 brings the real models.
import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** Several shapes as one, with a flat face to every triangle. */
function join(...parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const joined = mergeGeometries(parts.map((part) => {
    const plain = part.index ? part.toNonIndexed() : part
    plain.deleteAttribute('uv')
    return plain
  }))
  joined.computeVertexNormals()
  return joined
}

/** The same shape `count` times round the vertical axis. */
const around = (count: number, make: () => THREE.BufferGeometry): THREE.BufferGeometry[] =>
  Array.from({ length: count }, (_, i) => make().rotateY((i / count) * Math.PI * 2))

const cylinder = (top: number, bottom: number, height: number, sides: number): THREE.CylinderGeometry => new THREE.CylinderGeometry(top, bottom, height, sides)
/** A crystal: a prism with a point on top. */
const spike = (radius: number, height: number, sides = 5): THREE.BufferGeometry[] => [
  cylinder(radius, radius * 0.75, height * 0.65, sides).translate(0, height * 0.325, 0),
  new THREE.ConeGeometry(radius, height * 0.35, sides).translate(0, height * 0.825, 0),
]
/** A cut diamond standing on its point. */
const brilliant = (radius: number): THREE.BufferGeometry[] => [
  cylinder(radius * 0.58, radius, radius * 0.4, 8).translate(0, radius * 0.75, 0),
  cylinder(radius, 0.01, radius * 1.1, 8),
]

/** By gem type, about 0.75 across and centred on the middle. */
export const gemShapes = (): THREE.BufferGeometry[] => [
  // Amethyst: a cluster of points
  join(...spike(0.2, 0.95, 6).map((part) => part.translate(0, -0.42, 0)), ...around(3, () => join(...spike(0.13, 0.55)).translate(0.24, -0.42, 0))),
  // Aquamarine: a drop
  join(new THREE.IcosahedronGeometry(0.31, 1), new THREE.ConeGeometry(0.22, 0.34, 8).translate(0, 0.38, 0)),
  // Diamond
  join(...brilliant(0.4)).translate(0, -0.05, 0),
  // Emerald: a step cut
  join(cylinder(0.3, 0.44, 0.2, 4).rotateY(Math.PI / 4).scale(0.85, 1, 1.15).translate(0, 0.24, 0), cylinder(0.44, 0.44, 0.44, 4).rotateY(Math.PI / 4).scale(0.85, 1, 1.15).translate(0, -0.08, 0)),
  // Opal: a dome
  new THREE.SphereGeometry(0.38, 14, 8).scale(1, 0.82, 1),
  // Ruby
  new THREE.DodecahedronGeometry(0.4),
  // Sapphire: a long lozenge
  new THREE.OctahedronGeometry(0.42).scale(0.85, 1.3, 0.85),
  // Topaz: a three-sided prism
  join(cylinder(0.26, 0.46, 0.62, 3)),
]

/** By special, about a tile across. Each is meant to be told apart from above. */
export const specialShapes = (): THREE.BufferGeometry[] => [
  // Malachite: a clover of three stones
  join(...around(3, () => new THREE.IcosahedronGeometry(0.25, 1).translate(0.25, -0.05, 0)), new THREE.IcosahedronGeometry(0.2, 1).translate(0, 0.3, 0)),
  // Silver: a cross of blades
  join(new THREE.BoxGeometry(0.98, 0.3, 0.16), new THREE.BoxGeometry(0.16, 0.3, 0.98), ...spike(0.16, 0.8, 4)),
  // Star Ruby: a six-pointed star
  join(...around(6, () => new THREE.ConeGeometry(0.15, 0.36, 4).rotateZ(-Math.PI / 2).translate(0.38, 0, 0)), new THREE.DodecahedronGeometry(0.28)),
  // Jade: a ring with a bead in it
  join(new THREE.TorusGeometry(0.36, 0.12, 6, 14).rotateX(Math.PI / 2), new THREE.IcosahedronGeometry(0.17, 1).translate(0, 0.1, 0)),
  // Red Crystal: tall spikes pointing at the sky
  join(...spike(0.17, 1.45, 6).map((part) => part.translate(0, -0.35, 0)), ...around(4, () => join(...spike(0.11, 0.95)).rotateZ(-0.35).translate(0.2, -0.35, 0))),
  // Blood Stone: a heavy stone full of thorns
  join(new THREE.IcosahedronGeometry(0.36, 0), ...around(5, () => new THREE.ConeGeometry(0.1, 0.34, 4).rotateZ(-1.2).translate(0.4, 0.05, 0)), new THREE.ConeGeometry(0.1, 0.34, 4).translate(0, 0.45, 0)),
  // Black Opal: a ball with a ring round it
  join(new THREE.SphereGeometry(0.29, 12, 8).translate(0, 0.08, 0), new THREE.RingGeometry(0.42, 0.56, 24).rotateX(-Math.PI / 2).translate(0, 0.08, 0)),
  // Dark Emerald: an hourglass
  join(cylinder(0.42, 0.06, 0.45, 4).translate(0, 0.32, 0), cylinder(0.06, 0.42, 0.45, 4).translate(0, -0.12, 0)),
  // Gold: a stepped pyramid
  join(new THREE.BoxGeometry(0.88, 0.2, 0.88).translate(0, -0.2, 0), new THREE.BoxGeometry(0.6, 0.2, 0.6), new THREE.BoxGeometry(0.32, 0.26, 0.32).translate(0, 0.22, 0)),
  // Pink Diamond: a very large brilliant
  join(...brilliant(0.55)).translate(0, 0.08, 0),
  // Uranium: three rods
  join(...around(3, () => cylinder(0.13, 0.13, 0.85, 8).translate(0.24, 0.05, 0)), cylinder(0.46, 0.46, 0.08, 12).translate(0, -0.1, 0)),
  // Yellow Sapphire: a sun
  join(cylinder(0.3, 0.3, 0.3, 12), ...around(8, () => new THREE.BoxGeometry(0.2, 0.1, 0.07).translate(0.42, 0, 0)), new THREE.OctahedronGeometry(0.22).translate(0, 0.25, 0)),
  // Tourmaline: a slanting crystal between two others
  join(...[0, 1, 2].flatMap((i) => spike(0.15, 1.1, 6).map((part) => part.translate(0, -0.45, 0).rotateZ((i - 1) * 0.65)))),
]

/** By look: walker, runner, heavy, small, flier, great flier, boss, finale. They face +z. */
export const creatureShapes = (): THREE.BufferGeometry[] => [
  join(new THREE.IcosahedronGeometry(0.3, 0), new THREE.ConeGeometry(0.1, 0.22, 4).rotateX(Math.PI / 2).translate(0, 0.05, 0.32)),
  new THREE.ConeGeometry(0.23, 0.85, 5).rotateX(Math.PI / 2),
  join(new THREE.BoxGeometry(0.6, 0.45, 0.68), new THREE.BoxGeometry(0.36, 0.2, 0.4).translate(0, 0.3, 0)),
  new THREE.OctahedronGeometry(0.25),
  join(...wings(0.62), new THREE.OctahedronGeometry(0.2).scale(0.8, 0.8, 1.7)),
  join(...wings(0.9), new THREE.OctahedronGeometry(0.28).scale(0.8, 0.9, 1.9), new THREE.ConeGeometry(0.12, 0.5, 4).rotateX(-Math.PI / 2).translate(0, 0, -0.5)),
  join(new THREE.DodecahedronGeometry(0.62), ...around(6, () => new THREE.ConeGeometry(0.16, 0.5, 4).rotateZ(-1).translate(0.62, 0.25, 0))),
  join(new THREE.IcosahedronGeometry(0.8, 1), new THREE.TorusGeometry(1.15, 0.09, 5, 28).rotateX(Math.PI / 2), ...around(8, () => new THREE.ConeGeometry(0.14, 0.6, 4).translate(0.5, 0.85, 0))),
]

function wings(span: number): THREE.BufferGeometry[] {
  return [-1, 1].map((side) => new THREE.ConeGeometry(0.28, span, 3).scale(1, 1, 0.3).rotateX(Math.PI / 2).rotateY((side * Math.PI) / 2 + side * 0.35).translate((side * span) / 2, 0.04, -0.08))
}

/** A T whose stem ends in a point, lying flat and pointing along +x from the middle of its bar. */
export function waystoneShape(height: number): THREE.BufferGeometry {
  const outline = [[-0.38, -1.38], [0.38, -1.38], [0.38, -0.38], [0.95, -0.38], [1.42, 0], [0.95, 0.38], [0.38, 0.38], [0.38, 1.38], [-0.38, 1.38]]
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)))
  const bevel = 0.04
  return new THREE.ExtrudeGeometry(shape, { depth: height - bevel, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1 }).rotateX(-Math.PI / 2)
}
