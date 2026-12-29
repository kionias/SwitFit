import { type Act, type Point, SPEED, type Stroke, moveMs, ropeOn, route, trackX } from '../shared/motion'

export const STROKE_NAMES: Record<Stroke, string> = { free: '자유형', back: '배영', breast: '평영', fly: '접영', under: '잠영' }
export const WARN_MS = 6000
const ORDER_MS = 120_000
export const PRAISE_MS = 6000

/** When this act takes someone over a rope in the water, or null. Getting in from the deck is not held against anyone. */
export function crossedAt(act: Act): number | null {
  if (act.k === 'swim') {
    if (act.dive || act.ashore) return null
    const k = ropeOn(act.from, { x: trackX(act.lane, act.track), z: act.z0 })
    return k === null ? null : act.t0 + k * act.enterMs
  }
  const k = act.plaza || act.room || route(act) ? null : ropeOn(act.from, act.to)
  return k === null ? null : act.t0 + k * moveMs(act)
}

type Walk = Point & { heading: number; moving: boolean }
/** Round the deck and back; the coach pauses at every corner of this path. */
const ROUND: Point[] = [[-8.75, 0.2], [-8.75, 8], [-8.75, 16.5], [-8.75, 8], [-8.75, -2.6], [-3, -2.7], [5, -2.7], [-3, -2.7]].map(([x, z]) => ({ x, z }))
const PAUSE_MS = 9000
const WALK_SPEED = 1.1
/** Where somebody walking this round is, from the clock, so everyone sees the same. */
function patrol(round: Point[], facing: (from: Point) => number): (now: number) => Walk {
  const legs = round.map((from, i) => {
    const to = round[(i + 1) % round.length]
    return { from, to, ms: (Math.hypot(to.x - from.x, to.z - from.z) / WALK_SPEED) * 1000 }
  })
  const total = legs.reduce((sum, l) => sum + PAUSE_MS + l.ms, 0)
  return (now) => {
    let t = now % total
    for (const { from, to, ms } of legs) {
      if (t < PAUSE_MS) return { ...from, heading: facing(from), moving: false }
      t -= PAUSE_MS
      if (t < ms) {
        const k = t / ms
        return { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k, heading: Math.atan2(to.x - from.x, to.z - from.z), moving: true }
      }
      t -= ms
    }
    return { ...round[0], heading: 0, moving: false }
  }
}
/** The second coach keeps to the other side of the pool, short of the lifeguard's chair. */
const FAR_SIDE: Point[] = [0.2, 5, 10, 5].map((z) => ({ x: 8.75, z }))
/** While pausing the coaches face the water. */
export const COACHES = [ROUND, FAR_SIDE].map((round) => patrol(round, (from) => Math.atan2(-from.x, 8 - from.z)))
/** The trainers keep to the corridor and aisles, one in the front half and one behind, and face the entrance while pausing. */
export const TRAINERS = [
  [[0, 7.9], [0, 5.1], [3, 5.1], [0, 5.1]],
  [[0, 2.1], [-3, 2.1], [0, 2.1], [0, -0.9], [3, -0.9], [0, -0.9]],
].map((round) => patrol(round.map(([x, z]) => ({ x, z })), () => 0))

export type Order = { slot: number; stroke: Stroke; board: boolean; meters: number }

export function orderFor(slot: number): Order {
  const random = (salt: number) => {
    let h = Math.imul(slot ^ (salt * 0x9e3779b1), 0x85ebca6b)
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
    return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32
  }
  const strokes = Object.keys(SPEED) as Stroke[]
  const stroke = strokes[Math.floor(random(1) * strokes.length)]
  const board = stroke !== 'under' && random(2) < 0.3
  return { slot, stroke, board, meters: board ? 50 : [50, 75, 100][Math.floor(random(3) * 3)] }
}

/** My order and how much of it is done; the coach waits with the next one until this is finished and praised. */
export type Training = { order: Order; meters: number; doneAt: number | null }

export function train(last: Training | null, act: Act, meters: number, now: number): Training {
  // Orders come from the clock, so friends who start together get the same one.
  const t = last && (last.doneAt === null || now < last.doneAt + PRAISE_MS) ? last
    : { order: orderFor(Math.max(Math.floor(now / ORDER_MS), last ? last.order.slot + 1 : 0)), meters: 0, doneAt: null }
  if (t.doneAt !== null || act.k !== 'swim' || act.stroke !== t.order.stroke || !!act.board !== t.order.board) return t
  const sum = t.meters + meters
  return { ...t, meters: sum, doneAt: sum >= t.order.meters ? now : null }
}

export const orderText = (o: Order) => `${STROKE_NAMES[o.stroke]}${o.board ? ' 발차기' : ''} ${o.meters}m`
