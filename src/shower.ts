export type Part = 'hair' | 'body'
/** A snapshot at `at`; everything later follows from it, so nothing needs a timer. */
export type Wash = {
  at: number; water: boolean; hair: number; body: number; hairDone: boolean; bodyDone: boolean
  scrub: { part: Part; start: number; from: number } | null
}

export const SCRUB_MS = 3000
const RINSE_MS = 3000

export const newWash = (now: number): Wash => ({ at: now, water: false, hair: 0, body: 0, hairDone: false, bodyDone: false, scrub: null })

export function washAt(w: Wash, now: number) {
  const end = w.scrub ? w.scrub.start + SCRUB_MS : 0
  const scrubbing = w.scrub && now < end ? w.scrub.part : null
  const see = (part: Part): [foam: number, done: boolean] => {
    if (scrubbing === part) return [w.scrub!.from + ((1 - w.scrub!.from) * (now - w.scrub!.start)) / SCRUB_MS, false]
    const fresh = w.scrub?.part === part
    const before = fresh ? 1 : w[part]
    const foam = w.water ? Math.max(0, before - (now - (fresh ? end : w.at)) / RINSE_MS) : before
    return [foam, foam === 0 && (before > 0 || w[`${part}Done`])]
  }
  const [hair, hairDone] = see('hair')
  const [body, bodyDone] = see('body')
  return { water: w.water, hair, body, hairDone, bodyDone, scrubbing }
}

const settle = (w: Wash, now: number): Wash => {
  const { scrubbing, ...seen } = washAt(w, now)
  return { ...seen, at: now, scrub: scrubbing ? w.scrub : null }
}

export const toggleWater = (w: Wash, now: number): Wash => ({ ...settle(w, now), water: !w.water })

export function scrub(w: Wash, part: Part, now: number): Wash {
  if (washAt(w, now).scrubbing) return w
  const s = settle(w, now)
  return { ...s, scrub: { part, start: now, from: s[part] } }
}
