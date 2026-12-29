import { useCallback, useEffect, useRef, useState } from 'react'
import { type Act, type Area, DOORS, LANES, POOL, POOL_SEATS, type Point, REACH, READY_MS, SEATS, type Stroke, ballAt, inUse, isHall, moveMs, sample } from '../shared/motion'
import { COUNT, type ErrorCode, type Player } from '../shared/protocol'
import { HallLockerPanel, LockerPanel, ShowerPanel } from './Dressing'
import { Hud } from './Hud'
import { type Lesson, doneText, goalOf, goalText, newLesson, study } from './lesson'
import { type RoomState, connectRoom } from './net'
import { type Profile, clientId, loadOutfits, saveOutfits, saveProfile } from './profile'
import { createRecorder, loadRecords } from './records'
import Scene from './scene/Scene'
import { BEAT } from './scene/strokes'
import { newWash } from './shower'
import { createSound } from './sound'
import { type Training, WARN_MS, crossedAt, orderText, train } from './staff'

const ERRORS: Record<ErrorCode, string> = {
  'bad-request': '요청을 처리하지 못했어요. 다시 시도해 주세요.',
  'room-full': '수영장이 가득 찼어요.',
  'lane-full': '이 레인은 가득 찼어요. 다른 레인을 골라 주세요.',
  'not-swimming': '친구가 지금은 헤엄치고 있지 않아요.',
  'wrong-place': '여기에서는 할 수 없어요.',
  busy: '친구가 먼저 쓰고 있어요. 친구가 비키면 쓸 수 있어요.',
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
  const training = useRef<Training | null>(null)
  const [outfits, setOutfits] = useState(loadOutfits)
  /** Kept while I visit other places, so a goal waits until I reach it. */
  const [lessons] = useState((): { gym: Lesson; yoga: Lesson } => {
    const any = () => newLesson(Math.floor(Math.random() * COUNT))
    return { gym: any(), yoga: any() }
  })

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
      training.current = train(training.current, act, recorder.session.meters - before, until)
      if (act.k === 'move' && act.room) lessons[act.room] = study(lessons[act.room], act.room, act, until)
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
  }, [room, profile, recorder, lessons, sound])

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

  // The coach starts me off the block: the words, then the whistle I leave on. A change of stroke or gear keeps `t0`.
  const [call, setCall] = useState('')
  const diving = act?.k === 'swim' && act.dive ? act : undefined
  const onBlock = diving && diving.t0 + diving.dive!.walkMs
  useEffect(() => {
    if (onBlock === undefined || !conn) return
    const wait = onBlock - conn.now()
    // Nothing is said after the start, such as on coming back to the page.
    if (wait + READY_MS < 0) return
    const words = setTimeout(() => { setCall('Take your marks'); sound.speak('테이크 유어 마크스', 'Take your marks') }, wait)
    const whistle = setTimeout(() => { setCall('삐익! 🏁'); sound.whistle(1) }, wait + READY_MS - 100)
    const quiet = setTimeout(() => setCall(''), wait + READY_MS + 1200)
    return () => { clearTimeout(words); clearTimeout(whistle); clearTimeout(quiet); setCall('') }
  }, [onBlock, conn, sound])

  // Water moving with every stroke while I swim.
  useEffect(() => {
    if (act?.k !== 'swim' || act.stroke === 'under' || !conn) return
    const both = act.stroke === 'breast' || act.stroke === 'fly'
    const every = (BEAT[act.stroke] * 1000) / (act.board ? 3 : both ? 1 : 2)
    let id: ReturnType<typeof setTimeout>
    let kick: ReturnType<typeof setTimeout> | undefined
    const beat = () => {
      if (conn.now() > act.t0 + act.enterMs) {
        if (act.board) sound.kick()
        else {
          sound.stroke(both ? 1 : 0.7)
          // A kick between two pulls.
          kick = setTimeout(sound.kick, every * 0.5)
        }
      }
      id = setTimeout(beat, every - (conn.now() % every))
    }
    id = setTimeout(beat, every - (conn.now() % every))
    return () => { clearTimeout(id); clearTimeout(kick) }
  }, [act, conn, sound])
  useEffect(() => { sound.place(area) }, [area, sound])

  const go = useCallback((to: Area) => {
    if (to === 'shower') wash.current = newWash(Date.now())
    conn?.send({ t: 'go', area: to })
  }, [conn])

  // Things I walk up to: the doors in the plaza, and the ball after tapping it.
  useEffect(() => {
    if (!conn || act?.k !== 'move') return
    const near = (p: Point, d: number) => Math.hypot(act.to.x - p.x, act.to.z - p.z) < d
    const wait = act.t0 + moveMs(act) - conn.now()
    const door = area === 'plaza' && (Object.keys(DOORS) as (keyof typeof DOORS)[]).find((d) => near(DOORS[d], 1.2))
    if (door) {
      const id = setTimeout(() => go(door), wait)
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
  const { order, meters, doneAt } = training.current ?? train(null, { k: 'move', from: { x: 0, z: 0 }, to: { x: 0, z: 0 }, t0: 0 }, 0, time)
  const done = doneAt !== null
  const coaching = done ? `${orderText(order)} 완료! 잘했어요 👏` : `${me ? `${me.name}님, ` : ''}${orderText(order)} 갈게요!`
  const warned = area !== 'pool' ? null : [...(state?.players.values() ?? [])]
    .filter((p) => p.area === 'pool').map((p) => ({ p, at: crossedAt(p.act) }))
    .filter((c): c is { p: Player; at: number } => c.at !== null && time >= c.at && time - c.at < WARN_MS)
    .sort((a, b) => b.at - a.at)[0]?.p ?? null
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
  const hall = isHall(area) ? area : null
  const lesson = hall && lessons[hall]
  const goal = lesson ? goalOf(lesson) : 0
  const asked = hall ? goalText(hall, goal) : ''
  const lessonDone = lesson?.doneAt != null
  const teaching = lessonDone ? `${asked} 완료! 잘했어요 👏` : `${me ? `${me.name}님, ` : ''}${asked} 해 볼까요?`
  useEffect(() => { if (asked) sound.speak(lessonDone ? '잘했어요!' : `${asked}, 해 볼까요?`) }, [asked, lessonDone, sound])
  const use = useCallback((n: number) => conn?.send({ t: 'use', n }), [conn])
  const seats = area === 'pool' ? POOL_SEATS : SEATS
  const seat = (area === 'plaza' || area === 'pool') && act ? inUse(act) : undefined
  /** The free seat closest to where I tapped, or to me. */
  const sit = (near?: Point) => {
    if (!conn || !me) return
    const p = near ?? sample(me.act, conn.now())
    const taken = [...state!.players.values()].filter((f) => f.id !== me.id && f.area === area).map((f) => inUse(f.act))
    const far = (n: number) => Math.hypot(seats[n].x - p.x, seats[n].z - p.z)
    const [n] = seats.map((_, i) => i).filter((i) => !taken.includes(i)).sort((a, b) => far(a) - far(b))
    if (n === undefined) setNotice('빈자리가 없어요. 친구가 일어나면 앉을 수 있어요.')
    else if (n !== seat) use(n)
  }
  const stand = () => {
    if (seat === undefined) return
    const { x, z, heading } = seats[seat]
    move({ x: x + Math.sin(heading) * 0.9, z: z + Math.cos(heading) * 0.9 })
  }
  const spoken = area === 'pool' ? orderText(order) : ''
  useEffect(() => { if (spoken) sound.speak(`${spoken.replace(/m$/, '미터')} 갈게요!`) }, [spoken, order.slot, sound])

  if (over) {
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
      {conn && <Scene room={state ?? undefined} now={conn.now} area={area} look={look} wash={wash} warned={warned} order={hall ? teaching : call || coaching} starting={!!call} outfits={outfits} goal={goal}
        onLane={(lane, at) => (holding ? conn.send({ t: 'throw', to: at }) : swim(lane))} onFloor={aim} onPick={(id) => {
          const p = holding && state?.players.get(id)
          if (p) {
            const { x, z } = sample(p.act, conn.now())
            conn.send({ t: 'throw', to: { x, z } })
          }
          else setPicked(id)
        }}
        onBlock={dive} onBoard={() => conn.send({ t: 'gear', gear: 'board', on: !act?.board })} onBall={fetchBall} onUse={use} onSit={sit} />}
      {area === 'locker' && (
        <LockerPanel look={look} onChange={setLook} onBack={() => go('plaza')} onDone={() => {
          conn?.send({ t: 'look', look })
          saveProfile({ name: profile.name, look })
          go('shower')
        }} />
      )}
      {(area === 'gym-locker' || area === 'yoga-locker') && (() => {
        const to = area === 'gym-locker' ? 'gym' : 'yoga'
        return (
          <HallLockerPanel key={to} hall={to} outfit={outfits[to]} onChange={(o) => setOutfits({ ...outfits, [to]: o })} onBack={() => go('plaza')} onDone={() => {
            conn?.send({ t: 'wear', area: to, outfit: outfits[to] })
            saveOutfits(outfits)
            go(to)
          }} />
        )
      })()}
      {area === 'shower' && <ShowerPanel wash={wash} onWater={(on) => sound.shower(on)} onBack={() => go('locker')} onDone={() => go('pool')} />}
      <Hud
        state={state} me={me} area={area} holding={holding} coach={hall && lesson ? `${asked} · ${doneText(hall, lesson)}` : `${orderText(order)} · ${done ? '완료 👏' : `${Math.floor(meters)}m 했어요`}`} goal={goal} onUse={use} seated={seat !== undefined} onSit={() => (seat === undefined ? sit() : stand())} stroke={stroke} notice={notice} recorder={recorder} sound={sound}
        picked={picked} onPicked={setPicked} say={say}
        onStroke={(s) => { setStroke(s); if (me?.act.k === 'swim') swim(me.act.lane, s) }}
        onRest={() => { if (me && conn) move(sample(me.act, conn.now())) }}
        onGear={(gear) => conn?.send({ t: 'gear', gear, on: !act?.[gear] })}
        onDive={() => dive(nearestLane())}
        onBall={holding ? throwAhead : fetchBall}
        onGo={go}
        onSay={(what) => conn?.send(typeof what === 'string' ? { t: 'say', text: what } : { t: 'say', n: what })}
        onWith={(id) => conn?.send({ t: 'with', id })}
      />
    </>
  )
}
