import { describe, expect, test } from 'vitest'
import {
  type Act, type MoveAct, type SwimAct,
  clampPoint, distanceAt, inPool, joinSwim, sample, startMove, startSwim, trackX,
} from '../shared/motion'

const swim = (over: Partial<SwimAct> = {}): SwimAct => ({
  k: 'swim', from: { x: trackX(2, 2), z: 0 }, lane: 2, track: 2, stroke: 'free', z0: 0, dir: 1, t0: 1000, enterMs: 0, ...over,
})
const standing = (x: number, z: number): MoveAct => ({ k: 'move', from: { x, z }, to: { x, z }, t0: 0 })

describe('lap swimming', () => {
  test('freestyle covers 15 m in 10 s', () => {
    expect(sample(swim(), 11_000).z).toBeCloseTo(15)
    expect(distanceAt(swim(), 11_000)).toBeCloseTo(15)
  })

  test('turns at the far wall', () => {
    const before = sample(swim(), 11_000)
    const after = sample(swim(), 21_000)
    expect(after.z).toBeCloseTo(20)
    expect(Math.cos(after.heading - before.heading)).toBeCloseTo(-1)
    expect(distanceAt(swim(), 21_000)).toBeCloseTo(30)
  })

  test('starting towards the near wall turns there', () => {
    const act = swim({ z0: 6, dir: -1 })
    expect(sample(act, 3_000).z).toBeCloseTo(3)
    expect(sample(act, 9_000).z).toBeCloseTo(6)
  })

  test('a ten minute gap needs no intermediate frames', () => {
    const pose = sample(swim(), 601_000)
    expect(distanceAt(swim(), 601_000)).toBeCloseTo(900)
    expect(pose.z).toBeCloseTo(0)
  })

  test('entering counts no distance', () => {
    const act = swim({ from: { x: -9.5, z: 4 }, enterMs: 3000 })
    expect(sample(act, 2_500).entering).toBe(true)
    expect(sample(act, 2_500).x).toBeCloseTo((-9.5 + trackX(2, 2)) / 2)
    expect(distanceAt(act, 2_500)).toBe(0)
    expect(sample(act, 4_000).entering).toBe(false)
  })

  test('before the start time the swimmer waits at the origin', () => {
    const act = swim({ from: { x: -9.5, z: 4 }, enterMs: 3000 })
    expect(sample(act, 0)).toMatchObject({ x: -9.5, z: 4 })
    expect(distanceAt(act, 0)).toBe(0)
  })
})

describe('moving', () => {
  test('walks at 2 m/s and stops at the destination', () => {
    const act = startMove(standing(-9.5, 0), { x: -9.5, z: 10 }, 1000)
    expect(sample(act, 3_000)).toMatchObject({ moving: true, inWater: false })
    expect(sample(act, 3_000).z).toBeCloseTo(4)
    expect(sample(act, 60_000)).toMatchObject({ x: -9.5, z: 10, moving: false })
    expect(distanceAt(act, 60_000)).toBe(0)
  })

  test('leaving a lap starts from the current position', () => {
    const act = startMove(swim(), { x: -9.5, z: 10 }, 11_000)
    expect(act.from.z).toBeCloseTo(15)
    expect(act.from.x).toBeCloseTo(trackX(2, 2))
  })

  test('destinations stay on the deck and pool detection matches the edges', () => {
    expect(clampPoint({ x: 99, z: -99 })).toEqual({ x: 11.5, z: -5 })
    expect(inPool({ x: 0, z: 12 })).toBe(true)
    expect(inPool({ x: -9.5, z: 12 })).toBe(false)
  })
})

describe('starting a swim', () => {
  test('heads for the far wall from the near half', () => {
    expect(startSwim(standing(-9.5, 4), 0, 2, 'back', 1000)).toMatchObject({ z0: 4, dir: 1, t0: 1000 })
    expect(startSwim(standing(-9.5, 28), 0, 2, 'back', 1000)).toMatchObject({ z0: 25, dir: -1 })
  })

  test('changing stroke in the same track keeps position and direction', () => {
    const now = 21_000
    const next = startSwim(swim(), 2, 2, 'breast', now)
    expect(next.enterMs).toBe(0)
    expect(Math.abs(sample(next, now).z - sample(swim(), now).z)).toBeLessThan(0.001)
    expect(sample(next, now).heading).toBeCloseTo(sample(swim(), now).heading)
  })
})

describe('swimming side by side', () => {
  const inStep = (leader: SwimAct, prev: Act, now: number) => {
    const mine = joinSwim(prev, leader, 1, now)
    expect(mine).toMatchObject({ lane: leader.lane, track: 1, stroke: leader.stroke, t0: now })
    const arrival = mine.t0 + mine.enterMs
    expect(mine.enterMs).toBeGreaterThan(0)
    for (const later of [0, 10_000, 37_000]) {
      const a = sample(mine, arrival + later)
      const b = sample(leader, arrival + later)
      expect(Math.abs(a.z - b.z)).toBeLessThan(0.01)
      expect(a.heading).toBeCloseTo(b.heading)
    }
  }

  test('meets a swimming friend', () => inStep(swim(), standing(-9.5, 20), 9_000))
  test('meets a friend who is about to turn', () => inStep(swim(), standing(10, 2), 17_000))
  test('waits for a friend who is still entering', () => inStep(swim({ from: { x: 11, z: 28 }, enterMs: 6000 }), standing(-2, 1), 1_100))
})

test('all thirty tracks are distinct and inside the pool', () => {
  const xs = Array.from({ length: 30 }, (_, i) => trackX(Math.floor(i / 5), i % 5))
  expect(new Set(xs).size).toBe(30)
  expect(xs.every((x) => inPool({ x, z: 1 }))).toBe(true)
})
