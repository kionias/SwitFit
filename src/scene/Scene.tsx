import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { type ReactNode, type RefObject, useCallback, useEffect, useRef, useState } from 'react'
import { NeutralToneMapping, Object3D, PMREMGenerator, type PerspectiveCamera, Vector3 } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { type Act, type Area, type HallArea, type Point, isHall, sample } from '../../shared/motion'
import { type Look, type Outfit, type Player, SAYINGS } from '../../shared/protocol'
import type { RoomState } from '../net'
import type { Wash } from '../shower'
import { faceFor } from '../street'
import { Ball } from './Ball'
import { calm, focus } from './kit'
import { Gym, Yoga } from './Halls'
import { Lens } from './Lens'
import { Plaza } from './Plaza'
import { Pool } from './Pool'
import { Locker, Shower } from './Rooms'
import { Staff } from './Staff'
import { Swimmer } from './Swimmer'

const CALM_MS = 31
const BUSY_MS = 15
const HOLD_MS = 1500

const SLOW_MS = 45
const SLOW_FRAMES = 60

type Vec = [number, number, number]
type View = { target: Vec; offset: Vec; tall: Vec; near: number; far: number; low: number; sun: Vec; span: number; glow: number }

const INSIDE = { target: [0, 0.78, 0] as Vec, offset: [0.9, 0.35, 2.7] as Vec, tall: [0.6, 0.3, 3.3] as Vec, near: 1.5, far: 3.7, low: 1.62, sun: [2.6, 6, 4] as Vec, span: 5, glow: 0.4 }
const HALL_VIEW = { target: [0, 0.75, 0] as Vec, tall: [1, 1.9, 5] as Vec, near: 1.6, far: 16, low: 1.55, sun: [6, 14, 9] as Vec, span: 13, glow: 0.55 }
const VIEWS: Record<Area, View> = {
  plaza: { target: [0, 1.25, 0], offset: [2.1, 1.35, -5.3], tall: [2.8, 2.1, -7.2], near: 2.2, far: 26, low: 1.6, sun: [-20, 24, -17], span: 24, glow: 0.5 },
  locker: INSIDE,
  shower: INSIDE,
  'gym-locker': INSIDE,
  'yoga-locker': INSIDE,
  gym: { ...HALL_VIEW, offset: [1.5, 1.15, 3.2] },
  // Low enough to see past me to the teacher on her stage.
  yoga: { ...HALL_VIEW, offset: [0, 0.8, 3.6], tall: [-1, 1.4, 5] },
  pool: { target: [0, 0, 8], offset: [9, 5, -5.6], tall: [7.5, 7.5, -6.4], near: 2.4, far: 30, low: 1.42, sun: [-23, 22, 12.5], span: 24, glow: 0.5 },
}

const BACKDROP = '#a6cadb'

/** Sun for each place, plus soft reflections on everything glossy. */
function Light({ shadows, area }: { shadows: boolean; area: Area }) {
  const { gl, scene } = useThree()
  const [aim] = useState(() => new Object3D())
  useEffect(() => {
    const maker = new PMREMGenerator(gl)
    const room = new RoomEnvironment()
    const env = maker.fromScene(room, 0.04)
    scene.environment = env.texture
    scene.environmentIntensity = 0.55
    return () => {
      scene.environment = null
      env.dispose()
      room.dispose()
      maker.dispose()
    }
  }, [gl, scene])
  // Thirty people on thirty machines: redrawing their soft shadows every third frame looks the same and saves a third of the work.
  const hall = isHall(area)
  const frames = useRef(0)
  useEffect(() => {
    gl.shadowMap.autoUpdate = !hall
    gl.shadowMap.needsUpdate = true
    return () => { gl.shadowMap.autoUpdate = true }
  }, [gl, hall, shadows])
  useFrame(() => { if (hall && ++frames.current % 3 === 0) gl.shadowMap.needsUpdate = true })
  const { sun, span, glow } = VIEWS[area]
  const z = area === 'pool' ? 12.5 : 0
  aim.position.set(0, 0, z)
  return (
    <>
      {/* One plain backdrop colour, like paper behind a miniature set. */}
      <color attach="background" args={[BACKDROP]} />
      <fog attach="fog" args={[BACKDROP, 40, 125]} />
      <hemisphereLight args={['#fff4e4', '#9ed6d4', glow]} />
      <directionalLight position={[8, 9, -16]} intensity={0.35} color="#fff4e6" />
      <primitive object={aim} />
      <directionalLight
        key={area} target={aim} position={[sun[0], sun[1], sun[2] + z]} intensity={area === 'pool' || area === 'plaza' ? 2.8 : isHall(area) ? 2.1 : 1.7} color="#ffecd2" castShadow={shadows}
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03} shadow-radius={6}
        shadow-camera-left={-span} shadow-camera-right={span} shadow-camera-top={span} shadow-camera-bottom={-span} shadow-camera-near={1} shadow-camera-far={75}
      />
    </>
  )
}

/**
 * 30 fps while watching, 60 while touching: this page stays open for a long time on phones.
 * Calls `onSlow` when the device cannot even keep the calm rate.
 */
function Pacer({ onSlow }: { onSlow: () => void }) {
  const { invalidate, gl } = useThree()
  useEffect(() => {
    let last = 0
    let busyUntil = 0
    let slow = 0
    let id = requestAnimationFrame(function loop(t) {
      const gap = t - last
      if (gap >= (t < busyUntil ? BUSY_MS : CALM_MS)) {
        // Long gaps are hidden tabs or loading, not a slow device.
        if (gap < 500) slow = Math.max(0, slow + (gap > SLOW_MS ? 1 : -1))
        if (slow >= SLOW_FRAMES) {
          slow = 0
          onSlow()
        }
        last = t
        invalidate()
      }
      id = requestAnimationFrame(loop)
    })
    const touch = () => { busyUntil = performance.now() + HOLD_MS }
    const el = gl.domElement
    const events = ['pointerdown', 'pointermove', 'wheel'] as const
    for (const e of events) el.addEventListener(e, touch, { passive: true })
    return () => {
      cancelAnimationFrame(id)
      for (const e of events) el.removeEventListener(e, touch)
    }
  }, [gl, invalidate, onSlow])
  return null
}

/** Keeps the camera on me while leaving angle and zoom to the user. */
function Follow({ act, area, now, tour }: { act?: Act; area: Area; now: () => number; tour: boolean }) {
  const { camera, gl, size } = useThree()
  const controls = useRef<OrbitControls>(null)
  const inside = area === 'shower' || area.endsWith('locker')
  const joined = useRef(false)
  useEffect(() => {
    const v = VIEWS[area]
    const c = new OrbitControls(camera, gl.domElement)
    c.enablePan = false
    c.enableDamping = !calm
    c.minDistance = v.near
    c.maxDistance = v.far
    c.minPolarAngle = 0.25
    c.maxPolarAngle = v.low
    c.autoRotate = tour && !calm
    c.autoRotateSpeed = 0.5
    c.target.set(...v.target)
    camera.position.copy(c.target).add(new Vector3(...(innerHeight > innerWidth ? v.tall : v.offset)))
    c.update()
    joined.current = false
    controls.current = c
    return () => c.dispose()
  }, [camera, gl, area, tour])
  // The dressing panels cover part of the screen, so centre me in the rest.
  useEffect(() => {
    const cam = camera as PerspectiveCamera
    const { width: w, height: h } = size
    if (!inside) cam.clearViewOffset()
    else if (w > h) cam.setViewOffset(w, h, w * 0.1, 0, w, h)
    else cam.setViewOffset(w, h, 0, h * 0.16, w, h)
  }, [camera, size, inside])
  useFrame((_, dt) => {
    const c = controls.current
    if (!c) return
    if (act && !inside) {
      const p = sample(act, now())
      const k = joined.current ? 1 - Math.exp(-Math.min(dt, 0.1) * 3) : 1
      joined.current = true
      const move = new Vector3(p.x, area === 'pool' && !p.inWater ? 0.9 : VIEWS[area].target[1], p.z).sub(c.target).multiplyScalar(k)
      c.target.add(move)
      camera.position.add(move)
    }
    c.update()
    focus.copy(c.target)
  }, -1)
  return null
}

type Props = {
  room?: RoomState
  area?: Area
  now: () => number
  /** What I am trying on, and how far my shower is. */
  look?: Look
  wash?: RefObject<Wash>
  /** Shared words of the pool staff: whom the lifeguard is calling, and the coach's order. */
  warned?: Player | null
  order?: string
  /** The coach is sending me off the block. */
  starting?: boolean
  /** What I am trying on for the gym or yoga, and the machine or pose I am asked for there. */
  outfits?: Record<HallArea, Outfit>
  goal?: number
  onLane?: (lane: number, at: Point) => void
  onFloor?: (p: Point) => void
  onPick?: (id: string) => void
  onBlock?: (lane: number) => void
  onBoard?: () => void
  onBall?: () => void
  onUse?: (n: number) => void
  onSit?: (near: Point) => void
}

const said = (what: number | string) => (typeof what === 'string' ? what : SAYINGS[what])

export default function Scene({ room, area = 'plaza', now, look, wash, warned, order, starting, outfits, goal = 0, onLane, onFloor, onPick, onBlock, onBoard, onBall, onUse, onSit }: Props) {
  const latest = useRef({ onLane, onFloor, onPick, onBlock, onBoard, onBall, onUse, onSit })
  latest.current = { onLane, onFloor, onPick, onBlock, onBoard, onBall, onUse, onSit }
  // Never change, so the room's once-a-second refresh does not rebuild every person and building.
  const [on] = useState(() => ({
    lane: (lane: number, at: Point) => latest.current.onLane?.(lane, at),
    floor: (p: Point) => latest.current.onFloor?.(p),
    pick: (id: string) => latest.current.onPick?.(id),
    block: (lane: number) => latest.current.onBlock?.(lane),
    board: () => latest.current.onBoard?.(),
    ball: () => latest.current.onBall?.(),
    use: (n: number) => latest.current.onUse?.(n),
    sit: (near: Point) => latest.current.onSit?.(near),
  }))
  const shared = area === 'plaza' || area === 'pool' || isHall(area)
  const players = room && shared ? [...room.players.values()].filter((p) => p.area === area) : []
  const me = room?.selfId ? room.players.get(room.selfId) : undefined
  const face = me && faceFor(me.id)
  const ball = room?.ball
  const tags = useRef(new Map<string, HTMLElement>())
  const tag = useCallback((id: string) => tags.current.get(id), [])
  const place: Record<Area, () => ReactNode> = {
    plaza: () => <Plaza onFloor={on.floor} onSit={on.sit} />,
    locker: () => look && <Locker look={look} face={face} />,
    shower: () => look && wash && <Shower look={look} face={face} wash={wash} />,
    'gym-locker': () => look && <Locker look={look} face={face} hall="gym" outfit={outfits?.gym} />,
    'yoga-locker': () => look && <Locker look={look} face={face} hall="yoga" outfit={outfits?.yoga} />,
    gym: () => room && <Gym players={room.players} now={now} goal={goal} tag={tag} onFloor={on.floor} onUse={on.use} />,
    yoga: () => <Yoga now={now} goal={goal} tag={tag} onFloor={on.floor} />,
    pool: () => <Pool onLane={on.lane} onFloor={on.floor} onBlock={on.block} onBoard={on.board} onSit={on.sit} />,
  }
  // 0: everything, 1: fewer pixels, 2: no shadows either.
  const [saving, setSaving] = useState(0)
  const onSlow = useCallback(() => setSaving((n) => Math.min(2, n + 1)), [])
  return (
    <>
    <Canvas className="scene" onCreated={({ gl }) => { gl.domElement.style.touchAction = 'none' }} shadows="percentage" dpr={saving ? 1 : [1, 1.5]} gl={{ toneMapping: NeutralToneMapping }} frameloop="demand" camera={{ fov: 42, near: 0.2, far: 160 }}>
      <Pacer onSlow={onSlow} />
      {!saving && <Lens />}
      <Light shadows={saving < 2} area={area} />
      <Follow act={me?.area === area ? me.act : undefined} area={area} now={now} tour={!room} />
      <group key={area}>{place[area]()}</group>
      {area === 'pool' && ball && <Ball ball={ball} players={room.players} now={now} onBall={on.ball} />}
      {area === 'pool' && room && <Staff players={room.players} now={now} warned={warned?.id ?? null} starting={starting} tag={tag} />}
      {players.map((p) => (
        <Swimmer key={p.id} player={p} now={now} self={p.id === me?.id} talking={room!.sayings.has(p.id)} holding={!!ball && 'holder' in ball && ball.holder === p.id} tag={tag} onPick={on.pick} />
      ))}
    </Canvas>
    <div className="tags">
      {room && (area === 'pool' || isHall(area)) && ([
        ...(area === 'pool' ? [['guard', '안전요원', warned && `삑! ${warned.name}님, 레인을 가로지르면 위험해요!`] as const] : []),
        // Two of them everywhere; the first one speaks.
        ...['coach0', 'coach1'].map((id, i) => [id, area === 'yoga' ? '요가 선생님' : '강사님', i ? null : order] as const),
      ]).map(([id, name, words]) => (
        <div key={id} className="tag tag-staff" ref={(el) => {
          if (el) tags.current.set(id, el)
          return () => { tags.current.delete(id) }
        }}>
          {words && <div className="bubble">{words}</div>}
          {name}
        </div>
      ))}
      {players.map((p) => (
        <div key={p.id} className={p.id === me?.id ? 'tag tag-self' : 'tag'} ref={(el) => {
          if (el) tags.current.set(p.id, el)
          return () => { tags.current.delete(p.id) }
        }}>
          {room!.sayings.has(p.id) && <div className="bubble">{said(room!.sayings.get(p.id)!)}</div>}
          {p.name}
        </div>
      ))}
    </div>
    </>
  )
}
