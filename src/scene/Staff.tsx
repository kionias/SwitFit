import { useFrame } from '@react-three/fiber'
import { memo, useRef } from 'react'
import { CylinderGeometry, type Group, SphereGeometry, TorusGeometry } from 'three'
import { BLOCK_Z, sample } from '../../shared/motion'
import type { Look, Player } from '../../shared/protocol'
import { COACHES } from '../staff'
import { Avatar, type Parts } from './Avatar'
import { turnTowards } from './figure'
import { DECK_Y, box, painted, pin } from './kit'
import { model, part } from './shapes'

export const GUARD_AT = { x: 9.7, z: 12.5 }
const GUARD: Look = { gender: 'm', suit: { style: 1, color: '#e5322c' }, cap: { style: 0, color: '#ffc61f' }, goggles: { style: 1, color: '#e5322c' }, fins: { color: '#e5322c', tip: '#ffffff' } }
const COACH: Look[] = (['f', 'm'] as const).map((gender) => ({ gender, suit: { style: 1, color: '#2d3e55' }, cap: { style: 0, color: '#1f62cf' }, goggles: { style: 0, color: '#ffffff' }, fins: { color: '#1f62cf', tip: '#ffffff' } }))

export const whistle = model(
  part(new TorusGeometry(0.1, 0.006, 6, 24), '#e5322c', { at: [0, 0.12, 0.07], turn: [1.05, 0, 0], size: [1, 1.25, 1] }),
  part(new CylinderGeometry(0.026, 0.026, 0.03, 16), '#ffc61f', { at: [0, 0.0, 0.178], turn: [0, 0, Math.PI / 2] }),
  part(box(0.024, 0.018, 0.05, 0.006), '#ffc61f', { at: [0, 0.018, 0.2] }),
)
const clipboard = model(
  part(box(0.24, 0.32, 0.02, 0.008), '#b06a3c'),
  part(box(0.21, 0.27, 0.022, 0.004), '#ffffff', { at: [0, -0.01, 0.003] }),
  part(box(0.09, 0.035, 0.035, 0.01), '#8b98a3', { at: [0, 0.15, 0.005] }),
  ...[0.06, 0.02, -0.02, -0.06].map((y) => part(box(0.15, 0.01, 0.024, 0.002), '#7fa3b8', { at: [0, y, 0.004] })),
)
const visor = model(
  part(new SphereGeometry(0.262, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.4), '#e5322c'),
  part(new CylinderGeometry(0.2, 0.2, 0.018, 28, 1, false, -Math.PI / 2, Math.PI), '#ffffff', { at: [0, 0.1, 0.16], turn: [0.16, 0, 0], size: [1, 1, 0.95] }),
)

type Tag = (id: string) => HTMLElement | undefined
type Props = { players: ReadonlyMap<string, Player>; now: () => number; warned: string | null; starting?: boolean; tag: Tag }

function Coach({ n, now, starting, tag }: { n: number; now: () => number; starting?: boolean; tag: Tag }) {
  const coach = useRef<Group>(null)
  const parts = useRef<Parts>({})
  useFrame(({ camera, size }, dt) => {
    const t = now() / 1000 + n * 2
    const c = parts.current
    const walk = COACHES[n](now())
    pin(tag(`coach${n}`), walk.x, DECK_Y + 1.5, walk.z, camera, size)
    const step = walk.moving ? Math.sin(t * 8) * 0.55 : 0
    const body = coach.current!
    body.position.set(walk.x, DECK_Y + 0.5 + Math.abs(step) * 0.04, walk.z)
    // Standing, the starter turns to the blocks.
    const heading = starting && !walk.moving ? Math.atan2(-walk.x, BLOCK_Z - walk.z) : walk.heading
    body.rotation.y = turnTowards(body.rotation.y, heading, 1 - Math.exp(-dt * 7))
    c.legL!.rotation.x = -step
    c.legR!.rotation.x = step
    c.head!.rotation.set(0.1, Math.sin(t * 0.6) * 0.45, 0)
    c.armL!.rotation.set(-1.15, 0, -0.25)
    // Shows the way with one arm now and then.
    c.armR!.rotation.set(!walk.moving && Math.sin(t * 0.9) > 0 ? -1.7 + Math.sin(t * 5) * 0.12 : step - 0.1, 0, -0.18)
    // One arm up to start a swimmer.
    if (starting) c.armR!.rotation.set(-2.9, 0, -0.18)
  })
  return (
    <group ref={coach}>
      <Avatar look={COACH[n]} face={n} outfit="street" street={{ top: 'hoodie', topColor: '#1f62cf', bottom: 'trousers', bottomColor: '#2d3e55' }} parts={parts} />
      <mesh geometry={whistle} material={painted} position={[0, 0.02, 0.02]} />
      <mesh geometry={clipboard} material={painted} position={[0.13, 0.03, 0.3]} rotation={[-0.75, 0.1, 0]} castShadow />
    </group>
  )
}

/** The lifeguard on the tall chair and the coaches walking the deck; they only exist on this screen. */
export const Staff = memo(function Staff({ players, now, warned, starting, tag }: Props) {
  const parts = useRef<Parts>({})
  useFrame(({ camera, size }) => {
    const t = now() / 1000
    pin(tag('guard'), GUARD_AT.x, DECK_Y + 3.2, GUARD_AT.z, camera, size)
    const g = parts.current
    const seen = warned ? players.get(warned) : undefined
    const at = seen ? sample(seen.act, now()) : null
    // Scans the water, or stares at whoever crossed a rope.
    const look = at ? Math.atan2(at.x - GUARD_AT.x, at.z - GUARD_AT.z) + Math.PI / 2 : Math.sin(t * 0.5) * 0.7
    g.head!.rotation.set(at ? 0.3 : 0.12, Math.max(-1.1, Math.min(1.1, Math.atan2(Math.sin(look), Math.cos(look)))), 0)
    g.legL!.rotation.set(-1.35, 0, 0.12)
    g.legR!.rotation.set(-1.35, 0, -0.12)
    g.armL!.rotation.set(at ? -2.7 + Math.sin(t * 10) * 0.25 : -0.7, 0, at ? 0.35 : 0.1)
    g.armR!.rotation.set(at ? -1.75 : -0.7, 0, at ? 0.35 : -0.1)
  })
  return (
    <>
      <group position={[GUARD_AT.x - 0.05, DECK_Y + 2.03, GUARD_AT.z]} rotation-y={-Math.PI / 2}>
        <Avatar look={GUARD} outfit="shower" parts={parts} />
        <mesh geometry={whistle} material={painted} />
        <mesh geometry={visor} material={painted} position-y={0.47} scale={1.13} />
      </group>
      {COACHES.map((_, n) => <Coach key={n} n={n} now={now} starting={n === 0 && starting} tag={tag} />)}
    </>
  )
})
