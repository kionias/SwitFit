import { describe, expect, test } from 'vitest'
import { SONGS } from '../scripts/music'

const DRUMS = ['kick', 'clap', 'hat']

describe.each(['gym', 'yoga'] as const)('%s music', (hall) => {
  const { bpm, beats, notes } = SONGS[hall]
  test('every note starts inside the loop and has a length and a volume', () => {
    expect(notes.length).toBeGreaterThan(20)
    for (const n of notes) {
      expect(n.at).toBeGreaterThanOrEqual(0)
      expect(n.at).toBeLessThan(beats)
      expect(n.beats).toBeGreaterThan(0)
      expect(n.loud).toBeGreaterThan(0)
      expect(n.loud).toBeLessThanOrEqual(1)
    }
  })
  test('loops after whole bars, between 20 and 80 seconds', () => {
    expect(beats % 4).toBe(0)
    const seconds = (beats * 60) / bpm
    expect(seconds).toBeGreaterThan(20)
    expect(seconds).toBeLessThan(80)
  })
  test('stays in one key', () => {
    // Both songs use only the white keys, moved up or down as a whole.
    const { key } = SONGS[hall]
    for (const n of notes) if (!DRUMS.includes(n.voice)) expect([0, 2, 4, 5, 7, 9, 11]).toContain((((n.note - key) % 12) + 12) % 12)
  })
})

test('the gym has a fast beat with a kick on every beat', () => {
  const { bpm, beats, notes } = SONGS.gym
  expect(bpm).toBeGreaterThanOrEqual(120)
  const kicks = new Set(notes.filter((n) => n.voice === 'kick').map((n) => n.at))
  for (let b = 0; b < beats; b++) expect(kicks.has(b)).toBe(true)
})

test('yoga is slow, without drums, and always has a soft chord underneath', () => {
  const { bpm, beats, notes } = SONGS.yoga
  expect(bpm).toBeLessThanOrEqual(65)
  expect(notes.some((n) => DRUMS.includes(n.voice))).toBe(false)
  for (let b = 0; b < beats; b++) expect(notes.some((n) => n.voice === 'pad' && n.at <= b && n.at + n.beats > b)).toBe(true)
})
