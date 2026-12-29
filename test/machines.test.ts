import { Object3D, Vector3 } from 'three'
import { expect, test, vi } from 'vitest'
import { EXERCISES, exerciseAt, pedal, stair, stride } from '../src/exercises'
import { locate } from '../src/scene/figure'

vi.hoisted(() => { globalThis.matchMedia = (() => ({ matches: false })) as never })
const { machines, whereabouts } = await import('../src/scene/machines')

const number = (name: string) => EXERCISES.findIndex((e) => e.name === name)
const turns = Array.from({ length: 40 }, (_, i) => i / 40)
const at = (n: number, turn: number) => whereabouts(locate(exerciseAt(n, turn * EXERCISES[n].seconds), EXERCISES[n].at))
const FIXED = ['딥스 바', '풀업 바', '레그레이즈 타워', '백 익스텐션', '크런치 벤치']

test('everything that should move on a machine moves with the exercise', () => {
  machines().forEach((m, n) => {
    const { name } = EXERCISES[n]
    if (FIXED.includes(name)) return expect(m.grip ?? m.movers, name).toBeUndefined()
    expect(m.grip ?? m.movers, name).toBeDefined()
    for (const [i, { move }] of (m.movers ?? []).entries()) {
      const places = turns.map((turn) => {
        const o = new Object3D()
        move(o, at(n, turn), at(n, 0), turn)
        o.updateMatrix()
        expect(o.matrix.elements.every(Number.isFinite), name).toBe(true)
        return o.matrix.elements
      })
      const most = Math.max(...places.map((p) => Math.max(...p.map((v, k) => Math.abs(v - places[0][k])))))
      expect(most, `${name} part ${i}`).toBeGreaterThan(0.03)
    }
  })
})

test.each([['실내 자전거', pedal], ['일립티컬', (turn: number) => stride(turn).foot], ['천국의 계단', stair]] as const)('feet stay on what they push: %s', (name, path) => {
  for (const turn of turns) {
    const where = at(number(name), turn)
    for (const [foot, t] of [['footL', turn], ['footR', turn + 0.5]] as const) {
      const [z, y] = path(t)
      expect(Math.hypot(where(foot).z - z, where(foot).y - y), `${name} ${foot} ${turn}`).toBeLessThan(0.012)
    }
  }
})

test('hands stay on the rail of the stair climber', () => {
  for (const turn of turns) {
    const { y, z } = at(number('천국의 계단'), turn)('handL')
    expect(Math.hypot(y - 0.93, z - 0.52)).toBeLessThan(0.01)
  }
})

test('hands stay on the swinging handles of the elliptical', () => {
  for (const turn of turns) {
    const [z, y] = stride(turn).hand
    const hand: Vector3 = at(number('일립티컬'), turn)('handL')
    expect(Math.hypot(hand.z - z, hand.y - y), `${turn}`).toBeLessThan(0.02)
  }
})

test('the rowing seat stays under the rower', () => {
  const n = number('로잉머신')
  const heights = turns.map((turn) => at(n, turn)('hips').y)
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(0.06)
})
