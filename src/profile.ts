import { COLORS, type Look, cleanName } from '../shared/protocol'

const KEY = 'swim-pool.profile'
const ID_KEY = 'swim-pool.client'

export type Profile = { name: string; look: Look }

const color = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < COLORS ? (v as number) : Math.floor(Math.random() * COLORS))

export function loadProfile(): Profile {
  let saved: any = null
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? 'null')
  } catch {
    // Blocked or damaged storage: start fresh.
  }
  return {
    name: typeof saved?.name === 'string' ? cleanName(saved.name) : '',
    look: { cap: color(saved?.look?.cap), suit: color(saved?.look?.suit) },
  }
}

export function saveProfile(p: Profile) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p))
  } catch {
    // Only convenience is lost.
  }
}

/** Same across reloads, different per tab, so reloading replaces my old self instead of leaving a ghost. */
export function clientId(): string {
  const fresh = crypto.randomUUID()
  try {
    const saved = sessionStorage.getItem(ID_KEY)
    if (saved) return saved
    sessionStorage.setItem(ID_KEY, fresh)
  } catch {
    // Works for this page view only.
  }
  return fresh
}
