import { evictDurableObject, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test'
import { env, exports } from 'cloudflare:workers'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { type SwimAct, sample } from '../../shared/motion'
import { CAPACITY, type ClientMsg, type Player, type ServerMsg, newRoomCode } from '../../shared/protocol'

let room: string
let friends: Friend[]
beforeEach(() => { room = newRoomCode(); friends = [] })
afterEach(() => friends.forEach((f) => f.ws.close()))

type Of<T extends ServerMsg['t']> = Extract<ServerMsg, { t: T }>

class Friend {
  log: ServerMsg[] = []
  closed: number | null = null
  id = ''
  players: Player[] = []
  constructor(readonly ws: WebSocket, readonly clientId: string) {
    ws.addEventListener('message', (e) => { if (e.data !== 'pong') this.log.push(JSON.parse(e.data as string)) })
    ws.addEventListener('close', (e) => { this.closed = e.code })
    ws.accept()
  }
  send(m: ClientMsg) { this.ws.send(JSON.stringify(m)) }
  all<T extends ServerMsg['t']>(t: T) { return this.log.filter((m): m is Of<T> => m.t === t) }
  async next<T extends ServerMsg['t']>(t: T, ok: (m: Of<T>) => boolean = () => true): Promise<Of<T>> {
    return until(() => this.all(t).find(ok))
  }
  /** Everything sent before this call has been handled once it resolves. */
  async settled() {
    const c = Math.random()
    this.send({ t: 'time', c })
    await this.next('time', (m) => m.c === c)
  }
  async swim(lane: number) {
    this.send({ t: 'swim', lane, stroke: 'free' })
    return (await this.next('act', (m) => m.id === this.id && m.act.k === 'swim' && m.act.lane === lane)).act as SwimAct
  }
}

async function until<T>(read: () => T | undefined | null | false): Promise<T> {
  for (let i = 0; i < 400; i++) {
    const v = read()
    if (v) return v
    await new Promise((r) => setTimeout(r, 5))
  }
  throw new Error('timed out waiting for a message')
}

async function connect(code = room, clientId: string = crypto.randomUUID()) {
  const res = await exports.default.fetch(`https://pool.test/socket?room=${code}`, {
    headers: { Upgrade: 'websocket', Origin: 'https://pool.test' },
  })
  const f = new Friend(res.webSocket!, clientId)
  friends.push(f)
  return f
}
const joinMsg = (f: Friend, name = '민지'): ClientMsg => ({ t: 'join', name, look: { cap: 1, suit: 2 }, clientId: f.clientId })
async function enter(code = room, clientId?: string) {
  const f = await connect(code, clientId)
  f.send(joinMsg(f))
  const w = await f.next('welcome')
  f.id = w.id
  f.players = w.players
  return f
}
const stub = () => env.ROOM.getByName(room)

describe('joining', () => {
  test('a late friend sees the swim already in progress', async () => {
    const a = await enter()
    const act = await a.swim(3)
    const b = await enter()
    expect(b.players.find((p) => p.id === a.id)?.act).toEqual(act)
    expect(b.players).toHaveLength(2)
    expect((await a.next('joined')).player).toMatchObject({ id: b.id, name: '민지' })
  })

  test('rooms are isolated', async () => {
    const a = await enter()
    const other = await enter(newRoomCode())
    expect(other.players).toHaveLength(1)
    await a.swim(0)
    await other.settled()
    expect(other.all('act')).toHaveLength(0)
    expect(other.all('joined')).toHaveLength(0)
  })

  test('nothing but joining works before joining', async () => {
    const f = await connect()
    f.send({ t: 'swim', lane: 0, stroke: 'free' })
    expect((await f.next('error')).code).toBe('bad-request')
  })

  test('the thirty-first friend is turned away until someone leaves', async () => {
    const all = await Promise.all(Array.from({ length: CAPACITY }, () => enter()))
    const late = await connect()
    late.send(joinMsg(late))
    expect((await late.next('error')).code).toBe('room-full')
    expect(await until(() => late.closed)).toBe(4001)
    all[0].ws.close(1000)
    await all[1].next('left')
    expect((await enter()).players).toHaveLength(CAPACITY)
  })

  test('reconnecting replaces the old connection without a ghost', async () => {
    const watcher = await enter()
    const old = await enter()
    const again = await enter(room, old.clientId)
    expect(await until(() => old.closed)).toBe(4002)
    expect(again.players).toHaveLength(2)
    await watcher.settled()
    expect(watcher.all('left')).toEqual([{ t: 'left', id: old.id }])
  })

  test('the private client id is never sent to anyone', async () => {
    const a = await enter()
    const b = await enter()
    await a.swim(1)
    await b.settled()
    const seen = JSON.stringify([a.log, b.log])
    expect(seen).not.toContain(a.clientId)
    expect(seen).not.toContain(b.clientId)
  })
})

describe('swimming', () => {
  test('a lane holds five swimmers on separate tracks', async () => {
    const six = await Promise.all(Array.from({ length: 6 }, () => enter()))
    const tracks = []
    for (const f of six.slice(0, 5)) tracks.push((await f.swim(2)).track)
    expect(tracks).toEqual([2, 1, 3, 0, 4])
    six[5].send({ t: 'swim', lane: 2, stroke: 'free' })
    expect((await six[5].next('error')).code).toBe('lane-full')
    expect(six[5].all('act').filter((m) => m.id === six[5].id)).toHaveLength(0)
  })

  test('changing stroke keeps the track even in a full lane', async () => {
    const five = await Promise.all(Array.from({ length: 5 }, () => enter()))
    for (const f of five) await f.swim(0)
    five[3].send({ t: 'swim', lane: 0, stroke: 'fly' })
    const { act } = await five[3].next('act', (m) => m.act.k === 'swim' && m.act.stroke === 'fly')
    expect(act).toMatchObject({ track: 0 })
  })

  test('side by side means same lane, next track, same rhythm', async () => {
    const a = await enter()
    const b = await enter()
    const lead = await a.swim(4)
    b.send({ t: 'with', id: a.id })
    const mine = (await b.next('act', (m) => m.id === b.id)).act as SwimAct
    expect(mine.lane).toBe(4)
    expect(Math.abs(mine.track - lead.track)).toBe(1)
    const later = mine.t0 + mine.enterMs + 12_345
    expect(sample(mine, later).z).toBeCloseTo(sample(lead, later).z, 2)
  })

  test('cannot swim along with someone on the deck, a stranger, or oneself', async () => {
    const a = await enter()
    const b = await enter()
    for (const id of [a.id, 'nobody', b.id]) b.send({ t: 'with', id })
    await b.settled()
    expect(b.all('error').map((m) => m.code)).toEqual(['not-swimming', 'not-swimming', 'not-swimming'])
  })

  test('greetings reach everyone with the sender attached', async () => {
    const a = await enter()
    const b = await enter()
    a.send({ t: 'say', n: 4 })
    expect(await b.next('say')).toEqual({ t: 'say', id: a.id, n: 4 })
  })
})

describe('robustness', () => {
  test('messages beyond the limit are not relayed, and flooding disconnects', async () => {
    const a = await enter()
    const b = await enter()
    for (let i = 0; i < 30; i++) a.send({ t: 'say', n: 0 })
    await b.settled()
    await b.settled()
    expect(b.all('say').length).toBeGreaterThan(10)
    expect(b.all('say').length).toBeLessThan(21)
    for (let i = 0; i < 40; i++) a.send({ t: 'say', n: 0 })
    expect(await until(() => a.closed)).toBe(1008)
    expect((await b.next('left')).id).toBe(a.id)
  })

  test('friends survive the room being unloaded from memory', async () => {
    const a = await enter()
    const act = await a.swim(5)
    await evictDurableObject(stub())
    const b = await enter()
    expect(b.players.find((p) => p.id === a.id)?.act).toEqual(act)
    await b.swim(1)
    expect((await a.next('act', (m) => m.id === b.id)).act).toMatchObject({ lane: 1 })
  })

  test('answers ping without waking the room logic', async () => {
    const a = await enter()
    const pong = new Promise((r) => a.ws.addEventListener('message', (e) => e.data === 'pong' && r('pong')))
    a.ws.send('ping')
    expect(await pong).toBe('pong')
  })

  test('a silent connection is swept away, live ones stay', async () => {
    const gone = await enter()
    const here = await enter()
    await runInDurableObject(stub(), (_, state) => {
      for (const ws of state.getWebSockets()) {
        const info = ws.deserializeAttachment()
        if (info.player.id === gone.id) ws.serializeAttachment({ ...info, joinedAt: Date.now() - 151_000 })
      }
    })
    expect(await runDurableObjectAlarm(stub())).toBe(true)
    expect((await here.next('left')).id).toBe(gone.id)
    await here.settled()
    expect(here.all('left')).toHaveLength(1)
    expect((await enter()).players).toHaveLength(2)
  })

  test('a connection that only pings and never joins is swept away', async () => {
    const lurker = await connect()
    const here = await enter()
    const pong = new Promise((r) => lurker.ws.addEventListener('message', r))
    lurker.ws.send('ping')
    await pong
    await runInDurableObject(stub(), (_, state) => {
      for (const ws of state.getWebSockets()) {
        const info = ws.deserializeAttachment()
        if (!info.player) ws.serializeAttachment({ joinedAt: Date.now() - 151_000 })
      }
    })
    await runDurableObjectAlarm(stub())
    expect(await until(() => lurker.closed)).toBe(1001)
    expect(here.closed).toBeNull()
  })

  test('a friend whose tab pings once a minute is not swept', async () => {
    const slow = await enter()
    await runInDurableObject(stub(), (_, state) => {
      const [ws] = state.getWebSockets()
      ws.serializeAttachment({ ...ws.deserializeAttachment(), joinedAt: Date.now() - 100_000 })
    })
    await runDurableObjectAlarm(stub())
    await slow.settled()
    expect(slow.closed).toBeNull()
  })

  test('an empty room stops its timer', async () => {
    const a = await enter()
    a.ws.close(1000)
    await until(() => a.closed)
    await runDurableObjectAlarm(stub())
    expect(await runInDurableObject(stub(), (_, s) => s.storage.getAlarm())).toBeNull()
  })
})
