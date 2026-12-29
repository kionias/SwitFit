import { useCallback, useEffect, useRef, useState } from 'react'
import { type Act, type Area, LANES, POOL, POOL_DOOR, type Point, REACH, type Stroke, ballAt, moveMs, sample } from '../shared/motion'
import type { ErrorCode, Player } from '../shared/protocol'
import { LockerPanel, ShowerPanel } from './Dressing'
import { Hud } from './Hud'
import { type RoomState, connectRoom } from './net'
import { type Profile, clientId, saveProfile } from './profile'
import { createRecorder, loadRecords } from './records'
import Scene from './scene/Scene'
import { BEAT } from './scene/strokes'
import { newWash } from './shower'
import { createSound } from './sound'
import { WARN_MS, coachAt, crossesLanes, orderAt, orderText } from './staff'

const ERRORS: Record<ErrorCode, string> = {
  'bad-request': '요청을 처리하지 못했어요. 다시 시도해 주세요.',
  'room-full': '수영장이 가득 찼어요.',
  'lane-full': '이 레인은 가득 찼어요. 다른 레인을 골라 주세요.',
  'not-swimming': '친구가 지금은 헤엄치고 있지 않아요.',
  'wrong-place': '수영장 안에서만 할 수 있어요.',
  'too-far': '공을 잡지 못했어요. 가까이 가서 다시 눌러 주세요.',
}
const today = () => new Date().toLocaleDateString('sv-SE')

export default function PoolRoom({ room, profile }: { room: string; profile: Profile }) {
  const [state, setState] = useState<RoomState | null>(null)
  const latest = useRef(state)
  const [conn, setConn] = useState<ReturnType<typeof connectRoom> | null>(null)
  const [recorder] = useState(() => createRecorder(loadRecords()))
  const [sound] = useState(createSound)
  const [stroke, setStroke] = useState<Stroke>('free')
  const [notice, setNotice] = useState('')
  const [picked, setPicked] = useState<string | null>(null)
  const [, tick] = useState(0)
  const [look, setLook] = useState(profile.look)
  const wash = useRef(newWash(0))
  const wantsBall = useRef(false)
  const training = useRef({ slot: -1, meters: 0 })

  const me = state?.selfId ? state.players.get(state.selfId) : undefined
  // Keep showing the same place while reconnecting.
  const lastArea = useRef<Area>('plaza')
  if (me) lastArea.current = me.area
  const area = lastArea.current

  useEffect(() => {
    sound.start()
    const record = (act: Act, until: number) => {
      const before = recorder.session.meters
      recorder.add(act, until, today())
      const order = orderAt(until)
      if (training.current.slot !== order.slot) training.current = { slot: order.slot, meters: 0 }
      if (act.k === 'swim' && act.stroke === order.stroke && !!act.board === order.board) training.current.meters += recorder.session.meters - before
    }
    const c = connectRoom({
      url: `${location.origin.replace(/^http/, 'ws')}/socket?room=${room}`,
      name: profile.name, look: profile.look, clientId: clientId(),
      onState: (s) => { latest.current = s; setState(s) },
      onActEnd: (act, until) => { record(act, until); recorder.save() },
    })
    setConn(c)
    const count = () => {
      const s = latest.current
      const self = s?.selfId ? s.players.get(s.selfId) : undefined
      if (self) record(self.act, c.connectedUntil())
    }
    let n = 0
    const timer = setInterval(() => {
      count()
      if (++n % 10 === 0) recorder.save()
      tick(n)
    }, 1000)
    const leave = () => { count(); recorder.save() }
    const wake = () => { if (!document.hidden) c.wake() }
    addEventListener('pagehide', leave)
    addEventListener('online', wake)
    document.addEventListener('visibilitychange', wake)
    return () => {
      leave()
      c.close()
      clearInterval(timer)
      sound.stop()
      removeEventListener('pagehide', leave)
      removeEventListener('online', wake)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [room, profile, recorder, sound])

  const say = useCallback((text: string) => setNotice(text), [])
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(''), 3500)
    return () => clearTimeout(id)
  }, [notice])
  useEffect(() => { if (state?.error) setNotice(ERRORS[state.error.code]) }, [state?.error])

  const over = state?.status === 'full' || state?.status === 'replaced'
  useEffect(() => { if (over) sound.stop() }, [over, sound])

  // Splash when I reach the water from the deck.
  const act = me?.act
  useEffect(() => {
    if (act?.k !== 'swim' || act.enterMs === 0 || sample(act, act.t0).inWater) return
    const id = setTimeout(() => sound.splash(), act.dive ? act.enterMs - 60 : act.enterMs * 0.6)
    return () => clearTimeout(id)
  }, [act, sound])

  // Water moving with every stroke while I swim.
  useEffect(() => {
    if (act?.k !== 'swim' || !conn) return
    const both = act.stroke === 'breast' || act.stroke === 'fly'
    const every = (BEAT[act.stroke] * 1000) / (act.board ? 3 : both ? 1 : 2)
    let id: ReturnType<typeof setTimeout>
    const beat = () => {
      if (conn.now() > act.t0 + act.enterMs) sound.stroke(act.board ? 0.45 : both ? 1 : 0.75)
      id = setTimeout(beat, every - (conn.now() % every))
    }
    id = setTimeout(beat, every - (conn.now() % every))
    return () => clearTimeout(id)
  }, [act, conn, sound])
  useEffect(() => { sound.place(area) }, [area, sound])

  const go = useCallback((to: Area) => {
    if (to === 'shower') wash.current = newWash(Date.now())
    conn?.send({ t: 'go', area: to })
  }, [conn])

  // Things I walk up to: the pool building's door, and the ball after tapping it.
  useEffect(() => {
    if (!conn || act?.k !== 'move') return
    const near = (p: Point, d: number) => Math.hypot(act.to.x - p.x, act.to.z - p.z) < d
    const wait = act.t0 + moveMs(act) - conn.now()
    if (area === 'plaza' && near(POOL_DOOR, 1.2)) {
      const id = setTimeout(() => go('locker'), wait)
      return () => clearTimeout(id)
    }
    const ball = latest.current?.ball
    if (area === 'pool' && wantsBall.current && ball && 'to' in ball && near(ball.to, REACH / 2)) {
      const id = setTimeout(() => { wantsBall.current = false; conn.send({ t: 'grab' }) }, wait + 80)
      return () => clearTimeout(id)
    }
  }, [act, area, conn, go])

  const holding = !!state?.ball && 'holder' in state.ball && state.ball.holder === me?.id
  const swim = useCallback((lane: number, s = stroke) => conn?.send({ t: 'swim', lane, stroke: s }), [conn, stroke])
  const move = useCallback((to: Point) => { wantsBall.current = false; conn?.send({ t: 'move', to }) }, [conn])
  const aim = useCallback((to: Point) => (holding ? conn?.send({ t: 'throw', to }) : move(to)), [conn, holding, move])
  const dive = useCallback((lane: number) => conn?.send({ t: 'swim', lane, stroke, dive: true }), [conn, stroke])
  const nearestLane = () => {
    if (act?.k === 'swim' || !act || !conn) return act?.k === 'swim' ? act.lane : 0
    return Math.min(LANES - 1, Math.max(0, Math.floor((sample(act, conn.now()).x + POOL.halfWidth) / 2.5)))
  }
  const fetchBall = useCallback(() => {
    const s = latest.current
    if (!conn || !s?.ball || 'holder' in s.ball) return
    const { x, z } = ballAt(s.ball, conn.now() + 5000)
    wantsBall.current = true
    conn.send({ t: 'move', to: { x, z } })
  }, [conn])
  const throwAhead = () => {
    if (!me || !conn) return
    const p = sample(me.act, conn.now())
    conn.send({ t: 'throw', to: { x: p.x + Math.sin(p.heading) * 6, z: p.z + Math.cos(p.heading) * 6 } })
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest?.('input, textarea')) return
      const lane = Number(e.key) - 1
      if (area === 'pool' && Number.isInteger(lane) && lane >= 0 && lane < LANES) swim(lane)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [swim, area])

  const time = conn?.now() ?? 0
  const order = orderAt(time)
  const done = training.current.slot === order.slot ? Math.floor(training.current.meters) : 0
  // The coach talks to whoever is closest while making the round.
  const coach = coachAt(time)
  const far = (p: Player) => { const at = sample(p.act, time); return Math.hypot(at.x - coach.x, at.z - coach.z) }
  const nearest = area !== 'pool' ? undefined : [...(state?.players.values() ?? [])].filter((p) => p.area === 'pool').sort((a, b) => far(a) - far(b))[0]
  const coaching = nearest?.id === me?.id && done >= order.meters ? `${orderText(order)} 완료! 잘했어요 👏` : `${nearest ? `${nearest.name}님, ` : ''}${orderText(order)} 갈게요!`
  const warned = area !== 'pool' ? null : [...(state?.players.values() ?? [])]
    .filter((p) => p.area === 'pool' && time - p.act.t0 < WARN_MS && crossesLanes(p.act))
    .sort((a, b) => b.act.t0 - a.act.t0)[0] ?? null
  const crossing = warned && `${warned.id} ${warned.act.t0}`
  const warnedName = warned?.name
  const mine = !!warned && warned.id === me?.id
  useEffect(() => {
    if (!crossing) return
    sound.whistle(mine ? 1 : 0.35)
    // The lifeguard may be out of view.
    setNotice(`안전요원: ${warnedName}님, 레인을 가로지르면 위험해요!`)
    if (mine) sound.speak('레인을 가로지르면 위험해요. 로프를 넘지 말아 주세요.')
  }, [crossing, mine, warnedName, sound])
  const spoken = area === 'pool' ? orderText(order) : ''
  useEffect(() => { if (spoken) sound.speak(`${spoken.replace(/m$/, '미터')} 갈게요!`) }, [spoken, order.slot, sound])

  if (state?.status === 'full' || state?.status === 'replaced') {
    return (
      <main className="card">
        <h1>{state.status === 'full' ? '수영장이 가득 찼어요' : '다른 창에서 들어갔어요'}</h1>
        <p>{state.status === 'full' ? '30명이 모두 들어와 있어요. 친구가 나가면 다시 들어와 주세요.' : '이 창의 연결은 끝났어요. 여기서 계속하려면 다시 들어와 주세요.'}</p>
        <button className="primary" onClick={() => location.reload()}>다시 들어가기</button>
      </main>
    )
  }
  return (
    <>
      {conn && <Scene room={state ?? undefined} now={conn.now} area={area} look={look} wash={wash} warned={warned} order={coaching}
        onLane={(lane, at) => (holding ? conn.send({ t: 'throw', to: at }) : swim(lane))} onFloor={aim} onPick={(id) => {
          const p = state?.players.get(id)
          if (holding && p) conn.send({ t: 'throw', to: { x: sample(p.act, conn.now()).x, z: sample(p.act, conn.now()).z } })
          else setPicked(id)
        }}
        onBlock={dive} onBoard={() => conn.send({ t: 'gear', gear: 'board', on: !act?.board })} onBall={fetchBall}
        onSoon={(name) => setNotice(`${name}은 아직 준비 중이에요.`)} />}
      {area === 'locker' && (
        <LockerPanel look={look} onChange={setLook} onBack={() => go('plaza')} onDone={() => {
          conn?.send({ t: 'look', look })
          saveProfile({ name: profile.name, look })
          go('shower')
        }} />
      )}
      {area === 'shower' && <ShowerPanel wash={wash} onWater={(on) => sound.shower(on)} onBack={() => go('locker')} onDone={() => go('pool')} />}
      <Hud
        state={state} me={me} area={area} holding={holding} coach={`${orderText(order)} · ${done >= order.meters ? '완료 👏' : `${done}m 했어요`}`} stroke={stroke} notice={notice} recorder={recorder} sound={sound}
        picked={picked} onPicked={setPicked} say={say}
        onStroke={(s) => { setStroke(s); if (me?.act.k === 'swim') swim(me.act.lane, s) }}
        onRest={() => { if (me && conn) move(sample(me.act, conn.now())) }}
        onGear={(gear) => conn?.send({ t: 'gear', gear, on: !act?.[gear] })}
        onDive={() => dive(nearestLane())}
        onBall={holding ? throwAhead : fetchBall}
        onGo={go}
        onSay={(n) => conn?.send({ t: 'say', n })}
        onWith={(id) => conn?.send({ t: 'with', id })}
      />
    </>
  )
}
