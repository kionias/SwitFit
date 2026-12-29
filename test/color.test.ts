import { expect, test } from 'vitest'
import { PRESETS, hexToHsl, hslToHex } from '../src/colors'

test('a colour survives the trip to the sliders and back', () => {
  for (const hex of [...PRESETS.map((c) => c.hex), '#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#ff00ff', '#8fd3e6'])
    expect(hslToHex(...hexToHsl(hex))).toBe(hex)
})
