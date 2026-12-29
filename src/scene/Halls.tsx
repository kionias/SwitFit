import { type ThreeEvent, useFrame } from '@react-three/fiber'
import { memo, useMemo, useRef } from 'react'
import { type BufferGeometry, type Group, type Mesh, MeshStandardMaterial, RepeatWrapping, Vector3 } from 'three'
import { HALL, type HallArea, type MoveAct, type Point, SPOTS, YOGA_TURN, moveMs } from '../../shared/motion'
import type { Look, Outfit, Player } from '../../shared/protocol'
import { EXERCISES, exerciseAt } from '../exercises'
import { trainerAt } from '../staff'
import { yogaAt } from '../yoga'
import { Avatar, type Parts, glowing, glowingFar, strike } from './Avatar'
import { type Frame, STAND_Y, flex, locate, mix } from './figure'
import { DECK_Y, Occluder, Sign, TAP_PX, box, calm, canvasTexture, once, painted, plant, wood } from './kit'
import { type Grip, grips, machines } from './machines'
import { Room, tiled } from './Rooms'
import { model, part } from './shapes'
import { whistle } from './Staff'
import { textured } from './texture'

const HIGH = 4
const steel = new MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.35 })
const leather = textured(new MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), 'plaster', 26)
const mirror = new MeshStandardMaterial({ color: '#e6f3f7', roughness: 0.04, metalness: 0.92 })
const cableMat = new MeshStandardMaterial({ color: '#30383f', roughness: 0.6 })

const partsOnce = once(() => ({ machines: machines().map((m) => ({ ...m, steel: model(...m.steel), soft: m.soft.length ? model(...m.soft) : null })), grips: grips() }))

/** Tall windows with a soft sky, for the wall behind the teacher. */
const windowView = () => canvasTexture(256, 384, (g) => {
  const sky = g.createLinearGradient(0, 0, 0, 384)
  sky.addColorStop(0, '#bfe6f5')
  sky.addColorStop(0.7, '#fdf3e0')
  g.fillStyle = sky
  g.fillRect(0, 0, 256, 384)
  for (const [x, y, r, c] of [[40, 372, 90, '#a9cf98'], [160, 388, 110, '#8fc08a'], [240, 366, 80, '#bddca8']] as const) {
    g.fillStyle = c
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
})
const windowFrame = model(
  ...[-0.72, 0, 0.72].map((x) => part(box(0.07, 2.3, 0.1, 0.02), '#ffffff', { at: [x, 0, 0] })),
  ...[-1.12, 0.25, 1.12].map((y) => part(box(1.5, 0.07, 0.1, 0.02), '#ffffff', { at: [0, y, 0] })),
)

const hallOnce = once(() => {
  const speckled = canvasTexture(512, 512, (g) => {
    g.fillStyle = '#7d8790'
    g.fillRect(0, 0, 512, 512)
    // Recycled rubber: evenly strewn chips in a few colours.
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = ['#98a2aa', '#66707a', '#ffb09c', '#86c9c8', '#8b959d'][i % 5]
      g.fillRect((i * 197.3) % 512, (i * 331.7 + (i % 7) * 13) % 512, 2 + (i % 3), 2 + (i % 2))
    }
  })
  speckled.wrapS = speckled.wrapT = RepeatWrapping
  speckled.repeat.set(5, 5)
  const boards = tiled(1, ['#e0b98c', '#d8ad7d', '#e6c398', '#d3a674'], '#b98f63')
  boards.repeat.set(3, 1.2)
  return {
    gym: { wall: new MeshStandardMaterial({ color: '#ffe6da', emissive: '#5c4036', emissiveIntensity: 0.35, roughness: 0.9, side: 1 }), floor: textured(new MeshStandardMaterial({ map: speckled, roughness: 0.88 }), 'plaster', 9) },
    yoga: { wall: new MeshStandardMaterial({ color: '#efe9fb', emissive: '#484259', emissiveIntensity: 0.35, roughness: 0.9, side: 1 }), floor: textured(new MeshStandardMaterial({ map: boards, roughness: 0.55 }), 'plaster', 6) },
    view: new MeshStandardMaterial({ map: windowView(), emissive: '#ffffff', emissiveMap: windowView(), emissiveIntensity: 0.35, roughness: 1 }),
    mats: ['#f2a0b5', '#8fcfc4', '#b7a4e6', '#f6c177', '#8dbfe8', '#a9cf98'].map((color) => textured(new MeshStandardMaterial({ color, roughness: 0.95 }), 'felt', 14)),
    stage: model(part(box(3.4, 0.16, 1.7, 0.05), '#d6a877', { at: [0, 0.08, 0] }), part(box(3.44, 0.04, 1.74, 0.02), '#f0d3ac', { at: [0, 0.155, 0] })),
  }
})
const MAT = box(0.74, 0.024, 1.75, 0.011)
const props = model(
  // Rolled mats in a basket, and two blocks.
  ...[0, 1, 2, 3].map((i) => part(box(0.16, 0.8, 0.16, 0.075), ['#f2a0b5', '#8fcfc4', '#b7a4e6', '#f6c177'][i], { at: [(i % 2) * 0.2 - 0.1, 0.52, Math.floor(i / 2) * 0.2 - 0.1], turn: [0.05 * i, 0, 0.06 - 0.04 * i] })),
  part(box(0.5, 0.4, 0.5, 0.08), '#d6a877', { at: [0, 0.2, 0] }),
  ...[0, 1].map((i) => part(box(0.34, 0.14, 0.2, 0.03), ['#a493e0', '#d9cff5'][i], { at: [0.6, 0.07 + i * 0.145, 0.05], turn: [0, i * 0.3, 0] })),
)

const COACH: Look = { gender: 'm', suit: { style: 1, color: '#2d3e55' }, cap: { style: 0, color: '#c8432f' }, goggles: { style: 0, color: '#ffffff' }, fins: { color: '#c8432f', tip: '#ffffff' } }
const TRAINER: Outfit = { top: { style: 1, color: '#c8432f' }, bottom: { style: 1, color: '#39434f' }, feet: { style: 0, color: '#ffffff' }, band: { style: 0, color: '#ffc93c' } }
const TEACHER: Look = { ...COACH, gender: 'f' }
const TEACHING: Outfit = { top: { style: 2, color: '#8a76cf' }, bottom: { style: 1, color: '#f4efe6' }, feet: { style: 0, color: '#ffffff' }, band: { style: 1, color: '#f2a0b5' } }
const TEACHER_Z = -7.4
/** Half sideways, so the class sees both her face and the shape of the pose. */
const TEACHER_TURN = 1
const STAGE_Y = DECK_Y + 0.17

const arrived = (act: MoveAct, now: number) => now >= act.t0 + moveMs(act)
const user = (players: ReadonlyMap<string, Player>, n: number) =>
  [...players.values()].find((p) => p.area === 'gym' && p.act.k === 'move' && p.act.use === n)

const from = new Vector3()
const way = new Vector3()
const UP = new Vector3(0, 1, 0)
/** Stretches a one metre rope between two points. */
function stretch(rope: Mesh, a: Vector3, b: Vector3) {
  way.copy(b).sub(a)
  const length = Math.max(0.001, way.length())
  rope.position.copy(a).addScaledVector(way, 0.5)
  rope.scale.set(1, length, 1)
  rope.quaternion.setFromUnitVectors(UP, way.divideScalar(length))
}

/** The part of a machine that moves with whoever uses it; otherwise it waits in place. */
function Moving({ n, grip, act, now }: { n: number; grip: Grip; act?: MoveAct; now: () => number }) {
  const shape = partsOnce().grips[grip.kind]
  const both = !!shape.each
  const items = useRef<(Group | null)[]>([])
  const ropes = useRef<(Mesh | null)[]>([])
  const waiting = useRef(false)
  useFrame(() => {
    const t = now()
    const busy = !!act && arrived(act, t)
    if (!busy && waiting.current) return
    waiting.current = !busy
    const f = exerciseAt(n, busy ? t / 1000 : 0)
    const at = locate(f, EXERCISES[n].at)
    const [left, right] = grip.kind === 'roller' || grip.kind === 'plate' ? [at.footL, at.footR] : grip.kind === 'pads' ? [at.kneeL, at.kneeR] : [at.handL, at.handR]
    for (const [i, item] of items.current.entries()) {
      if (!item) continue
      const s = i ? -1 : 1
      const held = both ? (i ? right : left) : left.clone().lerp(right, 0.5)
      item.position.copy(held).add(at.place)
      if (!busy && grip.rest) item.position.set(both ? s * grip.rest[0] : grip.rest[0], grip.rest[1], grip.rest[2])
      // The foot plate stands square to the legs; pads are mirrored.
      item.rotation.set(grip.kind === 'plate' ? -0.5 : 0, 0, 0)
      item.scale.x = both ? s : 1
      const rope = ropes.current[i]
      if (rope && grip.cable) stretch(rope, from.set(s * grip.cable[0], grip.cable[1], grip.cable[2]), item.position)
    }
  })
  const geometry = (shape.each ?? shape.one) as BufferGeometry
  return (
    <>
      {(both ? [0, 1] : [0]).map((i) => (
        <group key={i}>
          <group ref={(o) => { items.current[i] = o }}><mesh geometry={geometry} material={steel} castShadow /></group>
          {grip.cable && <mesh ref={(o) => { ropes.current[i] = o }} material={cableMat}><cylinderGeometry args={[0.008, 0.008, 1, 6]} /></mesh>}
        </group>
      ))}
    </>
  )
}

/** Hovers over what the teacher asked for. */
function Marker({ at }: { at: Point }) {
  const arrow = useRef<Group>(null)
  useFrame(({ clock }) => { arrow.current!.position.y = 2.15 + (calm ? 0 : Math.sin(clock.elapsedTime * 3) * 0.1) })
  return (
    <group position={[at.x, DECK_Y, at.z]}>
      <group ref={arrow} rotation-x={Math.PI}><mesh><coneGeometry args={[0.2, 0.38, 24]} /><meshStandardMaterial color="#ff6a4d" emissive="#ff4a2a" emissiveIntensity={0.5} roughness={0.4} /></mesh></group>
      <mesh rotation-x={-Math.PI / 2} position-y={0.018}><ringGeometry args={[0.92, 1.02, 48]} /><meshBasicMaterial color="#ff6a4d" transparent opacity={0.8} /></mesh>
    </group>
  )
}

const tap = (act: (e: ThreeEvent<MouseEvent>) => void) => (e: ThreeEvent<MouseEvent>) => {
  e.stopPropagation()
  if (e.delta <= TAP_PX) act(e)
}

const names = once(() => EXERCISES.map((e) => canvasTexture(512, 96, (g) => {
  g.fillStyle = '#fffdf9'
  g.beginPath()
  g.roundRect(4, 4, 504, 88, 40)
  g.fill()
  g.fillStyle = '#8a3524'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = '800 50px Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif'
  g.fillText(e.name, 256, 51, 470)
})))

type Label = (id: string) => HTMLElement | undefined
const spot = new Vector3()

function Trainer({ now, tag }: { now: () => number; tag: Label }) {
  const body = useRef<Group>(null)
  const parts = useRef<Parts>({})
  useFrame(({ camera, size }, dt) => {
    const t = now() / 1000
    const walk = trainerAt(now())
    const step = walk.moving ? Math.sin(t * 8) * 0.55 : 0
    const b = body.current!
    b.position.set(walk.x, DECK_Y + STAND_Y + Math.abs(step) * 0.03, walk.z)
    const turn = walk.heading - b.rotation.y
    b.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 7))
    const { armL, armR, legL, legR, head, joints } = parts.current
    legL!.rotation.x = -step
    legR!.rotation.x = step
    flex(joints!.legL!, Math.max(0, step) * 0.9)
    flex(joints!.legR!, Math.max(0, -step) * 0.9)
    head!.rotation.set(0.05, Math.sin(t * 0.6) * 0.4, 0)
    // Hands on the hips, and now and then a thumbs up for everybody.
    const cheer = !walk.moving && Math.sin(t * 0.9) > 0.3
    armL!.rotation.set(0.35, 0, 0.75)
    flex(joints!.armL!, -1.9)
    armR!.rotation.set(cheer ? -1.5 : 0.35, 0, cheer ? -0.35 : -0.75)
    flex(joints!.armR!, cheer ? -1.1 + Math.sin(t * 6) * 0.2 : -1.9)
    label(tag('coach'), walk.x, DECK_Y + 1.62, walk.z, camera, size)
  })
  return (
    <group ref={body}>
      <Avatar look={COACH} outfit="gym" active={TRAINER} parts={parts} />
      <mesh geometry={whistle} material={painted} position={[0, 0.01, 0.03]} />
    </group>
  )
}

/** Shows the pose she is asking me for. */
function Teacher({ pose, now, tag }: { pose: number; now: () => number; tag: Label }) {
  const body = useRef<Group>(null)
  const parts = useRef<Parts>({})
  const last = useRef<Frame>(null)
  useFrame(({ camera, size }, dt) => {
    const goal = yogaAt(pose, now() / 1000)
    const f = last.current = last.current ? mix(last.current, goal, 1 - Math.exp(-dt * 3)) : goal
    const { place } = locate(f)
    strike(parts.current, f)
    body.current!.position.copy(place)
    body.current!.rotation.set(f[0], 0, f[1])
    label(tag('coach'), 0, STAGE_Y + 1.7, TEACHER_Z, camera, size)
  })
  return (
    <group position={[0, STAGE_Y, TEACHER_Z]} rotation-y={TEACHER_TURN}>
      <group ref={body}><Avatar look={TEACHER} outfit="yoga" active={TEACHING} parts={parts} /></group>
    </group>
  )
}

function label(el: HTMLElement | undefined, x: number, y: number, z: number, camera: Parameters<Vector3['project']>[0], size: { width: number; height: number }) {
  if (!el) return
  spot.set(x, y, z).project(camera)
  el.style.visibility = spot.z < 1 ? 'visible' : 'hidden'
  el.style.transform = `translate(${((spot.x + 1) / 2) * size.width}px, ${((1 - spot.y) / 2) * size.height}px) translate(-50%, -100%)`
}

type Props = { players: ReadonlyMap<string, Player>; now: () => number; goal: number; tag: Label; onFloor: (p: Point) => void; onUse: (n: number) => void }

/** One machine, drawn again only when somebody gets on or off. */
const Station = memo(function Station({ n, act, now, onUse }: { n: number; act?: MoveAct; now: () => number; onUse: (n: number) => void }) {
  const m = partsOnce().machines[n]
  const { x, z } = SPOTS[n]
  return (
    <Occluder>
      <group position={[x, DECK_Y, z]} onClick={tap(() => onUse(n))}>
        <mesh geometry={m.steel} material={steel} castShadow receiveShadow />
        {m.soft && <mesh geometry={m.soft} material={leather} castShadow receiveShadow />}
        {m.grip && <Moving n={n} grip={m.grip} act={act} now={now} />}
        <mesh position={[0, 0.02, 0.98]} rotation-x={-Math.PI / 2}><planeGeometry args={[1.05, 0.2]} /><meshBasicMaterial map={names()[n]} transparent toneMapped={false} /></mesh>
        {/* Small gaps between the bars should still count as the machine. */}
        <mesh visible={false} position-y={0.6}><boxGeometry args={[1.3, 1.2, 1.3]} /></mesh>
      </group>
    </Occluder>
  )
})

/** Floor, walls, and what stands along them. */
function Shell({ area, onFloor }: { area: HallArea; onFloor: (p: Point) => void }) {
  const hall = hallOnce()
  const { halfWidth: w, halfDepth: d } = HALL
  return (
    <>
      <Room wall={hall[area].wall} floor={hall[area].floor} halfWidth={w} halfDepth={d} high={HIGH} />
      <mesh rotation-x={-Math.PI / 2} position-y={DECK_Y + 0.002} onClick={tap((e) => onFloor({ x: e.point.x, z: e.point.z }))}><planeGeometry args={[w * 2, d * 2]} /><meshBasicMaterial visible={false} /></mesh>
      {[-1, 1].flatMap((s) => [-5, 0, 5].map((z) => (
        <Occluder key={`${s},${z}`}>
          <group position={[s * (w - 0.05), DECK_Y + 1.95, z]} rotation-y={-s * Math.PI / 2}>
            <mesh geometry={windowFrame} material={painted} position-z={0.02} /><mesh material={hall.view}><planeGeometry args={[1.5, 2.3]} /></mesh>
          </group>
        </Occluder>
      )))}
      {[-1, 1].flatMap((s) => [-1, 1].map((e) => <Occluder key={`${s},${e}`}><mesh geometry={plant} material={painted} position={[s * (w - 0.55), DECK_Y, e * (d - 0.5)]} scale={1.1} castShadow receiveShadow /></Occluder>))}
      <group position={[0, DECK_Y + 3.3, 0.06 - d]}><Sign text={area === 'gym' ? '우리끼리 헬스장' : '우리끼리 요가원'} width={3.4} color={area === 'gym' ? '#b5472f' : '#5c489e'} /></group>
    </>
  )
}

export const Gym = memo(function Gym({ players, now, goal, tag, onFloor, onUse }: Props) {
  const { halfDepth: d } = HALL
  useFrame(() => { glowing.opacity = glowingFar.opacity = calm ? 0.7 : 0.65 + Math.sin((now() / 1000) * 5) * 0.2 })
  return (
    <>
      <Shell area="gym" onFloor={onFloor} />
      {[-4.6, 0, 4.6].map((x) => (
        <group key={x} position={[x, DECK_Y + 1.55, 0.05 - d]}>
          <mesh material={mirror}><planeGeometry args={[4.3, 2.4]} /></mesh>
          <mesh position-z={-0.03}><boxGeometry args={[4.46, 2.56, 0.04]} /><meshStandardMaterial color="#ff9d7c" roughness={0.5} /></mesh>
        </group>
      ))}
      {SPOTS.map((_, n) => <Station key={n} n={n} act={user(players, n)?.act as MoveAct | undefined} now={now} onUse={onUse} />)}
      <Marker at={SPOTS[goal]} />
      <Trainer now={now} tag={tag} />
    </>
  )
})

export const Yoga = memo(function Yoga({ now, goal, tag, onFloor }: Omit<Props, 'onUse' | 'players'>) {
  const hall = hallOnce()
  const { halfDepth: d } = HALL
  const mats = useMemo(() => SPOTS.map((s, i) => ({ ...s, material: hall.mats[(i * 5 + Math.floor(i / 6)) % 6] })), [hall])
  return (
    <>
      <Shell area="yoga" onFloor={onFloor} />
      {[-5, -2.6, 2.6, 5].map((x) => (
        <group key={x} position={[x, DECK_Y + 1.95, 0.05 - d]}>
          <mesh geometry={windowFrame} material={painted} position-z={0.02} /><mesh material={hall.view}><planeGeometry args={[1.5, 2.3]} /></mesh>
        </group>
      ))}
      <mesh geometry={hall.stage} material={wood} position={[0, DECK_Y, TEACHER_Z]} castShadow receiveShadow />
      <mesh geometry={MAT} material={hall.mats[2]} position={[0, STAGE_Y + 0.004, TEACHER_Z]} rotation-y={TEACHER_TURN} receiveShadow />
      {[-1, 1].map((s) => <mesh key={s} geometry={props} material={painted} position={[s * 2.7, DECK_Y, TEACHER_Z]} castShadow receiveShadow />)}
      {mats.map(({ x, z, material }) => <mesh key={`${x},${z}`} geometry={MAT} material={material} position={[x, DECK_Y + 0.012, z]} rotation-y={YOGA_TURN} receiveShadow />)}
      <Teacher pose={goal} now={now} tag={tag} />
    </>
  )
})
