import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useRef } from 'react'
import {
  CapsuleGeometry, CircleGeometry, type Group, type InstancedMesh, LatheGeometry, type Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Object3D, RingGeometry, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from 'three'
import { sample } from '../../shared/motion'
import type { Player } from '../../shared/protocol'
import { CAPS, SUITS } from '../colors'
import { DECK_Y, DEPTH } from './Pool'
import { model, part } from './shapes'
import { limbs } from './strokes'

const SKIN = '#ffcba8'
const DROPS = 7

const ball = new SphereGeometry(1, 24, 18)
const profile = [[0, -0.2], [0.09, -0.195], [0.142, -0.13], [0.15, -0.03], [0.137, 0.07], [0.125, 0.14], [0.085, 0.195], [0, 0.21]]

// Shared by everyone in the pool, so thirty friends cost draw calls but only one set of buffers.
const geo = {
  head: model(
    part(ball, SKIN, { size: [0.222, 0.215, 0.215] }),
    part(ball, SKIN, { at: [0.216, -0.02, 0], size: [0.03, 0.045, 0.035] }),
    part(ball, SKIN, { at: [-0.216, -0.02, 0], size: [0.03, 0.045, 0.035] }),
    part(ball, '#ffb98f', { at: [0, -0.045, 0.214], size: [0.022, 0.018, 0.018] }),
    part(new TorusGeometry(0.036, 0.0075, 6, 14, Math.PI), '#b4564a', { at: [0, -0.09, 0.193], turn: [0.35, 0, Math.PI] }),
    part(ball, '#ff9c8a', { at: [0.122, -0.07, 0.166], size: [0.034, 0.02, 0.014], turn: [0, 0.62, 0] }),
    part(ball, '#ff9c8a', { at: [-0.122, -0.07, 0.166], size: [0.034, 0.02, 0.014], turn: [0, -0.62, 0] }),
    part(new TorusGeometry(0.228, 0.014, 8, 36), '#ffffff', { at: [0, 0.02, 0], turn: [Math.PI / 2, 0, 0] }),
    ...[-1, 1].flatMap((s) => [
      part(new TorusGeometry(0.053, 0.015, 8, 22), '#ffffff', { at: [s * 0.076, 0.012, 0.205], turn: [0, s * 0.33, 0], size: [1.12, 0.9, 1] }),
    ]),
  ),
  lens: model(...[-1, 1].map((s) => part(ball, '#1d3a52', { at: [s * 0.076, 0.012, 0.2], turn: [0, s * 0.33, 0], size: [0.054, 0.044, 0.026] }))),
  cap: model(
    part(new SphereGeometry(0.236, 30, 16, 0, Math.PI * 2, 0, Math.PI * 0.46), '#ffffff'),
    part(new TorusGeometry(0.234, 0.012, 8, 36), '#ffffff', { at: [0, 0.03, 0], turn: [Math.PI / 2, 0, 0] }),
  ),
  torso: new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), 24),
  shoulders: part(ball, SKIN, { at: [0, 0.165, 0], size: [0.115, 0.06, 0.09] }),
  arm: model(part(new CapsuleGeometry(0.046, 0.2, 6, 14), SKIN, { at: [0, -0.11, 0] }), part(ball, SKIN, { at: [0, -0.265, 0.005], size: [0.05, 0.058, 0.04] })),
  leg: model(part(new CapsuleGeometry(0.06, 0.2, 6, 14), SKIN, { at: [0, -0.13, 0] }), part(ball, SKIN, { at: [0, -0.29, 0.035], size: [0.057, 0.042, 0.092] })),
  shade: new CircleGeometry(0.3, 20),
  wake: new RingGeometry(0.86, 1, 32),
  drop: new SphereGeometry(0.03, 8, 6),
  touch: new SphereGeometry(0.6, 8, 6),
}
const mat = {
  skin: new MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }),
  lens: new MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.35 }),
  shade: new MeshBasicMaterial({ color: '#0f5674', transparent: true, opacity: 0.3, depthWrite: false }),
  contact: new MeshBasicMaterial({ color: '#6b4326', transparent: true, opacity: 0.28, depthWrite: false }),
  drop: new MeshStandardMaterial({ color: '#f4feff', roughness: 0.1, transparent: true, opacity: 0.85 }),
}
const capMats = CAPS.map((c) => new MeshStandardMaterial({ color: c.hex, roughness: 0.3 }))
const suitMats = SUITS.map((c) => new MeshStandardMaterial({ color: c.hex, roughness: 0.45 }))

const spot = new Vector3()
const dummy = new Object3D()
const turnTowards = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k

type Props = { player: Player; now: () => number; self: boolean; talking: boolean; tag: (id: string) => HTMLElement | undefined; onPick?: (id: string) => void }

export function Swimmer({ player, now, self, talking, tag, onPick }: Props) {
  const root = useRef<Group>(null)
  const body = useRef<Group>(null)
  const roll = useRef<Group>(null)
  const parts = useRef<Record<'armL' | 'armR' | 'legL' | 'legR', Mesh | null>>({ armL: null, armR: null, legL: null, legR: null })
  const shade = useRef<Mesh>(null)
  const wake = useRef<Mesh>(null)
  const drops = useRef<InstancedMesh>(null)
  const placed = useRef(false)
  const shadowed = useRef(false)
  // Drops move away from the origin, so bounds computed once would hide them.
  useLayoutEffect(() => { drops.current!.frustumCulled = false }, [])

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

    const rest = pose.inWater ? { arm: 0.9, swing: Math.sin(seconds * 2.4) * 0.3 } : { arm: 0.16, swing: 0 }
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

    // Water does not show cast shadows, so only people on the deck pay for one.
    if (shadowed.current === pose.inWater) {
      shadowed.current = !pose.inWater
      b.traverse((o) => { o.castShadow = !pose.inWater })
    }
    // On the pool floor while in the water, right under the feet on the deck.
    const under = shade.current!
    under.position.y = pose.inWater ? -DEPTH + 0.02 : DECK_Y + 0.012
    under.material = pose.inWater ? mat.shade : mat.contact
    under.scale.set(pose.inWater ? 1 : 0.75, pose.inWater ? 1.7 : 0.75, 1)
    const ring = wake.current!
    ring.visible = pose.inWater
    const phase = Math.abs((seconds * (lying ? 1.1 : 0.45) + pose.x) % 1)
    ring.scale.setScalar(0.25 + phase * (lying ? 0.5 : 0.6))
    ;(ring.material as MeshBasicMaterial).opacity = (1 - phase) * 0.5

    // Kicked-up drops behind the feet, each on its own little arc.
    const spray = drops.current!
    spray.visible = lying
    if (lying) {
      for (let i = 0; i < DROPS; i++) {
        const life = (seconds * 1.7 + i / DROPS) % 1
        const sideways = Math.sin(i * 12.9 + Math.floor(seconds * 1.7 + i / DROPS) * 4.1)
        dummy.position.set(sideways * (0.08 + life * 0.18), life * 0.95 - life * life * 1.05 + 0.03, -0.42 - life * 0.28)
        dummy.scale.setScalar((1 - life) * (0.6 + (i % 3) * 0.35))
        dummy.updateMatrix()
        spray.setMatrixAt(i, dummy.matrix)
      }
      spray.instanceMatrix.needsUpdate = true
    }
  })

  const limb = (key: 'armL' | 'armR' | 'legL' | 'legR') => {
    const arm = key.startsWith('arm')
    const side = key.endsWith('L') ? 1 : -1
    return (
      <mesh key={key} ref={(m) => { parts.current[key] = m }} geometry={arm ? geo.arm : geo.leg} material={mat.skin}
        position={[side * (arm ? 0.142 : 0.075), arm ? 0.14 : -0.15, 0]} />
    )
  }

  return (
    <group ref={root} rotation-y={2.5 /* face the camera until the first step */}>
      <mesh ref={shade} geometry={geo.shade} material={mat.shade} rotation-x={-Math.PI / 2} />
      <mesh ref={wake} geometry={geo.wake} rotation-x={-Math.PI / 2} position-y={0.012}>
        <meshBasicMaterial color="#ffffff" transparent depthWrite={false} />
      </mesh>
      <instancedMesh ref={drops} args={[geo.drop, mat.drop, DROPS]} />
      <group ref={body}>
        <group ref={roll}>
          <mesh geometry={geo.torso} material={suitMats[player.look.suit]} />
          <mesh geometry={geo.shoulders} material={mat.skin} />
          {limb('armL')}{limb('armR')}{limb('legL')}{limb('legR')}
          <group position-y={0.4}>
            <mesh geometry={geo.head} material={mat.skin} />
            <mesh geometry={geo.lens} material={mat.lens} />
            <mesh geometry={geo.cap} material={capMats[player.look.cap]} rotation-x={-0.22} />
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
