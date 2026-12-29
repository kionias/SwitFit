import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import {
  type BufferGeometry, CanvasTexture, CapsuleGeometry, Color, CylinderGeometry, ExtrudeGeometry, IcosahedronGeometry,
  type InstancedMesh, MeshStandardMaterial, Object3D, Path, RepeatWrapping, SRGBColorSpace, Shape, SphereGeometry, TorusGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { DECK, LANES, POOL, type Point } from '../../shared/motion'
import { model, part } from './shapes'
import { floorMaterial, surfaceMaterial } from './water'

export const DECK_Y = 0.2
export const DEPTH = 1.5
const TAP_PX = 6
const WALL_X = -DECK.halfWidth - 0.6
const WALL_Z = DECK.maxZ + 0.6
const WALL_H = 6.5
const WALL_D = 0.55
const LANE_W = (POOL.halfWidth * 2) / LANES
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

const box = (w: number, h: number, d: number, r = 0.05) => new RoundedBoxGeometry(w, h, d, 3, r)
const painted = new MeshStandardMaterial({ vertexColors: true, roughness: 0.55 })
const plaster = new MeshStandardMaterial({ color: '#fff1e2', emissive: '#4a3a2c', roughness: 0.9 })
const trim = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 })
const coping = new MeshStandardMaterial({ color: '#fffaf2', roughness: 0.35 })
const chrome = new MeshStandardMaterial({ color: '#dfe9ee', roughness: 0.16, metalness: 1 })
const grass = new MeshStandardMaterial({ color: '#a3c98f', roughness: 1 })

/** A wall panel with evenly spaced arched windows, plus the frames that sit in them. */
function arcade(length: number, windows: number) {
  const wall = new Shape().moveTo(0, -0.6).lineTo(length, -0.6).lineTo(length, WALL_H).lineTo(0, WALL_H).closePath() as Shape
  const step = length / windows
  const r = step * 0.33
  const frames: BufferGeometry[] = []
  for (let i = 0; i < windows; i++) {
    const c = (i + 0.5) * step
    const spring = 5.6 - r
    const hole = new Path().moveTo(c - r, 1.1)
    hole.lineTo(c - r, spring)
    hole.absarc(c, spring, r, Math.PI, 0, true)
    hole.lineTo(c + r, 1.1)
    hole.closePath()
    wall.holes.push(hole)
    const z = WALL_D / 2
    frames.push(
      part(new TorusGeometry(r, 0.09, 8, 28, Math.PI), '#ffffff', { at: [c, spring, z] }),
      part(new CylinderGeometry(0.09, 0.09, spring - 1.1, 8), '#ffffff', { at: [c - r, (spring + 1.1) / 2, z] }),
      part(new CylinderGeometry(0.09, 0.09, spring - 1.1, 8), '#ffffff', { at: [c + r, (spring + 1.1) / 2, z] }),
      part(new CylinderGeometry(0.045, 0.045, 4.5, 6), '#ffffff', { at: [c, 3.35, z] }),
      part(new CylinderGeometry(0.045, 0.045, r * 2, 6), '#ffffff', { at: [c, spring, z], turn: [0, 0, Math.PI / 2] }),
      part(box(r * 2 + 0.5, 0.16, WALL_D + 0.35), '#fff7ea', { at: [c, 1.06, z] }),
    )
  }
  frames.push(
    part(box(length, 0.3, WALL_D + 0.35, 0.1), '#ffffff', { at: [length / 2, WALL_H, WALL_D / 2] }),
    part(box(length, 0.35, WALL_D + 0.16, 0.06), '#7cc9c8', { at: [length / 2, DECK_Y + 0.17, WALL_D / 2] }),
  )
  return {
    wall: new ExtrudeGeometry(wall, { depth: WALL_D, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2, curveSegments: 24 }),
    frames: model(...frames),
  }
}

/** Small stone tiles, drawn once and reused as colour and height. */
function tileTexture() {
  const size = 256
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.fillStyle = '#d9c0a0'
  g.fillRect(0, 0, size, size)
  const tones = ['#fbe9d2', '#f7e2c8', '#fdeeda', '#f9e5cd']
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 2; x++) {
      g.fillStyle = tones[y * 2 + x]
      g.beginPath()
      g.roundRect(x * 128 + 3, y * 128 + 3, 122, 122, 8)
      g.fill()
    }
  }
  return c
}

const DECKS: [number, number, number, number][] = (() => {
  const w = DECK.halfWidth + 0.6 - POOL.halfWidth
  return [
    [-(POOL.halfWidth + w / 2), 12.5, w, 36.2],
    [POOL.halfWidth + w / 2, 12.5, w, 36.2],
    [0, (DECK.minZ - 0.6) / 2, POOL.halfWidth * 2, -DECK.minZ + 0.6],
    [0, (POOL.length + WALL_Z) / 2, POOL.halfWidth * 2, WALL_Z - POOL.length],
  ]
})()

function Buoys() {
  const ref = useRef<InstancedMesh>(null)
  const perRope = Math.floor(POOL.length / 0.28)
  const ropes = LANES - 1
  const shape = useMemo(() => new CapsuleGeometry(0.085, 0.07, 6, 14), [])
  useLayoutEffect(() => {
    const mesh = ref.current!
    const o = new Object3D()
    const colors = [new Color('#ffc93c'), new Color('#ffffff'), new Color('#2f6fc4')]
    for (let r = 0; r < ropes; r++) {
      for (let i = 0; i < perRope; i++) {
        o.position.set(-POOL.halfWidth + (r + 1) * LANE_W, 0.03, 0.14 + i * 0.28)
        o.rotation.set(Math.PI / 2, 0, 0)
        o.updateMatrix()
        const n = r * perRope + i
        mesh.setMatrixAt(n, o.matrix)
        mesh.setColorAt(n, i < 14 || i >= perRope - 14 ? colors[2] : colors[Math.floor(i / 5) % 2])
      }
    }
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor!.needsUpdate = true
  }, [perRope, ropes])
  return (
    <instancedMesh ref={ref} args={[shape, undefined, perRope * ropes]} frustumCulled={false}>
      <meshStandardMaterial roughness={0.28} />
    </instancedMesh>
  )
}

function props() {
  const block = model(
    part(box(0.95, 0.5, 0.75, 0.08), '#2f6fc4', { at: [0, 0.25, 0] }),
    part(box(1.02, 0.1, 0.86, 0.045), '#ffffff', { at: [0, 0.55, 0], turn: [0.1, 0, 0] }),
    part(new CylinderGeometry(0.035, 0.035, 0.6, 10), '#dfe9ee', { at: [0, 0.38, 0.36], turn: [0, 0, Math.PI / 2] }),
  )
  const bench = model(
    ...[-0.24, 0, 0.24].map((x) => part(box(0.2, 0.08, 2.4, 0.035), '#d99a63', { at: [x, 0.44, 0] })),
    ...[-0.9, 0.9].map((z) => part(box(0.66, 0.4, 0.12, 0.04), '#ffffff', { at: [0, 0.2, z] })),
  )
  const plant = model(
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
  const chair = model(
    ...[[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]].map(([x, z]) =>
      part(new CylinderGeometry(0.045, 0.06, 1.75, 10), '#ffffff', { at: [x, 0.87, z], turn: [z * -0.16, 0, x * 0.16] })),
    ...[0.45, 0.9, 1.35].map((y) => part(new CylinderGeometry(0.035, 0.035, 0.86, 8), '#ffffff', { at: [0.44, y, 0], turn: [Math.PI / 2, 0, 0] })),
    part(box(0.95, 0.12, 0.95, 0.05), '#ff7d6b', { at: [0, 1.75, 0] }),
    part(box(0.12, 0.85, 0.95, 0.05), '#ff7d6b', { at: [-0.42, 2.15, 0], turn: [0, 0, 0.12] }),
    part(new TorusGeometry(0.27, 0.075, 12, 28), '#ffffff', { at: [0.5, 1.1, 0], turn: [0, Math.PI / 2, 0] }),
    part(new CylinderGeometry(0.035, 0.035, 2.6, 8), '#ffffff', { at: [-0.5, 2.6, 0] }),
    part(new SphereGeometry(1.15, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.4), '#ffc93c', { at: [-0.3, 3.05, 0], size: [1, 0.75, 1] }),
  )
  const boards = model(
    part(box(0.6, 0.1, 1.7, 0.04), '#ffffff', { at: [0, 0.12, 0] }),
    ...['#ff7d6b', '#ffc93c', '#4fcfae', '#56b4f0', '#a586e0', '#ff9ec2'].map((c, i) =>
      part(box(0.5, 0.66, 0.1, 0.045), c, { at: [0, 0.48, -0.66 + i * 0.26], turn: [0.16, 0, 0] })),
  )
  const ball = model(
    ...['#ff7d6b', '#ffffff', '#56b4f0', '#ffffff', '#ffc93c', '#ffffff'].map((c, i) =>
      part(new SphereGeometry(0.34, 10, 20, (i * Math.PI) / 3, Math.PI / 3), c)),
  )
  const rail = new TorusGeometry(0.34, 0.035, 10, 24, Math.PI)
  const ladder = model(
    ...[-0.28, 0.28].flatMap((z) => [
      part(rail, '#ffffff', { at: [0, 0.55, z] }),
      part(new CylinderGeometry(0.035, 0.035, 1.55, 10), '#ffffff', { at: [0.34, -0.22, z] }),
      part(new CylinderGeometry(0.035, 0.035, 0.4, 10), '#ffffff', { at: [-0.34, 0.35, z] }),
    ]),
    ...[-0.2, -0.55, -0.9].map((y) => part(box(0.1, 0.04, 0.56, 0.015), '#ffffff', { at: [0.34, y, 0] })),
  )
  const tree = model(
    part(new CylinderGeometry(0.16, 0.26, 1.8, 10), '#a87652', { at: [0, 0.9, 0] }),
    part(new IcosahedronGeometry(1.25, 3), '#7fc07a', { at: [0, 2.6, 0] }),
    part(new IcosahedronGeometry(0.85, 3), '#93cf88', { at: [0.85, 2.2, 0.3] }),
    part(new IcosahedronGeometry(0.8, 3), '#6db372', { at: [-0.8, 2.15, -0.2] }),
    part(new IcosahedronGeometry(0.75, 3), '#a6db97', { at: [0.1, 3.5, 0.2] }),
  )
  return { block, bench, plant, chair, boards, ball, ladder, tree }
}

const HILLS: [number, number, number, string][] = [
  [-46, -8, 14, '#b4dba6'], [-54, 16, 19, '#c6e4b2'], [-44, 40, 14, '#a9d4a4'],
  [-22, 66, 17, '#c6e4b2'], [6, 72, 19, '#b4dba6'], [32, 64, 15, '#cde8ba'],
]
const TREES: [number, number, number][] = [
  [-17, -2, 1.3], [-19, 5, 1.7], [-16.5, 11, 1.2], [-20, 17, 1.8], [-17, 24, 1.4], [-18, 32, 1.7],
  [-9, 37, 1.5], [-2, 35.5, 1.2], [5, 38, 1.7], [12, 36, 1.3], [17, 27, 1.4], [18, 14, 1.2], [17, 2, 1.5],
]

export function Pool({ onLane, onFloor }: { onLane?: (lane: number) => void; onFloor?: (p: Point) => void }) {
  const side = useMemo(() => arcade(DECK.maxZ - DECK.minZ + 1.2, 7), [])
  const end = useMemo(() => arcade(DECK.halfWidth * 2 + 1.2, 5), [])
  const p = useMemo(props, [])
  const tiles = useMemo(() => {
    const canvas = tileTexture()
    return DECKS.map(([, , w, l]) => {
      const map = new CanvasTexture(canvas)
      map.wrapS = map.wrapT = RepeatWrapping
      map.repeat.set(w / 1.4, l / 1.4)
      map.colorSpace = SRGBColorSpace
      map.anisotropy = 8
      return new MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.6, roughness: 0.5 })
    })
  }, [])
  useFrame((_, dt) => { floorMaterial.uniforms.uTime.value += Math.min(dt, 0.1) * (calm ? 0.25 : 1) })

  const tapFloor = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (e.delta <= TAP_PX) onFloor?.({ x: e.point.x, z: e.point.z })
  }
  const tapWater = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    const lane = Math.floor((e.point.x + POOL.halfWidth) / LANE_W)
    if (e.delta <= TAP_PX) onLane?.(Math.min(LANES - 1, Math.max(0, lane)))
  }

  return (
    <>
      <fog attach="fog" args={['#ffeeda', 48, 140]} />
      <hemisphereLight args={['#fff4e4', '#9ed6d4', 0.5]} />
      <directionalLight position={[8, 9, -16]} intensity={0.35} color="#fff4e6" />

      <mesh rotation-x={-Math.PI / 2} position={[0, -1.6, 12]} material={grass} receiveShadow><circleGeometry args={[140, 48]} /></mesh>
      {HILLS.map(([x, z, r, color]) => (
        <mesh key={`${x},${z}`} position={[x, -4, z]} scale={[r, r * 0.6, r]}>
          <sphereGeometry args={[1, 40, 24]} /><meshStandardMaterial color={color} roughness={1} />
        </mesh>
      ))}
      {TREES.map(([x, z, s], i) => (
        <mesh key={`${x},${z}`} geometry={p.tree} material={painted} position={[x, -1.6, z]} scale={s} rotation-y={i * 1.9} />
      ))}

      <group onClick={tapFloor}>
        {DECKS.map(([x, z, w, l], i) => (
          <mesh key={`${x},${z}`} position={[x, DECK_Y - 1.1, z]} material={tiles[i]} receiveShadow castShadow><boxGeometry args={[w, 2.2, l]} /></mesh>
        ))}
        {[-1, 1].map((s) => (
          <mesh key={`x${s}`} position={[s * (POOL.halfWidth + 0.2), DECK_Y + 0.02, 12.5]} material={coping} geometry={COPING_SIDE} receiveShadow castShadow />
        ))}
        {[-0.2, 25.2].map((z) => (
          <mesh key={`z${z}`} position={[0, DECK_Y + 0.02, z]} material={coping} geometry={COPING_END} receiveShadow castShadow />
        ))}
      </group>

      <mesh rotation-x={-Math.PI / 2} position={[0, -DEPTH, 12.5]} material={floorMaterial}><planeGeometry args={[15, 25]} /></mesh>
      {([[-7.49, 12.5, 25, Math.PI / 2], [7.49, 12.5, 25, -Math.PI / 2], [0, 24.99, 15, Math.PI], [0, 0.01, 15, 0]] as const).map(([x, z, w, turn]) => (
        <mesh key={`${x},${z}`} position={[x, -DEPTH / 2 + 0.08, z]} rotation-y={turn} material={floorMaterial}><planeGeometry args={[w, DEPTH + 0.16]} /></mesh>
      ))}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 12.5]} material={surfaceMaterial} onClick={tapWater}><planeGeometry args={[15, 25]} /></mesh>
      <Buoys />

      <group rotation-y={-Math.PI / 2} position={[WALL_X, 0, DECK.minZ - 0.6]}>
        <mesh geometry={side.wall} material={plaster} castShadow receiveShadow />
        <mesh geometry={side.frames} material={painted} castShadow receiveShadow />
      </group>
      <group position={[WALL_X, 0, WALL_Z]}>
        <mesh geometry={end.wall} material={plaster} castShadow receiveShadow />
        <mesh geometry={end.frames} material={painted} castShadow receiveShadow />
      </group>
      <mesh position={[WALL_X - 0.1, WALL_H / 2 - 0.2, WALL_Z + 0.1]} material={trim} geometry={CORNER} castShadow />

      {Array.from({ length: LANES }, (_, i) => (
        <mesh key={i} geometry={p.block} material={painted} position={[-POOL.halfWidth + (i + 0.5) * LANE_W, DECK_Y, -0.85]} castShadow receiveShadow />
      ))}
      {[6, 12.5, 19].map((z) => <mesh key={z} geometry={p.bench} material={painted} position={[-11.1, DECK_Y, z]} castShadow receiveShadow />)}
      {([[-10.7, 29.3, 1.6], [10.4, 29.1, 1.4], [-11, -4, 1.3], [-11, 25, 1.1]] as const).map(([x, z, s]) => (
        <mesh key={`${x},${z}`} geometry={p.plant} material={painted} position={[x, DECK_Y, z]} scale={s} castShadow receiveShadow />
      ))}
      <mesh geometry={p.chair} material={painted} position={[-9.6, DECK_Y, 27.6]} rotation-y={0.6} castShadow receiveShadow />
      <mesh geometry={p.boards} material={painted} position={[4.5, DECK_Y, 28.4]} rotation-y={Math.PI / 2} castShadow receiveShadow />
      <mesh geometry={p.ball} material={painted} position={[-8.9, DECK_Y + 0.34, -2.2]} rotation={[0.5, 0.4, 0.3]} castShadow />
      {([[-7.85, 2, 0], [-7.85, 23, 0], [7.85, 2, Math.PI], [7.85, 23, Math.PI]] as const).map(([x, z, turn]) => (
        <mesh key={`${x},${z}`} geometry={p.ladder} material={chrome} position={[x, DECK_Y, z]} rotation-y={turn} castShadow />
      ))}
    </>
  )
}

const COPING_SIDE = box(0.44, 0.12, 25.8, 0.05)
const COPING_END = box(15, 0.12, 0.44, 0.05)
const CORNER = box(1, WALL_H + 1, 1, 0.12)
