import { useFrame } from '@react-three/fiber'
import { memo, useLayoutEffect, useRef } from 'react'
import { CircleGeometry, type Group, type InstancedMesh, type Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, SphereGeometry, Vector3 } from 'three'
import { type MoveAct, isHall, moveMs, sample, turnAt } from '../../shared/motion'
import { type Outfit, PLAIN_BOTTOM, type Player } from '../../shared/protocol'
import { EXERCISES, exerciseAt } from '../exercises'
import { faceFor, streetFor } from '../street'
import { yogaAt } from '../yoga'
import { Avatar, LIMB_NAMES, type Parts, strike } from './Avatar'
import { type Frame, HEAD_Y, STAND_Y, flex, frame, locate, mix } from './figure'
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

/** For the moment before a friend's own clothes arrive. */
const PLAIN: Outfit = { top: { style: 1, color: '#7d9cc0' }, bottom: PLAIN_BOTTOM, feet: { style: 0, color: '#ffffff' }, band: { style: 0, color: '#ffc93c' } }
/** Height of the body on a bench. */
const SEATED_Y = DECK_Y + 0.69
const STANDING = frame({})
const SETTLE_MS = 700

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
  /** The exercise or pose under way, and what the body did before it. */
  const doing = useRef<{ act: MoveAct; from: Frame; at: Vector3; now: Frame } | null>(null)
  const hall = isHall(player.area) ? player.area : null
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
    else if (pose.moving || dive || (act.k === 'move' && act.use !== undefined)) root.current!.rotation.y = turnTowards(root.current!.rotation.y, pose.heading, k)

    const l = lying ? limbs(act.k === 'swim' ? act.stroke : 'breast', seconds, act.board) : null
    const step = pose.moving && !dive ? Math.sin(seconds * 11) * 0.7 : 0
    const float = pose.inWater ? Math.sin(seconds * 1.8) * 0.03 : 0
    const b = body.current!
    const { armL, armR, legL, legR, head, board, finL, finR, snorkel, joints } = parts.current
    const there = act.k === 'move' && act.use !== undefined && !pose.moving
    const seated = there && !!act.plaza
    const training = there && !act.plaza
    if (!training) {
      doing.current = null
      b.position.x = b.position.z = b.rotation.z = 0
      head!.rotation.y = 0
      LIMB_NAMES.forEach((name) => flex(joints![name]!, 0))
      flex(joints!.legL!, Math.max(0, step) * 0.9)
      flex(joints!.legR!, Math.max(0, -step) * 0.9)
    }
    if (dive?.step === 'fly') {
      const f = dive.k
      b.position.y = (1 - f) * (BLOCK_TOP + 0.42) + Math.sin(f * Math.PI) * 0.45
      b.rotation.x = 1.1 + f * 1.05
    } else {
      const height = seated ? SEATED_Y : dive ? BLOCK_TOP + 0.4 : lying ? 0.02 + l!.lift : pose.inWater ? -0.3 + float : DECK_Y + (hall ? STAND_Y : 0.5) + Math.abs(step) * 0.05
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
    if (seated) {
      // Hands on the knees, feet dangling in turn.
      armL!.rotation.set(-0.75, 0, 0.12)
      if (!wave) armR!.rotation.set(-0.75, 0, -0.12)
      for (const [leg, knee, s] of [[legL, joints!.legL, 1], [legR, joints!.legR, -1]] as const) {
        leg!.rotation.set(-1.45, 0, s * 0.06)
        flex(knee!, 1.15 + Math.sin(seconds * 2.2) * s * 0.22)
      }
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
    if (training) {
      if (doing.current?.act !== act) doing.current = { act, from: doing.current?.now ?? STANDING, at: b.position.clone(), now: STANDING }
      const d = doing.current
      const gym = act.room === 'gym'
      const goal = gym ? exerciseAt(act.use!, seconds) : yogaAt(act.use!, seconds)
      const since = Math.min(1, Math.max(0, (t - act.t0 - moveMs(act)) / SETTLE_MS))
      const f = d.now = since < 1 ? mix(d.from, goal, since * since * (3 - 2 * since)) : goal
      const { place } = locate(f, gym ? EXERCISES[act.use!].at : 'mat')
      strike(parts.current, f)
      place.y += DECK_Y + (gym ? 0 : 0.024)
      b.position.copy(since < 1 ? place.lerp(d.at, 1 - since) : place)
      b.rotation.set(f[0], 0, f[1])
    } else if (hall) head!.position.set(0, HEAD_Y, 0)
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
      spot.set(pose.x, b.position.y + (lying ? 0.45 : training ? 0.95 : holding ? 1.35 : 0.8), z).project(camera)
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

  const using = player.area === 'gym' && player.act.k === 'move' && player.act.use !== undefined ? EXERCISES[player.act.use].muscles : undefined
  const face = faceFor(player.id)
  return (
    <group ref={root} rotation-y={player.area === 'plaza' ? -0.35 : hall ? 0.3 : 2.5 /* face the camera until the first step */}>
      <mesh ref={shade} geometry={geo.shade} material={mat.shade} rotation-x={-Math.PI / 2} />
      <mesh ref={wake} geometry={geo.wake} rotation-x={-Math.PI / 2} position-y={0.012}>
        <meshBasicMaterial color="#ffffff" transparent depthWrite={false} />
      </mesh>
      <instancedMesh ref={drops} args={[geo.drop, mat.drop, DROPS]} />
      <group ref={body}><group ref={roll}>{player.area === 'pool' ? <Avatar look={player.look} face={face} outfit="swim" parts={parts} />
        : hall ? <Avatar look={player.look} face={face} outfit={hall} active={player.wear?.[hall] ?? PLAIN} parts={parts} muscles={using} mine={self} />
        : <Avatar look={player.look} face={face} outfit="street" street={streetFor(player.id, player.look.gender)} parts={parts} />}</group></group>
      <mesh geometry={geo.touch} visible={false} position-y={0.3} onClick={(e) => {
        if (self) return
        e.stopPropagation()
        if (e.delta <= TAP_PX) onPick?.(player.id)
      }} />
    </group>
  )
})
