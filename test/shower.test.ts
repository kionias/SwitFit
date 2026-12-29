import { expect, test } from 'vitest'
import { type Wash, SCRUB_MS, newWash, scrub, toggleWater, washAt } from '../src/shower'

const after = (w: Wash, ms: number) => washAt(w, ms)

test('shampoo lathers the hair and then stays until rinsed', () => {
  const w = scrub(newWash(0), 'hair', 0)
  expect(after(w, SCRUB_MS / 2)).toMatchObject({ scrubbing: 'hair', body: 0 })
  expect(after(w, SCRUB_MS / 2).hair).toBeCloseTo(0.5)
  expect(after(w, SCRUB_MS)).toMatchObject({ hair: 1, scrubbing: null, hairDone: false })
  expect(after(w, SCRUB_MS * 10).hair).toBe(1)
})

test('running water rinses the foam and completes the wash', () => {
  let w = scrub(newWash(0), 'body', 0)
  w = toggleWater(w, SCRUB_MS)
  expect(after(w, SCRUB_MS + 1500).body).toBeCloseTo(0.5)
  expect(after(w, SCRUB_MS + 3000)).toMatchObject({ body: 0, bodyDone: true, hairDone: false, water: true })
})

test('scrubbing under running water still lathers first', () => {
  const w = scrub(toggleWater(newWash(0), 0), 'hair', 100)
  expect(after(w, 100 + SCRUB_MS).hair).toBeCloseTo(1)
  expect(after(w, 100 + SCRUB_MS + 3000)).toMatchObject({ hair: 0, hairDone: true })
})

test('water switched off stops the rinse half way', () => {
  let w = toggleWater(scrub(newWash(0), 'hair', 0), SCRUB_MS)
  w = toggleWater(w, SCRUB_MS + 1500)
  expect(after(w, 60_000)).toMatchObject({ water: false, hairDone: false })
  expect(after(w, 60_000).hair).toBeCloseTo(0.5)
})

test('a new scrub waits for the current one', () => {
  const w = scrub(newWash(0), 'hair', 0)
  expect(scrub(w, 'body', 100)).toBe(w)
  expect(after(scrub(w, 'body', SCRUB_MS), SCRUB_MS + 10).scrubbing).toBe('body')
})

test('washing again clears the done mark until rinsed again', () => {
  let w = toggleWater(scrub(newWash(0), 'hair', 0), SCRUB_MS)
  const done = SCRUB_MS + 3000
  expect(after(w, done).hairDone).toBe(true)
  w = scrub(w, 'hair', done)
  expect(after(w, done + 500).hairDone).toBe(false)
})
