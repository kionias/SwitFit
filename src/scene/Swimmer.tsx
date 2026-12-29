import { useFrame } from '@react-three/fiber'
import { memo, useLayoutEffect, useRef } from 'react'
import { CircleGeometry, type Group, type InstancedMesh, type Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, SphereGeometry, Vector3 } from 'three'
import { sample, turnAt } from '../../shared/motion'
import type { Player } from '../../shared/protocol'
import { streetFor } from '../street'
import { Avatar, type Parts } from './Avatar'
import { DECK_Y, TAP_PX } from './kit'
import { DEPTH } from './Pool'
import { limbs } from './strokes'

const DROPS = 7
/** Standing on a starting block. */
const BLOCK_TOP = DECK_Y + 0.6

const geo = {
  shade: new CircleGeometry(0.3, 20),
  wake: new RingGeometry(0.86, 1, 32),
  drop: new SphereGeometry(0.03, 8, 6),
  touch: new SphereGeometry(0.6, 8, 6),
}
const mat = {
  shade: new MeshBasicMaterial({ color: '#0f5674', transparent: true, opacity: 0.3, depthWrite: false }),
  contact: new MeshBasicMaterial({ color: '#6b4326', transparent: true, opacity: 0.28, depthWrite: false }),
  drop: new MeshStandardMaterial({ color: '#f4feff', roughness: 0.1, transparent: true, opacity: 0.85 }),
}

const spot = new Vector3()
const dummy = new Object3D()
const turnTowards = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k

type Props = {
  player: Player; now: () => number; self: boolean; talking: boolean; holding: boolean
  tag: (id: string) => HTMLElement | undefined; onPick?: (id: string) => void
}

export const Swimmer = memo(function Swimmer({ player, now, self, talking, holding, tag, onPick }: Props) {
  const root = useRef<Group>(null)
  const body = useRef<Group>(null)
  const roll = useRef<Group>(null)
  const parts = useRef<Parts>({})
  const shade = useRef<Mesh>(null)
  const wake = useRef<Mesh>(null)
  const drops = useRef<InstancedMesh>(null)
  const placed = useRef(false)
  const shadowed = useRef(true)
  // Drops move away from the origin, so bounds computed once would hide them.
  useLayoutEffect(() => { drops.current!.frustumCulled = false }, [])

  useFrame(({ camera, size }, dt) => {
    const t = now()
    const { act } = player
    const pose = sample(act, t)
    const seconds = t / 1000
    const k = placed.current ? 1 - Math.exp(-dt * 12) : 1
    placed.current = true

    const { dive } = pose
    const lying = pose.inWater && pose.moving
    // Keep the 1 m body from poking through the walls during turns.
    const turn = lying ? turnAt(act, t) : null
    const z = turn ? turn.z : pose.inWater ? Math.min(24.4, Math.max(0.6, pose.z)) : pose.z
    root.current!.position.set(pose.x, 0, z)
    if (turn) root.current!.rotation.y = turn.heading
    else if (pose.moving || dive) root.current!.rotation.y = turnTowards(root.current!.rotation.y, pose.heading, k)

    const l = lying ? limbs(act.k === 'swim' ? act.stroke : 'breast', seconds, act.board) : null
    const step = pose.moving && !dive ? Math.sin(seconds * 11) * 0.7 : 0
    const float = pose.inWater ? Math.sin(seconds * 1.8) * 0.03 : 0
    const b = body.current!
    const { armL, armR, legL, legR, head, board, finL, finR, snorkel } = parts.current
    if (dive?.step === 'fly') {
      const f = dive.k
      b.position.y = (1 - f) * (BLOCK_TOP + 0.42) + Math.sin(f * Math.PI) * 0.45
      b.rotation.x = 1.1 + f * 1.05
    } else {
      const height = dive ? BLOCK_TOP + 0.4 : lying ? 0.02 + l!.lift : pose.inWater ? -0.3 + float : DECK_Y + 0.5 + Math.abs(step) * 0.05
      b.position.y += (height - b.position.y) * k
      b.rotation.x += ((dive ? 1 : lying ? Math.PI / 2 : 0) - b.rotation.x) * k
    }
    // Sits up sideways in the middle of a turn, knees in.
    const tuck = turn ? Math.sin(turn.k * Math.PI) ** 2 : 0
    if (turn) {
      b.rotation.x = Math.PI / 2 - tuck * 0.95
      b.position.y = 0.02 - tuck * 0.16
    }
    roll.current!.rotation.y = turnTowards(roll.current!.rotation.y, l?.roll ?? 0, k)

    const wave = talking && !lying && !holding
    if (dive) {
      const fly = dive.step === 'fly'
      armL!.rotation.set(fly ? -3.05 : -1, 0, fly ? -0.25 : 0.05)
      armR!.rotation.set(fly ? -3.05 : -1, 0, fly ? 0.25 : -0.05)
      legL!.rotation.set(fly ? 0 : -1.35, 0, 0)
      legR!.rotation.set(fly ? 0 : -0.6, 0, 0)
    } else if (holding && !lying) {
      armL!.rotation.set(-2.9, 0, 0.12)
      armR!.rotation.set(-2.9, 0, -0.12)
      legL!.rotation.set(-step, 0, 0)
      legR!.rotation.set(step, 0, 0)
    } else {
      const rest = pose.inWater ? { arm: 0.9, swing: Math.sin(seconds * 2.4) * 0.3 } : { arm: 0.16, swing: 0 }
      armL!.rotation.set(l ? l.armL : step + rest.swing, 0, l ? l.spread : rest.arm)
      armR!.rotation.set(wave ? 0 : l ? l.armR : -step - rest.swing, 0, wave ? -2.6 + Math.sin(seconds * 9) * 0.3 : l ? -l.spread : -rest.arm)
      legL!.rotation.set(l ? l.legL : -step, 0, l?.kick ?? 0)
      legR!.rotation.set(l ? l.legR : step, 0, -(l?.kick ?? 0))
    }
    if (turn && !act.board) {
      // One hand reaches for the wall, then both point the way back.
      const push = Math.max(0, (turn.k - 0.6) / 0.4)
      armL!.rotation.set(turn.k < 0.5 ? -2.9 : -1.2 - push * 1.85, 0, 0.1 - push * 0.3)
      armR!.rotation.set(-0.3 - push * 2.75, 0, -0.5 + push * 0.7)
    }
    if (turn) {
      legL!.rotation.set(-tuck * 1.5, 0, 0)
      legR!.rotation.set(-tuck * 1.25, 0, 0)
    }
    const onBack = act.k === 'swim' && act.stroke === 'back'
    // Kicking with the board out front, people look where they are going.
    head!.rotation.x = lying && act.board && !onBack ? -0.85 : dive?.step === 'ready' ? 0.2 : 0
    // Short arms have to stretch to reach past a big head.
    armL!.scale.y = armR!.scale.y = lying && act.board && !onBack ? 1.9 : 1
    if (snorkel) snorkel.visible = !!act.snorkel && !onBack
    for (const fin of [finL, finR]) {
      if (!fin) continue
      fin.visible = !!act.fins
      // Tips just off the deck, pointed with the toes in the water.
      fin.rotation.x = lying || dive?.step === 'fly' ? 1.35 : -0.16
    }
    if (board) {
      board.visible = !!act.board && !dive
      if (!lying) {
        board.position.set(0.235, -0.04, 0.03)
        board.rotation.set(0, Math.PI / 2, 0)
      } else {
        board.position.set(0, onBack ? 0.02 : 0.86, onBack ? 0.2 : 0.12)
        board.rotation.set(0, 0, 0)
      }
    }

    const label = tag(player.id)
    if (label) {
      spot.set(pose.x, b.position.y + (lying ? 0.45 : holding ? 1.35 : 0.8), z).project(camera)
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
    under.visible = !dive
    under.position.y = pose.inWater ? -DEPTH + 0.02 : DECK_Y + 0.012
    under.material = pose.inWater ? mat.shade : mat.contact
    under.scale.set(pose.inWater ? 1 : 0.75, pose.inWater ? 1.7 : 0.75, 1)
    const ring = wake.current!
    ring.visible = pose.inWater
    const phase = Math.abs((seconds * (lying ? 1.1 : 0.45) + pose.x) % 1)
    // A dive opens with one big splash that settles within a second.
    const burst = act.k === 'swim' && act.dive && lying ? Math.max(0, 1 - (t - act.t0 - act.enterMs) / 900) : 0
    ring.scale.setScalar(0.25 + phase * (lying ? 0.5 : 0.6) + burst * 0.7)
    ;(ring.material as MeshBasicMaterial).opacity = (1 - phase) * 0.5

    // Kicked-up drops behind the feet, each on its own little arc.
    const spray = drops.current!
    spray.visible = lying
    if (lying) {
      const big = 1 + burst * 2.2
      for (let i = 0; i < DROPS; i++) {
        const life = (seconds * 1.7 + i / DROPS) % 1
        const sideways = Math.sin(i * 12.9 + Math.floor(seconds * 1.7 + i / DROPS) * 4.1)
        dummy.position.set(sideways * (0.08 + life * 0.18) * big, (life * 0.95 - life * life * 1.05) * big + 0.03, -0.42 * (1 - burst) - life * 0.28)
        dummy.scale.setScalar((1 - life) * (0.6 + (i % 3) * 0.35) * big)
        dummy.updateMatrix()
        spray.setMatrixAt(i, dummy.matrix)
      }
      spray.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <group ref={root} rotation-y={player.area === 'plaza' ? -0.35 : 2.5 /* face the camera until the first step */}>
      <mesh ref={shade} geometry={geo.shade} material={mat.shade} rotation-x={-Math.PI / 2} />
      <mesh ref={wake} geometry={geo.wake} rotation-x={-Math.PI / 2} position-y={0.012}>
        <meshBasicMaterial color="#ffffff" transparent depthWrite={false} />
      </mesh>
      <instancedMesh ref={drops} args={[geo.drop, mat.drop, DROPS]} />
      <group ref={body}><group ref={roll}>{player.area === 'pool' ? <Avatar look={player.look} outfit="swim" parts={parts} />
        : <Avatar look={player.look} outfit="street" street={streetFor(player.id, player.look.gender)} parts={parts} />}</group></group>
      <mesh geometry={geo.touch} visible={false} position-y={0.3} onClick={(e) => {
        if (self) return
        e.stopPropagation()
        if (e.delta <= TAP_PX) onPick?.(player.id)
      }} />
    </group>
  )
})
