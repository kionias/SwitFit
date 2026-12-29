import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { memo, useLayoutEffect, useRef } from 'react'
import { ConeGeometry, CylinderGeometry, type InstancedMesh, LatheGeometry, type Mesh, MeshStandardMaterial, Object3D, SphereGeometry, TorusGeometry, Vector2 } from 'three'
import { BENCHES, DOORS, FOUNTAIN_R, HALL_ANGLE, PLAZA_R, POOL_DOOR, type Point } from '../../shared/motion'
import { DECK_Y, Landscape, Occluder, Sign, TAP_PX, Bench, box, calm, canvasTexture, painted, plant, plaster, once } from './kit'
import { model, part } from './shapes'
import { textured } from './texture'

const EDGE = PLAZA_R + 1.2
const HALLS = [
  { text: '헬스장', angle: HALL_ANGLE.gym, door: DOORS['gym-locker'], wall: '#ffe3d3', roof: '#ff9d7c', color: '#b5472f', beacon: '#ff8a5c' },
  { text: '요가원', angle: HALL_ANGLE.yoga, door: DOORS['yoga-locker'], wall: '#e9e4fb', roof: '#a493e0', color: '#5c489e', beacon: '#8a76cf' },
]
const PATHS = [0, ...HALLS.map((b) => b.angle)]

const paving = () => canvasTexture(1024, 1024, (g) => {
  const mid = 512
  const m = mid / EDGE
  g.fillStyle = '#cbbca8'
  g.fillRect(0, 0, 1024, 1024)
  const tones = ['#e6dbcb', '#ddd0bd', '#ece3d6', '#d8c9b4']
  for (let ring = 0; ring < 13; ring++) {
    const r = (FOUNTAIN_R + ring) * m
    const stones = Math.round((2 * Math.PI * r) / (1.25 * m))
    for (let i = 0; i < stones; i++) {
      const a = ((i + (ring % 2) / 2) / stones) * Math.PI * 2
      const half = Math.PI / stones - 1.8 / r
      g.fillStyle = tones[(i * 7 + ring * 3) % 4]
      g.beginPath()
      g.arc(mid, mid, r + m - 1.8, a - half, a + half)
      g.arc(mid, mid, r + 1.8, a + half, a - half, true)
      g.fill()
    }
  }
  // Paths to the doors; canvas down is +z.
  for (const angle of PATHS) {
    g.save()
    g.translate(mid, mid)
    g.rotate(-angle)
    for (let d = FOUNTAIN_R; d < EDGE; d += 0.9) {
      g.fillStyle = angle === 0 ? (Math.round(d / 0.9) % 2 ? '#ff9a80' : '#fff3e2') : Math.round(d / 0.9) % 2 ? '#fffaf0' : '#d9eef2'
      g.beginPath()
      g.roundRect(-1.3 * m, d * m + 2, 2.6 * m, 0.9 * m - 4, 8)
      g.fill()
    }
    g.restore()
  }
})

const bowl = (points: [number, number][]) => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), 48)
const fountain = () => model(
  part(bowl([[3.25, 0], [3.3, 0.42], [3.36, 0.5], [3.3, 0.58], [3.05, 0.58], [2.98, 0.5], [2.95, 0.08], [0, 0.08]]), '#fff6e9'),
  part(new TorusGeometry(3.28, 0.06, 10, 64), '#7cc9c8', { at: [0, 0.24, 0], turn: [Math.PI / 2, 0, 0] }),
  part(bowl([[0.62, 0.05], [0.5, 0.3], [0.26, 0.6], [0.24, 1.2], [0.42, 1.45]]), '#fffaf2'),
  part(bowl([[0.3, 1.4], [0.9, 1.5], [1.5, 1.78], [1.56, 1.86], [1.46, 1.88], [0.9, 1.64], [0, 1.6]]), '#fff6e9'),
  part(bowl([[0.2, 1.6], [0.15, 2.3], [0.3, 2.45]]), '#fffaf2'),
  part(bowl([[0.2, 2.4], [0.5, 2.5], [0.74, 2.68], [0.77, 2.74], [0.7, 2.75], [0.4, 2.6], [0, 2.58]]), '#fff6e9'),
  part(new SphereGeometry(0.16, 20, 14), '#7cc9c8', { at: [0, 2.8, 0] }),
)
const DROPS = 330
const dummy = new Object3D()
const waterMat = new MeshStandardMaterial({ color: '#2a9fc4', roughness: 0.45, envMapIntensity: 0.25, transparent: true, opacity: 0.86 })
const dropMat = new MeshStandardMaterial({ color: '#bfeaf7', roughness: 0.1, transparent: true, opacity: 0.8 })

const fountainOnce = once(fountain)

function Fountain() {
  const shape = fountainOnce()
  const drops = useRef<InstancedMesh>(null)
  const seconds = useRef(0)
  useLayoutEffect(() => { drops.current!.frustumCulled = false }, [])
  useFrame((_, dt) => {
    seconds.current += Math.min(dt, 0.1) * (calm ? 0.35 : 1)
    const mesh = drops.current!
    for (let i = 0; i < DROPS; i++) {
      const life = (seconds.current * 0.85 + i * 0.7548777) % 1
      const a = i * 2.39996
      const kind = i % 3
      // Up from the top, over the middle bowl's edge, and jets from the rim towards the middle.
      const [r, y] = kind === 0 ? [life * 1.15, 2.9 + 2.9 * life - 4.0 * life * life]
        : kind === 1 ? [1.5 + life * 0.55, 1.86 + 0.25 * life - 1.6 * life * life]
          : [2.75 - life * 1.15, 0.55 + 3.6 * life - 3.65 * life * life]
      const spoke = kind === 2 ? Math.round(a / (Math.PI / 6)) * (Math.PI / 6) : a
      dummy.position.set(Math.sin(spoke) * r, y, Math.cos(spoke) * r)
      dummy.scale.set(1, 1.7, 1).multiplyScalar(0.7 + ((i * 5) % 7) * 0.1)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })
  return (
    <group position-y={DECK_Y}>
      <mesh geometry={shape} material={plaster} castShadow receiveShadow />
      {[[2.98, 0.46], [1.42, 1.8], [0.66, 2.7]].map(([r, y]) => (
        <mesh key={r} rotation-x={-Math.PI / 2} position-y={y} material={waterMat}><circleGeometry args={[r, 48]} /></mesh>
      ))}
      <instancedMesh ref={drops} args={[undefined, dropMat, DROPS]}><sphereGeometry args={[0.04, 7, 6]} /></instancedMesh>
    </group>
  )
}

const glass = new MeshStandardMaterial({ color: '#8fd3e8', roughness: 0.05, metalness: 0.35, emissive: '#2f8fb0', emissiveIntensity: 0.25 })

/** Built facing +z with its front wall at z 0. */
function poolHouse() {
  const vault = new CylinderGeometry(6.4, 6.4, 7.8, 48, 1, false, Math.PI / 2, Math.PI)
  return model(
    part(box(13.4, 3.6, 7.4, 0.12), '#fff4e4', { at: [0, 1.8, -3.7] }),
    part(vault, '#4fb7d6', { at: [0, 3.5, -3.7], turn: [Math.PI / 2, 0, 0], size: [1.08, 1, 0.42] }),
    part(new TorusGeometry(6.4, 0.2, 10, 48, Math.PI), '#ffffff', { at: [0, 3.5, 0.2], size: [1.08, 0.42, 1] }),
    part(box(14.2, 0.32, 8, 0.12), '#ffffff', { at: [0, 3.55, -3.7] }),
    part(box(13.6, 0.5, 7.6, 0.08), '#7cc9c8', { at: [0, 0.25, -3.7] }),
    ...[-6.1, -2.1, 2.1, 6.1].map((x) => part(new CylinderGeometry(0.2, 0.24, 3.4, 20), '#ffffff', { at: [x, 1.7, 0.35] })),
    // Door frame, canopy, and step.
    ...[-1.62, 1.62].map((x) => part(box(0.34, 2.8, 0.5, 0.08), '#ff6a4d', { at: [x, 1.4, 0.16] })),
    part(box(3.58, 0.34, 0.5, 0.08), '#ff6a4d', { at: [0, 2.83, 0.16] }),
    // Doors standing open, and a little hall behind them.
    ...[-1, 1].flatMap((s) => [
      part(box(0.09, 2.5, 1.1, 0.03), '#ffffff', { at: [s * 1.42, 1.28, 0.75], turn: [0, s * 0.3, 0] }),
      part(box(0.05, 0.5, 0.06, 0.02), '#c98a2b', { at: [s * 1.48, 1.25, 1.18] }),
    ]),
    ...Array.from({ length: 9 }, (_, i) => part(box(0.46, 0.1, 1.5, 0.04), i % 2 ? '#ffffff' : '#ff7d6b', { at: [-1.84 + i * 0.46, 3.22, 0.85], turn: [0.28, 0, 0] })),
    part(box(3.6, 0.12, 1.2, 0.05), '#fffaf2', { at: [0, 0.06, 0.6] }),
  )
}
/** What shows through the open door: a bright hall with the pool at its end. */
const entrance = () => canvasTexture(512, 470, (g) => {
  const quad = (color: string, ...p: number[]) => {
    g.fillStyle = color
    g.beginPath()
    for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1])
    g.fill()
  }
  quad('#ffe7ae', 0, 0, 512, 0, 512, 470, 0, 470)
  quad('#fff6da', 0, 0, 512, 0, 370, 110, 142, 110)
  quad('#ffd98c', 0, 0, 142, 110, 142, 300, 0, 470)
  quad('#ffd98c', 512, 0, 370, 110, 370, 300, 512, 470)
  quad('#f2bd78', 0, 470, 142, 300, 370, 300, 512, 470)
  quad('#8fe0ef', 142, 110, 370, 110, 370, 300, 142, 300)
  quad('#35b4d4', 142, 220, 370, 220, 370, 300, 142, 300)
  for (const y of [240, 262, 284]) quad('#d9f6fb', 160, y, 350, y, 350, y + 5, 160, y + 5)
  quad('#ff7d6b', 226, 300, 286, 300, 330, 470, 182, 470)
})
function smallHouse(wall: string, roof: string) {
  return model(
    part(box(8.4, 3.4, 5.4, 0.14), wall, { at: [0, 1.7, -2.7] }),
    part(box(9, 0.45, 6, 0.18), roof, { at: [0, 3.5, -2.7] }),
    part(box(6.4, 0.9, 4, 0.18), roof, { at: [0, 4.0, -2.9] }),
    part(box(8.6, 0.4, 5.6, 0.08), roof, { at: [0, 0.2, -2.7] }),
    // Door frame, two doors standing open, and a step.
    ...[-1.02, 1.02].map((x) => part(box(0.22, 2.4, 0.3, 0.06), '#ffffff', { at: [x, 1.2, 0.08] })),
    ...[-1, 1].map((s) => part(box(0.07, 2.1, 0.8, 0.03), '#ffffff', { at: [s * 0.98, 1.08, 0.5], turn: [0, s * 0.3, 0] })),
    part(box(2.3, 0.1, 1, 0.04), '#fffaf2', { at: [0, 0.05, 0.45] }),
    part(box(2.4, 0.14, 0.9, 0.05), roof, { at: [0, 2.5, 0.4] }),
  )
}
/** The hall behind the open door: mirrors and dumbbells, or mats by a window. */
const glimpse = (gym: boolean) => canvasTexture(256, 296, (g) => {
  const rect = (color: string, x: number, y: number, w: number, h: number, r = 0) => {
    g.fillStyle = color
    g.beginPath()
    g.roundRect(x, y, w, h, r)
    g.fill()
  }
  rect(gym ? '#ffe6da' : '#efe9fb', 0, 0, 256, 296)
  rect(gym ? '#8b959d' : '#dfb98d', 0, 206, 256, 90)
  rect(gym ? '#cfe9f2' : '#fdf3e0', 58, 56, 140, 116, 8)
  for (let i = 0; i < 3; i++) {
    if (gym) {
      rect('#56636f', 52 + i * 56, 190, 40, 8, 4)
      for (const x of [46, 86]) rect('#ff7d6b', x + i * 56, 178, 12, 32, 5)
    } else rect(['#f2a0b5', '#8fcfc4', '#b7a4e6'][i], 34 + i * 66, 226, 56, 30, 8)
  }
  rect('#ffe3a6', 98, 18, 60, 12, 6)
})
const lamp = model(
  part(new CylinderGeometry(0.16, 0.2, 0.18, 16), '#3f6b78', { at: [0, 0.09, 0] }),
  part(new CylinderGeometry(0.05, 0.07, 2.6, 12), '#3f6b78', { at: [0, 1.4, 0] }),
  part(new CylinderGeometry(0.2, 0.14, 0.05, 6), '#3f6b78', { at: [0, 2.68, 0] }),
  ...[0, 1, 2, 3, 4, 5].map((i) => part(new CylinderGeometry(0.014, 0.014, 0.42, 5), '#3f6b78', { at: [Math.sin((i * Math.PI) / 3) * 0.2, 2.9, Math.cos((i * Math.PI) / 3) * 0.2], turn: [Math.cos((i * Math.PI) / 3) * 0.16, 0, -Math.sin((i * Math.PI) / 3) * 0.16] })),
  part(new ConeGeometry(0.36, 0.22, 24), '#3f6b78', { at: [0, 3.2, 0] }),
  part(new SphereGeometry(0.05, 12, 10), '#3f6b78', { at: [0, 3.33, 0] }),
)

const glow = () => canvasTexture(128, 128, (g) => {
  const light = g.createRadialGradient(64, 64, 4, 64, 64, 64)
  light.addColorStop(0, 'rgba(255,214,130,0.9)')
  light.addColorStop(1, 'rgba(255,214,130,0)')
  g.fillStyle = light
  g.fillRect(0, 0, 128, 128)
})

const ring = (r: number, angles: number[]) => angles.map((a) => ({ x: Math.sin(a) * r, z: Math.cos(a) * r, a }))
const LAMPS = ring(12.6, [0.42, -0.42, 0.95, -0.95, 1.75, -1.75, 2.6, -2.6])
const PLANTS = ring(13.6, [0.6, -0.6, 2.2, -2.2])
const TREES: [number, number, number][] = [
  ...ring(19, [2, 2.35, 2.75, 3.15, -2.75, -2.35, -2]).map(({ x, z }, i): [number, number, number] => [x, z, 1.2 + (i % 3) * 0.3]),
  [11.5, 17, 1.5], [-11.5, 17, 1.6], [14, 22, 1.3], [-14.5, 22, 1.4], [6, 30, 1.7], [-6, 30.5, 1.6], [26, 14, 1.6], [-26, 14, 1.4],
]

/** Bobbing marker that says "come in here". */
function Beacon({ at, color }: { at: Point; color: string }) {
  const arrow = useRef<Mesh>(null)
  const halo = useRef<Mesh>(null)
  useFrame(({ clock }) => {
    const t = calm ? 0 : clock.elapsedTime
    arrow.current!.position.y = 1.75 + Math.sin(t * 3) * 0.18
    halo.current!.scale.setScalar(1 + Math.sin(t * 3) * 0.08)
  })
  return (
    <group position={[at.x, DECK_Y, at.z]}>
      <mesh ref={arrow} rotation-x={Math.PI} castShadow><coneGeometry args={[0.36, 0.7, 28]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.4} roughness={0.4} /></mesh>
      <mesh ref={halo} rotation-x={-Math.PI / 2} position-y={0.02}><ringGeometry args={[0.95, 1.25, 48]} /><meshBasicMaterial color={color} transparent opacity={0.75} /></mesh>
    </group>
  )
}

const stoneOnce = once(() => textured(new MeshStandardMaterial({ map: paving(), roughness: 0.82 }), 'plaster', 5))
const haloOnce = once(glow)
const houseOnce = once(poolHouse)
const hallOnce = once(entrance)
const smallOnce = once(() => HALLS.map((b, i) => ({ shape: smallHouse(b.wall, b.roof), view: glimpse(i === 0) })))

type Props = { onFloor?: (p: Point) => void; onSit?: (near: Point) => void }

export const Plaza = memo(function Plaza({ onFloor, onSit }: Props) {
  const stone = stoneOnce()
  const halo = haloOnce()
  const house = houseOnce()
  const hall = hallOnce()
  const small = smallOnce()
  const tap = (act: (e: ThreeEvent<MouseEvent>) => void) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (e.delta <= TAP_PX) act(e)
  }
  return (
    <>
      <Landscape level={DECK_Y - 0.06} trees={TREES} />
      <group onClick={tap((e) => onFloor?.({ x: e.point.x, z: e.point.z }))}>
        <mesh rotation-x={-Math.PI / 2} position-y={DECK_Y} receiveShadow><circleGeometry args={[EDGE, 72]} /><primitive object={stone} attach="material" /></mesh>
        <mesh rotation-x={-Math.PI / 2} position-y={DECK_Y} receiveShadow><torusGeometry args={[EDGE, 0.14, 10, 90]} /><meshStandardMaterial color="#fffaf2" roughness={0.6} /></mesh>
      </group>
      <Fountain />
      <Beacon at={{ x: POOL_DOOR.x, z: POOL_DOOR.z - 0.2 }} color="#ff6a4d" />
      {HALLS.map((b) => <Beacon key={b.text} at={b.door} color={b.beacon} />)}
      <Occluder>
        <group position={[0, DECK_Y - 0.02, 14.9]} rotation-y={Math.PI} onClick={tap(() => onFloor?.(POOL_DOOR))}>
          <mesh geometry={house} material={plaster} castShadow receiveShadow />
          <mesh position={[0, 1.35, 0.03]}><planeGeometry args={[2.95, 2.7]} /><meshBasicMaterial map={hall} toneMapped={false} /></mesh>
          <group position={[0, 2.86, 1.62]}><Sign text="입구" width={1.7} color="#c8432f" /></group>
          {[-4.1, 4.1].map((x) => <mesh key={x} position={[x, 1.9, 0.03]} material={glass}><planeGeometry args={[3, 2]} /></mesh>)}
          <group position={[0, 4.75, 0.45]}><Sign text="수영장" width={4.6} /></group>
        </group>
      </Occluder>
      {HALLS.map((b, i) => (
        <Occluder key={b.text}>
          <group position={[Math.sin(b.angle) * 16.4, DECK_Y - 0.02, Math.cos(b.angle) * 16.4]} rotation-y={b.angle + Math.PI} onClick={tap(() => onFloor?.(b.door))}>
            <mesh geometry={small[i].shape} material={plaster} castShadow receiveShadow />
            <mesh position={[0, 1.2, 0.03]}><planeGeometry args={[1.9, 2.2]} /><meshBasicMaterial map={small[i].view} toneMapped={false} /></mesh>
            {[-2.8, 2.8].map((x) => <mesh key={x} position={[x, 1.7, 0.03]} material={glass}><planeGeometry args={[1.9, 1.5]} /></mesh>)}
            <group position={[0, 3.95, 0.5]}><Sign text={b.text} width={3.4} color={b.color} /></group>
          </group>
        </Occluder>
      ))}
      {BENCHES.map(({ x, z, a }) => <group key={a} onClick={tap((e) => onSit?.({ x: e.point.x, z: e.point.z }))}><Bench position={[x, DECK_Y, z]} turn={a + Math.PI / 2} /></group>)}
      {LAMPS.map(({ x, z, a }) => (
        <group key={a} position={[x, DECK_Y, z]}>
          <mesh geometry={lamp} material={painted} castShadow />
          <mesh position-y={2.9}><cylinderGeometry args={[0.205, 0.145, 0.38, 6]} /><meshBasicMaterial color="#ffe3a6" /></mesh>
          <sprite position-y={2.92} scale={1.5}><spriteMaterial map={halo} transparent depthWrite={false} opacity={0.55} /></sprite>
        </group>
      ))}
      {PLANTS.map(({ x, z, a }) => <mesh key={a} geometry={plant} material={painted} position={[x, DECK_Y, z]} scale={1.2} castShadow receiveShadow />)}
    </>
  )
})
