export type Point = { x: number; z: number }
export type Stroke = 'free' | 'back' | 'breast' | 'fly' | 'under'
/** Rooms for training together, each behind a private locker room. */
export type HallArea = 'gym' | 'yoga'
/** The locker rooms and shower are private: only the plaza, pool, gym, and yoga room have positions friends can see. */
export type Area = 'plaza' | 'locker' | 'shower' | 'pool' | `${HallArea}-locker` | HallArea
export const isHall = (area: Area): area is HallArea => area === 'gym' || area === 'yoga'
/** Worn or carried in the pool: the board means legs only, fins are fast, the snorkel is for looks. */
export const GEAR = ['board', 'fins', 'snorkel'] as const
export type Gear = (typeof GEAR)[number]
type Worn = { [G in Gear]?: true }
/** `plaza` marks walks that go round the fountain, `room` those in the gym or yoga room; `use` is the machine or pose waiting at the end. */
export type MoveAct = { k: 'move'; from: Point; to: Point; t0: number; plaza?: true; room?: HallArea; use?: number } & Worn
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
  /** Entering from the starting block: walk there, get set, then fly. */
  dive?: { walkMs: number }
  /** Still coming in from the deck, so ropes on the way are not held against this swimmer. */
  ashore?: true
  /** Metres swum just before this act took over, so a turn already begun is finished. */
  past?: number
} & Worn
export type Act = MoveAct | SwimAct
export type Pose = Point & {
  heading: number; moving: boolean; inWater: boolean; entering: boolean
  dive?: { step: 'ready' | 'fly'; k: number }
}
type Throw = { from: Point; to: Point; t0: number }
export type Ball = Throw | { holder: string }

export const LANES = 6
export const TRACKS = 5
export const POOL = { halfWidth: 7.5, length: 25 }
export const DECK = { halfWidth: 11.5, minZ: -5, maxZ: 30 }
export const SPEED: Record<Stroke, number> = { free: 1.5, fly: 1.4, back: 1.25, breast: 1.1, under: 1.3 }
const BOARD_SPEED = 0.6
const FINS_SPEED = 1.8
export const BLOCK_Z = -0.85
/** On the block: long enough to say "Take your marks" before the whistle. */
export const READY_MS = 2600
const FLY_MS = 750
const DIVE_TO = 3.5
export const REACH = 1.5
const THROW_MAX = 12
/** The plaza is a circle around the fountain, both centred on 0,0. */
export const PLAZA_R = 14.5
export const FOUNTAIN_R = 3.4
/** Benches round the fountain: where, and the direction they stand in, in radians from +z. */
export const BENCHES = [0.66, -0.66, 2, -2].map((a) => ({ x: Math.sin(a) * 8.8, z: Math.cos(a) * 8.8, a }))
/** Three seats on each bench, near its front edge, looking at the fountain. */
export const SEATS = BENCHES.flatMap(({ a }) => [-0.75, 0, 0.75].map((side) => ({
  x: Math.sin(a) * (8.8 - 0.24) + Math.cos(a) * side, z: Math.cos(a) * (8.8 - 0.24) - Math.sin(a) * side, heading: a + Math.PI,
})))
/** Three seats on each of the benches along the left side of the pool, looking at the water. */
export const POOL_BENCHES: readonly Point[] = [6, 12.5, 19].map((z) => ({ x: -11.1, z }))
export const POOL_SEATS = POOL_BENCHES.flatMap(({ x, z }) => [-0.75, 0, 0.75].map((side) => ({ x: x + 0.24, z: z + side, heading: Math.PI / 2 })))
export const POOL_DOOR: Point = { x: 0, z: 13.2 }
/** Directions from the fountain to the two smaller buildings, in radians from +z. */
export const HALL_ANGLE: Record<HallArea, number> = { gym: 1.32, yoga: -1.32 }
const doorAt = (angle: number): Point => ({ x: Math.sin(angle) * 13.6, z: Math.cos(angle) * 13.6 })
/** Doors in the plaza, by the locker room behind each. */
export const DOORS = { locker: POOL_DOOR, 'gym-locker': doorAt(HALL_ANGLE.gym), 'yoga-locker': doorAt(HALL_ANGLE.yoga) } as const
/** The gym and yoga room are the same size, centred on 0,0. */
export const HALL = { halfWidth: 8, halfDepth: 9 }
/** Mats lie across the room, so everyone sees a pose from its side. */
export const YOGA_TURN = 2
/** Thirty machines or mats: five rows of six with a corridor in the middle. */
export const SPOTS: readonly Point[] = [-5.4, -2.4, 0.6, 3.6, 6.6].flatMap((z) => [-6.3, -4.1, -1.9, 1.9, 4.1, 6.3].map((x) => ({ x, z })))
/** Free floor between the rows of machines, nearest to the entrance first. */
const AISLES = [8.1, 5.1, 2.1, -0.9, -3.9, -7.6]
const AISLE_HALF = 0.4
const CORRIDOR_HALF = 0.8
const MOVE_SPEED = 2
const PLAZA_SPEED = 3.5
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
const clampPlaza = (p: Point): Point => {
  const r = Math.hypot(p.x, p.z)
  if (r === 0) return { x: 0, z: FOUNTAIN_R + 0.3 }
  const k = clamp(r, FOUNTAIN_R + 0.3, PLAZA_R) / r
  return { x: p.x * k, z: p.z * k }
}
const nearestAisle = (z: number) => AISLES.reduce((best, a) => (Math.abs(a - z) < Math.abs(best - z) - 1e-9 ? a : best))
const inAisle = (p: Point) => Math.abs(p.z - nearestAisle(p.z)) <= AISLE_HALF + 1e-9
const inCorridor = (p: Point) => Math.abs(p.x) <= CORRIDOR_HALF
const clampHall = (p: Point, room: HallArea): Point => {
  const q = { x: clamp(p.x, 0.6 - HALL.halfWidth, HALL.halfWidth - 0.6), z: clamp(p.z, 0.8 - HALL.halfDepth, HALL.halfDepth - 0.5) }
  if (room === 'yoga' || inCorridor(q)) return q
  const aisle = nearestAisle(q.z)
  return { x: q.x, z: clamp(q.z, aisle - AISLE_HALF, aisle + AISLE_HALF) }
}
/** Out of a machine to its aisle, along the corridor, and in again. */
function pastMachines(from: Point, to: Point): Point[] {
  const [a, b] = [from, to].map((p) => (inAisle(p) || inCorridor(p) ? p : { x: p.x, z: nearestAisle(p.z) }))
  const same = inAisle(a) && inAisle(b) && nearestAisle(a.z) === nearestAisle(b.z)
  const path = [from, a, ...(same ? [] : [{ x: 0, z: a.z }, { x: 0, z: b.z }]), b, to]
  const legs = path.filter((p, i) => i === 0 || distance(p, path[i - 1]) > 1e-6)
  return legs.length > 1 ? legs : [from, to]
}
/** The free machine or mat closest to `near`. */
export const freeSpot = (near: Point, taken: readonly Point[]): Point | undefined =>
  SPOTS.filter((s) => !taken.some((t) => t.x === s.x && t.z === s.z)).sort((a, b) => distance(a, near) - distance(b, near))[0]
export const trackX = (lane: number, track: number) => -POOL.halfWidth + lane * 2.5 + 0.25 + track * 0.5

export function distanceAt(act: Act, now: number): number {
  if (act.k === 'move') return 0
  return Math.max(0, (swimSpeed(act) * (now - act.t0 - act.enterMs)) / 1000)
}
/** The machine, pose, or seat somebody is at or on the way to. */
export const inUse = (act: Act): number | undefined => (act.k === 'move' ? act.use : undefined)
export const swimSpeed = (act: SwimAct) => SPEED[act.stroke] * (act.board ? BOARD_SPEED : 1) * (act.fins ? FINS_SPEED : 1)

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

/** Shortest way round the fountain, or null when the straight line misses it: to the rim, along it, and off again. */
function detour({ from, to, plaza }: MoveAct) {
  if (!plaza) return null
  const leg = (p: Point) => {
    const r = Math.max(FOUNTAIN_R, Math.hypot(p.x, p.z))
    return { angle: Math.atan2(p.x, p.z), wrap: Math.acos(FOUNTAIN_R / r), length: Math.sqrt(r * r - FOUNTAIN_R * FOUNTAIN_R) }
  }
  const a = leg(from)
  const b = leg(to)
  const turn = Math.atan2(Math.sin(b.angle - a.angle), Math.cos(b.angle - a.angle))
  const arc = Math.abs(turn) - a.wrap - b.wrap
  if (arc <= 0) return null
  const side = turn < 0 ? -1 : 1
  const rim = (angle: number): Point => ({ x: Math.sin(angle) * FOUNTAIN_R, z: Math.cos(angle) * FOUNTAIN_R })
  const on = a.angle + side * a.wrap
  return { rim, on, side, first: a.length, arc: arc * FOUNTAIN_R, last: b.length }
}

/** How far along the straight way (0 to 1) the first rope is crossed in the water, or null. */
export function ropeOn(from: Point, to: Point): number | null {
  const hits = [-5, -2.5, 0, 2.5, 5]
    .filter((rope) => (from.x - rope) * (to.x - rope) < 0)
    .map((rope) => (rope - from.x) / (to.x - from.x))
    .filter((k) => { const z = from.z + (to.z - from.z) * k; return z >= 0 && z <= POOL.length })
  return hits.length ? Math.min(...hits) : null
}

const ENDS = { near: -1.9, far: POOL.length + 1 }
const SIDE = POOL.halfWidth + 0.6
const CORNERS: Point[] = [{ x: -SIDE, z: ENDS.near }, { x: SIDE, z: ENDS.near }, { x: SIDE, z: ENDS.far }, { x: -SIDE, z: ENDS.far }]

/** True when the straight way between two places on the deck leads through the water. */
function wet(a: Point, b: Point): boolean {
  let start = 0
  let end = 1
  for (const [p, d, min, max] of [[a.x, b.x - a.x, -POOL.halfWidth, POOL.halfWidth], [a.z, b.z - a.z, 0, POOL.length]]) {
    if (d === 0) {
      if (p <= min || p >= max) return false
      continue
    }
    const [k1, k2] = [(min - p) / d, (max - p) / d]
    start = Math.max(start, Math.min(k1, k2))
    end = Math.min(end, Math.max(k1, k2))
  }
  return start < end
}

const length = (path: Point[]) => path.slice(1).reduce((sum, p, i) => sum + distance(path[i], p), 0)

/** Shortest way over the deck, by at most two corners of the pool. */
function overDeck(a: Point, b: Point): Point[] {
  if (!wet(a, b)) return [a, b]
  return CORNERS.flatMap((c, i) => [[a, c, b], [a, c, CORNERS[(i + 1) % 4], b], [a, c, CORNERS[(i + 3) % 4], b]])
    .filter((path) => path.every((p, i) => i === 0 || !wet(path[i - 1], p)))
    .sort((p, q) => length(p) - length(q))[0]
}

/** The way round the pool, or null when the straight line is fine. In and out of the water only at the end of a lane. */
export function route({ from, to, plaza, room }: MoveAct): Point[] | null {
  if (plaza || (from.x === to.x && from.z === to.z)) return null
  if (room) return room === 'gym' ? pastMachines(from, to) : null
  const [a, b] = [inPool(from), inPool(to)]
  if (a && b) return null
  if (!a && !b) return wet(from, to) ? overDeck(from, to) : null
  if (ropeOn(from, to) === null) return null
  const [swimmer, spot] = a ? [from, to] : [to, from]
  const path = [swimmer, ...overDeck({ x: swimmer.x, z: swimmer.z < POOL.length / 2 ? ENDS.near : ENDS.far }, spot)]
  return a ? path : path.reverse()
}

const toBlock = (from: Point, lane: number): Point[] => {
  const block = { x: trackX(lane, 2), z: BLOCK_Z }
  return route({ k: 'move', from, to: block, t0: 0 }) ?? [from, block]
}

function walkPath(path: Point[], ratio: number): Pose {
  const end = path[path.length - 1]
  if (ratio >= 1) return { ...along(path[path.length - 2], end, 1), ...end }
  let left = clamp(ratio, 0, 1) * length(path)
  for (let i = 1; i < path.length; i++) {
    const leg = distance(path[i - 1], path[i])
    if (left < leg) return { ...along(path[i - 1], path[i], left / leg), moving: true }
    left -= leg
  }
  return { ...along(path[path.length - 2], end, 1), ...end }
}

const moveMeters = (act: MoveAct) => {
  const d = detour(act)
  return d ? d.first + d.arc + d.last : length(route(act) ?? [act.from, act.to])
}
export const moveMs = (act: MoveAct) => (moveMeters(act) / (act.plaza || act.room ? PLAZA_SPEED : MOVE_SPEED)) * 1000

function walkRound(act: MoveAct, d: NonNullable<ReturnType<typeof detour>>, ratio: number): Pose {
  const gone = clamp(ratio, 0, 1) * (d.first + d.arc + d.last)
  const off = d.on + (d.side * d.arc) / FOUNTAIN_R
  if (gone < d.first) return { ...along(act.from, d.rim(d.on), gone / d.first), moving: true, inWater: false }
  if (gone < d.first + d.arc) {
    const angle = d.on + (d.side * (gone - d.first)) / FOUNTAIN_R
    return { ...d.rim(angle), heading: angle + (d.side * Math.PI) / 2, moving: true, inWater: false, entering: false }
  }
  return { ...along(d.rim(off), act.to, d.last ? (gone - d.first - d.arc) / d.last : 1), moving: ratio < 1, inWater: false }
}

export function sample(act: Act, now: number): Pose {
  if (act.k === 'move') {
    const ms = moveMs(act)
    const round = detour(act)
    if (round || act.plaza) {
      const k = ms === 0 ? 1 : (now - act.t0) / ms
      const pose = round ? walkRound(act, round, k) : { ...along(act.from, act.to, k), inWater: false }
      return pose.moving || act.use === undefined ? pose : { ...pose, heading: SEATS[act.use].heading }
    }
    const pose = walkPath(route(act) ?? [act.from, act.to], ms === 0 ? 1 : (now - act.t0) / ms)
    if (!act.room) return pose.moving || act.use === undefined ? pose : { ...pose, heading: POOL_SEATS[act.use].heading }
    // Machines face the aisle in front of them, mats the teacher.
    return { ...pose, inWater: false, heading: pose.moving || act.use === undefined ? pose.heading : act.room === 'gym' ? 0 : YOGA_TURN }
  }
  const x = trackX(act.lane, act.track)
  if (act.dive && now < act.t0 + act.enterMs) {
    const block = { x: trackX(act.lane, 2), z: BLOCK_Z }
    const t = now - act.t0
    const { walkMs } = act.dive
    if (t < walkMs) return { ...walkPath(toBlock(act.from, act.lane), t / walkMs), entering: true }
    const k = (t - walkMs - READY_MS) / FLY_MS
    if (k < 0) return { ...block, heading: 0, moving: false, inWater: false, entering: true, dive: { step: 'ready', k: (t - walkMs) / READY_MS } }
    return { ...along(block, { x, z: act.z0 }, k), inWater: false, entering: true, dive: { step: 'fly', k } }
  }
  if (now < act.t0 + act.enterMs) {
    return { ...along(act.from, { x, z: act.z0 }, (now - act.t0) / act.enterMs), moving: true, entering: true }
  }
  const { z, dir } = lapAt(act, now)
  return { x, z, heading: dir > 0 ? 0 : Math.PI, moving: true, inWater: true, entering: false }
}

const pastOf = (act: SwimAct, now: number) => Math.min(2, distanceAt(act, now) + (act.past ?? 0))

const TOUCH = 0.78
/**
 * A side turn near a wall: `k` runs from 0 to 1 with the touch halfway. Only for drawing: distances and times stay those of `sample`.
 * Touch with one hand at arm's length, swing round sideways, push off.
 */
export function turnAt(act: Act, now: number): { k: number; z: number; heading: number } | null {
  if (act.k !== 'swim' || now < act.t0 + act.enterMs) return null
  const { z, dir } = lapAt(act, now)
  const reach = clamp(swimSpeed(act) * 0.7, 1, 1.6)
  const ahead = dir > 0 ? POOL.length - z : z
  const behind = POOL.length - ahead
  // Swimming that began at this wall is not a turn.
  const leaving = behind < reach && distanceAt(act, now) + (act.past ?? 0) > behind + 0.05
  if (ahead >= reach && !leaving) return null
  const k = leaving ? 0.5 + behind / reach / 2 : 0.5 - ahead / reach / 2
  const farWall = leaving ? dir < 0 : dir > 0
  const off = reach - (reach - TOUCH) * Math.sin(k * Math.PI)
  const swing = clamp((k - 0.3) / 0.45, 0, 1)
  return { k, z: farWall ? POOL.length - off : off, heading: (farWall ? 0 : Math.PI) + swing * swing * (3 - 2 * swing) * Math.PI }
}

const pointAt = (act: Act, now: number): Point => {
  const { x, z } = sample(act, now)
  return { x, z }
}

const worn = (act: Act, only: readonly Gear[] = GEAR): Worn => Object.fromEntries(only.filter((g) => act[g]).map((g) => [g, true]))

export function startMove(prev: Act, to: Point, now: number, area: Area = 'pool'): MoveAct {
  const from = pointAt(prev, now)
  if (isHall(area)) return { k: 'move', from, to: clampHall(to, area), t0: now, room: area }
  return area === 'plaza' ? { k: 'move', from, to: clampPlaza(to), t0: now, plaza: true } : { k: 'move', from, to: clampPoint(to), t0: now, ...worn(prev) }
}

/** Walk to a machine or mat and start exercise or pose `use` there, or to seat `use` in the plaza or by the pool. Gear stays on by the pool. */
export const startUse = (prev: Act, area: HallArea | 'plaza' | 'pool', use: number, { x, z }: Point, now: number): MoveAct =>
  ({ k: 'move', from: pointAt(prev, now), to: { x, z }, t0: now, ...(area === 'plaza' ? { plaza: true } : area === 'pool' ? worn(prev) : { room: area }), use })

const ashore = (prev: Act, from: Point, now: number): { ashore?: true } =>
  !inPool(from) || (prev.k === 'swim' && prev.ashore && now < prev.t0 + prev.enterMs) ? { ashore: true } : {}

/** Where the `index`-th person in an area stands on arrival; plaza arrivals see the pool's door beside the fountain. */
export function spawn(area: Area, index: number, now: number): MoveAct {
  if (isHall(area)) {
    const spot = { x: (index % 10) - 4.5, z: AISLES[0] + ((Math.floor(index / 10) % 3) - 1) * 0.35 }
    return { k: 'move', from: spot, to: spot, t0: now, room: area }
  }
  if (area !== 'plaza') {
    const spot = { x: -9.5, z: 2 + (index % 10) * 2 }
    return { k: 'move', from: spot, to: spot, t0: now }
  }
  const angle = 2.15 + ((index % 10) % 2 ? 1 : -1) * Math.ceil((index % 10) / 2) * 0.16
  const r = 7.5 + (Math.floor(index / 10) % 3) * 1.4
  const spot = { x: Math.sin(angle) * r, z: Math.cos(angle) * r }
  return { k: 'move', from: spot, to: spot, t0: now, plaza: true }
}

/** A board floats, so it cannot be taken under. */
const noBoard = <T extends Act>(act: T): T => {
  if (act.k === 'swim' && act.stroke === 'under') delete act.board
  return act
}

export function startSwim(prev: Act, lane: number, track: number, stroke: Stroke, now: number): SwimAct {
  const from = pointAt(prev, now)
  // Already on the way to this block: only the stroke after the dive changes.
  if (prev.k === 'swim' && prev.dive && prev.lane === lane && prev.track === track && now < prev.t0 + prev.enterMs) return noBoard({ ...prev, stroke })
  const base = { k: 'swim' as const, from, lane, track, stroke, t0: now, ...worn(prev) }
  if (prev.k === 'swim' && prev.lane === lane && prev.track === track && now >= prev.t0 + prev.enterMs) {
    const { z, dir } = lapAt(prev, now)
    return noBoard({ ...base, z0: z, dir, enterMs: 0, past: pastOf(prev, now) })
  }
  const z0 = clamp(from.z, 0, POOL.length)
  return noBoard({ ...base, ...ashore(prev, from, now), z0, dir: z0 < POOL.length / 2 ? 1 : -1, enterMs: enterMsFor(distance(from, { x: trackX(lane, track), z: z0 })) })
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
  return noBoard({ k: 'swim', from, lane: leader.lane, track, stroke: leader.stroke, z0: z, dir, t0: now, enterMs, ...ashore(prev, from, now), ...worn(leader, ['board', 'fins']), ...worn(prev, ['snorkel']) })
}

export function startDive(prev: Act, lane: number, track: number, stroke: Stroke, now: number): SwimAct {
  const from = pointAt(prev, now)
  const walkMs = Math.max(300, (length(toBlock(from, lane)) / ENTER_SPEED) * 1000)
  return noBoard({ k: 'swim', from, lane, track, stroke, z0: DIVE_TO, dir: 1, t0: now, enterMs: walkMs + READY_MS + FLY_MS, dive: { walkMs }, ...worn(prev) })
}

/** Puts gear on or off without interrupting what I am doing. */
export function withGear(act: Act, gear: Gear, on: boolean, now: number): Act {
  const next: Act = { ...act, [gear]: true }
  if (!on) delete next[gear]
  noBoard(next)
  if (act.k === 'move' || now < act.t0 + act.enterMs) return next
  const { z, dir } = lapAt(act, now)
  const { dive: _dive, ...swim } = next as SwimAct
  return { ...swim, from: pointAt(act, now), z0: z, dir, t0: now, enterMs: 0, past: pastOf(act, now) }
}

export function throwBall(from: Point, to: Point, now: number): Throw {
  const aim = clampPoint(to)
  const d = distance(from, aim)
  const k = THROW_MAX / d
  return { from, to: d > THROW_MAX ? { x: from.x + (aim.x - from.x) * k, z: from.z + (aim.z - from.z) * k } : aim, t0: now }
}

/** `h` is the height above the deck or water: one arc, then two small bounces on the deck. */
export function ballAt({ from, to, t0 }: Throw, now: number): Point & { h: number } {
  const d = distance(from, to)
  const ms = 500 + d * 70
  const t = now - t0
  if (t < ms) {
    const { x, z } = along(from, to, t / ms)
    return { x, z, h: Math.sin((Math.max(0, t) / ms) * Math.PI) * (1 + d * 0.15) }
  }
  const b = (t - ms) / 450
  return { ...to, h: b < 2 && !inPool(to) ? Math.abs(Math.sin(b * Math.PI)) * (b < 1 ? 0.45 : 0.15) : 0 }
}
