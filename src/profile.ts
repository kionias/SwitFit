import type { HallArea } from '../shared/motion'
import { type Look, type Outfit, PLAIN_BOTTOM, cleanName, parseLook, parseOutfit } from '../shared/protocol'
import { PRESETS } from './colors'

const KEY = 'swim-pool.profile'
const OUTFITS_KEY = 'swim-pool.outfits'
const ID_KEY = 'swim-pool.client'

/** What this browser kept, or null when storage is blocked or damaged. */
export function read(key: string): any {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}
/** In private mode or with full storage everything still works, it just is not kept. */
export function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Only convenience is lost.
  }
}

export type Profile = { name: string; look: Look }

const fresh = () => ({ style: 0, color: PRESETS[Math.floor(Math.random() * 6)].hex })

/** The gender is null until chosen on the first visit. */
export function loadProfile(): { name: string; look: Omit<Look, 'gender'> & { gender: Look['gender'] | null } } {
  const saved = read(KEY)
  return {
    name: typeof saved?.name === 'string' ? cleanName(saved.name) : '',
    look: parseLook(saved?.look) ?? { gender: null, suit: fresh(), cap: fresh(), goggles: fresh(), fins: { color: fresh().color, tip: '#43505c' } },
  }
}

export function saveProfile(p: Profile) {
  write(KEY, p)
}

type Outfits = Record<HallArea, Outfit>

/** Stored next to the profile rather than in it, so profiles saved earlier keep working. */
export function loadOutfits(): Outfits {
  const saved = read(OUTFITS_KEY)
  const dress = (v: unknown, area: HallArea): Outfit => parseOutfit(v, area) ?? { top: fresh(), bottom: PLAIN_BOTTOM, feet: fresh(), band: fresh() }
  return { gym: dress(saved?.gym, 'gym'), yoga: dress(saved?.yoga, 'yoga') }
}

export function saveOutfits(o: Outfits) {
  write(OUTFITS_KEY, o)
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
