import { expect, test } from 'vitest'
import { DECK, FOUNTAIN_R, type MoveAct, PLAZA_R, POOL, POOL_SEATS, SEATS, inPool, moveMs, sample, startMove, startUse } from '../shared/motion'

const at = { k: 'move', from: { x: 0, z: -7 }, to: { x: 0, z: -7 }, t0: 0, plaza: true } satisfies MoveAct

test('twelve seats in the plaza, wide enough apart for a friend each', () => {
  expect(SEATS).toHaveLength(12)
  SEATS.forEach((s, i) => {
    expect(Math.hypot(s.x, s.z)).toBeGreaterThan(FOUNTAIN_R + 1)
    expect(Math.hypot(s.x, s.z)).toBeLessThan(PLAZA_R)
    for (const o of SEATS.slice(i + 1)) expect(Math.hypot(s.x - o.x, s.z - o.z)).toBeGreaterThan(0.6)
  })
})

test('walks to a seat and then looks towards the fountain', () => {
  SEATS.forEach((seat, n) => {
    const act = startUse(at, 'plaza', n, seat, 1000)
    expect(act).toMatchObject({ plaza: true, use: n })
    expect(sample(act, 1000 + moveMs(act) / 2).moving).toBe(true)
    const { x, z, moving, heading } = sample(act, 1000 + moveMs(act) + 1)
    expect(moving).toBe(false)
    expect(Math.hypot(x - seat.x, z - seat.z)).toBeCloseTo(0)
    // A step ahead is closer to the fountain.
    expect(Math.hypot(x + Math.sin(heading), z + Math.cos(heading))).toBeLessThan(Math.hypot(x, z) - 0.9)
  })
})

test('nine seats by the pool, reached from the deck or the water, looking at the pool', () => {
  expect(POOL_SEATS).toHaveLength(9)
  for (const from of [{ x: 9.5, z: 2 }, { x: -6, z: 10 }]) POOL_SEATS.forEach((seat, n) => {
    expect(inPool(seat)).toBe(false)
    expect(Math.abs(seat.x)).toBeLessThanOrEqual(DECK.halfWidth)
    const act = startUse({ k: 'move', from, to: from, t0: 0 }, 'pool', n, seat, 1000)
    expect(act).toEqual({ k: 'move', from, to: { x: seat.x, z: seat.z }, t0: 1000, use: n })
    const { x, z, moving, heading } = sample(act, 1000 + moveMs(act) + 1)
    expect([moving, x, z]).toEqual([false, seat.x, seat.z])
    expect(x + Math.sin(heading)).toBeGreaterThan(x + 0.9)
    expect(Math.abs(x)).toBeGreaterThan(POOL.halfWidth)
  })
})

test('walking on leaves the seat', () => {
  const act = startUse(at, 'plaza', 0, SEATS[0], 0)
  expect(startMove(act, { x: 0, z: 6 }, 1e6, 'plaza').use).toBeUndefined()
})
