import { afterEach, expect, test, vi } from 'vitest'
import { loadOutfits, loadProfile, saveOutfits, saveProfile } from '../src/profile'

const store = new Map<string, string>()
const stub = () => vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) } })
afterEach(() => { vi.unstubAllGlobals(); store.clear() })
const item = (style: number, color = '#abcdef') => ({ style, color })

test('clothes for the gym and yoga come back on the next visit', () => {
  stub()
  const outfits = { gym: { top: item(1), bottom: item(2), feet: item(2), band: item(0) }, yoga: { top: item(2), bottom: item(0), feet: item(0), band: item(3) } }
  saveOutfits(outfits)
  expect(loadOutfits()).toEqual(outfits)
})

test('missing, damaged, or blocked storage still dresses everyone', () => {
  const dressed = () => { for (const o of Object.values(loadOutfits())) expect(o.top.color).toMatch(/^#[0-9a-f]{6}$/) }
  dressed()
  stub()
  dressed()
  store.set('swim-pool.outfits', '{"gym":{"top":{"style":9}}}')
  dressed()
  store.set('swim-pool.outfits', '{')
  dressed()
})

test('they are kept apart from the swimming profile, which stays as it was', () => {
  stub()
  const profile = { name: '민지', look: { gender: 'f' as const, suit: item(1), cap: item(1), goggles: item(1), fins: { color: '#c62f9b', tip: '#ffffff' } } }
  saveProfile(profile)
  const before = store.get('swim-pool.profile')
  saveOutfits(loadOutfits())
  expect(store.get('swim-pool.profile')).toBe(before)
  expect(loadProfile()).toEqual(profile)
})
