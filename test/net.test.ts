import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Act, Area, Ball, SwimAct } from '../shared/motion'
import type { Look, Outfit, Player, ServerMsg } from '../shared/protocol'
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
const item = { style: 0, color: '#112233' }
const LOOK: Look = { gender: 'f', suit: item, cap: item, goggles: item, fins: { color: '#c62f9b', tip: '#ffffff' } }
const BALL: Ball = { from: { x: 1, z: 1 }, to: { x: 1, z: 1 }, t0: 0 }
const person = (id: string, act: Act = stand, area: Area = 'plaza'): Player => ({ id, name: id, look: LOOK, area, act })

let state: RoomState
let ended: [Act, number][]
let conn: ReturnType<typeof connectRoom>
const welcome = (...players: Player[]) => last().get({ t: 'welcome', id: 'me', now: Date.now(), players: [person('me'), ...players], ball: BALL })

beforeEach(() => {
  vi.useFakeTimers({ now: 1_000_000 })
  vi.stubGlobal('WebSocket', FakeSocket)
  FakeSocket.all = []
  ended = []
  conn = connectRoom({
    url: 'wss://pool.test/socket?room=x', name: '민지', look: LOOK, clientId: 'c',
    onState: (s) => { state = s }, onActEnd: (a, until) => ended.push([a, until]),
  })
})
afterEach(() => { conn.close(); vi.useRealTimers(); vi.unstubAllGlobals() })

test('joins and mirrors who is in the pool', () => {
  last().open()
  expect(last().sent[0]).toEqual({ t: 'join', name: '민지', look: LOOK, clientId: 'c' })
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
  last().get({ t: 'welcome', id: 'me', now: 1_300_000, players: [person('me')], ball: BALL })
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

test('a dropped swimmer returns to the pool, lane, and stroke once', () => {
  last().open()
  welcome()
  last().get({ t: 'went', id: 'me', area: 'pool', act: stand })
  last().get({ t: 'act', id: 'me', act: swim })
  last().end(1006)
  vi.advanceTimersByTime(1000)
  last().open()
  welcome()
  expect(last().sent.filter((m) => m.t === 'swim' || m.t === 'go')).toEqual([{ t: 'go', area: 'pool' }, { t: 'swim', lane: 3, stroke: 'back' }])
})

test('a second drop before the server answers still brings the swimmer back', () => {
  last().open()
  welcome()
  last().get({ t: 'went', id: 'me', area: 'pool', act: stand })
  last().get({ t: 'act', id: 'me', act: { ...swim, fins: true } })
  for (let i = 0; i < 2; i++) {
    last().end(1006)
    vi.advanceTimersByTime(5000)
    last().open()
    welcome()
  }
  expect(last().sent.filter((m) => m.t !== 'join' && m.t !== 'time')).toEqual([
    { t: 'go', area: 'pool' }, { t: 'gear', gear: 'fins', on: true }, { t: 'swim', lane: 3, stroke: 'back' },
  ])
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

test('friends changing place or clothes are mirrored', () => {
  last().open()
  welcome(person('a'))
  const look: Look = { ...LOOK, cap: { style: 2, color: '#ffffff' } }
  last().get({ t: 'went', id: 'a', area: 'shower', act: stand })
  last().get({ t: 'look', id: 'a', look })
  expect(state.players.get('a')).toMatchObject({ area: 'shower', look })
})

test('the ball is mirrored', () => {
  last().open()
  welcome(person('a'))
  expect(state.ball).toEqual(BALL)
  last().get({ t: 'ball', ball: { holder: 'a' } })
  expect(state.ball).toEqual({ holder: 'a' })
})

test('a dropped swimmer gets the gear back', () => {
  last().open()
  welcome()
  last().get({ t: 'went', id: 'me', area: 'pool', act: stand })
  last().get({ t: 'act', id: 'me', act: { ...swim, board: true, fins: true } })
  last().end(1006)
  vi.advanceTimersByTime(1000)
  last().open()
  welcome()
  expect(last().sent.map((m) => m.t).filter((t) => ['go', 'gear', 'swim'].includes(t))).toEqual(['go', 'gear', 'gear', 'swim'])
})

test('leaving the pool ends the swim', () => {
  last().open()
  welcome()
  last().get({ t: 'act', id: 'me', act: swim })
  last().get({ t: 'went', id: 'me', area: 'plaza', act: { ...stand, t0: 900 } })
  expect(ended.at(-1)).toEqual([swim, 900])
})

test('the outfit chosen in the locker room survives a reconnect', () => {
  last().open()
  welcome()
  const look: Look = { ...LOOK, suit: { style: 1, color: '#abcdef' } }
  conn.send({ t: 'look', look })
  last().end(1006)
  vi.advanceTimersByTime(1000)
  last().open()
  expect(last().sent[0].look).toEqual(look)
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

test('typed greetings stay a little longer, to be read', () => {
  last().open()
  welcome(person('a'))
  last().get({ t: 'say', id: 'a', text: '이따 요가 같이 할래?' })
  expect(state.sayings.get('a')).toBe('이따 요가 같이 할래?')
  vi.advanceTimersByTime(6_900)
  expect(state.sayings.size).toBe(1)
  vi.advanceTimersByTime(100)
  expect(state.sayings.size).toBe(0)
})

test('closing leaves nothing running', () => {
  last().open()
  welcome()
  conn.close()
  expect(vi.getTimerCount()).toBe(0)
  expect(FakeSocket.all).toHaveLength(1)
})

test('someone training returns to the same room, clothes, and machine after a drop', () => {
  const outfit: Outfit = { top: item, bottom: item, feet: item, band: item }
  last().open()
  welcome()
  conn.send({ t: 'wear', area: 'gym', outfit })
  last().get({ t: 'wear', id: 'me', area: 'gym', outfit })
  expect(state.players.get('me')!.wear).toEqual({ gym: outfit })
  const act: Act = { k: 'move', from: { x: 0, z: 0 }, to: { x: 1, z: 1 }, t0: 5, room: 'gym', use: 7 }
  last().get({ t: 'went', id: 'me', area: 'gym', act: { ...act, use: undefined } })
  last().get({ t: 'act', id: 'me', act })
  for (let i = 0; i < 2; i++) {
    last().end(1006)
    vi.advanceTimersByTime(1000)
    last().open()
    welcome()
    expect(last().sent.filter((m) => ['wear', 'go', 'use'].includes(m.t))).toEqual([{ t: 'wear', area: 'gym', outfit }, { t: 'go', area: 'gym' }, { t: 'use', n: 7 }])
  }
})
