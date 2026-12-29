import { afterEach, expect, test, vi } from 'vitest'
import { loadProfile } from '../src/profile'

afterEach(() => vi.unstubAllGlobals())
const load = (saved: unknown) => {
  vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(saved) })
  return loadProfile()
}

test('a profile from before outfits keeps the name and asks for the gender', () => {
  const p = load({ name: '민지', look: { cap: 1, suit: 2 } })
  expect(p.name).toBe('민지')
  expect(p.look.gender).toBeNull()
  expect(p.look.suit.color).toMatch(/^#[0-9a-f]{6}$/)
})

test('a saved outfit comes back unchanged', () => {
  const item = { style: 2, color: '#abcdef' }
  const look = { gender: 'f', suit: item, cap: item, goggles: item, fins: { color: '#c62f9b', tip: '#ffffff' } }
  expect(load({ name: '민지', look })).toEqual({ name: '민지', look })
})
