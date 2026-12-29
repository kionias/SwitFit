import { describe, expect, test } from 'vitest'
import {
  type MoveAct, type Point, DOORS, FOUNTAIN_R, HALL, PLAZA_R, SPOTS, YOGA_TURN, freeSpot, moveMs, sample, spawn, startMove, startUse,
} from '../shared/motion'
import { CAPACITY } from '../shared/protocol'
import { TRAINERS } from '../src/staff'

const inHall = (p: Point) => Math.abs(p.x) <= HALL.halfWidth && Math.abs(p.z) <= HALL.halfDepth

const standing = (p: Point, room: 'gym' | 'yoga' = 'gym'): MoveAct => ({ k: 'move', from: p, to: p, t0: 0, room })
const steps = (act: MoveAct) => Array.from({ length: Math.ceil(moveMs(act) / 50) + 1 }, (_, i) => sample(act, act.t0 + i * 50))
/** Machines stand in 1.6 m wide cells around their spot. */
const inMachine = (p: Point) => SPOTS.some((s) => Math.abs(p.x - s.x) < 0.8 && Math.abs(p.z - s.z) < 0.8)

test('there is a spot for everyone, well apart and inside', () => {
  expect(SPOTS).toHaveLength(CAPACITY)
  for (const [i, a] of SPOTS.entries()) {
    expect(inHall(a)).toBe(true)
    for (const b of SPOTS.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(2)
  }
})

test('every door can be walked up to, away from the fountain and the other doors', () => {
  const doors = Object.values(DOORS)
  for (const d of doors) {
    expect(Math.hypot(d.x, d.z)).toBeLessThan(PLAZA_R)
    expect(Math.hypot(d.x, d.z)).toBeGreaterThan(FOUNTAIN_R + 2)
    for (const o of doors) if (o !== d) expect(Math.hypot(o.x - d.x, o.z - d.z)).toBeGreaterThan(5)
  }
})

describe('the gym floor', () => {
  test('walking anywhere goes round the machines and has no jumps', () => {
    const places = [spawn('gym', 0, 0).to, { x: 0, z: 0 }, { x: 7, z: -5.4 }, { x: -99, z: 99 }, { x: 4, z: 0.6 }]
    for (const from of places) {
      for (const to of places) {
        const walk = startMove(startMove(standing(spawn('gym', 3, 0).to), from, 0, 'gym'), to, 60_000, 'gym')
        const seen = steps(walk)
        for (const [i, p] of seen.entries()) {
          expect(inMachine(p)).toBe(false)
          expect(p.inWater).toBe(false)
          expect(inHall(p)).toBe(true)
          if (i) expect(Math.hypot(p.x - seen[i - 1].x, p.z - seen[i - 1].z)).toBeLessThan(0.3)
        }
      }
    }
  })
  test('going to a machine crosses only that machine', () => {
    for (const n of [0, 8, 17, 29]) {
      const act = startUse(standing(spawn('gym', 0, 0).to), 'gym', n, SPOTS[n], 0)
      for (const p of steps(act)) if (inMachine(p)) expect(Math.abs(p.x - SPOTS[n].x)).toBeLessThan(0.8)
      expect(sample(act, 1e9)).toMatchObject({ ...SPOTS[n], moving: false, heading: 0 })
      expect(act.use).toBe(n)
    }
  })
  test('changing direction halfway starts from where I am', () => {
    const act = startUse(standing(spawn('gym', 0, 0).to), 'gym', 4, SPOTS[4], 0)
    for (let t = 0; t < moveMs(act); t += 170) {
      const { x, z } = sample(act, t)
      const back = startMove(act, { x: -5, z: 8 }, t, 'gym')
      expect(sample(back, t)).toMatchObject({ x: expect.closeTo(x), z: expect.closeTo(z) })
      expect(back.use).toBeUndefined()
    }
  })
})

describe('the yoga room', () => {
  test('everyone on a mat faces the teacher', () => {
    const act = startUse(standing({ x: 0, z: 8 }, 'yoga'), 'yoga', 12, SPOTS[3], 0)
    expect(sample(act, 1e9).heading).toBe(YOGA_TURN)
  })
  test('changing the pose on my mat needs no walking', () => {
    const act = startUse(standing(SPOTS[3], 'yoga'), 'yoga', 12, SPOTS[3], 500)
    expect(moveMs(act)).toBe(0)
    expect(sample(act, 500)).toMatchObject({ ...SPOTS[3], moving: false })
  })
  test('the nearest free mat is handed out until none is left', () => {
    const taken: Point[] = []
    for (let i = 0; i < SPOTS.length; i++) {
      const mat = freeSpot({ x: 0, z: 8 }, taken)!
      expect(taken).not.toContainEqual(mat)
      taken.push(mat)
    }
    expect(freeSpot({ x: 0, z: 8 }, taken)).toBeUndefined()
  })
})

test.each(['gym', 'yoga'] as const)('thirty arrivals in the %s stand apart on free floor', (area) => {
  const all = Array.from({ length: 30 }, (_, i) => spawn(area, i, 0).to)
  expect(new Set(all.map((p) => `${p.x.toFixed(2)},${p.z.toFixed(2)}`)).size).toBe(30)
  for (const p of all) {
    expect(inHall(p)).toBe(true)
    expect(inMachine(p)).toBe(false)
  }
  expect(HALL.halfWidth).toBeGreaterThan(5)
})

test('the two trainers never walk through a machine or each other', () => {
  for (let t = 0; t < 200_000; t += 100) {
    const both = TRAINERS.map((at) => at(t))
    for (const p of both) {
      expect(inMachine(p)).toBe(false)
      expect(inHall(p)).toBe(true)
    }
    expect(Math.hypot(both[0].x - both[1].x, both[0].z - both[1].z)).toBeGreaterThan(1)
  }
})
