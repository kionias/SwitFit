import { useEffect, useState } from 'react'
import type { Stroke } from '../shared/motion'
import { CAPACITY, type Player, SAYINGS } from '../shared/protocol'
import type { RoomState } from './net'
import { type DayRecord, type createRecorder, pacePer100, totalMeters } from './records'
import type { createSound } from './sound'

const STROKES: [Stroke, string][] = [['free', '자유형'], ['back', '배영'], ['breast', '평영'], ['fly', '접영']]

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
const meters = (m: number) => `${Math.floor(m).toLocaleString()}m`

type Panel = 'friends' | 'say' | 'records' | 'invite' | null
type Props = {
  state: RoomState | null
  me?: Player
  stroke: Stroke
  notice: string
  recorder: ReturnType<typeof createRecorder>
  sound: ReturnType<typeof createSound>
  picked: string | null
  onPicked: (id: string | null) => void
  say: (text: string) => void
  onStroke: (s: Stroke) => void
  onRest: () => void
  onSay: (n: number) => void
  onWith: (id: string) => void
}

export function Hud({ state, me, stroke, notice, recorder, sound, picked, onPicked, say, onStroke, onRest, onSay, onWith }: Props) {
  const [panel, setPanel] = useState<Panel>(null)
  const [muted, setMuted] = useState(sound.muted)
  const friends = [...(state?.players.values() ?? [])].filter((p) => p.id !== me?.id)
  const pickedFriend = friends.find((p) => p.id === picked)
  const toggle = (p: Panel) => { onPicked(null); setPanel(panel === p ? null : p) }

  useEffect(() => { if (picked) setPanel(null) }, [picked])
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
        await navigator.share({ title: '우리끼리 수영장', text: '같이 수영하자! 링크를 누르면 바로 들어와.', url: location.href })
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
  const beside = (p: Player) => (
    <button className="small" disabled={p.act.k !== 'swim'} onClick={() => { onWith(p.id); onPicked(null); setPanel(null) }}>
      {p.act.k === 'swim' ? '나란히 수영' : '쉬는 중'}
    </button>
  )
  const row = (r: DayRecord) => {
    const pace = pacePer100(r)
    return <li key={r.day}><span>{r.day}</span><span>{meters(totalMeters(r))}</span><span>{clock(r.swimMs)}</span><span>{pace ? `${clock(pace * 1000)}/100m` : '-'}</span></li>
  }

  const status = state?.status === 'open' ? '' : state?.status === 'reconnecting' ? '연결이 끊겨 다시 들어가고 있어요…' : '수영장에 들어가고 있어요…'
  return (
    <div className="hud">
      <header>
        <button aria-expanded={panel === 'friends'} onClick={() => toggle('friends')}>친구 {state?.players.size ?? 0}/{CAPACITY}</button>
        <span className="grow" />
        <button aria-pressed={!muted} onClick={() => { sound.setMuted(!muted); setMuted(!muted) }}>{muted ? '소리 꺼짐' : '소리 켜짐'}</button>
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
          {SAYINGS.map((s, i) => <button key={s} onClick={() => { onSay(i); setPanel(null) }}>{s}</button>)}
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

      <footer>
        <p className="hint">
          {me?.act.k === 'swim' ? `${me.act.lane + 1}번 레인 · 이번 수영 ${meters(recorder.session.meters)} · ${clock(recorder.session.ms)}`
            : '레인을 누르면 헤엄치고, 바닥을 누르면 걸어요 (숫자 키 1~6)'}
        </p>
        <div className="bar">
          <div className="strokes" role="group" aria-label="영법">
            {STROKES.map(([s, label]) => <button key={s} aria-pressed={stroke === s} onClick={() => onStroke(s)}>{label}</button>)}
          </div>
          <div className="actions">
            <button disabled={me?.act.k !== 'swim'} onClick={onRest}>쉬기</button>
            <button aria-expanded={panel === 'say'} onClick={() => toggle('say')}>인사</button>
            <button aria-expanded={panel === 'records'} onClick={() => toggle('records')}>기록</button>
          </div>
        </div>
      </footer>
    </div>
  )
}
