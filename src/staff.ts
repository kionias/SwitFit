import { type Act, POOL, type Point, SPEED, type Stroke, inPool, trackX } from '../shared/motion'

export const STROKE_NAMES: Record<Stroke, string> = { free: '자유형', back: '배영', breast: '평영', fly: '접영' }
export const WARN_MS = 6000
export const ORDER_MS = 120_000

/** True for going over a rope in the water. Getting in from the deck to a lane is not held against anyone. */
export function crossesLanes(act: Act): boolean {
  if (act.k === 'swim' && (act.dive || act.enterMs === 0 || !inPool(act.from))) return false
  const { from } = act
  const to = act.k === 'swim' ? { x: trackX(act.lane, act.track), z: act.z0 } : act.to
  return [-5, -2.5, 0, 2.5, 5].some((rope) => {
    if ((from.x - rope) * (to.x - rope) >= 0) return false
    const z = from.z + ((to.z - from.z) * (rope - from.x)) / (to.x - from.x)
    return z >= 0 && z <= POOL.length
  })
}

/** Round the deck and back; the coach pauses at every corner of this path. */
const ROUND: Point[] = [[-8.75, 0.2], [-8.75, 8], [-8.75, 16.5], [-8.75, 8], [-8.75, -2.6], [-3, -2.7], [5, -2.7], [-3, -2.7]].map(([x, z]) => ({ x, z }))
const PAUSE_MS = 9000
const WALK_SPEED = 1.1
const LEGS = ROUND.map((from, i) => {
  const to = ROUND[(i + 1) % ROUND.length]
  return { from, to, ms: (Math.hypot(to.x - from.x, to.z - from.z) / WALK_SPEED) * 1000 }
})
const ROUND_MS = LEGS.reduce((sum, l) => sum + PAUSE_MS + l.ms, 0)

/** Where the coach is, from the clock, so everyone sees the same. While pausing the coach faces the water. */
export function coachAt(now: number): Point & { heading: number; moving: boolean } {
  let t = now % ROUND_MS
  for (const { from, to, ms } of LEGS) {
    if (t < PAUSE_MS) return { ...from, heading: Math.atan2(-from.x, 8 - from.z), moving: false }
    t -= PAUSE_MS
    if (t < ms) {
      const k = t / ms
      return { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k, heading: Math.atan2(to.x - from.x, to.z - from.z), moving: true }
    }
    t -= ms
  }
  return { ...ROUND[0], heading: 0, moving: false }
}

export type Order = { slot: number; stroke: Stroke; board: boolean; meters: number }

/** Chosen from the clock, so friends get the same order without asking the server. */
export function orderAt(now: number): Order {
  const slot = Math.floor(now / ORDER_MS)
  const random = (salt: number) => {
    let h = Math.imul(slot ^ (salt * 0x9e3779b1), 0x85ebca6b)
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
    return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32
  }
  const strokes = Object.keys(SPEED) as Stroke[]
  const board = random(2) < 0.3
  return { slot, stroke: strokes[Math.floor(random(1) * strokes.length)], board, meters: board ? 50 : [50, 75, 100][Math.floor(random(3) * 3)] }
}

export const orderText = (o: Order) => `${STROKE_NAMES[o.stroke]}${o.board ? ' 발차기' : ''} ${o.meters}m`
