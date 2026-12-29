import { afterEach, describe, expect, test, vi } from 'vitest'
import type { MoveAct, SwimAct } from '../shared/motion'
import { addSwim, createRecorder, loadRecords, pacePer100 } from '../src/records'
import { write } from '../src/profile'

const swim: SwimAct = { k: 'swim', from: { x: 0, z: 0 }, lane: 0, track: 0, stroke: 'free', z0: 0, dir: 1, t0: 0, enterMs: 2000 }
const walk: MoveAct = { k: 'move', from: { x: 0, z: 0 }, to: { x: 9, z: 9 }, t0: 0 }
const day = '2026-12-29'

afterEach(() => vi.unstubAllGlobals())

describe('addSwim', () => {
  test('counts swimming but not entering', () => {
    const [r] = addSwim([], swim, 0, 12_000, day)
    expect(r.meters.free).toBeCloseTo(15)
    expect(r.swimMs).toBe(10_000)
  })
  test('sums strokes separately within a day', () => {
    const one = addSwim([], swim, 0, 12_000, day)
    const [r] = addSwim(one, { ...swim, stroke: 'fly' }, 0, 12_000, day)
    expect(r.meters.free).toBeCloseTo(15)
    expect(r.meters.fly).toBeCloseTo(14)
  })
  test('walking adds nothing', () => expect(addSwim([], walk, 0, 60_000, day)).toEqual([]))
  test('a frozen screen loses no distance', () => {
    expect(addSwim([], swim, 2_000, 602_000, day)[0].meters.free).toBeCloseTo(900)
  })
  test('keeps the latest thirty days', () => {
    let r = [] as ReturnType<typeof loadRecords>
    for (let d = 1; d <= 31; d++) r = addSwim(r, swim, 0, 12_000, `2026-12-${String(d).padStart(2, '0')}`)
    expect(r).toHaveLength(30)
    expect(r[0].day).toBe('2026-12-02')
  })
})

test('pace is seconds per 100 m, hidden for short swims', () => {
  expect(pacePer100(addSwim([], swim, 0, 102_000, day)[0])).toBeCloseTo(66.7, 1)
  expect(pacePer100(addSwim([], swim, 0, 12_000, day)[0])).toBeNull()
})

test('the recorder never counts the same stretch twice', () => {
  const rec = createRecorder([])
  rec.add(swim, 7_000, day)
  rec.add(swim, 12_000, day)
  rec.add(swim, 12_000, day)
  rec.add(swim, 9_000, day)
  expect(rec.records[0].meters.free).toBeCloseTo(15)
  rec.add({ ...swim, t0: 12_000, enterMs: 0 }, 22_000, day)
  expect(rec.records[0].meters.free).toBeCloseTo(30)
  expect(rec.session.meters).toBeCloseTo(30)
})

test('an idle tab never overwrites what another tab saved', () => {
  const setItem = vi.fn()
  vi.stubGlobal('localStorage', { getItem: () => null, setItem })
  const rec = createRecorder([])
  rec.add(walk, 60_000, day)
  rec.save()
  expect(setItem).not.toHaveBeenCalled()
  rec.add({ ...swim, t0: 1 }, 12_000, day)
  rec.save()
  rec.save()
  expect(setItem).toHaveBeenCalledTimes(1)
})

describe('storage', () => {
  const stub = (value: string | null) => {
    const store = { getItem: () => value, setItem: vi.fn() }
    vi.stubGlobal('localStorage', store)
    return store
  }
  test('round trips', () => {
    const records = addSwim([], swim, 0, 12_000, day)
    const store = stub(null)
    write('swim-pool.records', records)
    stub(store.setItem.mock.calls[0][1])
    expect(loadRecords()).toEqual(records)
  })
  test.each([null, '{', '3', '{"a":1}', '[1]', '[{"day":"x"}]', '[{"day":"2026-12-29","meters":{"free":"9"},"swimMs":1}]'])(
    'damaged value %j reads as empty', (v) => { stub(v); expect(loadRecords()).toEqual([]) })
  test('records saved before underwater swimming are kept', () => {
    stub(JSON.stringify([{ day, meters: { free: 9, back: 0, breast: 0, fly: 0 }, swimMs: 6000 }]))
    expect(loadRecords()).toEqual([{ day, meters: { free: 9, back: 0, breast: 0, fly: 0, under: 0 }, swimMs: 6000 }])
  })
  test('blocked storage does not throw', () => {
    vi.stubGlobal('localStorage', { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } })
    expect(loadRecords()).toEqual([])
    expect(() => write('swim-pool.records', [])).not.toThrow()
  })
})
