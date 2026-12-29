import { DurableObject } from 'cloudflare:workers'
import { type Act, type SwimAct, TRACKS, joinSwim, startMove, startSwim } from '../shared/motion'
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
    if (msg.t === 'say') return this.broadcast({ t: 'say', id: info.player.id, n: msg.n })
    this.act(ws, info as Member['info'], msg)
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
    const spot = { x: -9.5, z: 2 + (others.length % 10) * 2 }
    const player: Player = {
      id: crypto.randomUUID(), name: msg.name, look: msg.look, act: { k: 'move', from: spot, to: spot, t0: now },
    }
    ws.serializeAttachment({ ...info, clientId: msg.clientId, player } satisfies Info)
    this.send(ws, { t: 'welcome', id: player.id, now, players: [...others.map((m) => m.info.player), player] })
    for (const m of others) this.send(m.ws, { t: 'joined', player })
  }

  private act(ws: WebSocket, info: Member['info'], msg: Extract<ClientMsg, { t: 'move' | 'swim' | 'with' }>) {
    const now = Date.now()
    const { player } = info
    let act: Act
    if (msg.t === 'move') {
      act = startMove(player.act, msg.to, now)
    } else if (msg.t === 'swim') {
      const stay = player.act.k === 'swim' && player.act.lane === msg.lane
      const track = stay ? (player.act as SwimAct).track : this.freeTrack(msg.lane, 2, player.id)
      if (track === undefined) return this.fail(ws, 'lane-full')
      act = startSwim(player.act, msg.lane, track, msg.stroke, now)
    } else {
      const friend = this.members().find((m) => m.info.player.id === msg.id)?.info.player
      if (!friend || friend.id === player.id || friend.act.k !== 'swim') return this.fail(ws, 'not-swimming')
      const track = this.freeTrack(friend.act.lane, friend.act.track, player.id)
      if (track === undefined) return this.fail(ws, 'lane-full')
      act = joinSwim(player.act, friend.act, track, now)
    }
    ws.serializeAttachment({ ...info, player: { ...player, act } } satisfies Info)
    this.broadcast({ t: 'act', id: player.id, act })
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
    if (info?.player) this.broadcast({ t: 'left', id: info.player.id })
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
    for (const m of this.members()) this.send(m.ws, msg)
  }

  private send(ws: WebSocket, msg: ServerMsg) {
    try {
      ws.send(JSON.stringify(msg))
    } catch {
      // The close handler removes this socket.
    }
  }
}
