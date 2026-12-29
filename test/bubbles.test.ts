import { expect, test } from 'vitest'
import { bubbles } from '../src/bubbles'

const RATE = 44_100
const energy = (s: Float32Array, from: number, to: number) => {
  const part = s.subarray(Math.floor(from * RATE), Math.floor(to * RATE))
  return part.reduce((sum, v) => sum + v * v, 0) / part.length
}

test('a stroke swells, dies away, and never clips or clicks', () => {
  const s = bubbles(RATE, 1.1, 500, 1)
  expect(s.length).toBe(Math.floor(RATE * 1.1))
  expect(s.reduce((m, v) => Math.max(m, Math.abs(v)), 0)).toBeCloseTo(1, 2)
  expect(Math.abs(s[0])).toBeLessThan(0.02)
  expect(Math.abs(s.at(-1)!)).toBeLessThan(0.02)
  expect(energy(s, 0.05, 0.4)).toBeGreaterThan(energy(s, 0.7, 1.05) * 8)
})

test('no two strokes sound the same', () => {
  expect(bubbles(RATE, 0.5, 100, 1)).not.toEqual(bubbles(RATE, 0.5, 100, 1))
})

test('bigger bodies make deeper sounds', () => {
  const crossings = (s: Float32Array) => s.reduce((n, v, i) => n + (i > 0 && v * s[i - 1] < 0 ? 1 : 0), 0)
  const mean = (depth: number) => Array.from({ length: 5 }, () => crossings(bubbles(RATE, 0.8, 400, depth))).reduce((a, b) => a + b) / 5
  expect(mean(2)).toBeLessThan(mean(1) * 0.8)
})
