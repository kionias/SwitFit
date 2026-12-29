import { useFrame } from '@react-three/fiber'
import { type RefObject, useLayoutEffect, useRef } from 'react'
import { BackSide, CylinderGeometry, type Group, type InstancedMesh, MeshStandardMaterial, Object3D, RepeatWrapping, SphereGeometry, TorusGeometry } from 'three'
import type { HallArea } from '../../shared/motion'
import type { Look, Outfit } from '../../shared/protocol'
import { type Wash, washAt } from '../shower'
import { Avatar, Fin, type Parts } from './Avatar'
import { STAND_Y } from './figure'
import { Bench, DECK_Y, box, calm, canvasTexture, chrome, painted, plant, once } from './kit'
import { model, part } from './shapes'
import { textured } from './texture'

const HALF = 4.4
const HIGH = 3.4

/** Walls are drawn from the inside only, so the camera can circle freely. */
export function Room({ wall, floor, halfWidth = HALF, halfDepth = HALF, high = HIGH }: { wall: MeshStandardMaterial; floor: MeshStandardMaterial; halfWidth?: number; halfDepth?: number; high?: number }) {
  return (
    <>
      <mesh position-y={DECK_Y + high / 2} material={wall}><boxGeometry args={[halfWidth * 2, high, halfDepth * 2]} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={DECK_Y + 0.003} material={floor} receiveShadow><planeGeometry args={[halfWidth * 2, halfDepth * 2]} /></mesh>
      {[[halfWidth, halfDepth], [halfDepth, halfWidth], [halfWidth, halfDepth], [halfDepth, halfWidth]].map(([along, away], i) => (
        <group key={i} rotation-y={(i * Math.PI) / 2}>
          <mesh position={[0, DECK_Y + 0.09, -away + 0.03]}><boxGeometry args={[along * 2, 0.18, 0.06]} /><meshStandardMaterial color="#ffffff" roughness={0.6} /></mesh>
        </group>
      ))}
    </>
  )
}

export const tiled = (repeat: number, tones: string[], gap: string) => {
  const map = canvasTexture(256, 256, (g) => {
    g.fillStyle = gap
    g.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 16; i++) {
      g.fillStyle = tones[(i * 5 + Math.floor(i / 4)) % tones.length]
      g.fillRect((i % 4) * 64 + 2, Math.floor(i / 4) * 64 + 2, 60, 60)
    }
  })
  map.wrapS = map.wrapT = RepeatWrapping
  map.repeat.set(repeat, repeat)
  return map
}

const lockers = () => model(...Array.from({ length: 8 }, (_, i) => {
  const x = -3.5 + i
  const color = ['#7cc9c8', '#fff1dc', '#ffb59e', '#fff1dc'][i % 4]
  return [
    part(box(0.96, 2.2, 0.5, 0.03), '#e9ddcc', { at: [x, 1.1, 0] }),
    ...[0.58, 1.62].flatMap((y) => [
      part(box(0.86, 0.96, 0.05, 0.03), color, { at: [x, y, 0.26] }),
      part(box(0.05, 0.2, 0.05, 0.02), '#8c7a68', { at: [x + 0.3, y, 0.3] }),
      ...[0.28, 0.34, 0.4].map((d) => part(box(0.34, 0.02, 0.02, 0.008), '#b9a893', { at: [x, y + d - 0.02, 0.288] })),
    ]),
  ]
}).flat())
const towels = model(
  part(box(3, 0.08, 0.08, 0.03), '#d99a63', { at: [0, 1.7, 0.06] }),
  ...['#ff9d8c', '#ffffff', '#8fd3e8', '#ffd98a'].flatMap((c, i) => [
    part(box(0.5, 0.95, 0.07, 0.03), c, { at: [-1.1 + i * 0.73, 1.22, 0.12] }),
    part(box(0.51, 0.07, 0.08, 0.02), '#ffffff', { at: [-1.1 + i * 0.73, 0.86, 0.122] }),
  ]),
)
const mirrorGlass = new MeshStandardMaterial({ color: '#dff4fa', roughness: 0.02, metalness: 0.9 })

const lockerOnce = once(() => ({
  row: lockers(),
  rug: textured(new MeshStandardMaterial({ color: '#5fa9a8', roughness: 1 }), 'felt', 9),
  wall: new MeshStandardMaterial({ color: '#ffeeda', emissive: '#5a4836', emissiveIntensity: 0.35, roughness: 0.9, side: BackSide }),
  /** The same room in the colours of the gym and the yoga room. */
  halls: {
    gym: { wall: new MeshStandardMaterial({ color: '#ffe0d2', emissive: '#5a3c30', emissiveIntensity: 0.35, roughness: 0.9, side: BackSide }), rug: textured(new MeshStandardMaterial({ color: '#e0785c', roughness: 1 }), 'felt', 9) },
    yoga: { wall: new MeshStandardMaterial({ color: '#ece6fb', emissive: '#45405a', emissiveIntensity: 0.35, roughness: 0.9, side: BackSide }), rug: textured(new MeshStandardMaterial({ color: '#9a8bd0', roughness: 1 }), 'felt', 9) },
  },
  floor: textured(new MeshStandardMaterial({ map: tiled(3, ['#d9b489', '#d2ab7e', '#dfbd95', '#cda476'], '#b98f63'), roughness: 0.6 }), 'plaster', 5),
}))

/** With `hall` it is the locker room of the gym or yoga room, and I am trying on `outfit`. */
export function Locker({ look, face, hall, outfit }: { look: Look; face?: number; hall?: HallArea; outfit?: Outfit }) {
  const shapes = lockerOnce()
  const { wall, rug } = hall ? shapes.halls[hall] : shapes
  const parts = useRef<Parts>({})
  const body = useRef<Group>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const { armL, armR } = parts.current
    body.current!.position.y = DECK_Y + (hall ? STAND_Y + 0.03 : 0.53) + (calm ? 0 : Math.sin(t * 2) * 0.008)
    armL!.rotation.z = 0.2 + (calm ? 0 : Math.sin(t * 2) * 0.03)
    armR!.rotation.z = -armL!.rotation.z
  })
  return (
    <>
      <Room wall={wall} floor={shapes.floor} />
      <mesh geometry={shapes.row} material={painted} position={[0, DECK_Y, -HALF + 0.3]} castShadow receiveShadow />
      <mesh geometry={shapes.row} material={painted} position={[-HALF + 0.3, DECK_Y, 0]} rotation-y={Math.PI / 2} castShadow receiveShadow />
      <mesh geometry={towels} material={painted} position={[0, DECK_Y, HALF]} rotation-y={Math.PI} castShadow />
      <mesh position={[HALF - 0.04, DECK_Y + 1.35, 0]} rotation-y={-Math.PI / 2} material={mirrorGlass}><planeGeometry args={[3, 2]} /></mesh>
      <mesh position={[HALF - 0.02, DECK_Y + 1.35, 0]} rotation-y={-Math.PI / 2}><boxGeometry args={[3.2, 2.2, 0.03]} /><meshStandardMaterial color="#d99a63" roughness={0.6} /></mesh>
      <Bench position={[-1.9, DECK_Y, -2.7]} turn={-Math.PI / 2} />
      <Bench position={[1.9, DECK_Y, -2.7]} turn={-Math.PI / 2} />
      <mesh geometry={plant} material={painted} position={[3.7, DECK_Y, -3.6]} castShadow />
      <mesh position-y={DECK_Y + 0.02} receiveShadow><cylinderGeometry args={[0.95, 1, 0.05, 48]} /><primitive object={rug} attach="material" /></mesh>
      {/* My fins, standing on their tips to show the top. */}
      {!hall && [-0.62, -0.36].map((x) => <group key={x} position={[x, DECK_Y + 0.56, 0.12]} rotation={[Math.PI / 2 - 0.12, 0, 0]} scale={1.35}><Fin look={look} /></group>)}
      <group ref={body}>{hall && outfit ? <Avatar look={look} face={face} outfit={hall} active={outfit} parts={parts} /> : <Avatar look={look} face={face} outfit="swim" parts={parts} />}</group>
    </>
  )
}

const column = model(
  part(new CylinderGeometry(0.03, 0.03, 2.1, 14), '#ffffff', { at: [0, 1.05, -0.62] }),
  part(new TorusGeometry(0.3, 0.03, 10, 18, Math.PI / 2), '#ffffff', { at: [0, 2.1, -0.32], turn: [0, Math.PI / 2, 0] }),
  part(new CylinderGeometry(0.03, 0.03, 0.34, 12), '#ffffff', { at: [0, 2.4, -0.17], turn: [Math.PI / 2, 0, 0] }),
  part(new CylinderGeometry(0.05, 0.3, 0.1, 30), '#ffffff', { at: [0, 2.34, 0] }),
  part(new CylinderGeometry(0.075, 0.075, 0.1, 20), '#ffffff', { at: [0, 1.0, -0.56], turn: [Math.PI / 2, 0, 0] }),
  part(box(0.5, 0.03, 0.18, 0.012), '#ffffff', { at: [0, 1.28, -0.6] }),
)
const bottle = (x: number, hex: string) => [
  part(new CylinderGeometry(0.05, 0.055, 0.2, 18), hex, { at: [x, 1.4, -0.58] }),
  part(new CylinderGeometry(0.018, 0.018, 0.06, 10), '#ffffff', { at: [x, 1.53, -0.58] }),
  part(box(0.03, 0.02, 0.08, 0.008), '#ffffff', { at: [x, 1.56, -0.55] }),
]
const bottles = model(...bottle(-0.15, '#ffc93c'), ...bottle(0.15, '#4fcfae'))
const stalls = model(
  ...[-3.3, -1.1, 1.1, 3.3].map((x) => part(box(0.08, 1.9, 1.3, 0.03), '#ffffff', { at: [x, 1.05, 0.65] })),
  ...[-2.2, 0, 2.2].flatMap((x) => [
    part(new CylinderGeometry(0.025, 0.025, 1.5, 10), '#c9d6dc', { at: [x, 1.6, 0.07] }),
    part(new CylinderGeometry(0.04, 0.12, 0.1, 18), '#c9d6dc', { at: [x, 2.3, 0.24], turn: [-0.4, 0, 0] }),
    part(new CylinderGeometry(0.02, 0.02, 0.24, 8), '#c9d6dc', { at: [x, 2.35, 0.14], turn: [Math.PI / 2, 0, 0] }),
  ]),
)
const RAIN = 130
const rain = new MeshStandardMaterial({ color: '#e4f8ff', emissive: '#9fdcf0', emissiveIntensity: 0.3, roughness: 0.1, transparent: true, opacity: 0.8 })
const drop = new SphereGeometry(0.011, 6, 5)
const dummy = new Object3D()

const showerOnce = once(() => ({
  wall: new MeshStandardMaterial({ map: tiled(5, ['#d6f2f1', '#c5ebeb', '#e4f7f5', '#cdefee'], '#ffffff'), emissive: '#3d5c60', emissiveIntensity: 0.3, roughness: 0.3, side: BackSide }),
  floor: new MeshStandardMaterial({ map: tiled(4, ['#9fd6dc', '#8fcdd6', '#aadde1', '#97d2d9'], '#e8f7f7'), roughness: 0.25 }),
}))

export function Shower({ look, face, wash }: { look: Look; face?: number; wash: RefObject<Wash> }) {
  const mats = showerOnce()
  const parts = useRef<Parts>({})
  const body = useRef<Group>(null)
  const water = useRef<InstancedMesh>(null)
  useLayoutEffect(() => { water.current!.frustumCulled = false }, [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const w = washAt(wash.current, Date.now())
    const { armL, armR, head, hairFoam, bodyFoam } = parts.current
    const rub = Math.sin(t * 11)
    for (const [arm, s] of [[armL!, 1], [armR!, -1]] as const) {
      if (w.scrubbing === 'hair') arm.rotation.set(-2.75 + rub * s * 0.14, 0, s * (-0.1 + rub * 0.12))
      else if (w.scrubbing === 'body') arm.rotation.set(-0.75 + rub * s * 0.4, 0, s * -0.55)
      else arm.rotation.set(0, 0, s * (w.water ? 0.4 : 0.2))
    }
    head!.rotation.set(w.scrubbing === 'hair' ? 0.18 : w.water ? -0.16 : 0, 0, w.scrubbing === 'hair' ? rub * 0.05 : 0)
    for (const [mesh, level] of [[hairFoam!, w.hair], [bodyFoam!, w.body]] as const) {
      mesh.visible = level > 0.02
      mesh.scale.setScalar(0.75 + level * 0.3)
    }
    body.current!.position.y = DECK_Y + 0.5
    const rainMesh = water.current!
    rainMesh.visible = w.water
    if (!w.water) return
    for (let i = 0; i < RAIN; i++) {
      const life = (t * (calm ? 0.6 : 1.7) + i * 0.7548777) % 1
      const a = i * 2.39996
      const r = Math.sqrt(i / RAIN) * 0.27
      const y = 2.28 - life * 2.28
      // The body pushes falling water outwards.
      const out = y < 1.15 ? Math.max(r, 0.2 + (i % 5) * 0.03) : r
      dummy.position.set(Math.sin(a) * out, y, Math.cos(a) * out)
      dummy.scale.set(1, 5, 1)
      dummy.updateMatrix()
      rainMesh.setMatrixAt(i, dummy.matrix)
    }
    rainMesh.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <Room wall={mats.wall} floor={mats.floor} />
      <mesh geometry={stalls} material={painted} position={[0, DECK_Y, -HALF]} castShadow receiveShadow />
      <mesh geometry={towels} material={painted} position={[HALF, DECK_Y, 0]} rotation-y={-Math.PI / 2} castShadow />
      <mesh geometry={plant} material={painted} position={[-3.7, DECK_Y, 3.6]} castShadow />
      <mesh geometry={column} material={chrome} position-y={DECK_Y} castShadow />
      <mesh geometry={bottles} material={painted} position-y={DECK_Y} castShadow />
      <mesh rotation-x={-Math.PI / 2} position-y={DECK_Y + 0.008}><circleGeometry args={[0.72, 48]} /><meshStandardMaterial color="#e9fbff" roughness={0.12} /></mesh>
      <group position-y={DECK_Y}><instancedMesh ref={water} args={[drop, rain, RAIN]} visible={false} /></group>
      <group ref={body}><Avatar look={look} face={face} outfit="shower" parts={parts} /></group>
    </>
  )
}
