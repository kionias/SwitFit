import { expect, test } from 'vitest'
import { faceFor, streetFor } from '../src/street'

const ids = Array.from({ length: 300 }, () => crypto.randomUUID())

test('one arrival looks the same on every screen', () => {
  expect(streetFor(ids[0], 'f')).toEqual(streetFor(ids[0], 'f'))
})

test('arrivals vary in clothes and colours', () => {
  const all = ids.map((id) => streetFor(id, 'f'))
  expect(new Set(all.map((s) => s.top))).toEqual(new Set(['hoodie', 'tee', 'stripes']))
  expect(new Set(all.map((s) => s.bottom))).toEqual(new Set(['trousers', 'shorts', 'skirt']))
  expect(new Set(all.map((s) => s.topColor)).size).toBeGreaterThan(6)
  expect(new Set(all.map((s) => JSON.stringify(s))).size).toBeGreaterThan(150)
})

test('top and bottom never have the same colour', () => {
  for (const id of ids) {
    const s = streetFor(id, 'm')
    expect(s.topColor).not.toBe(s.bottomColor)
    expect(s.bottom).not.toBe('skirt')
  }
})

test('arrivals get one of the four faces, the same on every screen', () => {
  expect(new Set(ids.map(faceFor))).toEqual(new Set([0, 1, 2, 3]))
  expect(faceFor(ids[0])).toBe(faceFor(ids[0]))
})
