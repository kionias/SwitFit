import { useFrame } from '@react-three/fiber'
import { memo, useMemo, useRef } from 'react'
import { type Group, type Mesh, MeshStandardMaterial, RepeatWrapping, Vector3 } from 'three'
import { HALL, type HallArea, type MoveAct, type Point, SPOTS, YOGA_TURN, inUse, moveMs } from '../../shared/motion'
import type { Look, Outfit, Player } from '../../shared/protocol'
import { EXERCISES, exerciseAt } from '../exercises'
import { TRAINERS } from '../staff'
import { yogaAt } from '../yoga'
import { Avatar, type Parts, glowing, glowingFar, strike } from './Avatar'
import { type Frame, STAND_Y, flex, locate, mix, turnTowards } from './figure'
import { DECK_Y, Occluder, Sign, box, calm, canvasTexture, once, painted, pin, plant, tap, wood } from './kit'
import { grips, machines, whereabouts } from './machines'
import { Room, tiled, wallPaint } from './Rooms'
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
  const view = windowView()
  const boards = tiled(1, ['#e0b98c', '#d8ad7d', '#e6c398', '#d3a674'], '#b98f63')
  boards.repeat.set(3, 1.2)
  return {
    gym: { wall: wallPaint('#ffe6da', '#5c4036'), floor: textured(new MeshStandardMaterial({ map: speckled, roughness: 0.88 }), 'plaster', 9) },
    yoga: { wall: wallPaint('#efe9fb', '#484259'), floor: textured(new MeshStandardMaterial({ map: boards, roughness: 0.55 }), 'plaster', 6) },
    view: new MeshStandardMaterial({ map: view, emissive: '#ffffff', emissiveMap: view, emissiveIntensity: 0.35, roughness: 1 }),
    mats: ['#f2a0b5', '#8fcfc4', '#b7a4e6', '#f6c177', '#8dbfe8', '#a9cf98'].map((color) => textured(new MeshStandardMaterial({ color, roughness: 0.95 }), 'felt', 14)),
    stage: model(part(box(4.7, 0.16, 1.7, 0.05), '#d6a877', { at: [0, 0.08, 0] }), part(box(4.74, 0.04, 1.74, 0.02), '#f0d3ac', { at: [0, 0.155, 0] })),
  }
})
const MAT = box(0.74, 0.024, 1.75, 0.011)
const props = model(
  // Rolled mats in a basket, and two blocks.
  ...[0, 1, 2, 3].map((i) => part(box(0.16, 0.8, 0.16, 0.075), ['#f2a0b5', '#8fcfc4', '#b7a4e6', '#f6c177'][i], { at: [(i % 2) * 0.2 - 0.1, 0.52, Math.floor(i / 2) * 0.2 - 0.1], turn: [0.05 * i, 0, 0.06 - 0.04 * i] })),
  part(box(0.5, 0.4, 0.5, 0.08), '#d6a877', { at: [0, 0.2, 0] }),
  ...[0, 1].map((i) => part(box(0.34, 0.14, 0.2, 0.03), ['#a493e0', '#d9cff5'][i], { at: [0.6, 0.07 + i * 0.145, 0.05], turn: [0, i * 0.3, 0] })),
)

/** One man and one woman lead each room; clothes for training cover the rest of the look. */
const LEADERS = (['m', 'f'] as const).map((gender): Look => ({ gender, suit: { style: 1, color: '#2d3e55' }, cap: { style: 0, color: '#c8432f' }, goggles: { style: 0, color: '#ffffff' }, fins: { color: '#c8432f', tip: '#ffffff' } }))
const TRAINER: Outfit = { top: { style: 1, color: '#c8432f' }, bottom: { style: 1, color: '#39434f' }, feet: { style: 0, color: '#ffffff' }, band: { style: 0, color: '#ffc93c' } }
const TEACHING: Outfit = { top: { style: 2, color: '#8a76cf' }, bottom: { style: 1, color: '#f4efe6' }, feet: { style: 0, color: '#ffffff' }, band: { style: 1, color: '#f2a0b5' } }
const TEACHER_Z = -7.4
/** Side by side on the stage, turned half sideways and away from each other, so the class sees the pose from both sides. */
const TEACHERS = [{ x: -1.15, turn: -1, look: LEADERS[1] }, { x: 1.15, turn: 1, look: LEADERS[0] }]
const STAGE_Y = DECK_Y + 0.17

const arrived = (act: MoveAct, now: number) => now >= act.t0 + moveMs(act)
const user = (players: ReadonlyMap<string, Player>, n: number) =>
  [...players.values()].find((p) => p.area === 'gym' && inUse(p.act) === n)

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

/** Everything on a machine that moves with whoever uses it; otherwise it waits in place. */
function Moving({ n, act, now }: { n: number; act?: MoveAct; now: () => number }) {
  const { machines, grips } = partsOnce()
  const { grip, movers = [] } = machines[n]
  const shape = grip && grips[grip.kind]
  const both = !!shape?.each
  const items = useRef<(Group | null)[]>([])
  const ropes = useRef<(Mesh | null)[]>([])
  const moving = useRef<(Mesh | null)[]>([])
  const waiting = useRef(false)
  const start = useMemo(() => whereabouts(locate(exerciseAt(n, 0), EXERCISES[n].at)), [n])
  useFrame(() => {
    const t = now()
    const busy = !!act && arrived(act, t)
    if (!busy && waiting.current) return
    waiting.current = !busy
    const seconds = busy ? t / 1000 : 0
    const where = busy ? whereabouts(locate(exerciseAt(n, seconds), EXERCISES[n].at)) : start
    movers.forEach(({ move }, i) => move(moving.current[i]!, where, start, seconds / EXERCISES[n].seconds))
    if (!grip) return
    const [left, right] = (grip.kind === 'roller' || grip.kind === 'plate' ? ['footL', 'footR'] as const : grip.kind === 'pads' ? ['kneeL', 'kneeR'] as const : ['handL', 'handR'] as const).map(where)
    for (const [i, item] of items.current.entries()) {
      if (!item) continue
      const s = i ? -1 : 1
      if (both) item.position.copy(i ? right : left)
      else item.position.lerpVectors(left, right, 0.5)
      if (!busy && grip.rest) item.position.set(both ? s * grip.rest[0] : grip.rest[0], grip.rest[1], grip.rest[2])
      // The foot plate stands square to the legs; pads are mirrored.
      item.rotation.set(grip.kind === 'plate' ? -0.5 : 0, 0, 0)
      item.scale.x = both ? s : 1
      const rope = ropes.current[i]
      if (rope && grip.cable) stretch(rope, from.set(s * grip.cable[0], grip.cable[1], grip.cable[2]), item.position)
    }
  })
  return (
    <>
      {movers.map((m, i) => <mesh key={`m${i}`} ref={(o) => { moving.current[i] = o }} geometry={m.shape} material={m.soft ? leather : steel} castShadow receiveShadow />)}
      {grip && (both ? [0, 1] : [0]).map((i) => (
        <group key={i}>
          <group ref={(o) => { items.current[i] = o }}><mesh geometry={shape!.each ?? shape!.one} material={steel} castShadow /></group>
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

function Trainer({ n, now, tag }: { n: number; now: () => number; tag: Label }) {
  const body = useRef<Group>(null)
  const parts = useRef<Parts>({})
  useFrame(({ camera, size }, dt) => {
    const t = now() / 1000 + n * 2
    const walk = TRAINERS[n](now())
    const step = walk.moving ? Math.sin(t * 8) * 0.55 : 0
    const b = body.current!
    b.position.set(walk.x, DECK_Y + STAND_Y + Math.abs(step) * 0.03, walk.z)
    b.rotation.y = turnTowards(b.rotation.y, walk.heading, 1 - Math.exp(-dt * 7))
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
    pin(tag(`coach${n}`), walk.x, DECK_Y + 1.62, walk.z, camera, size)
  })
  return (
    <group ref={body}>
      <Avatar look={LEADERS[n]} face={n} outfit="gym" active={TRAINER} parts={parts} />
      <mesh geometry={whistle} material={painted} position={[0, 0.01, 0.03]} />
    </group>
  )
}

/** Shows the pose I am asked for. */
function Teacher({ n, pose, now, tag }: { n: number; pose: number; now: () => number; tag: Label }) {
  const { x, turn, look } = TEACHERS[n]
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
    pin(tag(`coach${n}`), x, STAGE_Y + 1.7, TEACHER_Z, camera, size)
  })
  return (
    <group position={[x, STAGE_Y, TEACHER_Z]} rotation-y={turn}>
      <mesh geometry={MAT} material={hallOnce().mats[2 + n]} position-y={0.004} receiveShadow />
      <group ref={body}><Avatar look={look} face={n} outfit="yoga" active={TEACHING} parts={parts} /></group>
    </group>
  )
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
        {(m.grip || m.movers) && <Moving n={n} act={act} now={now} />}
        <mesh position={[0, 0.02, 0.98]} rotation-x={-Math.PI / 2}><planeGeometry args={[1.05, 0.2]} /><meshBasicMaterial map={names()[n]} transparent toneMapped={false} /></mesh>
        {/* Small gaps between the bars should still count as the machine. */}
        <mesh visible={false} position-y={0.6}><boxGeometry args={[1.3, 1.2, 1.3]} /></mesh>
      </group>
    </Occluder>
  )
})

const Window = () => <><mesh geometry={windowFrame} material={painted} position-z={0.02} /><mesh material={hallOnce().view}><planeGeometry args={[1.5, 2.3]} /></mesh></>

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
            <Window />
          </group>
        </Occluder>
      )))}
      {[-1, 1].flatMap((s) => [-1, 1].map((e) => <Occluder key={`${s},${e}`}><mesh geometry={plant} material={painted} position={[s * (w - 0.55), DECK_Y, e * (d - 0.5)]} scale={1.1} castShadow receiveShadow /></Occluder>))}
      <group position={[0, DECK_Y + 3.3, 0.06 - d]}><Sign text={area === 'gym' ? 'SwitFit 헬스장' : 'SwitFit 요가원'} width={3.4} color={area === 'gym' ? '#b5472f' : '#5c489e'} /></group>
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
      {TRAINERS.map((_, n) => <Trainer key={n} n={n} now={now} tag={tag} />)}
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
          <Window />
        </group>
      ))}
      <mesh geometry={hall.stage} material={wood} position={[0, DECK_Y, TEACHER_Z]} castShadow receiveShadow />
      {[-1, 1].map((s) => <mesh key={s} geometry={props} material={painted} position={[s * 3.4, DECK_Y, TEACHER_Z]} castShadow receiveShadow />)}
      {mats.map(({ x, z, material }) => <mesh key={`${x},${z}`} geometry={MAT} material={material} position={[x, DECK_Y + 0.012, z]} rotation-y={YOGA_TURN} receiveShadow />)}
      {TEACHERS.map((_, n) => <Teacher key={n} n={n} pose={goal} now={now} tag={tag} />)}
    </>
  )
})
