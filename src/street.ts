import type { Look } from '../shared/protocol'

export type Street = { top: 'hoodie' | 'tee' | 'stripes'; topColor: string; bottom: 'trousers' | 'shorts' | 'skirt'; bottomColor: string }

const TOPS = ['hoodie', 'tee', 'stripes'] as const
const TOP_COLORS = ['#ff7d6b', '#ffc94d', '#4fcfae', '#56b4f0', '#a586e0', '#ff9ec2', '#f4efe6', '#8fb573', '#c8432f']
const BOTTOM_COLORS = ['#3b5b9a', '#43505c', '#8a6246', '#d9c3a0', '#6d7f56', '#7d9cc0']

/** Faces drawn for each gender. */
export const FACES = 4

/** Picks by an arrival's id: random between people, the same on every screen. */
const picker = (id: string) => {
  let h = 2166136261
  return <T>(from: readonly T[], salt: string): T => {
    for (const c of salt + id) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
    return from[((h ^ (h >>> 15)) >>> 0) % from.length]
  }
}
export const faceFor = (id: string): number => picker(id)(Array.from({ length: FACES }, (_, i) => i), 'face')

/** Clothes for the plaza, picked by the random id each arrival gets, so friends all see the same ones. */
export function streetFor(id: string, gender: Look['gender']): Street {
  const pick = picker(id)
  return {
    top: pick(TOPS, 'a'), topColor: pick(TOP_COLORS, 'b'),
    bottom: pick(gender === 'f' ? ['trousers', 'shorts', 'skirt'] as const : ['trousers', 'shorts'] as const, 'c'), bottomColor: pick(BOTTOM_COLORS, 'd'),
  }
}
