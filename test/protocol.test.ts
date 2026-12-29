import { describe, expect, test } from 'vitest'
import { CAP_PATTERNS, COUNT, GOGGLE_STYLES, MAX_MESSAGE, MAX_SAY, PATTERNS, SUIT_STYLES, NO_BAND, OUTFIT_STYLES, PLAIN_BOTTOM, SAYINGS, cleanName, newRoomCode, parseClientMsg, parseLook, parseOutfit, roomFromPath } from '../shared/protocol'
import { CAPS, GOGGLES, SWIMSUITS, WARDROBE } from '../src/colors'

const clientId = '3f1c1c9e-6f0a-4f6e-9a55-0d6b7a1f2c3d'
const item = (style: number, color = '#12abef') => ({ style, color })
const look = { gender: 'f', suit: item(2), cap: item(0), goggles: item(1), fins: { color: '#c62f9b', tip: '#ffffff' } }
const custom = { ...look, suit: { ...item(SUIT_STYLES - 1), accent: '#43505c', pattern: PATTERNS - 1 }, cap: { ...item(2), accent: '#43505c', pattern: CAP_PATTERNS - 1 }, goggles: { ...item(1), strap: '#ffffff', lens: '#ffc93c', mirror: true } }
const join = { t: 'join', name: '민지', look, clientId }
const fancy = (area: 'gym' | 'yoga') => {
  const last = (key: 'top' | 'bottom' | 'feet') => ({ ...item(OUTFIT_STYLES[area][key] - 1), accent: '#ffffff', pattern: PATTERNS - 1 })
  return { top: last('top'), bottom: last('bottom'), feet: last('feet'), band: item(2) }
}
const outfit = { top: item(0), bottom: item(1), feet: item(1), band: item(2) }
const parse = (v: unknown) => parseClientMsg(JSON.stringify(v))

describe('cleanName', () => {
  test.each([
    ['  민지 ', '민지'],
    ['민\u0000지\n', '민지'],
    ['\u202E민지', '민지'],
    ['가나다라마바사아자차카', '가나다라마바사아자차'],
    ['🏊🏊🏊🏊🏊🏊🏊🏊🏊🏊🏊', '🏊🏊🏊🏊🏊🏊🏊🏊🏊🏊'],
    [' \u200b\u3000 ', ''],
    ['\u3164\u115f\u1160\u2800\uffa0', ''],
  ])('%j becomes %j', (raw, clean) => expect(cleanName(raw)).toBe(clean))
})

describe('parseClientMsg', () => {
  test.each([
    join,
    { t: 'move', to: { x: 1, z: 2 } },
    { t: 'swim', lane: 5, stroke: 'fly' },
    { t: 'swim', lane: 0, stroke: 'fly', dive: true },
    { t: 'gear', gear: 'board', on: true },
    { t: 'gear', gear: 'fins', on: false },
    { t: 'gear', gear: 'snorkel', on: true },
    { t: 'grab' },
    { t: 'throw', to: { x: 1, z: 2 } },
    { t: 'go', area: 'locker' },
    { t: 'go', area: 'gym-locker' }, { t: 'go', area: 'gym' }, { t: 'go', area: 'yoga-locker' }, { t: 'go', area: 'yoga' },
    { t: 'wear', area: 'gym', outfit }, { t: 'wear', area: 'yoga', outfit }, { t: 'wear', area: 'gym', outfit: fancy('gym') }, { t: 'wear', area: 'yoga', outfit: fancy('yoga') },
    { t: 'use', n: 0 }, { t: 'use', n: COUNT - 1 },
    { t: 'look', look }, { t: 'look', look: custom }, { t: 'look', look: { ...look, goggles: item(GOGGLE_STYLES - 1) } },
    { t: 'with', id: clientId },
    { t: 'say', n: SAYINGS.length - 1 }, { t: 'say', text: '오늘 뭐 먹지? 😋' }, { t: 'say', text: '가'.repeat(MAX_SAY) },
    { t: 'time', c: 12.5 },
  ])('accepts %j', (msg) => expect(parse(msg)).toEqual(msg))

  test.each([
    null, [], 'x', { t: 'nope' }, { t: '__proto__' },
    { ...join, name: '  ' }, { ...join, name: 3 }, { ...join, clientId: 'me' },
    { ...join, look: { cap: 0, suit: 7 } }, { ...join, look: null },
    { t: 'look', look: { ...look, gender: 'x' } }, { t: 'look', look: { ...look, cap: item(3) } }, { t: 'look', look: { ...look, cap: { ...item(0), pattern: CAP_PATTERNS } } }, { t: 'look', look: { ...look, cap: { ...item(0), accent: 'red' } } },
    { t: 'look', look: { ...look, suit: item(0, 'red') } }, { t: 'look', look: { ...look, suit: item(0, '#fff;x') } },
    { t: 'look', look: { ...look, goggles: undefined } }, { t: 'look', look: { ...look, goggles: item(GOGGLE_STYLES) } }, { t: 'look', look: { ...look, suit: item(SUIT_STYLES) } }, { t: 'look', look: { ...look, suit: { ...item(0), pattern: PATTERNS } } }, { t: 'look', look: { ...look, suit: { ...item(0), accent: 'blue' } } }, { t: 'look', look: { ...look, goggles: { ...item(0), lens: 'red' } } }, { t: 'look', look: { ...look, goggles: { ...item(0), mirror: 1 } } }, { t: 'look', look: { ...look, fins: undefined } }, { t: 'look', look: { ...look, fins: { color: '#c62f9b', tip: 'white' } } }, { t: 'go', area: 'roof' }, { t: 'go' }, { t: 'go', area: 'toString' },
    { t: 'wear', area: 'pool', outfit }, { t: 'wear', area: 'gym' }, { t: 'wear', area: 'gym', outfit: { ...outfit, feet: item(OUTFIT_STYLES.gym.feet) } }, { t: 'wear', area: 'yoga', outfit: { ...outfit, feet: item(OUTFIT_STYLES.yoga.feet) } }, { t: 'wear', area: 'yoga', outfit: { ...outfit, top: item(OUTFIT_STYLES.yoga.top) } }, { t: 'wear', area: 'gym', outfit: { ...outfit, top: { ...item(0), accent: 'red' } } }, { t: 'wear', area: 'gym', outfit: { ...outfit, band: item(NO_BAND + 1) } }, { t: 'wear', area: 'gym', outfit: { ...outfit, bottom: item(OUTFIT_STYLES.gym.bottom) } }, { t: 'wear', area: 'yoga', outfit: { ...outfit, band: item(0, 'red') } },
    { t: 'use' }, { t: 'use', n: -1 }, { t: 'use', n: COUNT }, { t: 'use', n: 1.5 }, { t: 'use', n: '1' },
    { t: 'swim', lane: 0, stroke: 'fly', dive: 1 }, { t: 'gear', on: true }, { t: 'gear', gear: 'board', on: 'yes' }, { t: 'gear', gear: 'jetpack', on: true }, { t: 'throw' }, { t: 'throw', to: { x: 'a', z: 2 } },
    { t: 'move', to: { x: null, z: 0 } }, { t: 'move', to: { x: '1', z: 0 } }, { t: 'move' },
    { t: 'swim', lane: -1, stroke: 'free' }, { t: 'swim', lane: 6, stroke: 'free' },
    { t: 'swim', lane: 1.5, stroke: 'free' }, { t: 'swim', lane: 1, stroke: 'toString' },
    { t: 'with', id: 4 }, { t: 'say', n: SAYINGS.length }, { t: 'say', n: -1 }, { t: 'say' }, { t: 'say', text: 3 }, { t: 'say', text: ' \n\u3164 ' }, { t: 'time', c: 'x' },
  ])('rejects %j', (msg) => expect(parse(msg)).toBeNull())

  test('rejects broken JSON, binary, and oversized input', () => {
    expect(parseClientMsg('{')).toBeNull()
    expect(parseClientMsg(new ArrayBuffer(4))).toBeNull()
    expect(parseClientMsg(JSON.stringify({ t: 'say', n: 0, pad: 'x'.repeat(513) }))).toBeNull()
  })

  test('the largest valid join fits in one message', () => {
    expect(parse({ ...join, name: '🏊'.repeat(10) })).not.toBeNull()
  })

  test('the longest message of every kind fits in the limit', () => {
    const name = '🏊'.repeat(10)
    for (const m of [{ ...join, name, look: custom }, { t: 'look', look: custom }, { t: 'wear', area: 'gym', outfit: fancy('gym') }]) {
      expect(JSON.stringify(m).length).toBeLessThan(MAX_MESSAGE)
    }
  })

  test('outfits keep only known fields', () => {
    expect(parse({ t: 'wear', area: 'gym', outfit: { ...outfit, evil: 1, top: { ...item(0), evil: 1 } } })).toEqual({ t: 'wear', area: 'gym', outfit })
  })

  test('every ready-made swimsuit, cap, and pair of goggles can be worn', () => {
    for (const { name, ...cap } of CAPS) expect(parseLook({ ...look, cap }), name).toMatchObject({ cap })
    for (const gender of ['m', 'f'] as const) for (const { name, ...suit } of SWIMSUITS[gender]) expect(parseLook({ ...look, gender, suit }), name).toMatchObject({ suit })
    for (const area of ['gym', 'yoga'] as const) for (const [key, all] of Object.entries(WARDROBE[area])) for (const { name, ...one } of all) {
      expect(parseOutfit({ ...outfit, [key]: one }, area), name).toMatchObject({ [key]: one })
    }
    for (const { name, ...goggles } of GOGGLES) expect(parseLook({ ...look, goggles }), name).toMatchObject({ goggles })
  })

  test('looks keep only known fields', () => {
    expect(parseLook({ ...look, cap: { ...item(0), evil: 1 }, extra: 2 })).toEqual(look)
  })

  test('typed greetings are cut to length and lose invisible letters', () => {
    expect(parse({ t: 'say', text: `  안\u202e녕\n${'!'.repeat(200)}` })).toEqual({ t: 'say', text: `안녕${'!'.repeat(MAX_SAY - 2)}` })
    expect(JSON.stringify({ t: 'say', text: '🏊'.repeat(MAX_SAY) }).length).toBeLessThan(MAX_MESSAGE)
  })

  test('drops unknown fields', () => {
    expect(parse({ t: 'say', n: 1, admin: true })).toEqual({ t: 'say', n: 1 })
  })
})

describe('room codes', () => {
  test('are well formed and do not repeat', () => {
    const codes = Array.from({ length: 1000 }, newRoomCode)
    expect(codes.every((c) => roomFromPath(`/r/${c}`) === c)).toBe(true)
    expect(new Set(codes).size).toBe(1000)
  })

  test('a trailing slash is harmless', () => expect(roomFromPath('/r/abcdefgh2345/')).toBe('abcdefgh2345'))

  test.each(['/r/abcdefgh234', '/r/ABCDEFGH2345', '/r/abcdefgh2345x', '/r/abcdefgh2345/x', '/', '/r/'])(
    'rejects %s', (path) => expect(roomFromPath(path)).toBeNull())
})

test('the headband can be left off', () => {
  const bare = { ...outfit, band: item(NO_BAND) }
  expect(parseClientMsg(JSON.stringify({ t: 'wear', area: 'yoga', outfit: bare }))).toEqual({ t: 'wear', area: 'yoga', outfit: bare })
})

test('an outfit saved before trousers could be chosen keeps everything else', () => {
  const { bottom: _, ...old } = outfit
  expect(parseOutfit(old, 'gym')).toEqual({ ...old, bottom: PLAIN_BOTTOM })
})
