import { useFrame } from '@react-three/fiber'
import { type ReactNode, useEffect, useMemo, useRef } from 'react'
import {
  Box3, type BufferAttribute, CanvasTexture, CylinderGeometry, type Group, IcosahedronGeometry, MeshStandardMaterial, Ray, SRGBColorSpace, SphereGeometry, TorusGeometry, Vector3,
} from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { model, part } from './shapes'
import { textured } from './texture'

/** Height of every walkable floor; the pool's water is at 0. */
export const DECK_Y = 0.2
export const TAP_PX = 6
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
/** What the camera looks at, shared so scenery can get out of the way. */
export const focus = new Vector3()

export const box = (w: number, h: number, d: number, r = 0.05) => new RoundedBoxGeometry(w, h, d, 3, r)
export const painted = new MeshStandardMaterial({ vertexColors: true, roughness: 0.55 })
export const chrome = new MeshStandardMaterial({ color: '#dfe9ee', roughness: 0.16, metalness: 1 })
/** Painted like `painted`, but with the surface of a handmade miniature. */
export const wood = textured(new MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }), 'wood', 2)
export const plaster = textured(new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), 'plaster', 7)
const felt = textured(new MeshStandardMaterial({ vertexColors: true, roughness: 1 }), 'felt', 6)
const meadow = textured(new MeshStandardMaterial({ color: '#9cc386', roughness: 1 }), 'lawn', 2.2)

const benchWood = model(
  ...[-0.27, -0.09, 0.09, 0.27].map((x, i) => part(box(0.16, 0.08, 2.4, 0.025), ['#b06a3c', '#a35f35', '#b87443', '#a9653a'][i], { at: [x, 0.46, 0] })),
  ...[0.66, 0.86, 1.06].map((y, i) => part(box(0.07, 0.15, 2.4, 0.025), ['#a35f35', '#8f4b30', '#b06a3c'][i], { at: [-0.36 - (y - 0.66) * 0.25, y, 0], turn: [0, 0, 0.24] })),
)
const benchIron = model(...[-0.85, 0.85].flatMap((z) => [
  part(box(0.09, 0.44, 0.1, 0.02), '#46535c', { at: [0.26, 0.22, z] }),
  part(box(0.09, 0.44, 0.1, 0.02), '#46535c', { at: [-0.28, 0.22, z] }),
  part(box(0.62, 0.06, 0.1, 0.02), '#46535c', { at: [0, 0.4, z] }),
  part(box(0.05, 0.7, 0.1, 0.02), '#46535c', { at: [-0.44, 0.75, z], turn: [0, 0, 0.24] }),
]))
/** Seats look towards +x. */
export const Bench = (props: { position: [number, number, number]; turn?: number }) => (
  <group position={props.position} rotation-y={props.turn ?? 0}>
    <mesh geometry={benchWood} material={wood} castShadow receiveShadow />
    <mesh geometry={benchIron} material={painted} castShadow receiveShadow />
  </group>
)
export const plant = model(
  part(new CylinderGeometry(0.36, 0.26, 0.6, 24), '#ef7f5f', { at: [0, 0.3, 0] }),
  part(new TorusGeometry(0.36, 0.05, 10, 24), '#f6957a', { at: [0, 0.6, 0], turn: [Math.PI / 2, 0, 0] }),
  part(new CylinderGeometry(0.32, 0.32, 0.04, 20), '#7a5a48', { at: [0, 0.59, 0] }),
  ...Array.from({ length: 9 }, (_, i) => {
    const a = i * 2.4
    const lean = 0.25 + (i / 9) * 0.55
    return part(new SphereGeometry(1, 12, 10), ['#4fa56d', '#6cc084', '#83cf96'][i % 3], {
      at: [Math.sin(a) * lean * 0.75, 1.45 - lean * 0.55, Math.cos(a) * lean * 0.75],
      turn: [Math.cos(a) * lean, 0, -Math.sin(a) * lean], size: [0.15, 0.55, 0.06 + (i % 2) * 0.05],
    })
  }),
)
/** A ball pushed in and out like hand-shaped wool. */
function clump(radius: number, seed: number) {
  const g = new IcosahedronGeometry(radius, 5)
  const p = g.attributes.position as BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => (v / radius) * 3.1 + seed)
    const k = 1 + 0.07 * Math.sin(x * 1.7 + Math.sin(y * 2.1)) + 0.06 * Math.sin(y * 2.3 + z * 1.4) + 0.05 * Math.sin(z * 3.3 - x)
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k)
  }
  const smooth = mergeVertices(g.deleteAttribute('normal').deleteAttribute('uv'), 1e-3)
  smooth.computeVertexNormals()
  return smooth
}
const roundTree = model(
  part(new CylinderGeometry(0.17, 0.27, 1.8, 14), '#8f5f42', { at: [0, 0.9, 0] }),
  part(clump(1.25, 1), '#6fae69', { at: [0, 2.6, 0] }),
  part(clump(0.85, 2), '#86c07a', { at: [0.85, 2.2, 0.3] }),
  part(clump(0.8, 3), '#5f9f63', { at: [-0.8, 2.15, -0.2] }),
  part(clump(0.75, 4), '#98cf88', { at: [0.1, 3.5, 0.2] }),
)
const firTree = model(
  part(new CylinderGeometry(0.2, 0.26, 0.9, 14), '#7a4c35', { at: [0, 0.45, 0] }),
  ...[[1.35, 1.35, '#3f8a5c'], [1.1, 2.15, '#479565'], [0.82, 2.9, '#3f8a5c'], [0.52, 3.6, '#52a371']].map(([r, y, c], i) =>
    part(clump(1, 5 + i), c as string, { at: [0, y as number, 0], size: [r as number, (r as number) * 0.72, r as number] })),
)

/** Draws on a canvas once and turns it into a colour texture. */
export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const map = new CanvasTexture(c)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8
  return map
}

export function Sign({ text, note, width, color = '#1b5f8c' }: { text: string; note?: string; width: number; color?: string }) {
  const map = useMemo(() => canvasTexture(768, 256, (g) => {
    g.fillStyle = '#fffdf9'
    g.beginPath()
    g.roundRect(6, 6, 756, 244, 60)
    g.fill()
    g.lineWidth = 12
    g.strokeStyle = color
    g.stroke()
    g.fillStyle = color
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = `800 ${note ? 104 : 140}px Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`
    g.fillText(text, 384, note ? 98 : 136)
    if (note) {
      g.font = '700 54px Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif'
      g.fillText(note, 384, 192)
    }
  }), [text, note, color])
  useEffect(() => () => map.dispose(), [map])
  return <mesh><planeGeometry args={[width, width / 3]} /><meshStandardMaterial map={map} transparent roughness={0.6} /></mesh>
}

const ray = new Ray()
const hit = new Vector3()

/** Hides its contents while they stand between the camera and the person it follows. */
export function Occluder({ children }: { children: ReactNode }) {
  const group = useRef<Group>(null)
  const bounds = useRef<Box3>(null)
  useFrame(({ camera }) => {
    bounds.current ??= new Box3().setFromObject(group.current!).expandByScalar(0.3)
    ray.origin.set(focus.x, 1, focus.z)
    ray.direction.copy(camera.position).sub(ray.origin)
    const reach = ray.direction.length()
    ray.direction.normalize()
    const b = bounds.current
    const between = !b.containsPoint(ray.origin) && ray.intersectBox(b, hit) !== null && hit.distanceTo(ray.origin) < reach
    group.current!.visible = !between && !b.containsPoint(camera.position)
  })
  return <group ref={group}>{children}</group>
}

const hill = clump(1, 9)
const hillWool = ['#a9cf98', '#bddca8', '#9fc792', '#c6e2b0'].map((color) => textured(new MeshStandardMaterial({ color, roughness: 1 }), 'felt', 30))
const HILLS = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2
  const away = 76 + (i % 3) * 5
  return { x: Math.sin(a) * away, z: Math.cos(a) * away, r: 15 + ((i * 7) % 5) * 1.6, material: hillWool[i % 4] }
})

/** Meadow, hills all the way round, and trees given as [x, z, size]. */
export function Landscape({ level, middle = 0, trees }: { level: number; middle?: number; trees: [number, number, number][] }) {
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[0, level, middle]} material={meadow} receiveShadow><circleGeometry args={[140, 48]} /></mesh>
      {HILLS.map(({ x, z, r, material }) => (
        <mesh key={`${x},${z}`} position={[x, level - 2.4, z + middle]} scale={[r, r * 0.6, r]} geometry={hill} material={material} />
      ))}
      {trees.map(([x, z, s], i) => (
        <Occluder key={`${x},${z}`}><mesh geometry={i % 3 === 1 ? firTree : roundTree} material={felt} position={[x, level, z]} scale={s} rotation-y={i * 1.9} /></Occluder>
      ))}
    </>
  )
}
