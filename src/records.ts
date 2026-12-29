import { type Act, type Stroke, SPEED, distanceAt, swimSpeed } from '../shared/motion'
import { read, write } from './profile'

export type DayRecord = { day: string; meters: Record<Stroke, number>; swimMs: number }

const KEY = 'swim-pool.records'
const DAYS = 30
const STROKES = Object.keys(SPEED) as Stroke[]

export const totalMeters = (r: DayRecord) => STROKES.reduce((sum, s) => sum + r.meters[s], 0)

export function addSwim(records: DayRecord[], act: Act, since: number, until: number, day: string): DayRecord[] {
  if (act.k !== 'swim') return records
  const meters = distanceAt(act, until) - distanceAt(act, since)
  if (meters <= 0) return records
  const old = records.find((r) => r.day === day) ?? { day, meters: { free: 0, back: 0, breast: 0, fly: 0, under: 0 }, swimMs: 0 }
  const next = {
    day,
    meters: { ...old.meters, [act.stroke]: old.meters[act.stroke] + meters },
    swimMs: old.swimMs + (meters / swimSpeed(act)) * 1000,
  }
  return [...records.filter((r) => r.day !== day), next].sort((a, b) => a.day.localeCompare(b.day)).slice(-DAYS)
}

export function pacePer100(r: DayRecord): number | null {
  const meters = totalMeters(r)
  return meters < 50 ? null : r.swimMs / 1000 / (meters / 100)
}

/** Can be told about the same act repeatedly; only the part not yet counted is added. */
export function createRecorder(records: DayRecord[]) {
  let current = NaN
  let counted = 0
  let saved = records
  return {
    records,
    session: { meters: 0, ms: 0 },
    add(act: Act, until: number, day: string) {
      if (act.t0 !== current) {
        current = act.t0
        counted = act.t0
      }
      if (until <= counted) return
      this.records = addSwim(this.records, act, counted, until, day)
      if (act.k === 'swim') {
        const meters = distanceAt(act, until) - distanceAt(act, counted)
        this.session.meters += meters
        this.session.ms += (meters / swimSpeed(act)) * 1000
      }
      counted = until
    },
    /** shortcut: two tabs swimming at once overwrite each other; merge with storage if people do that. */
    save() {
      if (this.records === saved) return
      saved = this.records
      write(KEY, saved)
    },
  }
}

const isRecord = (r: any): r is DayRecord =>
  /^\d{4}-\d{2}-\d{2}$/.test(r?.day) && Number.isFinite(r.swimMs) && STROKES.every((s) => Number.isFinite(r.meters?.[s]))

export function loadRecords(): DayRecord[] {
  const saved = read(KEY)
  // Records from before underwater swimming have no metres for it.
  return Array.isArray(saved) ? saved.map((r) => r?.meters ? { ...r, meters: { under: 0, ...r.meters } } : r).filter(isRecord) : []
}
