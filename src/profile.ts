import type { HallArea } from '../shared/motion'
import { type Look, type Outfit, PLAIN_BOTTOM, cleanName, parseLook, parseOutfit } from '../shared/protocol'
import { PRESETS } from './colors'

const KEY = 'swim-pool.profile'
const OUTFITS_KEY = 'swim-pool.outfits'
const ID_KEY = 'swim-pool.client'

export type Profile = { name: string; look: Look }

const fresh = () => ({ style: 0, color: PRESETS[Math.floor(Math.random() * 6)].hex })

/** The gender is null until chosen on the first visit. */
export function loadProfile(): { name: string; look: Omit<Look, 'gender'> & { gender: Look['gender'] | null } } {
  let saved: any = null
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? 'null')
  } catch {
    // Blocked or damaged storage: start fresh.
  }
  return {
    name: typeof saved?.name === 'string' ? cleanName(saved.name) : '',
    look: parseLook(saved?.look) ?? { gender: null, suit: fresh(), cap: fresh(), goggles: fresh(), fins: { color: fresh().color, tip: '#43505c' } },
  }
}

export function saveProfile(p: Profile) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p))
  } catch {
    // Only convenience is lost.
  }
}

export type Outfits = Record<HallArea, Outfit>

/** Stored next to the profile rather than in it, so profiles saved earlier keep working. */
export function loadOutfits(): Outfits {
  let saved: any = null
  try {
    saved = JSON.parse(localStorage.getItem(OUTFITS_KEY) ?? 'null')
  } catch {
    // Blocked or damaged storage: start fresh.
  }
  const dress = (v: unknown): Outfit => parseOutfit(v) ?? { top: fresh(), bottom: PLAIN_BOTTOM, feet: fresh(), band: fresh() }
  return { gym: dress(saved?.gym), yoga: dress(saved?.yoga) }
}

export function saveOutfits(o: Outfits) {
  try {
    localStorage.setItem(OUTFITS_KEY, JSON.stringify(o))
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
