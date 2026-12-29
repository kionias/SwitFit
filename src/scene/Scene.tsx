import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useRef } from 'react'
import { Vector3 } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { type Act, type Point, sample } from '../../shared/motion'
import { SAYINGS } from '../../shared/protocol'
import type { RoomState } from '../net'
import { Pool } from './Pool'
import { Swimmer } from './Swimmer'

const CALM_MS = 31
const BUSY_MS = 15
const HOLD_MS = 1500
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

/** 30 fps while watching, 60 while touching: this page stays open for a long time on phones. */
function Pacer() {
  const { invalidate, gl } = useThree()
  useEffect(() => {
    let last = 0
    let busyUntil = 0
    let id = requestAnimationFrame(function loop(t) {
      if (t - last >= (t < busyUntil ? BUSY_MS : CALM_MS)) {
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
  }, [gl, invalidate])
  return null
}

/** Keeps the camera on me while leaving angle and zoom to the user. */
function Follow({ act, now }: { act?: Act; now: () => number }) {
  const { camera, gl } = useThree()
  const controls = useRef<OrbitControls>(null)
  useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement)
    c.enablePan = false
    c.enableDamping = !calm
    c.minDistance = 4
    c.maxDistance = 38
    c.minPolarAngle = 0.25
    c.maxPolarAngle = 1.42
    // Stay on the open sides of the building, never behind its walls.
    c.minAzimuthAngle = Math.PI / 2
    c.maxAzimuthAngle = Math.PI
    c.target.set(0, 0, 8)
    const portrait = innerHeight > innerWidth
    camera.position.copy(c.target).add(portrait ? new Vector3(4, 8, -10.5) : new Vector3(6.5, 6, -8))
    c.update()
    controls.current = c
    return () => c.dispose()
  }, [camera, gl])
  const joined = useRef(false)
  useFrame((_, dt) => {
    const c = controls.current
    if (!c) return
    if (act) {
      const p = sample(act, now())
      const k = joined.current ? 1 - Math.exp(-Math.min(dt, 0.1) * 3) : 1
      joined.current = true
      const move = new Vector3(p.x, 0, p.z).sub(c.target).multiplyScalar(k)
      c.target.add(move)
      camera.position.add(move)
    }
    c.update()
  })
  return null
}

type Props = {
  room?: RoomState
  now: () => number
  onLane?: (lane: number) => void
  onFloor?: (p: Point) => void
  onPick?: (id: string) => void
}

export default function Scene({ room, now, onLane, onFloor, onPick }: Props) {
  const players = room ? [...room.players.values()] : []
  const me = room?.selfId ? room.players.get(room.selfId) : undefined
  const tags = useRef(new Map<string, HTMLElement>())
  const tag = useCallback((id: string) => tags.current.get(id), [])
  return (
    <>
    <Canvas className="scene" flat dpr={[1, 1.5]} frameloop="demand" camera={{ fov: 42, near: 0.2, far: 160 }}>
      <Pacer />
      <Follow act={me?.act} now={now} />
      <Pool onLane={onLane} onFloor={onFloor} />
      {players.map((p) => (
        <Swimmer key={p.id} player={p} now={now} self={p.id === me?.id} talking={room!.sayings.has(p.id)} tag={tag} onPick={onPick} />
      ))}
    </Canvas>
    <div className="tags">
      {players.map((p) => (
        <div key={p.id} className={p.id === me?.id ? 'tag tag-self' : 'tag'} ref={(el) => {
          if (el) tags.current.set(p.id, el)
          return () => { tags.current.delete(p.id) }
        }}>
          {room!.sayings.has(p.id) && <div className="bubble">{SAYINGS[room!.sayings.get(p.id)!]}</div>}
          {p.name}
        </div>
      ))}
    </div>
    </>
  )
}
