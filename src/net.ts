import { type Act, type Ball, GEAR, type HallArea, inUse } from '../shared/motion'
import type { ClientMsg, ErrorCode, Look, Outfit, Player, ServerMsg } from '../shared/protocol'

export type RoomState = {
  status: 'connecting' | 'open' | 'reconnecting' | 'full' | 'replaced'
  selfId: string | null
  players: ReadonlyMap<string, Player>
  /** Player id to index in SAYINGS. */
  /** What each friend is saying: the number of a set greeting, or typed words. */
  sayings: ReadonlyMap<string, number | string>
  ball: Ball | null
  /** A new object for every error, so repeated errors are shown again. */
  error: { code: ErrorCode } | null
}

const CHECK_MS = 5_000
const PING_MS = 20_000
// Browsers fire timers in hidden tabs only once a minute, so a healthy tab can look silent that long.
const SILENT_MS = 90_000
const SYNC_MS = 300_000
const SAY_MS = 4_000
const TYPED_MS = 7_000
const MAX_RETRY_MS = 15_000

export function connectRoom(opts: {
  url: string
  name: string
  look: Look
  clientId: string
  onState: (s: RoomState) => void
  /** My act was replaced, or the connection dropped while doing it. */
  onActEnd: (act: Act, until: number) => void
}) {
  let state: RoomState = { status: 'connecting', selfId: null, players: new Map(), sayings: new Map(), ball: null, error: null }
  let socket: WebSocket
  let offset = 0
  let heard = Date.now()
  let retryMs = 1000
  let retry: ReturnType<typeof setTimeout> | undefined
  let resume: Player | null = null
  let look = opts.look
  const wear = new Map<HallArea, Outfit>()
  let finished = false
  /** How many of the messages that restore my place are still without an answer. */
  let unanswered = 0
  const sayTimers = new Map<string, ReturnType<typeof setTimeout>>()

  const now = () => Date.now() + offset
  const set = (patch: Partial<RoomState>) => {
    state = { ...state, ...patch }
    opts.onState(state)
  }
  const send = (m: ClientMsg) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(m))
  }
  const syncClock = () => send({ t: 'time', c: Date.now() })
  const withPlayer = (p: Player) => new Map(state.players).set(p.id, p)
  const hush = (id: string) => {
    clearTimeout(sayTimers.get(id))
    sayTimers.delete(id)
    if (!state.sayings.has(id)) return
    const sayings = new Map(state.sayings)
    sayings.delete(id)
    set({ sayings })
  }

  function receive(m: ServerMsg) {
    switch (m.t) {
      case 'welcome':
        offset = m.now - Date.now()
        retryMs = 1000
        // Show the place I am returning to right away instead of flashing the plaza.
        set({ status: 'open', selfId: m.id, players: new Map(m.players.map((p) => [p.id, p.id === m.id && resume ? { ...p, area: resume.area } : p])), ball: m.ball, error: null })
        syncClock()
        for (const [area, outfit] of wear) send({ t: 'wear', area, outfit })
        unanswered = 0
        if (resume) {
          const { area, act } = resume
          const n = inUse(act)
          const back: ClientMsg[] = [
            ...(area !== 'plaza' ? [{ t: 'go', area } as const] : []),
            ...GEAR.filter((g) => act[g]).map((gear) => ({ t: 'gear', gear, on: true }) as const),
            ...(act.k === 'swim' ? [{ t: 'swim', lane: act.lane, stroke: act.stroke } as const] : []),
            ...(n !== undefined ? [{ t: 'use', n } as const] : []),
          ]
          back.forEach(send)
          unanswered = back.length
        }
        break
      case 'joined':
        set({ players: withPlayer(m.player) })
        break
      case 'left': {
        hush(m.id)
        const players = new Map(state.players)
        players.delete(m.id)
        set({ players })
        break
      }
      case 'act':
      case 'went': {
        const p = state.players.get(m.id)
        if (!p) break
        if (m.id === state.selfId) {
          opts.onActEnd(p.act, m.act.t0)
          unanswered--
        }
        set({ players: withPlayer({ ...p, act: m.act, area: m.t === 'went' ? m.area : p.area }) })
        break
      }
      case 'look': {
        const p = state.players.get(m.id)
        if (p) set({ players: withPlayer({ ...p, look: m.look }) })
        break
      }
      case 'wear': {
        const p = state.players.get(m.id)
        if (p) set({ players: withPlayer({ ...p, wear: { ...p.wear, [m.area]: m.outfit } }) })
        break
      }
      case 'ball':
        set({ ball: m.ball })
        break
      case 'say':
        clearTimeout(sayTimers.get(m.id))
        sayTimers.set(m.id, setTimeout(() => hush(m.id), 'text' in m ? TYPED_MS : SAY_MS))
        set({ sayings: new Map(state.sayings).set(m.id, 'text' in m ? m.text : m.n) })
        break
      case 'time': {
        const received = Date.now()
        offset = m.now - (m.c + received) / 2
        break
      }
      case 'error':
        unanswered--
        set({ error: { code: m.code } })
    }
  }

  function lost(code: number) {
    const me = state.selfId ? state.players.get(state.selfId) : undefined
    if (me) {
      opts.onActEnd(me.act, heard + offset)
      // Until everything is restored, the older memory is the right one.
      if (!resume || unanswered <= 0) resume = me
    }
    for (const t of sayTimers.values()) clearTimeout(t)
    sayTimers.clear()
    const status = code === 4001 ? 'full' : code === 4002 ? 'replaced' : 'reconnecting'
    set({ status, selfId: null, players: new Map(), sayings: new Map() })
    if (status !== 'reconnecting') return
    retry = setTimeout(open, retryMs)
    retryMs = Math.min(retryMs * 2, MAX_RETRY_MS)
  }

  function open() {
    retry = undefined
    heard = Date.now()
    const ws = new WebSocket(opts.url)
    socket = ws
    ws.onopen = () => send({ t: 'join', name: opts.name, look, clientId: opts.clientId })
    ws.onmessage = (e) => {
      if (ws !== socket) return
      heard = Date.now()
      if (e.data !== 'pong') receive(JSON.parse(e.data))
    }
    ws.onclose = (e) => {
      if (ws === socket && !finished) lost(e.code)
    }
  }

  /** Closing a dead network connection can take minutes, so do not wait for its close event. */
  function abandon() {
    const dead = socket
    dead.onclose = null
    dead.onmessage = null
    dead.close()
    lost(1006)
  }

  let pinged = Date.now()
  const live = () => retry === undefined && state.status !== 'full' && state.status !== 'replaced'
  const silent = () => Date.now() - heard > SILENT_MS
  const heartbeat = setInterval(() => {
    if (!live()) return
    if (silent()) return abandon()
    if (Date.now() - pinged < PING_MS || socket.readyState !== WebSocket.OPEN) return
    pinged = Date.now()
    socket.send('ping')
  }, CHECK_MS)
  const clock = setInterval(syncClock, SYNC_MS)
  open()

  return {
    now,
    /** Server time up to which I was surely connected; stops shortly after the last message, e.g. while asleep. */
    connectedUntil: () => Math.min(now(), heard + offset + PING_MS + CHECK_MS),
    send(m: Exclude<ClientMsg, { t: 'join' } | { t: 'time' }>) {
      if (m.t === 'look') look = m.look
      if (m.t === 'wear') wear.set(m.area, m.outfit)
      send(m)
    },
    /** Call when the device comes back online or the tab becomes visible. */
    wake() {
      if (live() && silent()) abandon()
      if (retry !== undefined) {
        clearTimeout(retry)
        open()
      } else syncClock()
    },
    close() {
      finished = true
      clearInterval(heartbeat)
      clearInterval(clock)
      clearTimeout(retry)
      for (const t of sayTimers.values()) clearTimeout(t)
      socket.close()
    },
  }
}
