export type Point = { x: number; z: number }
export type Stroke = 'free' | 'back' | 'breast' | 'fly'
export type MoveAct = { k: 'move'; from: Point; to: Point; t0: number }
export type SwimAct = {
  k: 'swim'
  from: Point
  lane: number
  track: number
  stroke: Stroke
  z0: number
  dir: 1 | -1
  t0: number
  enterMs: number
}
export type Act = MoveAct | SwimAct
export type Pose = Point & { heading: number; moving: boolean; inWater: boolean; entering: boolean }

export const LANES = 6
export const TRACKS = 5
export const POOL = { halfWidth: 7.5, length: 25 }
export const DECK = { halfWidth: 11.5, minZ: -5, maxZ: 30 }
export const SPEED: Record<Stroke, number> = { free: 1.5, fly: 1.4, back: 1.25, breast: 1.1 }
const MOVE_SPEED = 2
const ENTER_SPEED = 3
const LAP = POOL.length * 2

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z)
const enterMsFor = (meters: number) => clamp((meters / ENTER_SPEED) * 1000, 400, 6000)

export const inPool = (p: Point) => Math.abs(p.x) < POOL.halfWidth && p.z >= 0 && p.z <= POOL.length
export const clampPoint = (p: Point): Point => ({
  x: clamp(p.x, -DECK.halfWidth, DECK.halfWidth),
  z: clamp(p.z, DECK.minZ, DECK.maxZ),
})
export const trackX = (lane: number, track: number) => -POOL.halfWidth + lane * 2.5 + 0.25 + track * 0.5

export function distanceAt(act: Act, now: number): number {
  if (act.k === 'move') return 0
  return Math.max(0, (SPEED[act.stroke] * (now - act.t0 - act.enterMs)) / 1000)
}

/** Position along the lap, ignoring how the swimmer got into the water. */
function lapAt(act: SwimAct, now: number): { z: number; dir: 1 | -1 } {
  const u = ((act.dir > 0 ? act.z0 : LAP - act.z0) + distanceAt(act, now)) % LAP
  return u < POOL.length ? { z: u, dir: 1 } : { z: LAP - u, dir: -1 }
}

function along(from: Point, to: Point, ratio: number): Pose {
  const k = clamp(ratio, 0, 1)
  const p = { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k }
  return { ...p, heading: Math.atan2(to.x - from.x, to.z - from.z), moving: k < 1, inWater: inPool(p), entering: false }
}

export function sample(act: Act, now: number): Pose {
  if (act.k === 'move') {
    const ms = (distance(act.from, act.to) / MOVE_SPEED) * 1000
    return along(act.from, act.to, ms === 0 ? 1 : (now - act.t0) / ms)
  }
  const x = trackX(act.lane, act.track)
  if (now < act.t0 + act.enterMs) {
    return { ...along(act.from, { x, z: act.z0 }, (now - act.t0) / act.enterMs), moving: true, entering: true }
  }
  const { z, dir } = lapAt(act, now)
  return { x, z, heading: dir > 0 ? 0 : Math.PI, moving: true, inWater: true, entering: false }
}

const pointAt = (act: Act, now: number): Point => {
  const { x, z } = sample(act, now)
  return { x, z }
}

export function startMove(prev: Act, to: Point, now: number): MoveAct {
  return { k: 'move', from: pointAt(prev, now), to: clampPoint(to), t0: now }
}

export function startSwim(prev: Act, lane: number, track: number, stroke: Stroke, now: number): SwimAct {
  const from = pointAt(prev, now)
  const base = { k: 'swim' as const, from, lane, track, stroke, t0: now }
  if (prev.k === 'swim' && prev.lane === lane && prev.track === track && now >= prev.t0 + prev.enterMs) {
    const { z, dir } = lapAt(prev, now)
    return { ...base, z0: z, dir, enterMs: 0 }
  }
  const z0 = clamp(from.z, 0, POOL.length)
  return { ...base, z0, dir: z0 < POOL.length / 2 ? 1 : -1, enterMs: enterMsFor(distance(from, { x: trackX(lane, track), z: z0 })) }
}

export function joinSwim(prev: Act, leader: SwimAct, track: number, now: number): SwimAct {
  const from = pointAt(prev, now)
  const x = trackX(leader.lane, track)
  // Arrival time depends on the meeting point and vice versa; swimmers are slower than entry, so this converges.
  let enterMs = 400
  for (let i = 0; i < 3; i++) {
    const meeting = { x, z: lapAt(leader, now + enterMs).z }
    enterMs = Math.max(enterMsFor(distance(from, meeting)), leader.t0 + leader.enterMs - now)
  }
  const { z, dir } = lapAt(leader, now + enterMs)
  return { k: 'swim', from, lane: leader.lane, track, stroke: leader.stroke, z0: z, dir, t0: now, enterMs }
}
