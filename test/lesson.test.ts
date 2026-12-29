import { describe, expect, test } from 'vitest'
import { moveMs, startMove, startUse, SPOTS, spawn, type HallArea } from '../shared/motion'
import { COUNT } from '../shared/protocol'
import { EXERCISES, MUSCLES } from '../src/exercises'
import { type Lesson, goalMs, goalOf, newLesson, study } from '../src/lesson'
import { PRAISE_MS } from '../src/staff'
import { YOGA } from '../src/yoga'

const START = 1_900_000_000_000
const doing = (area: HallArea, n: number, t0 = START) => startUse(spawn(area, 0, t0), area, n, SPOTS[0], t0)
const idle = (area: HallArea) => spawn(area, 0, START)

describe('the catalogues', () => {
  test('the gym has thirty different machines, each with known muscles', () => {
    expect(EXERCISES).toHaveLength(COUNT)
    expect(new Set(EXERCISES.map((e) => e.name)).size).toBe(30)
    for (const e of EXERCISES) {
      expect(e.muscles.length).toBeGreaterThan(0)
      for (const m of e.muscles) expect(MUSCLES[m]).toBeTruthy()
    }
  })
  test('together they train the whole body', () => {
    expect(new Set(EXERCISES.flatMap((e) => e.muscles))).toEqual(new Set(Object.keys(MUSCLES)))
  })
  test('there are thirty different poses, each with its own feature and effect', () => {
    expect(YOGA).toHaveLength(COUNT)
    for (const key of ['name', 'feature', 'effect'] as const) {
      expect(new Set(YOGA.map((y) => y[key])).size).toBe(30)
      for (const y of YOGA) expect(y[key].length).toBeGreaterThan(key === 'name' ? 1 : 9)
    }
  })
})

describe.each(['gym', 'yoga'] as const)('the %s teacher', (area) => {
  const goal = goalOf(newLesson(4))
  test('keeps the goal until it is reached, however long that takes', () => {
    let l: Lesson = newLesson(4)
    for (let i = 1; i <= 60; i++) l = study(l, area, idle(area), START + i * 60_000)
    expect(goalOf(l)).toBe(goal)
    for (let i = 61; i <= 120; i++) l = study(l, area, doing(area, (goal + 1) % 30), START + i * 60_000)
    expect(l).toMatchObject({ ms: 0, doneAt: null })
    expect(goalOf(l)).toBe(goal)
  })
  test('counts only from arrival, and never the same time twice', () => {
    const act = doing(area, goal)
    const arrive = START + moveMs(act)
    let l = study(newLesson(4), area, act, arrive - 1)
    expect(l.ms).toBe(0)
    l = study(l, area, act, arrive + 5_000)
    l = study(l, area, act, arrive + 5_000)
    // The clock may step back a little after a sync.
    l = study(l, area, act, arrive + 4_000)
    l = study(l, area, act, arrive + 6_000)
    expect(l.ms).toBeCloseTo(6_000)
  })
  test('adds up over several visits', () => {
    const act = doing(area, goal)
    const arrive = START + moveMs(act)
    let l = study(newLesson(4), area, act, arrive + 10_000)
    l = study(l, area, startMove(act, { x: 0, z: 8 }, arrive + 10_000, area), arrive + 90_000)
    expect(l.ms).toBeCloseTo(10_000)
    const again = doing(area, goal, arrive + 90_000)
    l = study(l, area, again, again.t0 + moveMs(again) + goalMs(area, goal) - 10_000)
    expect(l.doneAt).not.toBeNull()
  })
  test('praises first, then gives a different goal', () => {
    const act = doing(area, goal)
    const end = START + moveMs(act) + goalMs(area, goal)
    const done = study(newLesson(4), area, act, end)
    expect(done.doneAt).toBe(end)
    expect(goalOf(study(done, area, act, end + PRAISE_MS - 1))).toBe(goal)
    const next = study(done, area, act, end + PRAISE_MS)
    expect(goalOf(next)).not.toBe(goal)
    expect(next).toMatchObject({ ms: 0, doneAt: null })
  })
  test('the same number in the other room does not count', () => {
    const other = area === 'gym' ? 'yoga' : 'gym'
    expect(study(newLesson(4), area, doing(other, goal), START + 600_000).ms).toBe(0)
  })
})

test('all thirty goals come up before any repeats', () => {
  const goals = Array.from({ length: 30 }, (_, k) => goalOf({ ...newLesson(11), k }))
  expect(new Set(goals).size).toBe(30)
})
