import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { memo, useLayoutEffect, useRef } from 'react'
import {
  type BufferGeometry, CanvasTexture, CapsuleGeometry, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry,
  type InstancedMesh, MeshStandardMaterial, Object3D, Path, RepeatWrapping, SRGBColorSpace, Shape, ShapeGeometry, SphereGeometry, TorusGeometry,
} from 'three'
import { BLOCK_Z, DECK, LANES, POOL, type Point } from '../../shared/motion'
import { DECK_Y, Landscape, Occluder, TAP_PX, Bench, box, calm, chrome, painted, plant, once } from './kit'
import { model, part } from './shapes'
import { GUARD_AT } from './Staff'
import { textured } from './texture'
import { floorMaterial, surfaceMaterial } from './water'

export const DEPTH = 1.5
const WALL_X = -DECK.halfWidth - 0.6
const WALL_Z = DECK.maxZ + 0.6
const FRONT_Z = DECK.minZ - 0.6
const WALL_H = 6.5
const WALL_D = 0.55
const LANE_W = (POOL.halfWidth * 2) / LANES
const plaster = new MeshStandardMaterial({ color: '#fff1e2', emissive: '#4a3a2c', roughness: 0.9 })
const corner = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 })
const coping = new MeshStandardMaterial({ color: '#fffaf2', roughness: 0.35 })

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

/** Competition colours from the edges in: green, blue, then yellow for the middle lanes; red for the last 5 m and white at 15 m. */
const ROPES = ['green', 'blue', 'yellow', 'yellow', 'yellow', 'blue', 'green'] as const
const ROPE_COLORS = { green: '#17a65b', blue: '#1f62cf', yellow: '#ffc61f' }

const FLOAT = new CapsuleGeometry(0.085, 0.03, 6, 14)

function Ropes() {
  const ref = useRef<InstancedMesh>(null)
  const count = Math.floor(POOL.length / 0.2)
  const shape = FLOAT
  useLayoutEffect(() => {
    const mesh = ref.current!
    const o = new Object3D()
    o.rotation.x = Math.PI / 2
    ROPES.forEach((name, r) => {
      const main = new Color(ROPE_COLORS[name])
      // The outer ropes float just off the walls.
      const x = Math.min(7.37, Math.max(-7.37, -POOL.halfWidth + r * LANE_W))
      for (let i = 0; i < count; i++) {
        const z = 0.1 + i * 0.2
        const end = Math.min(z, POOL.length - z)
        o.position.set(x, 0.03, z)
        o.updateMatrix()
        mesh.setMatrixAt(r * count + i, o.matrix)
        mesh.setColorAt(r * count + i, end < 5 ? RED : Math.abs(end - 10) < 0.35 ? WHITE : main)
      }
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor!.needsUpdate = true
  }, [count])
  return (
    <instancedMesh ref={ref} args={[shape, undefined, count * ROPES.length]} frustumCulled={false}>
      <meshStandardMaterial roughness={0.28} />
    </instancedMesh>
  )
}
const RED = new Color('#e5322c')
const WHITE = new Color('#ffffff')

/** Backstroke turn flags: 5 m from each wall, 1.8 m above the water. */
const FLAG_X = 8.25
const flagCloth = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: DoubleSide })
const pennant = new ShapeGeometry(new Shape().moveTo(-0.17, 0).lineTo(0.17, 0).lineTo(0, -0.4).closePath() as Shape)
const sag = (x: number) => 2.12 - 0.12 * (1 - (x / FLAG_X) ** 2)
const flags = model(...Array.from({ length: 35 }, (_, i) => {
  const x = -7.65 + i * 0.45
  return part(pennant, ['#e5322c', '#ffc61f', '#1f62cf', '#ffffff'][i % 4], { at: [x, sag(x), 0] })
}))
const flagPoles = model(
  ...[-1, 1].flatMap((s) => [
    part(new CylinderGeometry(0.04, 0.04, 2, 12), '#ffffff', { at: [s * FLAG_X, 1.15, 0] }),
    part(new CylinderGeometry(0.16, 0.2, 0.08, 18), '#1f62cf', { at: [s * FLAG_X, DECK_Y + 0.04, 0] }),
  ]),
  ...Array.from({ length: 16 }, (_, i) => {
    const x = -FLAG_X + ((i + 0.5) * FLAG_X) / 8
    const step = FLAG_X / 16
    return part(new CylinderGeometry(0.012, 0.012, FLAG_X / 8 + 0.01, 5), '#ffffff', { at: [x, sag(x), 0], turn: [0, 0, Math.PI / 2 + Math.atan((sag(x + step) - sag(x - step)) / (2 * step))] })
  }),
)

function props() {
  const block = model(
    part(box(0.95, 0.5, 0.75, 0.08), '#2f6fc4', { at: [0, 0.25, 0] }),
    part(box(1.02, 0.1, 0.86, 0.045), '#ffffff', { at: [0, 0.55, 0], turn: [0.1, 0, 0] }),
    part(new CylinderGeometry(0.035, 0.035, 0.6, 10), '#dfe9ee', { at: [0, 0.38, 0.36], turn: [0, 0, Math.PI / 2] }),
  )
  const chair = model(
    ...[[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]].map(([x, z]) =>
      part(new CylinderGeometry(0.045, 0.06, 1.75, 10), '#ffffff', { at: [x, 0.87, z], turn: [z * -0.16, 0, x * 0.16] })),
    ...[0.45, 0.9, 1.35].map((y) => part(new CylinderGeometry(0.035, 0.035, 0.86, 8), '#ffffff', { at: [0.44, y, 0], turn: [Math.PI / 2, 0, 0] })),
    part(box(0.95, 0.12, 0.95, 0.05), '#ff7d6b', { at: [0, 1.75, 0] }),
    part(box(0.12, 0.85, 0.95, 0.05), '#ff7d6b', { at: [-0.42, 2.15, 0], turn: [0, 0, 0.12] }),
    part(new TorusGeometry(0.27, 0.075, 12, 28), '#ffffff', { at: [0.5, 1.1, 0], turn: [0, Math.PI / 2, 0] }),
    part(new CylinderGeometry(0.035, 0.035, 2.6, 8), '#ffffff', { at: [-0.62, 2.9, 0], size: [1, 1.25, 1] }),
    part(new SphereGeometry(1.15, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.4), '#ffc93c', { at: [-0.35, 3.85, 0], size: [1, 0.75, 1] }),
  )
  const boards = model(
    part(box(0.6, 0.1, 1.7, 0.04), '#ffffff', { at: [0, 0.12, 0] }),
    ...['#ff7d6b', '#ffc93c', '#4fcfae', '#56b4f0', '#a586e0', '#ff9ec2'].map((c, i) =>
      part(box(0.5, 0.66, 0.1, 0.045), c, { at: [0, 0.48, -0.66 + i * 0.26], turn: [0.16, 0, 0] })),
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
  return { block, chair, boards, ladder }
}

const TREES: [number, number, number][] = [
  [-17, -2, 1.3], [-19, 5, 1.7], [-16.5, 11, 1.2], [-20, 17, 1.8], [-17, 24, 1.4], [-18, 32, 1.7],
  [-9, 37, 1.5], [-2, 35.5, 1.2], [5, 38, 1.7], [12, 36, 1.3], [19, 27, 1.4], [19, 14, 1.2], [18.5, 2, 1.5],
  [11, -14, 1.4], [3, -16, 1.7], [-6, -13, 1.3], [-13, -11, 1.6], [21, -6, 1.5], [23, 21, 1.6],
]

/** Out of sight, but still shaping the sunlight that falls through its windows. */
const hide = (m: MeshStandardMaterial, hidden: boolean) => { m.colorWrite = m.depthWrite = !hidden }

const sideOnce = once(() => arcade(DECK.maxZ - DECK.minZ + 1.2, 7))
const endOnce = once(() => arcade(DECK.halfWidth * 2 + 1.2, 5))
const pOnce = once(props)
const tilesOnce = once(() => {
  const canvas = tileTexture()
  return DECKS.map(([, , w, l]) => {
    const map = new CanvasTexture(canvas)
    map.wrapS = map.wrapT = RepeatWrapping
    map.repeat.set(w / 1.4, l / 1.4)
    map.colorSpace = SRGBColorSpace
    map.anisotropy = 8
    return new MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.6, roughness: 0.5 })
  })
})
const wallsOnce = once(() => [0, 1, 2, 3].map(() => [textured(plaster.clone(), 'plaster', 6), painted.clone()]))
const cornersOnce = once(() => [0, 1, 2, 3].map(() => corner.clone()))

type Props = { onLane?: (lane: number, at: Point) => void; onFloor?: (p: Point) => void; onBlock?: (lane: number) => void; onBoard?: () => void }

export const Pool = memo(function Pool({ onLane, onFloor, onBlock, onBoard }: Props) {
  const side = sideOnce()
  const end = endOnce()
  const p = pOnce()
  const tiles = tilesOnce()
  const walls = wallsOnce()
  const corners = cornersOnce()
  useFrame(({ camera }) => {
    const { x, z } = camera.position
    const beyond = [x < WALL_X + 0.5, z > WALL_Z - 0.5, x > -WALL_X - 0.5, z < FRONT_Z + 0.5]
    walls.forEach((pair, i) => pair.forEach((m) => hide(m, beyond[i])))
    // Each corner post goes with either of the walls it joins.
    corners.forEach((m, i) => hide(m, beyond[i] || beyond[(i + 1) % 4]))
  })
  useFrame((_, dt) => { floorMaterial.uniforms.uTime.value += Math.min(dt, 0.1) * (calm ? 0.25 : 1) })

  const tap = (act: () => void) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (e.delta <= TAP_PX) act()
  }
  const tapFloor = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (e.delta <= TAP_PX) onFloor?.({ x: e.point.x, z: e.point.z })
  }
  const tapWater = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    const lane = Math.floor((e.point.x + POOL.halfWidth) / LANE_W)
    if (e.delta <= TAP_PX) onLane?.(Math.min(LANES - 1, Math.max(0, lane)), { x: e.point.x, z: e.point.z })
  }

  return (
    <>
      <Landscape level={-1.6} middle={12} trees={TREES} />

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
      <Ropes />
      {[5, POOL.length - 5].map((z) => (
        <group key={z} position-z={z}>
          <mesh geometry={flags} material={flagCloth} />
          <mesh geometry={flagPoles} material={painted} castShadow />
        </group>
      ))}

      {([[side, WALL_X, FRONT_Z, -Math.PI / 2], [end, WALL_X, WALL_Z, 0], [side, -WALL_X, WALL_Z, Math.PI / 2], [end, -WALL_X, FRONT_Z, Math.PI]] as const).map(([shape, x, z, turn], i) => (
        <group key={turn} rotation-y={turn} position={[x, 0, z]}>
          <mesh geometry={shape.wall} material={walls[i][0]} castShadow receiveShadow />
          <mesh geometry={shape.frames} material={walls[i][1]} castShadow receiveShadow />
        </group>
      ))}
      {[[-1, WALL_Z], [1, WALL_Z], [1, FRONT_Z], [-1, FRONT_Z]].map(([s, z], i) => (
        <mesh key={i} position={[s * (0.1 - WALL_X), WALL_H / 2 - 0.2, z + Math.sign(z) * 0.1]} material={corners[i]} geometry={CORNER} castShadow />
      ))}

      {Array.from({ length: LANES }, (_, i) => (
        <mesh key={i} geometry={p.block} material={painted} position={[-POOL.halfWidth + (i + 0.5) * LANE_W, DECK_Y, BLOCK_Z]} castShadow receiveShadow onClick={tap(() => onBlock?.(i))} />
      ))}
      {[6, 12.5, 19].map((z) => <Bench key={z} position={[-11.1, DECK_Y, z]} />)}
      {([[-10.7, 29.3, 1.6], [10.4, 29.1, 1.4], [-11, -4, 1.3], [-11, 25, 1.1]] as const).map(([x, z, s]) => (
        <Occluder key={`${x},${z}`}><mesh geometry={plant} material={painted} position={[x, DECK_Y, z]} scale={s} castShadow receiveShadow /></Occluder>
      ))}
      <Occluder><mesh geometry={p.chair} material={painted} position={[GUARD_AT.x, DECK_Y, GUARD_AT.z]} rotation-y={Math.PI} castShadow receiveShadow /></Occluder>
      {BOARD_RACKS.map(([x, z]) => (
        <mesh key={x} geometry={p.boards} material={painted} position={[x, DECK_Y, z]} castShadow receiveShadow onClick={tap(() => onBoard?.())} />
      ))}
      {([[-7.85, 2, 0], [-7.85, 23, 0], [7.85, 2, Math.PI], [7.85, 23, Math.PI]] as const).map(([x, z, turn]) => (
        <mesh key={`${x},${z}`} geometry={p.ladder} material={chrome} position={[x, DECK_Y, z]} rotation-y={turn} castShadow />
      ))}
    </>
  )
})

const BOARD_RACKS = [[-10.9, 3.2], [10.6, 6]]
const COPING_SIDE = box(0.44, 0.12, 25.8, 0.05)
const COPING_END = box(15, 0.12, 0.44, 0.05)
const CORNER = box(1, WALL_H + 1, 1, 0.12)
