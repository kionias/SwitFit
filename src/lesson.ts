import { type Act, type HallArea, moveMs } from '../shared/motion'
import { COUNT } from '../shared/protocol'
import { EXERCISES } from './exercises'
import { PRAISE_MS } from './staff'
import { YOGA } from './yoga'

export { PRAISE_MS }
/** Seconds of one repetition, down and up again. */
export const REP_S = 3
const REPS = 12
const CARDIO_S = 40
const HOLD_S = 30

/** The trainer's or yoga teacher's `k`-th goal for me, counted from a random `start`, and how long I have done it. */
export type Lesson = { start: number; k: number; ms: number; at: number; doneAt: number | null }

export const newLesson = (start: number): Lesson => ({ start, k: 0, ms: 0, at: 0, doneAt: null })
/** Seven steps at a time visits all thirty before any comes back. */
export const goalOf = (l: Lesson) => (l.start + l.k * 7) % COUNT
export const goalMs = (area: HallArea, n: number) =>
  (area === 'yoga' ? HOLD_S : EXERCISES[n].cardio ? CARDIO_S : REPS * REP_S) * 1000

/** Brings the lesson up to `now`; the next goal comes only after this one is reached and praised. */
export function study(last: Lesson, area: HallArea, act: Act, now: number): Lesson {
  if (now <= last.at) return last
  if (last.doneAt !== null && now < last.doneAt + PRAISE_MS) return { ...last, at: now }
  const l = last.doneAt === null ? last : { ...last, k: last.k + 1, ms: 0, doneAt: null }
  const goal = goalOf(l)
  if (act.k !== 'move' || act.room !== area || act.use !== goal) return { ...l, at: now }
  // The tick that brings a new goal starts from zero.
  const since = last.doneAt === null ? Math.max(l.at, act.t0 + moveMs(act)) : now
  const ms = l.ms + Math.max(0, now - since)
  return { ...l, ms, at: now, doneAt: ms >= goalMs(area, goal) ? now : null }
}

const amount = (area: HallArea, n: number, ms: number) =>
  area === 'gym' && !EXERCISES[n].cardio ? `${Math.floor(ms / 1000 / REP_S)}회` : `${Math.floor(ms / 1000)}초`
export const goalText = (area: HallArea, n: number) => `${(area === 'gym' ? EXERCISES : YOGA)[n].name} ${amount(area, n, goalMs(area, n))}`
export const doneText = (area: HallArea, l: Lesson) => (l.doneAt === null ? `${amount(area, goalOf(l), l.ms)} 했어요` : '완료 👏')
