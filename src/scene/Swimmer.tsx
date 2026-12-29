import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { CapsuleGeometry, CircleGeometry, type Group, type Mesh, MeshBasicMaterial, MeshLambertMaterial, RingGeometry, SphereGeometry, TorusGeometry, Vector3 } from 'three'
import { sample } from '../../shared/motion'
import type { Player } from '../../shared/protocol'
import { CAPS, SUITS } from '../colors'
import { DECK_Y } from './Pool'
import { limbs } from './strokes'

// Shared by everyone in the pool, so thirty friends cost thirty sets of draw calls but one set of buffers.
const geo = {
  head: new SphereGeometry(0.22, 22, 16),
  cap: new SphereGeometry(0.232, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.46),
  lens: new SphereGeometry(0.052, 12, 8),
  strap: new TorusGeometry(0.226, 0.013, 6, 28),
  cheek: new SphereGeometry(0.03, 8, 6),
  torso: new CapsuleGeometry(0.135, 0.2, 6, 14),
  arm: new CapsuleGeometry(0.05, 0.24, 4, 10),
  leg: new CapsuleGeometry(0.062, 0.24, 4, 10),
  shadow: new CircleGeometry(0.27, 20),
  wake: new RingGeometry(0.8, 1, 28),
  touch: new SphereGeometry(0.6, 8, 6),
}
const mat = {
  skin: new MeshLambertMaterial({ color: '#ffd2b3', emissive: '#40291c' }),
  lens: new MeshLambertMaterial({ color: '#27455c' }),
  strap: new MeshLambertMaterial({ color: '#ffffff' }),
  cheek: new MeshBasicMaterial({ color: '#ff9f90' }),
  shadow: new MeshBasicMaterial({ color: '#8b6a4c', transparent: true, opacity: 0.25, depthWrite: false }),
}
const capMats = CAPS.map((c) => new MeshLambertMaterial({ color: c.hex }))
const suitMats = SUITS.map((c) => new MeshLambertMaterial({ color: c.hex }))

const spot = new Vector3()
const turnTowards = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k

type Props = { player: Player; now: () => number; self: boolean; talking: boolean; tag: (id: string) => HTMLElement | undefined; onPick?: (id: string) => void }

export function Swimmer({ player, now, self, talking, tag, onPick }: Props) {
  const root = useRef<Group>(null)
  const body = useRef<Group>(null)
  const roll = useRef<Group>(null)
  const parts = useRef<Record<'armL' | 'armR' | 'legL' | 'legR', Group | null>>({ armL: null, armR: null, legL: null, legR: null })
  const shadow = useRef<Mesh>(null)
  const wake = useRef<Mesh>(null)
  const placed = useRef(false)

  useFrame(({ camera, size }, dt) => {
    const t = now()
    const pose = sample(player.act, t)
    const seconds = t / 1000
    const k = placed.current ? 1 - Math.exp(-dt * 12) : 1
    placed.current = true

    const lying = pose.inWater && pose.moving
    // Keep the 1 m body from poking through the walls during turns.
    const z = pose.inWater ? Math.min(24.4, Math.max(0.6, pose.z)) : pose.z
    root.current!.position.set(pose.x, 0, z)
    if (pose.moving) root.current!.rotation.y = turnTowards(root.current!.rotation.y, pose.heading, k)

    const stroke = player.act.k === 'swim' ? player.act.stroke : 'breast'
    const l = lying ? limbs(stroke, seconds) : null
    const step = pose.moving ? Math.sin(seconds * 11) * 0.7 : 0
    const float = pose.inWater ? Math.sin(seconds * 1.8) * 0.03 : 0
    const height = lying ? 0.02 + l!.lift : pose.inWater ? -0.3 + float : DECK_Y + 0.5 + Math.abs(step) * 0.05
    const b = body.current!
    b.position.y += (height - b.position.y) * k
    b.rotation.x += ((lying ? Math.PI / 2 : 0) - b.rotation.x) * k
    roll.current!.rotation.y = turnTowards(roll.current!.rotation.y, l?.roll ?? 0, k)

    const rest = pose.inWater ? { arm: 0.9, swing: Math.sin(seconds * 2.4) * 0.3 } : { arm: 0.12, swing: 0 }
    const wave = talking && !lying
    const { armL, armR, legL, legR } = parts.current
    armL!.rotation.set(l ? l.armL : step + rest.swing, 0, l ? l.spread : rest.arm)
    armR!.rotation.set(wave ? 0 : l ? l.armR : -step - rest.swing, 0, wave ? -2.6 + Math.sin(seconds * 9) * 0.3 : l ? -l.spread : -rest.arm)
    legL!.rotation.set(l ? l.legL : -step, 0, l?.kick ?? 0)
    legR!.rotation.set(l ? l.legR : step, 0, -(l?.kick ?? 0))

    const label = tag(player.id)
    if (label) {
      spot.set(pose.x, b.position.y + (lying ? 0.45 : 0.8), z).project(camera)
      label.style.visibility = spot.z < 1 ? 'visible' : 'hidden'
      label.style.transform = `translate(${((spot.x + 1) / 2) * size.width}px, ${((1 - spot.y) / 2) * size.height}px) translate(-50%, -100%)`
    }

    shadow.current!.visible = !pose.inWater
    const ring = wake.current!
    ring.visible = pose.inWater
    const phase = (seconds * (lying ? 1.1 : 0.45) + pose.x) % 1
    ring.scale.setScalar(0.25 + Math.abs(phase) * (lying ? 0.45 : 0.6))
    ;(ring.material as MeshBasicMaterial).opacity = (1 - Math.abs(phase)) * 0.45
  })

  const limb = (key: 'armL' | 'armR' | 'legL' | 'legR') => {
    const arm = key.startsWith('arm')
    const side = key.endsWith('L') ? 1 : -1
    return (
      <group key={key} ref={(g) => { parts.current[key] = g }} position={[side * (arm ? 0.15 : 0.075), arm ? 0.15 : -0.14, 0]}>
        <mesh geometry={arm ? geo.arm : geo.leg} material={mat.skin} position-y={arm ? -0.13 : -0.17} />
      </group>
    )
  }

  return (
    <group ref={root} rotation-y={2.5 /* face the camera until the first step */}>
      <mesh ref={shadow} geometry={geo.shadow} material={mat.shadow} rotation-x={-Math.PI / 2} position-y={DECK_Y + 0.045} />
      <mesh ref={wake} geometry={geo.wake} rotation-x={-Math.PI / 2} position-y={0.012}>
        <meshBasicMaterial color="#ffffff" transparent depthWrite={false} />
      </mesh>
      <group ref={body}>
        <group ref={roll}>
          <mesh geometry={geo.torso} material={suitMats[player.look.suit]} position-y={0.02} />
          {limb('armL')}{limb('armR')}{limb('legL')}{limb('legR')}
          <group position-y={0.4}>
            <mesh geometry={geo.head} material={mat.skin} />
            <mesh geometry={geo.cap} material={capMats[player.look.cap]} rotation-x={-0.22} />
            <mesh geometry={geo.strap} material={mat.strap} rotation-x={Math.PI / 2} position-y={0.015} />
            {[-1, 1].map((s) => (
              <group key={s}>
                <mesh geometry={geo.lens} material={mat.lens} position={[s * 0.078, 0.01, 0.2]} scale={[1.05, 0.85, 0.5]} />
                <mesh geometry={geo.cheek} material={mat.cheek} position={[s * 0.12, -0.075, 0.172]} scale={[1.1, 0.7, 0.4]} />
              </group>
            ))}
          </group>
        </group>
      </group>
      <mesh geometry={geo.touch} visible={false} position-y={0.3} onClick={(e) => {
        if (self) return
        e.stopPropagation()
        if (e.delta <= 6) onPick?.(player.id)
      }} />
    </group>
  )
}
