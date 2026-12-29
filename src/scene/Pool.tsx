import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { Color, ExtrudeGeometry, type InstancedMesh, Object3D, Path, Shape } from 'three'
import { DECK, LANES, POOL, type Point } from '../../shared/motion'
import { floorMaterial, surfaceMaterial } from './water'

export const DECK_Y = 0.2
const DEPTH = 1.5
const TAP_PX = 6
const WALL_X = -DECK.halfWidth - 0.6
const WALL_Z = DECK.maxZ + 0.6
const WALL_H = 6.5
const LANE_W = (POOL.halfWidth * 2) / LANES
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

/** A wall panel with evenly spaced arched windows, drawn from x = 0 to `length`. */
function arcade(length: number, windows: number) {
  const wall = new Shape().moveTo(0, -0.6).lineTo(length, -0.6).lineTo(length, WALL_H).lineTo(0, WALL_H).closePath() as Shape
  const step = length / windows
  const r = step * 0.33
  for (let i = 0; i < windows; i++) {
    const c = (i + 0.5) * step
    const hole = new Path().moveTo(c - r, 1.1)
    hole.lineTo(c - r, 5.6 - r)
    hole.absarc(c, 5.6 - r, r, Math.PI, 0, true)
    hole.lineTo(c + r, 1.1)
    hole.closePath()
    wall.holes.push(hole)
  }
  return new ExtrudeGeometry(wall, { depth: 0.35, bevelEnabled: false, curveSegments: 20 })
}

function Buoys() {
  const ref = useRef<InstancedMesh>(null)
  const perRope = Math.floor(POOL.length / 0.28)
  const ropes = LANES - 1
  useLayoutEffect(() => {
    const mesh = ref.current!
    const o = new Object3D()
    const colors = [new Color('#ffd35c'), new Color('#ffffff'), new Color('#4d7fc4')]
    for (let r = 0; r < ropes; r++) {
      for (let i = 0; i < perRope; i++) {
        o.position.set(-POOL.halfWidth + (r + 1) * LANE_W, 0.02, 0.14 + i * 0.28)
        o.rotation.set(Math.PI / 2, 0, 0)
        o.updateMatrix()
        const n = r * perRope + i
        mesh.setMatrixAt(n, o.matrix)
        const nearWall = i < 14 || i >= perRope - 14
        mesh.setColorAt(n, nearWall ? colors[2] : colors[Math.floor(i / 5) % 2])
      }
    }
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor!.needsUpdate = true
  }, [perRope, ropes])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, perRope * ropes]} frustumCulled={false}>
      <cylinderGeometry args={[0.075, 0.075, 0.2, 10]} />
      <meshLambertMaterial />
    </instancedMesh>
  )
}

function Plant({ x, z, s = 1 }: { x: number; z: number; s?: number }) {
  return (
    <group position={[x, DECK_Y, z]} scale={s}>
      <mesh position-y={0.3}><cylinderGeometry args={[0.34, 0.26, 0.6, 16]} /><meshLambertMaterial color="#f08a6c" /></mesh>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} position={[Math.sin(i * 1.26) * 0.24, 0.95 + (i % 2) * 0.28, Math.cos(i * 1.26) * 0.24]} rotation={[Math.cos(i * 1.26) * 0.45, 0, -Math.sin(i * 1.26) * 0.45]} scale={[0.16, 0.5, 0.16]}>
          <sphereGeometry args={[1, 10, 8]} /><meshLambertMaterial color={i % 2 ? '#5fae7b' : '#7cc48d'} />
        </mesh>
      ))}
    </group>
  )
}

const HILLS: [number, number, number, string][] = [
  [-40, -8, 13, '#a9d3a5'], [-46, 14, 17, '#bcdcae'], [-38, 36, 13, '#9fcca4'],
  [-20, 62, 16, '#bcdcae'], [6, 68, 18, '#a9d3a5'], [30, 60, 14, '#c4e0b4'],
]

export function Pool({ onLane, onFloor }: { onLane?: (lane: number) => void; onFloor?: (p: Point) => void }) {
  const side = useMemo(() => arcade(DECK.maxZ - DECK.minZ + 1.2, 7), [])
  const end = useMemo(() => arcade(DECK.halfWidth * 2 + 1.2, 5), [])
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

  const sideW = DECK.halfWidth + 0.6 - POOL.halfWidth
  const deck: [number, number, number, number][] = [
    [-(POOL.halfWidth + sideW / 2), 12.5, sideW, 36.2],
    [POOL.halfWidth + sideW / 2, 12.5, sideW, 36.2],
    [0, (DECK.minZ - 0.6) / 2, POOL.halfWidth * 2, -DECK.minZ + 0.6],
    [0, (POOL.length + DECK.maxZ + 0.6) / 2, POOL.halfWidth * 2, DECK.maxZ + 0.6 - POOL.length],
  ]
  return (
    <>
      <fog attach="fog" args={['#ffeeda', 45, 130]} />
      <hemisphereLight args={['#fff6e8', '#a9d8d6', 2.1]} />
      <directionalLight position={[-14, 16, 16]} intensity={1.9} color="#ffe2b8" />
      <directionalLight position={[9, 7, -14]} intensity={0.9} color="#fff4e6" />

      <mesh rotation-x={-Math.PI / 2} position={[0, -3, 12]}>
        <circleGeometry args={[130, 48]} /><meshLambertMaterial color="#cfe5bd" />
      </mesh>
      {HILLS.map(([x, z, r, color]) => (
        <mesh key={`${x},${z}`} position={[x, -4, z]} scale={[r, r * 0.62, r]}>
          <sphereGeometry args={[1, 24, 16]} /><meshLambertMaterial color={color} emissive="#3f5a3c" />
        </mesh>
      ))}

      <group onClick={tapFloor}>
        {deck.map(([x, z, w, l]) => (
          <mesh key={`${x},${z}`} position={[x, DECK_Y - 1.1, z]}>
            <boxGeometry args={[w, 2.2, l]} /><meshLambertMaterial color="#f6e7d3" />
          </mesh>
        ))}
        {/* Rim around the water */}
        {[-1, 1].map((s) => (
          <mesh key={`x${s}`} position={[s * (POOL.halfWidth + 0.16), DECK_Y + 0.015, 12.5]}>
            <boxGeometry args={[0.32, 0.05, 25.64]} /><meshLambertMaterial color="#ffffff" />
          </mesh>
        ))}
        {[-0.16, 25.16].map((z) => (
          <mesh key={`z${z}`} position={[0, DECK_Y + 0.015, z]}>
            <boxGeometry args={[15, 0.05, 0.32]} /><meshLambertMaterial color="#ffffff" />
          </mesh>
        ))}
        {/* Warm light falling through the side windows */}
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <mesh key={`sun${i}`} rotation={[-Math.PI / 2, 0, 0.35]} position={[-9.7, DECK_Y + 0.006, -3 + i * 5.1]}>
            <planeGeometry args={[3.2, 2.3]} /><meshBasicMaterial color="#ffd89a" transparent opacity={0.38} depthWrite={false} />
          </mesh>
        ))}
      </group>

      <mesh rotation-x={-Math.PI / 2} position={[0, -DEPTH, 12.5]} material={floorMaterial}>
        <planeGeometry args={[15, 25]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 12.5]} material={surfaceMaterial} onClick={tapWater}>
        <planeGeometry args={[15, 25]} />
      </mesh>
      {/* Tiled inside walls, just in front of the deck */}
      {[[-7.49, 12.5, 25, Math.PI / 2], [0, 24.99, 15, Math.PI]].map(([x, z, w, turn]) => (
        <mesh key={x} position={[x, -DEPTH / 2, z]} rotation-y={turn}><planeGeometry args={[w, DEPTH]} /><meshBasicMaterial color="#6fd0d6" /></mesh>
      ))}
      <Buoys />

      <group>
        <mesh geometry={side} rotation-y={-Math.PI / 2} position={[WALL_X, 0, DECK.minZ - 0.6]}><meshLambertMaterial color="#fff3e6" emissive="#8a7563" /></mesh>
        <mesh geometry={end} position={[WALL_X, 0, WALL_Z]}><meshLambertMaterial color="#ffe9dc" emissive="#8a7060" /></mesh>
      </group>

      {Array.from({ length: LANES }, (_, i) => (
        <group key={i} position={[-POOL.halfWidth + (i + 0.5) * LANE_W, DECK_Y, -0.75]}>
          <mesh position-y={0.22}><boxGeometry args={[0.9, 0.44, 0.7]} /><meshLambertMaterial color="#4d7fc4" /></mesh>
          <mesh position={[0, 0.47, 0]} rotation-x={0.1}><boxGeometry args={[0.96, 0.07, 0.8]} /><meshLambertMaterial color="#ffffff" /></mesh>
        </group>
      ))}
      <Plant x={-10.8} z={29.4} s={1.5} />
      <Plant x={10.6} z={29.2} s={1.3} />
      <Plant x={-11.2} z={-3.6} s={1.2} />
      {[6, 12.5, 19].map((z) => (
        <group key={z} position={[-11.1, DECK_Y, z]}>
          <mesh position-y={0.36}><boxGeometry args={[0.75, 0.1, 2.4]} /><meshLambertMaterial color="#d9a679" /></mesh>
          {[-0.95, 0.95].map((o) => (
            <mesh key={o} position={[0, 0.16, o]}><boxGeometry args={[0.6, 0.32, 0.12]} /><meshLambertMaterial color="#ffffff" /></mesh>
          ))}
        </group>
      ))}
    </>
  )
}
