import { type Act, type Point, type Stroke, LANES, SPEED, clampPoint } from './motion'

export const CAPACITY = 30
export const MAX_MESSAGE = 512
export const MAX_NAME = 10
export const COLORS = 8
export const SAYINGS: readonly string[] = [
  '❤️', '👏', '😂', '🏊', '안녕!', '같이 수영하자', '조금만 쉬자', '한 바퀴 더!', '수고했어', '먼저 갈게',
]

export type Look = { cap: number; suit: number }
export type Player = { id: string; name: string; look: Look; act: Act }
export type ClientMsg =
  | { t: 'join'; name: string; look: Look; clientId: string }
  | { t: 'move'; to: Point }
  | { t: 'swim'; lane: number; stroke: Stroke }
  | { t: 'with'; id: string }
  | { t: 'say'; n: number }
  | { t: 'time'; c: number }
export type ErrorCode = 'bad-request' | 'room-full' | 'lane-full' | 'not-swimming'
export type ServerMsg =
  | { t: 'welcome'; id: string; now: number; players: Player[] }
  | { t: 'joined'; player: Player }
  | { t: 'left'; id: string }
  | { t: 'act'; id: string; act: Act }
  | { t: 'say'; id: string; n: number }
  | { t: 'time'; c: number; now: number }
  | { t: 'error'; code: ErrorCode }

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const CODE_CHARS = 'abcdefghijklmnopqrstuvwxyz234567'

/** Also strips letters that render as nothing, such as the Hangul filler. */
export const cleanName = (raw: string) =>
  [...raw.replace(/[\p{C}\u115F\u1160\u2800\u3164\uFFA0]/gu, '').trim()].slice(0, MAX_NAME).join('').trim()

const isIndex = (v: unknown, size: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < size
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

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
      if (!name || !isIndex(m.look?.cap, COLORS) || !isIndex(m.look?.suit, COLORS)) return null
      if (typeof m.clientId !== 'string' || !UUID.test(m.clientId)) return null
      return { t: 'join', name, look: { cap: m.look.cap, suit: m.look.suit }, clientId: m.clientId }
    }
    case 'move':
      if (!isNumber(m.to?.x) || !isNumber(m.to?.z)) return null
      return { t: 'move', to: clampPoint({ x: m.to.x, z: m.to.z }) }
    case 'swim':
      if (!isIndex(m.lane, LANES) || typeof m.stroke !== 'string' || !Object.hasOwn(SPEED, m.stroke)) return null
      return { t: 'swim', lane: m.lane, stroke: m.stroke as Stroke }
    case 'with':
      return typeof m.id === 'string' ? { t: 'with', id: m.id } : null
    case 'say':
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
