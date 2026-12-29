import { useCallback, useEffect, useRef, useState } from 'react'
import { LANES, type Point, type Stroke, sample } from '../shared/motion'
import type { ErrorCode } from '../shared/protocol'
import { Hud } from './Hud'
import { type RoomState, connectRoom } from './net'
import { type Profile, clientId } from './profile'
import { createRecorder, loadRecords } from './records'
import Scene from './scene/Scene'
import { createSound } from './sound'

const ERRORS: Record<ErrorCode, string> = {
  'bad-request': '요청을 처리하지 못했어요. 다시 시도해 주세요.',
  'room-full': '수영장이 가득 찼어요.',
  'lane-full': '이 레인은 가득 찼어요. 다른 레인을 골라 주세요.',
  'not-swimming': '친구가 지금은 헤엄치고 있지 않아요.',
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

  const me = state?.selfId ? state.players.get(state.selfId) : undefined

  useEffect(() => {
    sound.start()
    const c = connectRoom({
      url: `${location.origin.replace(/^http/, 'ws')}/socket?room=${room}`,
      name: profile.name, look: profile.look, clientId: clientId(),
      onState: (s) => { latest.current = s; setState(s) },
      onActEnd: (act, until) => { recorder.add(act, until, today()); recorder.save() },
    })
    setConn(c)
    const count = () => {
      const s = latest.current
      const self = s?.selfId ? s.players.get(s.selfId) : undefined
      if (self) recorder.add(self.act, c.connectedUntil(), today())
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
    const id = setTimeout(() => sound.splash(), act.enterMs * 0.6)
    return () => clearTimeout(id)
  }, [act, sound])

  const swim = useCallback((lane: number, s = stroke) => conn?.send({ t: 'swim', lane, stroke: s }), [conn, stroke])
  const move = useCallback((to: Point) => conn?.send({ t: 'move', to }), [conn])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest?.('input, textarea')) return
      const lane = Number(e.key) - 1
      if (Number.isInteger(lane) && lane >= 0 && lane < LANES) swim(lane)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [swim])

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
      {conn && <Scene room={state ?? undefined} now={conn.now} onLane={swim} onFloor={move} onPick={setPicked} />}
      <Hud
        state={state} me={me} stroke={stroke} notice={notice} recorder={recorder} sound={sound}
        picked={picked} onPicked={setPicked} say={say}
        onStroke={(s) => { setStroke(s); if (me?.act.k === 'swim') swim(me.act.lane, s) }}
        onRest={() => { if (me && conn) move(sample(me.act, conn.now())) }}
        onSay={(n) => conn?.send({ t: 'say', n })}
        onWith={(id) => conn?.send({ t: 'with', id })}
      />
    </>
  )
}
