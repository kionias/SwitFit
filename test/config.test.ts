import { describe, expect, test } from 'vitest'
import { ROOM_CONFIG, resolveRoomForPath, resolveWorkerRoom } from '../shared/config'
import { isRoomCode, roomFromPath } from '../shared/protocol'

describe('ROOM_CONFIG', () => {
  test('uses single-room mode by default with a valid room code', () => {
    expect(ROOM_CONFIG.mode).toBe('single')
    expect(isRoomCode(ROOM_CONFIG.defaultRoomCode)).toBe(true)
  })
})

describe('resolveRoomForPath', () => {
  const single = { mode: 'single' as const, defaultRoomCode: 'switfitmain2' }
  const personal = { mode: 'personal' as const, defaultRoomCode: 'switfitmain2' }

  test('in single mode, root and valid /r/ paths all resolve to defaultRoomCode', () => {
    expect(resolveRoomForPath('/', roomFromPath, single)).toBe('switfitmain2')
    expect(resolveRoomForPath('/r/abcdefgh2345', roomFromPath, single)).toBe('switfitmain2')
    expect(resolveRoomForPath('/r/abcdefgh2345/', roomFromPath, single)).toBe('switfitmain2')
    expect(resolveRoomForPath('/unknown', roomFromPath, single)).toBeNull()
  })

  test('in personal mode, root has no room yet and /r/ paths resolve to their own room code', () => {
    expect(resolveRoomForPath('/', roomFromPath, personal)).toBeNull()
    expect(resolveRoomForPath('/r/abcdefgh2345', roomFromPath, personal)).toBe('abcdefgh2345')
    expect(resolveRoomForPath('/r/abcdefgh2345/', roomFromPath, personal)).toBe('abcdefgh2345')
    expect(resolveRoomForPath('/unknown', roomFromPath, personal)).toBeNull()
  })
})

describe('resolveWorkerRoom', () => {
  const single = { mode: 'single' as const, defaultRoomCode: 'switfitmain2' }
  const personal = { mode: 'personal' as const, defaultRoomCode: 'switfitmain2' }

  test('in single mode, routes every requested room to defaultRoomCode', () => {
    expect(resolveWorkerRoom('abcdefgh2345', single)).toBe('switfitmain2')
    expect(resolveWorkerRoom('zyxwvuts7654', single)).toBe('switfitmain2')
  })

  test('in personal mode, routes each requested room to itself', () => {
    expect(resolveWorkerRoom('abcdefgh2345', personal)).toBe('abcdefgh2345')
    expect(resolveWorkerRoom('zyxwvuts7654', personal)).toBe('zyxwvuts7654')
  })
})
