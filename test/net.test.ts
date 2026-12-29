import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Act, SwimAct } from '../shared/motion'
import type { Player, ServerMsg } from '../shared/protocol'
import { type RoomState, connectRoom } from '../src/net'

class FakeSocket {
  static all: FakeSocket[] = []
  static OPEN = 1
  readyState = 0
  sent: any[] = []
  onopen?: () => void
  onmessage?: (e: { data: string }) => void
  onclose?: (e: { code: number }) => void
  constructor(readonly url: string) { FakeSocket.all.push(this) }
  send(s: string) { this.sent.push(s === 'ping' ? 'ping' : JSON.parse(s)) }
  close() { this.end(1000) }
  open() { this.readyState = 1; this.onopen?.() }
  get(m: ServerMsg) { this.onmessage?.({ data: JSON.stringify(m) }) }
  end(code: number) { if (this.readyState === 3) return; this.readyState = 3; this.onclose?.({ code }) }
}
const last = () => FakeSocket.all.at(-1)!
const stand: Act = { k: 'move', from: { x: 0, z: 0 }, to: { x: 0, z: 0 }, t0: 0 }
const swim: SwimAct = { k: 'swim', from: { x: 0, z: 0 }, lane: 3, track: 2, stroke: 'back', z0: 0, dir: 1, t0: 5, enterMs: 0 }
const person = (id: string, act: Act = stand): Player => ({ id, name: id, look: { cap: 0, suit: 0 }, act })

let state: RoomState
let ended: [Act, number][]
let conn: ReturnType<typeof connectRoom>
const welcome = (...players: Player[]) => last().get({ t: 'welcome', id: 'me', now: Date.now(), players: [person('me'), ...players] })

beforeEach(() => {
  vi.useFakeTimers({ now: 1_000_000 })
  vi.stubGlobal('WebSocket', FakeSocket)
  FakeSocket.all = []
  ended = []
  conn = connectRoom({
    url: 'wss://pool.test/socket?room=x', name: '민지', look: { cap: 1, suit: 2 }, clientId: 'c',
    onState: (s) => { state = s }, onActEnd: (a, until) => ended.push([a, until]),
  })
})
afterEach(() => { conn.close(); vi.useRealTimers(); vi.unstubAllGlobals() })

test('joins and mirrors who is in the pool', () => {
  last().open()
  expect(last().sent[0]).toEqual({ t: 'join', name: '민지', look: { cap: 1, suit: 2 }, clientId: 'c' })
  welcome(person('a'))
  expect(state).toMatchObject({ status: 'open', selfId: 'me' })
  last().get({ t: 'joined', player: person('b') })
  last().get({ t: 'left', id: 'a' })
  last().get({ t: 'act', id: 'b', act: swim })
  expect([...state.players.keys()]).toEqual(['me', 'b'])
  expect(state.players.get('b')!.act).toEqual(swim)
})

test('corrects a device clock that is five minutes off', () => {
  last().open()
  last().get({ t: 'welcome', id: 'me', now: 1_300_000, players: [person('me')] })
  const { c } = last().sent.find((m) => m.t === 'time')
  vi.advanceTimersByTime(200)
  last().get({ t: 'time', c, now: 1_300_100 })
  expect(conn.now()).toBe(1_300_200)
})

test('backs off up to fifteen seconds between attempts', () => {
  for (const wait of [1, 2, 4, 8, 15, 15]) {
    const n = FakeSocket.all.length
    last().end(1006)
    expect(state.status).toBe('reconnecting')
    vi.advanceTimersByTime(wait * 1000 - 1)
    expect(FakeSocket.all).toHaveLength(n)
    vi.advanceTimersByTime(1)
    expect(FakeSocket.all).toHaveLength(n + 1)
  }
})

test('waking up retries at once', () => {
  last().end(1006)
  conn.wake()
  expect(FakeSocket.all).toHaveLength(2)
  vi.advanceTimersByTime(30_000)
  expect(FakeSocket.all).toHaveLength(2)
})

test.each([[4001, 'full'], [4002, 'replaced']] as const)('close code %i ends as %s without retrying', (code, status) => {
  last().open()
  last().end(code)
  vi.advanceTimersByTime(60_000)
  expect(state.status).toBe(status)
  expect(FakeSocket.all).toHaveLength(1)
})

test('a dropped swimmer resumes the same lane and stroke once', () => {
  last().open()
  welcome()
  last().get({ t: 'act', id: 'me', act: swim })
  last().end(1006)
  vi.advanceTimersByTime(1000)
  last().open()
  welcome()
  expect(last().sent.filter((m) => m.t === 'swim')).toEqual([{ t: 'swim', lane: 3, stroke: 'back' }])
})

test('someone who was resting does not start swimming after a drop', () => {
  last().open()
  welcome()
  last().get({ t: 'act', id: 'me', act: swim })
  last().get({ t: 'act', id: 'me', act: stand })
  last().end(1006)
  vi.advanceTimersByTime(1000)
  last().open()
  welcome()
  expect(last().sent.some((m) => m.t === 'swim')).toBe(false)
})

test('reports my finished acts, ending a dropped one when the server was last heard', () => {
  last().open()
  welcome()
  last().get({ t: 'act', id: 'me', act: swim })
  const heard = Date.now()
  vi.advanceTimersByTime(8_000)
  last().end(1006)
  expect(ended).toEqual([[stand, swim.t0], [swim, heard]])
})

test('pings, and treats 90 silent seconds as a lost connection', () => {
  last().open()
  welcome()
  vi.advanceTimersByTime(20_000)
  expect(last().sent).toContain('ping')
  vi.advanceTimersByTime(69_000)
  expect(FakeSocket.all).toHaveLength(1)
  vi.advanceTimersByTime(8_000)
  expect(FakeSocket.all).toHaveLength(2)
})

test('a hidden tab whose timers fire once a minute stays connected', () => {
  last().open()
  welcome()
  for (let minute = 0; minute < 12; minute++) {
    vi.setSystemTime(Date.now() + 55_000)
    vi.advanceTimersByTime(5_000)
    if (last().sent.at(-1) === 'ping') last().onmessage?.({ data: 'pong' })
  }
  expect(FakeSocket.all).toHaveLength(1)
})

test('time asleep is not connected time', () => {
  last().open()
  welcome()
  const heard = Date.now()
  vi.setSystemTime(heard + 10_000)
  expect(conn.connectedUntil()).toBe(heard + 10_000)
  vi.setSystemTime(heard + 8 * 3_600_000)
  expect(conn.connectedUntil()).toBe(heard + 25_000)
})

test('waking after a long sleep reconnects at once', () => {
  last().open()
  welcome()
  vi.setSystemTime(Date.now() + 600_000)
  conn.wake()
  expect(FakeSocket.all).toHaveLength(2)
})

test('greetings disappear after four seconds', () => {
  last().open()
  welcome(person('a'))
  last().get({ t: 'say', id: 'a', n: 4 })
  expect(state.sayings.get('a')).toBe(4)
  vi.advanceTimersByTime(4_000)
  expect(state.sayings.size).toBe(0)
})

test('closing leaves nothing running', () => {
  last().open()
  welcome()
  conn.close()
  expect(vi.getTimerCount()).toBe(0)
  expect(FakeSocket.all).toHaveLength(1)
})
