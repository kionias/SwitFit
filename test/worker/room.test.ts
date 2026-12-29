import { evictDurableObject, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test'
import { env, exports } from 'cloudflare:workers'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { type Area, type Ball, type MoveAct, POOL_SEATS, SEATS, SPOTS, type SwimAct, sample } from '../../shared/motion'
import { CAPACITY, type ClientMsg, type Look, type Outfit, type Player, type ServerMsg, newRoomCode } from '../../shared/protocol'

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
  ball?: Ball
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
const LOOK: Look = { gender: 'm', suit: { style: 0, color: '#112233' }, cap: { style: 1, color: '#445566' }, goggles: { style: 2, color: '#778899' }, fins: { color: '#c62f9b', tip: '#ffffff' } }
const joinMsg = (f: Friend, name = '민지'): ClientMsg => ({ t: 'join', name, look: LOOK, clientId: f.clientId })
/** Joins and walks straight to the pool, where most of these tests happen. */
async function enter(code = room, clientId?: string) {
  const f = await arrive(code, clientId)
  f.send({ t: 'go', area: 'pool' })
  await f.next('went', (m) => m.id === f.id)
  return f
}
async function visit(area: Area) {
  const f = await arrive()
  f.send({ t: 'go', area })
  await f.next('went', (m) => m.id === f.id)
  return f
}
async function arrive(code = room, clientId?: string) {
  const f = await connect(code, clientId)
  f.send(joinMsg(f))
  const w = await f.next('welcome')
  f.id = w.id
  f.players = w.players
  f.ball = w.ball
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

describe('moving between places', () => {
  test('everyone starts in the plaza and friends see where others go', async () => {
    const a = await arrive()
    const b = await arrive()
    expect(a.players[0].area).toBe('plaza')
    a.send({ t: 'go', area: 'locker' })
    expect(await b.next('went')).toMatchObject({ id: a.id, area: 'locker' })
    expect((await arrive()).players.find((p) => p.id === a.id)?.area).toBe('locker')
  })

  test('swimming only works in the pool', async () => {
    const a = await arrive()
    const b = await enter()
    await b.swim(1)
    a.send({ t: 'swim', lane: 0, stroke: 'free' })
    a.send({ t: 'with', id: b.id })
    await a.settled()
    expect(a.all('error').map((m) => m.code)).toEqual(['wrong-place', 'wrong-place'])
  })

  test('leaving the pool frees the lane', async () => {
    const six = await Promise.all(Array.from({ length: 6 }, () => enter()))
    for (const f of six.slice(0, 5)) await f.swim(2)
    six[0].send({ t: 'go', area: 'plaza' })
    await six[5].next('went', (m) => m.id === six[0].id && m.area === 'plaza')
    expect((await six[5].swim(2)).track).toBe(2)
  })

  test('walking in the plaza stays out of the fountain', async () => {
    const a = await arrive()
    a.send({ t: 'move', to: { x: 0, z: 0 } })
    const { act } = await a.next('act')
    expect(act.k === 'move' && act.plaza && Math.hypot(act.to.x, act.to.z)).toBeGreaterThan(3)
  })

  test('a new outfit reaches friends now and later', async () => {
    const a = await arrive()
    const b = await arrive()
    const look: Look = { ...LOOK, cap: { style: 2, color: '#abcdef' } }
    a.send({ t: 'look', look })
    expect(await b.next('look')).toEqual({ t: 'look', id: a.id, look })
    expect((await arrive()).players.find((p) => p.id === a.id)?.look).toEqual(look)
  })
})

describe('pool toys', () => {
  const BALL_SPOT = { x: -8.9, z: -2.2 }
  /** Puts the friend next to the ball without waiting for the walk. */
  const standAt = (f: Friend, p: { x: number; z: number }) => runInDurableObject(stub(), (_, s) => {
    for (const ws of s.getWebSockets()) {
      const info = ws.deserializeAttachment()
      if (info?.player?.id === f.id) ws.serializeAttachment({ ...info, player: { ...info.player, act: { k: 'move', from: p, to: p, t0: 0 } } })
    }
  })
  async function holder() {
    const a = await enter()
    await standAt(a, BALL_SPOT)
    a.send({ t: 'grab' })
    await a.next('ball', (m) => 'holder' in m.ball && m.ball.holder === a.id)
    return a
  }

  test('a kickboard shows on the swimmer and changes the swim', async () => {
    const a = await enter()
    const b = await enter()
    a.send({ t: 'gear', gear: 'board', on: true })
    expect((await b.next('act', (m) => m.id === a.id)).act.board).toBe(true)
    expect((await a.swim(1)).board).toBe(true)
  })

  test('fins can be worn while holding the ball', async () => {
    const a = await holder()
    a.send({ t: 'gear', gear: 'fins', on: true })
    expect((await a.next('act', (m) => m.id === a.id)).act.fins).toBe(true)
    await a.settled()
    expect(a.all('ball')).toHaveLength(1)
  })

  test('diving starts from the block and still assigns separate tracks', async () => {
    const [a, b] = [await enter(), await enter()]
    a.send({ t: 'swim', lane: 1, stroke: 'fly', dive: true })
    b.send({ t: 'swim', lane: 1, stroke: 'fly', dive: true })
    const read = async (f: Friend) => (await f.next('act', (m) => m.id === f.id)).act as SwimAct
    const acts = [await read(a), await read(b)]
    expect(acts.every((act) => act.dive)).toBe(true)
    expect(acts[0].track).not.toBe(acts[1].track)
  })

  test('the ball can only be picked up from nearby', async () => {
    const a = await enter()
    await standAt(a, { x: 9, z: 20 })
    a.send({ t: 'grab' })
    expect((await a.next('error')).code).toBe('too-far')
  })

  test('nobody can take it out of a friend\'s hands', async () => {
    const a = await holder()
    const b = await enter()
    await standAt(b, BALL_SPOT)
    b.send({ t: 'grab' })
    b.send({ t: 'throw', to: { x: 0, z: -3 } })
    await b.settled()
    expect(b.all('ball')).toEqual([])
    expect((await enter()).ball).toEqual({ holder: a.id })
  })

  test('a throw is seen by everyone and by late joiners', async () => {
    const a = await holder()
    const b = await enter()
    a.send({ t: 'throw', to: { x: -8.9, z: 3 } })
    const { ball } = await b.next('ball')
    expect(ball).toMatchObject({ to: { x: -8.9, z: 3 } })
    expect((await arrive()).ball).toEqual(ball)
  })

  test.each([
    ['leaves the site', (f: Friend) => f.ws.close()],
    ['leaves the pool', (f: Friend) => f.send({ t: 'go', area: 'plaza' })],
    ['starts swimming', (f: Friend) => f.send({ t: 'swim', lane: 0, stroke: 'free' })],
    ['takes a kickboard', (f: Friend) => f.send({ t: 'gear', gear: 'board', on: true })],
  ])('the ball is dropped when the holder %s', async (_, leave) => {
    const a = await holder()
    const b = await enter()
    leave(a)
    expect((await b.next('ball')).ball).toMatchObject({ to: BALL_SPOT })
  })

  test('the ball survives the server sleeping', async () => {
    const a = await holder()
    await evictDurableObject(stub())
    expect((await enter()).ball).toEqual({ holder: a.id })
  })
})

describe('the gym and the yoga room', () => {
  const OUTFIT: Outfit = { top: { style: 1, color: '#112233' }, bottom: { style: 2, color: '#334455' }, feet: { style: 2, color: '#445566' }, band: { style: 0, color: '#778899' } }
  const using = async (f: Friend, n: number) => {
    f.send({ t: 'use', n })
    return (await f.next('act', (m) => m.id === f.id && m.act.k === 'move' && m.act.use === n)).act as MoveAct
  }

  test('friends and late joiners see who trains where', async () => {
    const [a, b] = [await visit('gym'), await visit('gym')]
    const act = await using(a, 12)
    expect(act).toMatchObject({ room: 'gym', use: 12, to: SPOTS[12] })
    expect((await b.next('act', (m) => m.id === a.id)).act).toEqual(act)
    expect((await visit('gym')).players.find((p) => p.id === a.id)).toMatchObject({ area: 'gym', act })
  })

  test('a machine takes one person until that person leaves it', async () => {
    const [a, b] = [await visit('gym'), await visit('gym')]
    await using(a, 3)
    b.send({ t: 'use', n: 3 })
    expect((await b.next('error')).code).toBe('busy')
    a.send({ t: 'move', to: { x: 0, z: 8 } })
    await a.next('act', (m) => m.id === a.id && m.act.k === 'move' && m.act.use === undefined)
    expect((await using(b, 3)).to).toEqual(SPOTS[3])
  })

  test('leaving the gym or the site frees the machine', async () => {
    const [a, b, c] = [await visit('gym'), await visit('gym'), await visit('gym')]
    await using(a, 1)
    await using(b, 2)
    a.send({ t: 'go', area: 'plaza' })
    b.ws.close(1000)
    await c.next('left')
    await using(c, 1)
    await using(c, 2)
  })

  test('friends do the same yoga pose on mats of their own, and keep the mat for the next pose', async () => {
    const [a, b] = [await visit('yoga'), await visit('yoga')]
    const [mine, other] = [await using(a, 7), await using(b, 7)]
    expect(mine.to).not.toEqual(other.to)
    expect((await using(a, 8)).to).toEqual(mine.to)
  })

  test('thirty people all find a mat', async () => {
    const all = await Promise.all(Array.from({ length: CAPACITY }, () => visit('yoga')))
    const mats = []
    for (const f of all) mats.push(JSON.stringify((await using(f, 5)).to))
    expect(new Set(mats).size).toBe(CAPACITY)
  })

  test('machines and poses only work in their rooms, and swimming does not', async () => {
    const a = await arrive()
    for (const area of ['gym-locker', 'shower'] as const) {
      a.send({ t: 'go', area })
      a.send({ t: 'use', n: 0 })
    }
    a.send({ t: 'go', area: 'gym' })
    a.send({ t: 'swim', lane: 0, stroke: 'free' })
    a.send({ t: 'gear', gear: 'fins', on: true })
    await a.settled()
    expect(a.all('error').map((m) => m.code)).toEqual(Array(4).fill('wrong-place'))
  })

  test('clothes for each room reach friends now and later, next to the swimming outfit', async () => {
    const [a, b] = [await arrive(), await arrive()]
    a.send({ t: 'wear', area: 'gym', outfit: OUTFIT })
    expect(await b.next('wear')).toEqual({ t: 'wear', id: a.id, area: 'gym', outfit: OUTFIT })
    const yoga = { ...OUTFIT, feet: { style: 0, color: '#abcdef' } }
    a.send({ t: 'wear', area: 'yoga', outfit: yoga })
    await a.settled()
    expect((await arrive()).players.find((p) => p.id === a.id)).toMatchObject({ look: LOOK, wear: { gym: OUTFIT, yoga } })
  })

  test('the longest name with everything on survives the server sleeping', async () => {
    const f = await connect()
    f.send({ ...joinMsg(f), name: '🏊'.repeat(10) } as ClientMsg)
    f.id = (await f.next('welcome')).id
    for (const area of ['gym', 'yoga'] as const) f.send({ t: 'wear', area, outfit: OUTFIT })
    f.send({ t: 'go', area: 'gym' })
    await using(f, 29)
    await evictDurableObject(stub())
    expect((await arrive()).players.find((p) => p.id === f.id)).toMatchObject({ wear: { gym: OUTFIT, yoga: OUTFIT }, act: { use: 29 } })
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
    a.send({ t: 'say', text: '반가워 <b>!' })
    await until(() => b.all('say').length === 2)
    expect(b.all('say')[1]).toEqual({ t: 'say', id: a.id, text: '반가워 <b>!' })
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

describe('pool benches', () => {
  test('a seat holds one friend and there is none beyond the last', async () => {
    const [a, b] = [await arrive(), await arrive()]
    for (const p of [a, b]) {
      p.send({ t: 'go', area: 'pool' })
      await p.next('went', (m) => m.id === p.id)
    }
    a.send({ t: 'use', n: 4 })
    expect((await a.next('act', (m) => m.id === a.id && m.act.k === 'move' && m.act.use === 4)).act).toMatchObject({ to: { x: POOL_SEATS[4].x, z: POOL_SEATS[4].z } })
    b.send({ t: 'use', n: 4 })
    expect((await b.next('error')).code).toBe('busy')
    b.send({ t: 'use', n: POOL_SEATS.length })
    expect((await b.next('error', (m) => m.code !== 'busy')).code).toBe('wrong-place')
  })
})

describe('plaza benches', () => {
  test('a seat holds one friend and is free again once they walk off', async () => {
    const [a, b] = [await arrive(), await arrive()]
    a.send({ t: 'use', n: 4 })
    expect((await a.next('act', (m) => m.id === a.id && m.act.k === 'move' && m.act.use === 4)).act).toMatchObject({ plaza: true, to: { x: SEATS[4].x, z: SEATS[4].z } })
    b.send({ t: 'use', n: 4 })
    expect((await b.next('error')).code).toBe('busy')
    a.send({ t: 'move', to: { x: 0, z: 6 } })
    await a.next('act', (m) => m.id === a.id && m.act.k === 'move' && m.act.use === undefined)
    b.send({ t: 'use', n: 4 })
    await b.next('act', (m) => m.id === b.id && m.act.k === 'move' && m.act.use === 4)
  })
  test('there is no seat beyond the last one', async () => {
    const a = await arrive()
    a.send({ t: 'use', n: SEATS.length })
    expect((await a.next('error')).code).toBe('wrong-place')
  })
})
