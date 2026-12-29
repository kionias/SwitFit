import { type RefObject, useEffect, useState } from 'react'
import type { HallArea } from '../shared/motion'
import { type Look, NO_BAND, type Outfit } from '../shared/protocol'
import { PRESETS } from './colors'
import { type Part, type Wash, scrub, toggleWater, washAt } from './shower'

type Wearable = 'suit' | 'cap' | 'goggles'
const TABS: [Wearable | 'fins', string][] = [['suit', '🩱 수영복'], ['cap', '🌼 수모'], ['goggles', '🥽 수경'], ['fins', '🦶 오리발']]
const STYLES: Record<Look['gender'], Record<Wearable, string[]>> = {
  m: { suit: ['사각', '5부', '전신'], cap: ['기본', '줄무늬', '꽃무늬'], goggles: ['둥근', '레이싱', '마스크'] },
  f: { suit: ['원피스', '반신', '긴소매'], cap: ['기본', '줄무늬', '꽃무늬'], goggles: ['둥근', '레이싱', '마스크'] },
}

function ColorField({ label, name, value, onChange }: { label: string; name: string; value: string; onChange: (hex: string) => void }) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="swatches">
        {PRESETS.map((c) => (
          <label key={c.hex} style={{ background: c.hex }}>
            <input type="radio" name={name} aria-label={c.name} checked={value === c.hex} onChange={() => onChange(c.hex)} />
          </label>
        ))}
      </div>
      <label className="free-color">직접 고르기<input type="color" value={value} onChange={(e) => onChange(e.target.value.toLowerCase())} /></label>
    </fieldset>
  )
}

type LockerProps = { look: Look; onChange: (l: Look) => void; onDone: () => void; onBack: () => void }

export function LockerPanel({ look, onChange, onDone, onBack }: LockerProps) {
  const [tab, setTab] = useState<Wearable | 'fins'>('suit')
  const label = TABS.find(([t]) => t === tab)![1].split(' ')[1]
  const change = (patch: object) => onChange({ ...look, [tab]: { ...look[tab], ...patch } })
  return (
    <section className="dressing" aria-label="탈의실">
      <h2>탈의실</h2>
      <div className="tabs" role="group" aria-label="고를 물건">
        {TABS.map(([t, text]) => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{text}</button>)}
      </div>
      {tab !== 'fins' && (
        <fieldset>
          <legend>{label} 모양</legend>
          <div className="choices">
            {STYLES[look.gender][tab].map((text, i) => (
              <label key={text}><input type="radio" name={`${tab}-style`} checked={look[tab].style === i} onChange={() => change({ style: i })} />{text}</label>
            ))}
          </div>
        </fieldset>
      )}
      <ColorField label={`${label} 색상`} name={`${tab}-color`} value={look[tab].color} onChange={(color) => change({ color })} />
      {tab === 'fins' && <ColorField label="오리발 끝단 색상" name="fins-tip" value={look.fins.tip} onChange={(tip) => change({ tip })} />}
      <div className="next"><button onClick={onBack}>← 광장</button><button className="accent" onClick={onDone}>다 골랐어요 →</button></div>
    </section>
  )
}

const HALL_TABS: Record<HallArea, [keyof Outfit, string, string[]][]> = {
  gym: [['top', '👕 옷', ['민소매', '반팔', '후드']], ['bottom', '🩳 바지', ['반바지', '조거', '레깅스']], ['feet', '👟 신발', ['러닝화', '하이탑', '단화']], ['band', '🎀 머리띠', ['얇은', '넓은', '리본', '없음']]],
  yoga: [['top', '🧘 옷', ['민소매', '반팔', '랩 긴소매']], ['bottom', '👖 바지', ['레깅스', '와이드', '하렘']], ['feet', '🧦 양말', ['발목', '긴', '발가락']], ['band', '🎀 머리띠', ['얇은', '넓은', '리본', '없음']]],
}

export function HallLockerPanel({ hall, outfit, onChange, onDone, onBack }: { hall: HallArea; outfit: Outfit; onChange: (o: Outfit) => void; onDone: () => void; onBack: () => void }) {
  const [tab, setTab] = useState<keyof Outfit>('top')
  const [, text, styles] = HALL_TABS[hall].find(([t]) => t === tab)!
  const label = text.split(' ')[1]
  const change = (patch: Partial<Outfit['top']>) => onChange({ ...outfit, [tab]: { ...outfit[tab], ...patch } })
  const place = hall === 'gym' ? '헬스장' : '요가원'
  return (
    <section className="dressing" aria-label={`${place} 탈의실`}>
      <h2>{place} 탈의실</h2>
      <div className="tabs" role="group" aria-label="고를 물건">
        {HALL_TABS[hall].map(([t, name]) => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{name}</button>)}
      </div>
      <fieldset>
        <legend>{label} 모양</legend>
        <div className="choices">
          {styles.map((name, i) => (
            <label key={name}><input type="radio" name={`${tab}-style`} checked={outfit[tab].style === i} onChange={() => change({ style: i })} />{name}</label>
          ))}
        </div>
      </fieldset>
      {!(tab === 'band' && outfit.band.style === NO_BAND) && <ColorField label={`${label} 색상`} name={`${tab}-color`} value={outfit[tab].color} onChange={(color) => change({ color })} />}
      <div className="next"><button onClick={onBack}>← 광장</button><button className="accent" onClick={onDone}>다 골랐어요 →</button></div>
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
    <section className="dressing" aria-label="샤워장">
      <h2>샤워장</h2>
      <div className="washing">
        <button aria-pressed={w.water} onClick={() => { onWater(!w.water); change(toggleWater(wash.current, Date.now())) }}>{w.water ? '🚿 끄기' : '🚿 물 켜기'}</button>
        <button disabled={!!w.scrubbing} onClick={() => change(scrub(wash.current, 'hair', Date.now()))}>🧴 샴푸</button>
        <button disabled={!!w.scrubbing} onClick={() => change(scrub(wash.current, 'body', Date.now()))}>🫧 워시</button>
      </div>
      <p className="help" role="status">머리: {status('hair')}<br />몸: {status('body')}</p>
      <div className="next"><button onClick={onBack}>← 탈의실</button><button className="accent" onClick={onDone}>수영장 가기 →</button></div>
    </section>
  )
}
