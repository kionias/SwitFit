import { BufferAttribute, type BufferGeometry, Color, LatheGeometry, type Matrix4, Object3D, Vector2 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

type Place = { at?: [number, number, number]; turn?: [number, number, number]; size?: number | [number, number, number] }

function matrix({ at = [0, 0, 0], turn = [0, 0, 0], size = 1 }: Place): Matrix4 {
  const o = new Object3D()
  o.position.set(...at)
  o.rotation.set(...turn)
  if (typeof size === 'number') o.scale.setScalar(size)
  else o.scale.set(...size)
  o.updateMatrix()
  return o.matrix
}

/** Turned on a lathe from its outline of [distance from the middle, height]. */
export const turned = (outline: number[][], segments = 30) => new LatheGeometry(outline.map(([x, y]) => new Vector2(x, y)), segments)

/** One painted part of a merged model. Always indexed, so neighbouring triangles share their corners. */
export function part(geometry: BufferGeometry, hex: string, place: Place = {}): BufferGeometry {
  const g = geometry.clone()
  g.applyMatrix4(matrix(place))
  const c = new Color(hex)
  const n = g.attributes.position.count
  const colors = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) c.toArray(colors, i * 3)
  g.setAttribute('color', new BufferAttribute(colors, 3))
  if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i))
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(name)) g.deleteAttribute(name)
  return g
}

/** Joins parts so a detailed object is still a single draw call. */
export const model = (...parts: BufferGeometry[]): BufferGeometry => mergeGeometries(parts)!
