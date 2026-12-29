import { describe, expect, test } from 'vitest'
import { BEAT, limbs } from '../src/scene/strokes'

const strokes = ['free', 'back', 'breast', 'fly', 'under'] as const
const height = (angle: number) => Math.cos(angle)

test.each(['free', 'back'] as const)('%s alternates arms half a beat apart', (s) => {
  for (const t of [0, 0.2, 0.7]) {
    expect(height(limbs(s, t).armL)).toBeCloseTo(height(limbs(s, t + BEAT[s] / 2).armR))
    expect(height(limbs(s, t).armL)).toBeCloseTo(-height(limbs(s, t).armR))
  }
})

test.each(['breast', 'fly', 'under'] as const)('%s moves both arms together', (s) => {
  for (const t of [0, 0.3, 0.9]) expect(limbs(s, t).armL).toBe(limbs(s, t).armR)
})

describe.each(strokes)('%s with a kickboard', (s) => {
  test('keeps both arms still while the legs work', () => {
    const a = limbs(s, 0.1, true)
    const b = limbs(s, 0.35, true)
    expect([a.armL, a.armR]).toEqual([b.armL, b.armR])
    expect([a.legL, a.kick]).not.toEqual([b.legL, b.kick])
  })
  test('kicks like that stroke', () => {
    const { legL, legR } = limbs(s, 0.1, true)
    if (s === 'free' || s === 'back') expect(legL).toBeCloseTo(-legR)
    else expect(legL).toBe(legR)
  })
})

test('the board is out in front, except on the back where it is hugged', () => {
  for (const s of ['free', 'breast', 'fly'] as const) expect(Math.cos(limbs(s, 0, true).armL)).toBeLessThan(-0.8)
  expect(Math.cos(limbs('back', 0, true).armL)).toBeGreaterThan(-0.5)
})

test('underwater swimming stays below the surface with the arms out ahead', () => {
  for (const t of [0, 0.3, 0.9]) {
    expect(limbs('under', t).lift).toBeLessThan(-0.3)
    expect(Math.cos(limbs('under', t).armL)).toBeLessThan(-0.9)
  }
})

test('only backstroke faces the ceiling', () => {
  expect(Math.cos(limbs('back', 0).roll)).toBeLessThan(-0.8)
  for (const s of ['free', 'breast', 'fly'] as const) expect(Math.cos(limbs(s, 0.4).roll)).toBeGreaterThan(0.7)
})

test.each(strokes)('%s is finite and repeats every beat', (s) => {
  for (const t of [0, 0.31, 0.8]) {
    const a = limbs(s, t)
    const b = limbs(s, t + BEAT[s])
    for (const k of Object.keys(a) as (keyof typeof a)[]) {
      expect(Number.isFinite(a[k])).toBe(true)
      expect(Math.sin(a[k])).toBeCloseTo(Math.sin(b[k]))
      expect(Math.cos(a[k])).toBeCloseTo(Math.cos(b[k]))
    }
  }
})
