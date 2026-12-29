import { describe, expect, test } from 'vitest'
import { EXERCISES, exerciseAt } from '../src/exercises'
import { type Frame, eyesShut, frame, locate, mix } from '../src/scene/figure'
import { YOGA, yogaAt } from '../src/yoga'

const times = Array.from({ length: 25 }, (_, i) => i * 0.25)

test('standing straight puts hands beside the hips and feet below', () => {
  const p = locate(frame({}))
  expect(p.handL.x).toBeGreaterThan(0)
  expect(p.handR.x).toBeCloseTo(-p.handL.x)
  expect(p.handL.y).toBeLessThan(p.hips.y + 0.05)
  expect(p.footL.y).toBeLessThan(p.kneeL.y)
})

test('elbows bend the hand forward and knees bend the foot backward', () => {
  const straight = locate(frame({}))
  const { z: hand } = straight.handL
  const { z: foot } = straight.footL
  const bent = locate(frame({ arms: [0, 0, 90], legs: [0, 0, 90] }))
  expect(bent.handL.z).toBeGreaterThan(hand + 0.1)
  expect(bent.footL.z).toBeLessThan(foot - 0.1)
  expect(bent.handL.y).toBeCloseTo(bent.elbowL.y, 1)
})

test('limb directions stay the same in the world however far the body leans', () => {
  for (const lean of [0, 60, 90, -90, 180]) {
    const p = locate(frame({ lean, arms: [90], legs: [0] }))
    const from = { ...p.handL }
    expect(p.handL.y).toBeCloseTo(p.elbowL.y, 1)
    expect(from.z).toBeGreaterThan(p.elbowL.z)
    expect(p.kneeL.y).toBeLessThan(p.hips.y)
    expect(p.kneeL.z).toBeCloseTo(p.hips.z)
  }
})

describe.each([['gym', EXERCISES.map((e, i) => [e.name, i] as const), exerciseAt], ['yoga', YOGA.map((y, i) => [y.name, i] as const), yogaAt]] as const)('%s movements', (area, names, at) => {
  test.each(names)('%s is finite, smooth, and never bends a joint backwards', (_, n) => {
    let last: Frame | null = null
    for (const t of times) {
      const f = at(n, t)
      expect(f.every(Number.isFinite)).toBe(true)
      for (const [i, sign] of [[6, -1], [11, -1], [16, 1], [21, 1]] as const) {
        expect(f[i] * sign).toBeGreaterThan(-0.001)
        expect(f[i] * sign).toBeLessThan(2.8)
      }
      last = f
    }
    const next = at(n, times.at(-1)! + 0.02)
    expect(Math.max(...next.map((v, i) => Math.abs(v - last![i])))).toBeLessThan(0.25)
  })
  test('people on a machine move, and nobody sinks into the floor', () => {
    for (const [name, n] of names) {
      for (const t of times) {
        const { lowest, place } = locate(at(n, t), area === 'gym' ? EXERCISES[n].at : 'mat')
        expect(lowest + place.y, name).toBeGreaterThan(-0.03)
        expect(Math.abs(place.z), name).toBeLessThan(0.8)
      }
      if (area === 'gym') expect(at(n, 0.1).some((v, i) => Math.abs(v - at(n, 0.1 + EXERCISES[n].seconds / 2)[i]) > 0.2), name).toBe(true)
    }
  })
})

test('no two yoga poses look the same', () => {
  const key = YOGA.map((_, n) => yogaAt(n, 0))
  for (const [i, a] of key.entries()) {
    for (const [j, b] of key.entries()) {
      if (i < j) expect(Math.max(...a.map((v, k) => Math.abs(v - b[k]))), `${YOGA[i].name} / ${YOGA[j].name}`).toBeGreaterThan(0.3)
    }
  }
})

test('blending goes from one movement to the other', () => {
  const [a, b] = [yogaAt(0, 0), yogaAt(5, 0)]
  expect(mix(a, b, 0).map((v) => v.toFixed(6))).toEqual(a.map((v) => v.toFixed(6)))
  expect(mix(a, b, 1).map((v) => v.toFixed(6))).toEqual(b.map((v) => v.toFixed(6)))
})

test('everyone blinks briefly every few seconds, each in their own rhythm', () => {
  const frames = Array.from({ length: 60 * 30 }, (_, i) => i / 30)
  const starts = (seed: number) => frames.filter((t) => eyesShut(t, seed) && !eyesShut(t - 1 / 30, seed))
  for (const seed of [0, 0.3, 0.7, 0.99]) {
    const shut = frames.filter((t) => eyesShut(t, seed)).length / frames.length
    expect(shut).toBeGreaterThan(0.015)
    expect(shut).toBeLessThan(0.08)
    expect(starts(seed).length).toBeGreaterThanOrEqual(10)
  }
  expect(starts(0.3)).not.toEqual(starts(0.7))
})
