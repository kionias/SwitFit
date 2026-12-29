import { type RefObject, useEffect, useState } from 'react'
import type { Look } from '../shared/protocol'
import { PRESETS } from './colors'
import { type Part, type Wash, scrub, toggleWater, washAt } from './shower'

type Wearable = 'suit' | 'cap' | 'goggles'
const TABS: [Wearable, string][] = [['suit', '수영복'], ['cap', '수모'], ['goggles', '수경']]
const STYLES: Record<Look['gender'], Record<Wearable, string[]>> = {
  m: { suit: ['사각', '5부', '전신'], cap: ['기본', '줄무늬', '꽃무늬'], goggles: ['둥근', '레이싱', '마스크'] },
  f: { suit: ['원피스', '반신', '긴소매'], cap: ['기본', '줄무늬', '꽃무늬'], goggles: ['둥근', '레이싱', '마스크'] },
}

type LockerProps = { look: Look; onChange: (l: Look) => void; onDone: () => void; onBack: () => void }

export function LockerPanel({ look, onChange, onDone, onBack }: LockerProps) {
  const [tab, setTab] = useState<Wearable>('suit')
  const item = look[tab]
  const label = TABS.find(([t]) => t === tab)![1]
  const change = (patch: Partial<typeof item>) => onChange({ ...look, [tab]: { ...item, ...patch } })
  return (
    <section className="dressing" aria-label="탈의실">
      <h2>탈의실</h2>
      <div className="tabs" role="group" aria-label="고를 물건">
        {TABS.map(([t, text]) => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{text}</button>)}
      </div>
      <fieldset>
        <legend>{label} 모양</legend>
        <div className="choices">
          {STYLES[look.gender][tab].map((text, i) => (
            <label key={text}><input type="radio" name={`${tab}-style`} checked={item.style === i} onChange={() => change({ style: i })} />{text}</label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>{label} 색상</legend>
        <div className="swatches">
          {PRESETS.map((c) => (
            <label key={c.hex} style={{ background: c.hex }}>
              <input type="radio" name={`${tab}-color`} aria-label={c.name} checked={item.color === c.hex} onChange={() => change({ color: c.hex })} />
            </label>
          ))}
        </div>
        <label className="free-color">직접 고르기<input type="color" value={item.color} onChange={(e) => change({ color: e.target.value.toLowerCase() })} /></label>
      </fieldset>
      <div className="next"><button onClick={onBack}>광장으로</button><button className="accent" onClick={onDone}>선택 완료</button></div>
    </section>
  )
}

export function ShowerPanel({ wash, onWater, onDone, onBack }: { wash: RefObject<Wash>; onWater: (on: boolean) => void; onDone: () => void; onBack: () => void }) {
  const [, redraw] = useState(0)
  useEffect(() => {
    const id = setInterval(() => redraw((n) => n + 1), 200)
    return () => clearInterval(id)
  }, [])
  const w = washAt(wash.current, Date.now())
  const change = (next: Wash) => {
    wash.current = next
    redraw((n) => n + 1)
  }
  const status = (part: Part) => {
    if (w.scrubbing === part) return '거품 내는 중…'
    if (w[part] > 0) return w.water ? '헹구는 중…' : '물을 틀어 헹궈 주세요'
    return w[`${part}Done`] ? '깨끗해졌어요 ✓' : '아직 안 씻었어요'
  }
  return (
    <section className="dressing" aria-label="샤워장" data-small>
      <h2>샤워장</h2>
      <div className="washing">
        <button aria-pressed={w.water} onClick={() => { onWater(!w.water); change(toggleWater(wash.current, Date.now())) }}>{w.water ? '물 끄기' : '물 켜기'}</button>
        <button disabled={!!w.scrubbing} onClick={() => change(scrub(wash.current, 'hair', Date.now()))}>샴푸</button>
        <button disabled={!!w.scrubbing} onClick={() => change(scrub(wash.current, 'body', Date.now()))}>워시</button>
      </div>
      <p className="help" role="status">머리: {status('hair')}<br />몸: {status('body')}</p>
      <div className="next"><button onClick={onBack}>탈의실로</button><button className="accent" onClick={onDone}>수영장으로</button></div>
    </section>
  )
}
