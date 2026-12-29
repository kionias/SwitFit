import { DurableObject } from 'cloudflare:workers'
import { type Act, type Ball, type HallArea, type MoveAct, POOL_SEATS, REACH, SEATS, SPOTS, type SwimAct, TRACKS, ballAt, freeSpot, inUse, isHall, joinSwim, sample, spawn, startDive, startMove, startSwim, startUse, throwBall, withGear } from '../shared/motion'
import { CAPACITY, type ClientMsg, type ErrorCode, type Player, type ServerMsg, parseClientMsg } from '../shared/protocol'

/** Lives in the socket attachment, so it survives hibernation and disappears with the connection. */
type Info = { joinedAt: number; clientId?: string; player?: Player }
type Member = { ws: WebSocket; info: Info & { clientId: string; player: Player } }

const SWEEP_MS = 30_000
// Longer than the client's own limit; hidden tabs ping only about once a minute.
const SILENT_MS = 150_000
const RATE_WINDOW_MS = 10_000
const RATE_LIMIT = 20
const FLOOD_LIMIT = 60
const BALL_SPOT = { x: -8.9, z: -2.2 }
const REST: Ball = { from: BALL_SPOT, to: BALL_SPOT, t0: 0 }

export class Room extends DurableObject<Cloudflare.Env> {
  private rates = new WeakMap<WebSocket, { since: number; count: number }>()

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env)
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  async fetch(): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair()
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ joinedAt: Date.now() } satisfies Info)
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + SWEEP_MS)
    return new Response(null, { status: 101, webSocket: client })
  }

  webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    const count = this.countMessage(ws)
    if (count > FLOOD_LIMIT) return this.drop(ws, 1008, 'too many messages')
    if (count > RATE_LIMIT) return
    const msg = parseClientMsg(raw)
    if (!msg) return this.fail(ws, 'bad-request')
    if (msg.t === 'time') return this.send(ws, { t: 'time', c: msg.c, now: Date.now() })
    const info: Info | null = ws.deserializeAttachment()
    if (!info) return
    if (msg.t === 'join') return info.player ? this.fail(ws, 'bad-request') : this.join(ws, info, msg)
    if (!info.player) return this.fail(ws, 'bad-request')
    if (msg.t === 'say') return this.broadcast({ ...msg, id: info.player.id })
    const member = info as Member['info']
    if (msg.t === 'look') {
      this.update(ws, member, { look: msg.look })
      return this.broadcast({ t: 'look', id: info.player.id, look: msg.look })
    }
    if (msg.t === 'wear') {
      this.update(ws, member, { wear: { ...info.player.wear, [msg.area]: msg.outfit } })
      return this.broadcast({ t: 'wear', id: info.player.id, area: msg.area, outfit: msg.outfit })
    }
    if (msg.t === 'go') {
      const { area } = msg
      const there = this.members().filter((m) => m.ws !== ws && m.info.player.area === area).length
      const act = spawn(area, there, Date.now())
      this.letGo(info.player)
      this.update(ws, member, { area, act })
      return this.broadcast({ t: 'went', id: info.player.id, area, act })
    }
    if (msg.t === 'grab' || msg.t === 'throw') return this.play(ws, member, msg)
    this.act(ws, member, msg)
  }

  webSocketClose(ws: WebSocket) {
    this.drop(ws, 1000)
  }

  webSocketError(ws: WebSocket) {
    this.drop(ws, 1011)
  }

  async alarm() {
    const now = Date.now()
    for (const ws of this.ctx.getWebSockets()) {
      const info: Info | null = ws.deserializeAttachment()
      // Pings do not keep a socket that never joined.
      const pinged = info?.player ? this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() : undefined
      const lastSeen = pinged ?? info?.joinedAt ?? 0
      if (now - lastSeen > SILENT_MS) this.drop(ws, 1001, 'silent')
    }
    if (this.ctx.getWebSockets().some((ws) => ws.deserializeAttachment())) await this.ctx.storage.setAlarm(now + SWEEP_MS)
  }

  private join(ws: WebSocket, info: Info, msg: Extract<ClientMsg, { t: 'join' }>) {
    for (const m of this.members()) if (m.info.clientId === msg.clientId) this.drop(m.ws, 4002, 'replaced')
    const others = this.members()
    if (others.length >= CAPACITY) {
      this.fail(ws, 'room-full')
      return this.drop(ws, 4001, 'room full')
    }
    const now = Date.now()
    const there = others.filter((m) => m.info.player.area === 'plaza').length
    const player: Player = {
      id: crypto.randomUUID(), name: msg.name, look: msg.look, area: 'plaza', act: spawn('plaza', there, now),
    }
    ws.serializeAttachment({ ...info, clientId: msg.clientId, player } satisfies Info)
    // Whoever held it may have vanished without a close event.
    const { ball } = this
    if ('holder' in ball && !others.some((m) => m.info.player.id === ball.holder)) this.setBall(REST)
    this.send(ws, { t: 'welcome', id: player.id, now, players: [...others.map((m) => m.info.player), player], ball: this.ball })
    const joined = JSON.stringify({ t: 'joined', player } satisfies ServerMsg)
    for (const m of others) this.send(m.ws, joined)
  }

  private act(ws: WebSocket, info: Member['info'], msg: Extract<ClientMsg, { t: 'move' | 'use' | 'swim' | 'with' | 'gear' }>) {
    const now = Date.now()
    const { player } = info
    const walkable = player.area === 'plaza' || player.area === 'pool' || isHall(player.area)
    if (msg.t === 'move' ? !walkable : msg.t !== 'use' && player.area !== 'pool') return this.fail(ws, 'wrong-place')
    let act: Act
    if (msg.t === 'use') {
      const seats = player.area === 'plaza' ? SEATS : player.area === 'pool' ? POOL_SEATS : null
      if (!isHall(player.area) && !(seats && msg.n < seats.length)) return this.fail(ws, 'wrong-place')
      const spot = this.spotFor(player, msg.n, now)
      if (!spot) return this.fail(ws, 'busy')
      act = startUse(player.act, player.area as HallArea | 'plaza' | 'pool', msg.n, spot, now)
    } else if (msg.t === 'move') {
      act = startMove(player.act, msg.to, now, player.area)
    } else if (msg.t === 'gear') {
      act = withGear(player.act, msg.gear, msg.on, now)
    } else if (msg.t === 'swim') {
      const stay = player.act.k === 'swim' && player.act.lane === msg.lane
      const track = stay ? (player.act as SwimAct).track : this.freeTrack(msg.lane, 2, player.id)
      if (track === undefined) return this.fail(ws, 'lane-full')
      act = (msg.dive ? startDive : startSwim)(player.act, msg.lane, track, msg.stroke, now)
    } else {
      const friend = this.members().find((m) => m.info.player.id === msg.id)?.info.player
      if (!friend || friend.id === player.id || friend.act.k !== 'swim') return this.fail(ws, 'not-swimming')
      const track = this.freeTrack(friend.act.lane, friend.act.track, player.id)
      if (track === undefined) return this.fail(ws, 'lane-full')
      act = joinSwim(player.act, friend.act, track, now)
    }
    // Swimming and holding a board both need the hands.
    if (act.k === 'swim' || act.board) this.letGo(player)
    this.update(ws, info, { act })
    this.broadcast({ t: 'act', id: player.id, act })
  }

  /** Machine or seat `n` if nobody else is on it, or for yoga my own mat, else the nearest free one. */
  private spotFor({ id, area, act }: Player, n: number, now: number) {
    const taken = this.members().map((m) => m.info.player)
      .filter((p) => p.id !== id && p.area === area && inUse(p.act) !== undefined)
      .map((p) => (p.act as MoveAct).to)
    if (area !== 'yoga') {
      const spot = (area === 'gym' ? SPOTS : area === 'pool' ? POOL_SEATS : SEATS)[n]
      return taken.some((t) => t.x === spot.x && t.z === spot.z) ? undefined : spot
    }
    return inUse(act) !== undefined ? (act as MoveAct).to : freeSpot(sample(act, now), taken)
  }

  private play(ws: WebSocket, info: Member['info'], msg: Extract<ClientMsg, { t: 'grab' | 'throw' }>) {
    const { player } = info
    if (player.area !== 'pool') return this.fail(ws, 'wrong-place')
    const now = Date.now()
    const { ball } = this
    const pose = sample(player.act, now)
    if (msg.t === 'throw') {
      if ('holder' in ball && ball.holder === player.id) return this.setBall(throwBall({ x: pose.x, z: pose.z }, msg.to, now))
      return this.fail(ws, 'too-far')
    }
    const at = 'holder' in ball ? null : ballAt(ball, now)
    if (!at || player.act.k === 'swim' || Math.hypot(at.x - pose.x, at.z - pose.z) > REACH) return this.fail(ws, 'too-far')
    if (player.act.board) {
      const act = withGear(player.act, 'board', false, now)
      this.update(ws, info, { act })
      this.broadcast({ t: 'act', id: player.id, act })
    }
    this.setBall({ holder: player.id })
  }

  /** Stored, because a sleeping server forgets its memory while people keep playing. */
  private get ball(): Ball {
    return this.ctx.storage.kv.get<Ball>('ball') ?? REST
  }

  private setBall(ball: Ball) {
    this.ctx.storage.kv.put('ball', ball)
    this.broadcast({ t: 'ball', ball })
  }

  private letGo(player: Player) {
    const { ball } = this
    if (!('holder' in ball) || ball.holder !== player.id) return
    const now = Date.now()
    const { x, z } = sample(player.act, now)
    this.setBall(throwBall({ x, z }, { x, z }, now))
  }

  private update(ws: WebSocket, info: Member['info'], change: Partial<Player>) {
    ws.serializeAttachment({ ...info, player: { ...info.player, ...change } } satisfies Info)
  }

  /** The free track closest to `near`; lower tracks win ties. */
  private freeTrack(lane: number, near: number, selfId: string): number | undefined {
    const used = this.members()
      .map((m) => m.info.player)
      .filter((p) => p.id !== selfId && p.act.k === 'swim' && p.act.lane === lane)
      .map((p) => (p.act as SwimAct).track)
    return Array.from({ length: TRACKS }, (_, i) => i)
      .filter((t) => !used.includes(t))
      .sort((a, b) => Math.abs(a - near) - Math.abs(b - near) || a - b)[0]
  }

  private members(): Member[] {
    return this.ctx.getWebSockets()
      .map((ws) => ({ ws, info: ws.deserializeAttachment() as Info | null }))
      .filter((m): m is Member => !!m.info?.player)
  }

  /** Clearing the attachment first makes every later close event for this socket a no-op. */
  private drop(ws: WebSocket, code: number, reason = '') {
    const info: Info | null = ws.deserializeAttachment()
    ws.serializeAttachment(null)
    try {
      ws.close(code, reason)
    } catch {
      // Already closed.
    }
    if (!info?.player) return
    this.letGo(info.player)
    this.broadcast({ t: 'left', id: info.player.id })
  }

  private countMessage(ws: WebSocket): number {
    const now = Date.now()
    let rate = this.rates.get(ws)
    if (!rate || now - rate.since > RATE_WINDOW_MS) this.rates.set(ws, (rate = { since: now, count: 0 }))
    return ++rate.count
  }

  private fail(ws: WebSocket, code: ErrorCode) {
    this.send(ws, { t: 'error', code })
  }

  private broadcast(msg: ServerMsg) {
    // Written out once, not once per friend.
    const text = JSON.stringify(msg)
    for (const m of this.members()) this.send(m.ws, text)
  }

  private send(ws: WebSocket, msg: ServerMsg | string) {
    try {
      ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg))
    } catch {
      // The close handler removes this socket.
    }
  }
}
