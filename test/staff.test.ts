import { describe, expect, test } from 'vitest'
import { DECK, type MoveAct, SPEED, inPool, startDive, startMove, startSwim } from '../shared/motion'
import { ORDER_MS, coachAt, crossesLanes, orderAt } from '../src/staff'

const at = (x: number, z: number): MoveAct => ({ k: 'move', from: { x, z }, to: { x, z }, t0: 0 })

describe('the lifeguard', () => {
  const swimming = startSwim(at(-6, 5), 0, 2, 'free', 0)
  test('objects to swimming over a rope', () => {
    expect(crossesLanes(startSwim(swimming, 3, 2, 'free', 10_000))).toBe(true)
    expect(crossesLanes(startMove(at(-6, 10), { x: 6, z: 10 }, 0))).toBe(true)
    expect(crossesLanes(startMove(at(-9, 10), { x: 0, z: 10 }, 0))).toBe(true)
  })
  test('leaves proper swimming alone', () => {
    expect(crossesLanes(swimming)).toBe(false)
    expect(crossesLanes(startSwim(swimming, 0, 2, 'back', 10_000))).toBe(false)
    expect(crossesLanes(startMove(at(-6, 10), { x: -6, z: 20 }, 0))).toBe(false)
    expect(crossesLanes(startDive(swimming, 4, 2, 'free', 10_000))).toBe(false)
  })
  test('does not mind people entering from the deck or walking around the pool', () => {
    expect(crossesLanes(startSwim(at(-9.5, 6), 4, 2, 'free', 0))).toBe(false)
    expect(crossesLanes(startMove(at(-9, -3), { x: 9, z: -3 }, 0))).toBe(false)
    expect(crossesLanes(startMove(at(-6.5, 1), { x: 6, z: -4 }, 0))).toBe(true)
  })
  test('getting out over the nearest wall is fine', () => {
    expect(crossesLanes(startMove(at(-6, 10), { x: -9, z: 10 }, 0))).toBe(false)
  })
})

describe('the coach', () => {
  const orders = Array.from({ length: 200 }, (_, i) => orderAt(1_900_000_000_000 + i * ORDER_MS))
  test('gives everyone the same order for the whole period', () => {
    const start = Math.floor(1_900_000_000_000 / ORDER_MS) * ORDER_MS
    expect(orderAt(start)).toEqual(orderAt(start + ORDER_MS - 1))
    expect(orderAt(start + ORDER_MS)).not.toEqual(orderAt(start))
  })
  test('uses every stroke, and sometimes the kickboard', () => {
    expect(new Set(orders.map((o) => o.stroke))).toEqual(new Set(Object.keys(SPEED)))
    const kicks = orders.filter((o) => o.board).length
    expect(kicks).toBeGreaterThan(20)
    expect(kicks).toBeLessThan(100)
  })
  test('walks around the deck, stopping to give instructions', () => {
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
      last = p
    }
    expect(stood).toBeGreaterThan(400)
    expect(stood).toBeLessThan(1800)
    expect(visited.size).toBeGreaterThan(5)
  })
  test('can always be finished in time', () => {
    for (const o of orders) expect((o.meters / (SPEED[o.stroke] * (o.board ? 0.6 : 1))) * 1000).toBeLessThan(ORDER_MS * 0.85)
  })
})
