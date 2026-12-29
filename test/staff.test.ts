import { describe, expect, test } from 'vitest'
import { DECK, type MoveAct, SPEED, inPool, sample, startDive, startMove, startSwim } from '../shared/motion'
import { type Order, COACHES, PRAISE_MS, crossedAt, orderFor, train } from '../src/staff'

const at = (x: number, z: number): MoveAct => ({ k: 'move', from: { x, z }, to: { x, z }, t0: 0 })

describe('the lifeguard', () => {
  const swimming = startSwim(at(-6, 5), 0, 2, 'free', 0)
  test('objects at the moment someone swims over a rope, not before', () => {
    const over = startSwim(swimming, 3, 2, 'free', 10_000)
    const t = crossedAt(over)!
    expect(sample(over, t - 60).x).toBeLessThan(-5)
    expect(sample(over, t + 60).x).toBeGreaterThan(-5)
    expect(crossedAt(startMove(at(-6, 10), { x: 6, z: 10 }, 0))).toBeCloseTo(500)
  })
  test('leaves proper swimming alone', () => {
    expect(crossedAt(swimming)).toBeNull()
    expect(crossedAt(startSwim(swimming, 0, 2, 'back', 10_000))).toBeNull()
    expect(crossedAt(startMove(at(-6, 10), { x: -6, z: 20 }, 0))).toBeNull()
    expect(crossedAt(startDive(swimming, 4, 2, 'free', 10_000))).toBeNull()
  })
  test('does not mind people on their way in from the deck, even when they change their mind', () => {
    const entering = startSwim(at(-9.5, 6), 4, 2, 'free', 0)
    expect(crossedAt(entering)).toBeNull()
    const changed = startSwim(entering, 4, 2, 'back', 1500)
    expect(inPool(changed.from)).toBe(true)
    expect(crossedAt(changed)).toBeNull()
    expect(crossedAt(startSwim(changed, 5, 2, 'fly', 1800))).toBeNull()
  })
  test('does not mind a change of stroke on the way to a starting block', () => {
    const dive = startDive(at(-9.5, 12), 4, 2, 'free', 0)
    for (let t = 0; t < dive.enterMs + 2000; t += 250) expect(crossedAt(startSwim(dive, 4, 2, 'back', t))).toBeNull()
  })
  test('objects again once that person has arrived', () => {
    const arrived = startSwim(at(-9.5, 6), 4, 2, 'free', 0)
    expect(crossedAt(startSwim(arrived, 1, 2, 'free', 30_000))).not.toBeNull()
  })
  test('never minds walking on the deck or getting out', () => {
    for (const from of [at(-9.5, 8), at(1, 12), at(-6.5, 1), at(9, 20)]) {
      for (const to of [{ x: 5, z: -3 }, { x: 10, z: 12 }, { x: -9, z: 28 }]) expect(crossedAt(startMove(from, to, 0))).toBeNull()
    }
  })
})

describe('the coach', () => {
  const orders = Array.from({ length: 200 }, (_, i) => orderFor(15_000_000 + i))
  const START = 1_900_000_000_000
  const doing = (o: Order) => ({ ...startSwim(at(-6, 0), 0, 2, o.stroke, 0), ...(o.board ? { board: true as const } : {}) })
  test('keeps an order until it is finished, however long that takes', () => {
    let t = train(null, at(0, -2), 0, START)
    const { order } = t
    for (let i = 1; i <= 60; i++) t = train(t, at(0, -2), 0, START + i * 60_000)
    expect(t.order).toEqual(order)
    t = train(t, doing(order), order.meters - 1, START + 4_000_000)
    expect(t).toMatchObject({ order, doneAt: null })
  })
  test('only counts what was asked for', () => {
    const t = train(null, at(0, -2), 0, START)
    const other = t.order.stroke === 'free' ? 'back' : 'free'
    expect(train(t, doing({ ...t.order, stroke: other }), 30, START).meters).toBe(0)
    expect(train(t, doing({ ...t.order, board: !t.order.board }), 30, START).meters).toBe(0)
    expect(train(t, doing(t.order), 30, START).meters).toBe(30)
  })
  test('praises first, then gives the next order', () => {
    const first = train(null, at(0, -2), 0, START)
    const done = train(first, doing(first.order), 200, START)
    expect(done.doneAt).toBe(START)
    expect(train(done, at(0, -2), 0, START + PRAISE_MS - 1)).toEqual(done)
    const next = train(done, at(0, -2), 0, START + PRAISE_MS)
    expect(next).toMatchObject({ meters: 0, doneAt: null })
    expect(next.order.slot).toBeGreaterThan(first.order.slot)
  })
  test('uses every stroke, and sometimes the kickboard', () => {
    expect(new Set(orders.map((o) => o.stroke))).toEqual(new Set(Object.keys(SPEED)))
    const kicks = orders.filter((o) => o.board).length
    expect(kicks).toBeGreaterThan(20)
    expect(kicks).toBeLessThan(100)
  })
  test.each([0, 1])('coach %i walks around the deck, stopping to give instructions', (i) => {
    const coachAt = COACHES[i]
    let last = coachAt(0)
    let stood = 0
    const visited = new Set<string>()
    for (let t = 100; t <= 200_000; t += 100) {
      const p = coachAt(t)
      expect(inPool(p)).toBe(false)
      expect(Math.abs(p.x)).toBeLessThan(DECK.halfWidth)
      expect(p.z).toBeGreaterThan(DECK.minZ)
      expect(Math.hypot(p.x - last.x, p.z - last.z)).toBeLessThan(0.3)
      if (!p.moving) stood++
      visited.add(`${Math.round(p.x / 4)},${Math.round(p.z / 4)}`)
      expect(Math.hypot(p.x - COACHES[1 - i](t).x, p.z - COACHES[1 - i](t).z)).toBeGreaterThan(1)
      last = p
    }
    expect(stood).toBeGreaterThan(400)
    expect(stood).toBeLessThan(1800)
    expect(visited.size).toBeGreaterThan(2)
  })
})
