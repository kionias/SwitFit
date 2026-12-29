import { describe, expect, test } from 'vitest'
import {
  type Act, type MoveAct, type SwimAct,
  BLOCK_Z, FOUNTAIN_R, PLAZA_R, ballAt, clampPoint, distanceAt, inPool, joinSwim, sample, spawn, startDive, startMove, startSwim, throwBall, trackX, withGear,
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

describe('the plaza', () => {
  const walk = (from: [number, number], to: [number, number]) =>
    startMove({ k: 'move', from: { x: from[0], z: from[1] }, to: { x: from[0], z: from[1] }, t0: 0, plaza: true }, { x: to[0], z: to[1] }, 0, 'plaza')

  test.each([[[0, -9], [0, 9]], [[-9, 1], [9, -1]], [[-6, -9], [2, 10]]] as [[number, number], [number, number]][])(
    'walking %j to %j goes round the fountain without jumps', (from, to) => {
      const act = walk(from, to)
      let last = sample(act, 0)
      for (let t = 50; t <= 12_000; t += 50) {
        const p = sample(act, t)
        expect(Math.hypot(p.x, p.z)).toBeGreaterThan(FOUNTAIN_R - 0.01)
        expect(Math.hypot(p.x - last.x, p.z - last.z)).toBeLessThan(1)
        expect(p.inWater).toBe(false)
        last = p
      }
      expect(last).toMatchObject({ moving: false })
      expect(last.x).toBeCloseTo(to[0])
      expect(last.z).toBeCloseTo(to[1])
    })

  test('destinations inside the fountain or beyond the edge are moved to solid ground', () => {
    const inside = walk([0, -9], [0.5, 0]).to
    expect(Math.hypot(inside.x, inside.z)).toBeCloseTo(FOUNTAIN_R + 0.3)
    expect(walk([0, -9], [0, 0]).to.x).not.toBeNaN()
    const outside = walk([0, -9], [500, 0]).to
    expect(Math.hypot(outside.x, outside.z)).toBeCloseTo(PLAZA_R)
  })

  test('everyone starts on solid ground', () => {
    for (let i = 0; i < 30; i++) {
      const p = spawn('plaza', i, 0).from
      expect(Math.hypot(p.x, p.z)).toBeGreaterThan(FOUNTAIN_R)
      expect(Math.hypot(p.x, p.z)).toBeLessThan(PLAZA_R)
      expect(sample(spawn('pool', i, 0), 0).inWater).toBe(false)
    }
  })
})

describe('kickboard', () => {
  test('kicking alone is slower than the full stroke', () => {
    expect(distanceAt(swim({ board: true }), 11_000)).toBeCloseTo(9)
  })
  test('taking it mid-lap continues from the same spot', () => {
    const act = withGear(swim(), 'board', true, 11_000)
    expect(act).toMatchObject({ k: 'swim', board: true, stroke: 'free', track: 2 })
    expect(sample(act, 11_000).z).toBeCloseTo(15)
    expect(withGear(act, 'board', false, 12_000).board).toBeUndefined()
  })
  test('taking it does not interrupt a walk', () => {
    const walk = startMove(standing(-9, 0), { x: -9, z: 20 }, 0)
    expect(sample(withGear(walk, 'board', true, 1000), 3000)).toEqual(sample(walk, 3000))
  })
  test('is kept while walking and swimming, and shared when side by side', () => {
    const held = withGear(standing(-9, 5), 'board', true, 0)
    expect(startMove(held, { x: -9, z: 9 }, 0).board).toBe(true)
    expect(startSwim(held, 1, 2, 'back', 0).board).toBe(true)
    expect(joinSwim(standing(0, -2), swim({ board: true }), 1, 5000).board).toBe(true)
    expect(joinSwim(held, swim(), 1, 5000).board).toBeUndefined()
  })
})

describe('fins and snorkel', () => {
  test('fins make every stroke faster', () => {
    for (const stroke of ['free', 'back', 'breast', 'fly'] as const) {
      expect(distanceAt(swim({ stroke, fins: true }), 11_000)).toBeGreaterThan(distanceAt(swim({ stroke }), 11_000) * 1.25)
    }
    expect(distanceAt(swim({ board: true, fins: true }), 11_000)).toBeGreaterThan(distanceAt(swim({ board: true }), 11_000))
  })
  test('a snorkel does not change the speed', () => {
    expect(distanceAt(swim({ snorkel: true }), 11_000)).toBeCloseTo(15)
  })
  test('gear is worn together and taken off one by one', () => {
    let act: Act = standing(-9, 5)
    for (const g of ['board', 'fins', 'snorkel'] as const) act = withGear(act, g, true, 0)
    expect(startSwim(act, 1, 2, 'free', 0)).toMatchObject({ board: true, fins: true, snorkel: true })
    act = withGear(act, 'board', false, 0)
    expect(act).toMatchObject({ fins: true, snorkel: true })
    expect(act.board).toBeUndefined()
  })
  test('side by side people move at the same speed but keep their own snorkel', () => {
    const me = withGear(withGear(standing(0, -2), 'snorkel', true, 0), 'fins', true, 0)
    const joined = joinSwim(me, swim(), 1, 5000)
    expect(joined).toMatchObject({ snorkel: true })
    expect(joined.fins).toBeUndefined()
    expect(joinSwim(standing(0, -2), swim({ fins: true }), 1, 5000).fins).toBe(true)
  })
})

describe('diving from the block', () => {
  const dive = startDive(standing(-9, 5), 3, 1, 'fly', 0)
  const { walkMs } = dive.dive!
  test('walks to the block, waits there, flies, then swims', () => {
    const block = sample(dive, walkMs + 100)
    expect(block).toMatchObject({ x: 1.25, z: BLOCK_Z, inWater: false, dive: { step: 'ready' } })
    const air = sample(dive, dive.enterMs - 100)
    expect(air.dive?.step).toBe('fly')
    expect(air.z).toBeGreaterThan(BLOCK_Z)
    const water = sample(dive, dive.enterMs + 1000)
    expect(water).toMatchObject({ x: trackX(3, 1), inWater: true })
    expect(water.dive).toBeUndefined()
    expect(distanceAt(dive, dive.enterMs)).toBe(0)
  })
  test('has no jumps', () => {
    let last = sample(dive, 0)
    for (let t = 20; t < dive.enterMs + 2000; t += 20) {
      const p = sample(dive, t)
      expect(Math.hypot(p.x - last.x, p.z - last.z)).toBeLessThan(0.3)
      last = p
    }
  })
})

describe('the beach ball', () => {
  test('flies in an arc, lands, and stays', () => {
    const ball = throwBall({ x: -9, z: 0 }, { x: -9, z: 6 }, 1000)
    expect(ballAt(ball, 1000)).toMatchObject({ x: -9, z: 0 })
    expect(ballAt(ball, 1500).h).toBeGreaterThan(1)
    expect(ballAt(ball, 60_000)).toEqual({ x: -9, z: 6, h: 0 })
  })
  test('cannot be thrown across the whole pool or off the deck', () => {
    const far = throwBall({ x: -9, z: 0 }, { x: -9, z: 30 }, 0).to
    expect(far.z).toBeCloseTo(12)
    expect(throwBall({ x: -9, z: 0 }, { x: -500, z: 0 }, 0).to.x).toBe(-11.5)
  })
  test('dropping it on the spot works', () => {
    expect(ballAt(throwBall({ x: 1, z: 1 }, { x: 1, z: 1 }, 0), 5000)).toEqual({ x: 1, z: 1, h: 0 })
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
