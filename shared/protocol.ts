import { type Act, type Area, type Ball, GEAR, type Gear, type HallArea, type Point, type Stroke, LANES, SPEED } from './motion'

export const CAPACITY = 30
export const MAX_MESSAGE = 512
export const MAX_NAME = 10
export const MAX_SAY = 40
const STYLES = 3
export const GOGGLE_STYLES = 7
export const SUIT_STYLES = 8
/** Plain, then what `printed` in src/scene/texture.ts can draw. */
export const PATTERNS = 7
/** Caps have patterns of their own: plain, then `CAP_INKS` in one colour of choice, then pictures. */
export const CAP_INKS = 6
export const CAP_PATTERNS = CAP_INKS + 12
/** How many kinds of each thing there are to wear. */
export const OUTFIT_STYLES: Record<HallArea, { top: number; bottom: number; feet: number }> = { gym: { top: 7, bottom: 6, feet: 7 }, yoga: { top: 7, bottom: 6, feet: 3 } }
/** Machines in the gym, and poses in the yoga room. */
export const COUNT = 30
const AREAS: readonly Area[] = ['plaza', 'locker', 'shower', 'pool', 'gym-locker', 'gym', 'yoga-locker', 'yoga']
export const SAYINGS: readonly string[] = [
  '❤️', '👏', '😂', '🏊', '안녕!', '같이 수영하자', '조금만 쉬자', '한 바퀴 더!', '수고했어', '먼저 갈게',
]

type Item = { style: number; color: string }
/** `color` is the frame. Without the rest, as in profiles from before, the strap matches it and the lens is the usual one of that style. */
export type Goggles = Item & { strap?: string; lens?: string; mirror?: true }
/** `accent` colours the pattern, the lower half of a suit in two pieces, the tights under shorts, and the soles of shoes. */
export type Suit = Item & { accent?: string; pattern?: number }
export type Look = { gender: 'm' | 'f'; suit: Suit; cap: Suit; goggles: Goggles; fins: { color: string; tip: string } }
/** Clothes for the gym or yoga; `feet` are shoes in one and socks in the other. Not part of `Look`, or joining would exceed MAX_MESSAGE. */
export type Outfit = { top: Suit; bottom: Suit; feet: Suit; band: Item }
/** `band.style` of somebody without a headband. */
export const NO_BAND = STYLES
/** For outfits from before trousers could be chosen. */
export const PLAIN_BOTTOM: Item = { style: 0, color: '#43505c' }
export type Player = { id: string; name: string; look: Look; area: Area; act: Act; wear?: Partial<Record<HallArea, Outfit>> }
export type ClientMsg =
  | { t: 'join'; name: string; look: Look; clientId: string }
  | { t: 'go'; area: Area }
  | { t: 'look'; look: Look }
  | { t: 'wear'; area: HallArea; outfit: Outfit }
  | { t: 'use'; n: number }
  | { t: 'move'; to: Point }
  | { t: 'swim'; lane: number; stroke: Stroke; dive?: true }
  | { t: 'gear'; gear: Gear; on: boolean }
  | { t: 'grab' }
  | { t: 'throw'; to: Point }
  | { t: 'with'; id: string }
  | { t: 'say'; n: number }
  | { t: 'say'; text: string }
  | { t: 'time'; c: number }
export type ErrorCode = 'bad-request' | 'room-full' | 'lane-full' | 'not-swimming' | 'wrong-place' | 'too-far' | 'busy'
export type ServerMsg =
  | { t: 'welcome'; id: string; now: number; players: Player[]; ball: Ball }
  | { t: 'joined'; player: Player }
  | { t: 'left'; id: string }
  | { t: 'act'; id: string; act: Act }
  | { t: 'ball'; ball: Ball }
  | { t: 'went'; id: string; area: Area; act: Act }
  | { t: 'look'; id: string; look: Look }
  | { t: 'wear'; id: string; area: HallArea; outfit: Outfit }
  | { t: 'say'; id: string; n: number }
  | { t: 'say'; id: string; text: string }
  | { t: 'time'; c: number; now: number }
  | { t: 'error'; code: ErrorCode }

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const CODE_CHARS = 'abcdefghijklmnopqrstuvwxyz234567'

/** Also strips letters that render as nothing, such as the Hangul filler. */
export const cleanText = (raw: string, max: number) =>
  [...raw.replace(/[\p{C}\u115F\u1160\u2800\u3164\uFFA0]/gu, '').trim()].slice(0, max).join('').trim()
export const cleanName = (raw: string) => cleanText(raw, MAX_NAME)

const isIndex = (v: unknown, size: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < size
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

const isColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/.test(v)
const parseItem = (v: any, styles = STYLES): Item | null =>
  isIndex(v?.style, styles) && isColor(v.color) ? { style: v.style, color: v.color } : null

function parseSuit(v: any, styles: number, patterns = PATTERNS): Suit | null {
  const item = parseItem(v, styles)
  if (!item || (v.accent !== undefined && !isColor(v.accent)) || (v.pattern !== undefined && !isIndex(v.pattern, patterns))) return null
  return { ...item, ...(v.accent && { accent: v.accent }), ...(v.pattern && { pattern: v.pattern }) }
}
function parseGoggles(v: any): Goggles | null {
  const item = parseItem(v, GOGGLE_STYLES)
  if (!item || [v.strap, v.lens].some((c) => c !== undefined && !isColor(c)) || (v.mirror !== undefined && v.mirror !== true)) return null
  return { ...item, ...(v.strap && { strap: v.strap }), ...(v.lens && { lens: v.lens }), ...(v.mirror && { mirror: true }) }
}

export function parseLook(v: any): Look | null {
  const [suit, cap, goggles] = [parseSuit(v?.suit, SUIT_STYLES), parseSuit(v?.cap, STYLES, CAP_PATTERNS), parseGoggles(v?.goggles)]
  if ((v?.gender !== 'm' && v?.gender !== 'f') || !suit || !cap || !goggles || !isColor(v.fins?.color) || !isColor(v.fins.tip)) return null
  return { gender: v.gender, suit, cap, goggles, fins: { color: v.fins.color, tip: v.fins.tip } }
}

export function parseOutfit(v: any, area: HallArea): Outfit | null {
  const styles = OUTFIT_STYLES[area]
  const [top, bottom, feet, band] = [parseSuit(v?.top, styles.top), v?.bottom === undefined ? PLAIN_BOTTOM : parseSuit(v.bottom, styles.bottom), parseSuit(v?.feet, styles.feet), parseItem(v?.band, NO_BAND + 1)]
  return top && bottom && feet && band && { top, bottom, feet, band }
}

export function parseClientMsg(raw: unknown): ClientMsg | null {
  if (typeof raw !== 'string' || raw.length > MAX_MESSAGE) return null
  let m: any
  try {
    m = JSON.parse(raw)
  } catch {
    return null
  }
  switch (m?.t) {
    case 'join': {
      const name = typeof m.name === 'string' ? cleanName(m.name) : ''
      const look = parseLook(m.look)
      if (!name || !look) return null
      if (typeof m.clientId !== 'string' || !UUID.test(m.clientId)) return null
      return { t: 'join', name, look, clientId: m.clientId }
    }
    case 'go':
      return AREAS.includes(m.area) ? { t: 'go', area: m.area } : null
    case 'look': {
      const look = parseLook(m.look)
      return look && { t: 'look', look }
    }
    case 'wear': {
      if (m.area !== 'gym' && m.area !== 'yoga') return null
      const outfit = parseOutfit(m.outfit, m.area)
      return outfit && { t: 'wear', area: m.area, outfit }
    }
    case 'use':
      return isIndex(m.n, COUNT) ? { t: 'use', n: m.n } : null
    case 'move':
    case 'throw':
      if (!isNumber(m.to?.x) || !isNumber(m.to?.z)) return null
      return { t: m.t, to: { x: m.to.x, z: m.to.z } }
    case 'swim':
      if (!isIndex(m.lane, LANES) || typeof m.stroke !== 'string' || !Object.hasOwn(SPEED, m.stroke)) return null
      if (m.dive !== undefined && m.dive !== true) return null
      return { t: 'swim', lane: m.lane, stroke: m.stroke as Stroke, ...(m.dive && { dive: true }) }
    case 'gear':
      return GEAR.includes(m.gear) && typeof m.on === 'boolean' ? { t: 'gear', gear: m.gear, on: m.on } : null
    case 'grab':
      return { t: 'grab' }
    case 'with':
      return typeof m.id === 'string' ? { t: 'with', id: m.id } : null
    case 'say':
      if (typeof m.text === 'string') {
        const text = cleanText(m.text, MAX_SAY)
        return text ? { t: 'say', text } : null
      }
      return isIndex(m.n, SAYINGS.length) ? { t: 'say', n: m.n } : null
    case 'time':
      return isNumber(m.c) ? { t: 'time', c: m.c } : null
    default:
      return null
  }
}

export const isRoomCode = (code: string) => /^[a-z2-7]{12}$/.test(code)

export function newRoomCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => CODE_CHARS[b % 32]).join('')
}

export function roomFromPath(path: string): string | null {
  const code = path.match(/^\/r\/([^/]+)\/?$/)?.[1]
  return code && isRoomCode(code) ? code : null
}
