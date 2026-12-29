import { useEffect, useState } from 'react'
import { type Area, type Gear, type HallArea, type Stroke, inUse, isHall } from '../shared/motion'
import { CAPACITY, MAX_SAY, type Player, SAYINGS, cleanText } from '../shared/protocol'
import { EXERCISES, MUSCLES } from './exercises'
import type { RoomState } from './net'
import { type DayRecord, type createRecorder, pacePer100, totalMeters } from './records'
import { STROKE_NAMES } from './staff'
import type { createSound } from './sound'
import { YOGA } from './yoga'

const STROKES: [Stroke, string][] = Object.entries(STROKE_NAMES) as [Stroke, string][]

const GEAR_NAMES: [Gear, string][] = [['board', '킥판'], ['fins', '오리발'], ['snorkel', '스노쿨']]

const whereIs = (p: Player) => {
  if (p.act.k === 'swim') return '수영 중'
  const n = inUse(p.act)
  return {
    plaza: n === undefined ? '광장' : '앉아서 쉬는 중', locker: '탈의실', shower: '샤워장', pool: n === undefined ? '쉬는 중' : '벤치에 앉아 쉬는 중', 'gym-locker': '헬스장 탈의실', 'yoga-locker': '요가원 탈의실',
    gym: n === undefined ? '헬스장' : `${EXERCISES[n].name} 중`, yoga: n === undefined ? '요가원' : `${YOGA[n].name} 중`,
  }[p.area]
}

const muscleNames = (n: number) => EXERCISES[n].muscles.map((m) => MUSCLES[m]).join(', ')

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
const meters = (m: number) => `${Math.floor(m).toLocaleString()}m`

type Panel = 'friends' | 'say' | 'records' | 'invite' | 'list' | null
type Props = {
  state: RoomState | null
  me?: Player
  area: Area
  holding: boolean
  /** The coach's order and how much of it I have done. */
  coach: string
  /** The machine or pose the coach asks for. */
  goal: number
  onUse: (n: number) => void
  /** On a bench in the plaza or by the pool; `onSit` sits down or stands up. */
  seated: boolean
  onSit: () => void
  stroke: Stroke
  notice: string
  recorder: ReturnType<typeof createRecorder>
  sound: ReturnType<typeof createSound>
  picked: string | null
  onPicked: (id: string | null) => void
  say: (text: string) => void
  onStroke: (s: Stroke) => void
  onRest: () => void
  onGear: (g: Gear) => void
  onDive: () => void
  onBall: () => void
  onGo: (area: Area) => void
  /** The number of a set greeting, or typed words. */
  onSay: (what: number | string) => void
  onWith: (id: string) => void
}

export function Hud({ state, me, area, holding, coach, goal, onUse, seated, onSit, stroke, notice, recorder, sound, picked, onPicked, say, onStroke, onRest, onGear, onDive, onBall, onGo, onSay, onWith }: Props) {
  const [panel, setPanel] = useState<Panel>(null)
  const [words, setWords] = useState('')
  const [muted, setMuted] = useState(sound.muted)
  // Face up or under water, a front snorkel would only fill with water; it comes back with the next stroke.
  const style = me?.act.k === 'swim' ? me.act.stroke : stroke
  const friends = [...(state?.players.values() ?? [])].filter((p) => p.id !== me?.id)
  const pickedFriend = friends.find((p) => p.id === picked)
  const hall: HallArea | null = isHall(area) ? area : null
  const using = hall && me ? inUse(me.act) : undefined
  const busy = new Set(area === 'gym' ? friends.filter((p) => p.area === 'gym').map((p) => inUse(p.act)) : [])
  const toggle = (p: Panel) => { onPicked(null); setPanel(panel === p ? null : p) }

  useEffect(() => { if (picked) setPanel(null) }, [picked])
  useEffect(() => setPanel(null), [area])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setPanel(null); onPicked(null) } }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [onPicked])

  const invite = async () => {
    onPicked(null)
    // Phones have a good share sheet; on computers copying the link is quicker.
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: 'SwitFit', text: '같이 운동하자! 링크를 누르면 바로 들어와.', url: location.href })
        return
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(location.href)
      say('초대 링크를 복사했어요. 친구들에게 보내 주세요.')
    } catch {
      setPanel('invite')
    }
  }
  const beside = (p: Player) => area === 'pool' && p.act.k === 'swim'
    ? <button className="small" onClick={() => { onWith(p.id); onPicked(null); setPanel(null) }}>나란히 수영</button>
    : <span className="where">{whereIs(p)}</span>
  const row = (r: DayRecord) => {
    const pace = pacePer100(r)
    return <li key={r.day}><span>{r.day}</span><span>{meters(totalMeters(r))}</span><span>{clock(r.swimMs)}</span><span>{pace ? `${clock(pace * 1000)}/100m` : '-'}</span></li>
  }

  const status = state?.status === 'open' ? '' : state?.status === 'reconnecting' ? '연결이 끊겨 다시 들어가고 있어요…' : '광장에 들어가고 있어요…'
  return (
    <div className="hud">
      <header>
        <button aria-expanded={panel === 'friends'} onClick={() => toggle('friends')}>친구 {state?.players.size ?? 0}/{CAPACITY}</button>
        {(area === 'pool' || hall) && <button onClick={() => onGo('plaza')}>광장</button>}
        <span className="grow" />
        <button aria-label="소리" aria-pressed={!muted} onClick={() => { sound.setMuted(!muted); setMuted(!muted) }}>{muted ? '소리 끔' : '소리 켬'}</button>
        <button className="accent" onClick={invite}>초대</button>
      </header>

      <div className="notice" role="status" aria-live="polite">{(status || notice) && <span>{status || notice}</span>}</div>

      {panel === 'friends' && (
        <section className="panel" aria-label="친구 목록">
          {friends.length === 0 ? <p>아직 혼자예요. 초대 버튼으로 친구를 불러 보세요.</p>
            : <ul className="friends">{friends.map((p) => <li key={p.id}><span>{p.name}</span>{beside(p)}</li>)}</ul>}
        </section>
      )}
      {pickedFriend && !panel && (
        <section className="panel" aria-label={pickedFriend.name}>
          <ul className="friends"><li><span>{pickedFriend.name}</span>{beside(pickedFriend)}</li></ul>
        </section>
      )}
      {panel === 'invite' && (
        <section className="panel" aria-label="초대 링크">
          <label className="field">이 주소를 복사해 보내 주세요<input readOnly value={location.href} onFocus={(e) => e.target.select()} /></label>
        </section>
      )}
      {panel === 'say' && (
        <section className="panel sayings" aria-label="인사">
          <form onSubmit={(e) => {
            e.preventDefault()
            const text = cleanText(words, MAX_SAY)
            if (!text) return
            onSay(text)
            setWords('')
            setPanel(null)
          }}>
            <input aria-label="직접 쓰는 인사" placeholder="하고 싶은 말을 써 보세요" maxLength={MAX_SAY} autoComplete="off" enterKeyHint="send" value={words} onChange={(e) => setWords(e.target.value)} />
            <button className="accent" disabled={!me || !cleanText(words, MAX_SAY)}>보내기</button>
          </form>
          {SAYINGS.map((s, i) => <button key={s} onClick={() => { onSay(i); setPanel(null) }}>{s}</button>)}
        </section>
      )}
      {panel === 'list' && hall && (
        <section className="panel" aria-label={hall === 'gym' ? '운동기구 목록' : '요가 자세 목록'}>
          <ul className="lessons">
            {(hall === 'gym' ? EXERCISES : YOGA).map((e, n) => (
              <li key={e.name}><button aria-pressed={using === n} disabled={busy.has(n)} onClick={() => { onUse(n); setPanel(null) }}>
                <span>{e.name}{n === goal && <em>목표</em>}</span>
                <small>{busy.has(n) ? '친구가 쓰는 중' : hall === 'gym' ? muscleNames(n) : YOGA[n].effect}</small>
              </button></li>
            ))}
          </ul>
        </section>
      )}
      {panel === 'records' && (
        <section className="panel" aria-label="수영 기록">
          {recorder.records.length === 0 ? <p>아직 기록이 없어요. 레인을 눌러 헤엄쳐 보세요.</p> : (
            <>
              <ul className="records"><li className="head"><span>날짜</span><span>거리</span><span>시간</span><span>페이스</span></li>{recorder.records.toReversed().map(row)}</ul>
              <p className="help">기록은 이 브라우저에만 저장돼요.</p>
            </>
          )}
        </section>
      )}

      {area === 'plaza' && (
        <footer>
          <p className="hint">바닥을 누르면 걷고, 의자를 누르면 앉아요. 화살표가 있는 건물로 들어가 보세요.</p>
          <div className="bar">
            <button className="accent" disabled={!me} onClick={() => onGo('locker')}>수영장</button>
            <button className="accent" disabled={!me} onClick={() => onGo('gym-locker')}>헬스장</button>
            <button className="accent" disabled={!me} onClick={() => onGo('yoga-locker')}>요가원</button>
            <button disabled={!me} onClick={onSit}>{seated ? '일어서기' : '앉기'}</button>
            <button aria-expanded={panel === 'say'} onClick={() => toggle('say')}>인사</button>
            <button aria-expanded={panel === 'records'} onClick={() => toggle('records')}>기록</button>
          </div>
        </footer>
      )}
      {hall && <footer>
        <p className="hint order">{hall === 'gym' ? '강사님' : '선생님'} 목표: {coach}</p>
        {using === undefined
          ? <p className="hint">{hall === 'gym' ? '기구를 누르면 운동하고, 바닥을 누르면 걸어요' : '자세를 고르면 빈 매트에서 시작해요'}</p>
          : hall === 'gym'
            ? <p className="hint lesson"><b>{EXERCISES[using].name}</b> <span className="muscles">● {muscleNames(using)}</span></p>
            : <p className="hint lesson"><b>{YOGA[using].name}</b> {YOGA[using].feature}<br /><b>효과</b> {YOGA[using].effect}</p>}
        <div className="bar">
          <button className="accent" disabled={!me || using === goal} onClick={() => onUse(goal)}>{hall === 'gym' ? '목표 운동' : '목표 자세'}</button>
          <button aria-expanded={panel === 'list'} onClick={() => toggle('list')}>{hall === 'gym' ? '기구 30개' : '자세 30개'}</button>
          <button disabled={using === undefined} onClick={onRest}>쉬기</button>
          <button aria-expanded={panel === 'say'} onClick={() => toggle('say')}>인사</button>
        </div>
      </footer>}
      {area === 'pool' && <footer>
        <p className="hint order">강사님 지시: {coach}</p>
        <p className="hint">
          {me?.act.k === 'swim' ? `${me.act.lane + 1}번 레인${me.act.board ? ' · 킥판 발차기' : ''} · 이번 수영 ${meters(recorder.session.meters)} · ${clock(recorder.session.ms)}`
            : holding ? '던질 곳이나 친구를 눌러 공을 던지세요'
              : <>레인은 수영, 스타트대는 다이빙, 바닥은 걷기, 벤치는 앉기<span className="keys"> (숫자 키 1~6)</span></>}
        </p>
        <div className="bar">
          <div className="strokes" role="group" aria-label="영법">
            {STROKES.map(([s, label]) => <button key={s} aria-pressed={stroke === s} onClick={() => onStroke(s)}>{label}</button>)}
          </div>
          <div className="strokes" role="group" aria-label="장비">
            {GEAR_NAMES.map(([g, label]) => {
              const off = (g === 'snorkel' && (style === 'back' || style === 'under')) || (g === 'board' && style === 'under')
              return <button key={g} disabled={off} aria-pressed={!off && !!me?.act[g]} onClick={() => onGear(g)}>{label}</button>
            })}
          </div>
          <div className="actions">
            <button onClick={onDive}>스타트</button>
            <button disabled={!me} onClick={onSit}>{seated ? '일어서기' : '앉기'}</button>
            <button disabled={me?.act.k !== 'swim'} onClick={onRest}>쉬기</button>
            <button onClick={onBall}>{holding ? '던지기' : '공'}</button>
            <button aria-expanded={panel === 'say'} onClick={() => toggle('say')}>인사</button>
            <button aria-expanded={panel === 'records'} onClick={() => toggle('records')}>기록</button>
          </div>
        </div>
      </footer>}
    </div>
  )
}
