import { type BufferGeometry, Color, Float32BufferAttribute, type Matrix4, Object3D } from 'three'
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

/** One painted part of a merged model. */
export function part(geometry: BufferGeometry, hex: string, place: Place = {}): BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone()
  g.applyMatrix4(matrix(place))
  const c = new Color(hex)
  const n = g.attributes.position.count
  g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3))
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(name)) g.deleteAttribute(name)
  return g
}

/** Joins parts so a detailed object is still a single draw call. */
export const model = (...parts: BufferGeometry[]): BufferGeometry => mergeGeometries(parts)!
