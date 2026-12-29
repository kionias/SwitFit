import { type ReactNode, type RefObject, useEffect, useState } from 'react'
import type { HallArea } from '../shared/motion'
import { type Look, NO_BAND, type Outfit } from '../shared/protocol'
import { PRESETS } from './colors'
import { type Part, type Wash, scrub, toggleWater, washAt } from './shower'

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

type Tab<K> = [key: K, name: string, styles?: string[]]
type Worn = { style?: number; color: string }
type DresserProps<K extends string> = {
  title: string; tabs: Tab<K>[]; worn: Record<K, Worn>; onChange: (key: K, patch: Partial<Worn>) => void
  more?: (tab: K) => ReactNode; onDone: () => void; onBack: () => void
}
/** Shapes and colours for one thing to wear at a time. */
function Dresser<K extends string>({ title, tabs, worn, onChange, more, onDone, onBack }: DresserProps<K>) {
  const [tab, setTab] = useState(tabs[0][0])
  const [, text, styles] = tabs.find(([t]) => t === tab)!
  const label = text.split(' ')[1]
  const { style, color } = worn[tab]
  return (
    <section className="dressing" aria-label={title}>
      <h2>{title}</h2>
      <div className="tabs" role="group" aria-label="고를 물건">
        {tabs.map(([t, name]) => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{name}</button>)}
      </div>
      {styles && (
        <fieldset>
          <legend>{label} 모양</legend>
          <div className="choices">
            {styles.map((name, i) => (
              <label key={name}><input type="radio" name={`${tab}-style`} checked={style === i} onChange={() => onChange(tab, { style: i })} />{name}</label>
            ))}
          </div>
        </fieldset>
      )}
      {!(tab === 'band' && style === NO_BAND) && <ColorField label={`${label} 색상`} name={`${tab}-color`} value={color} onChange={(hex) => onChange(tab, { color: hex })} />}
      {more?.(tab)}
      <div className="next"><button onClick={onBack}>← 광장</button><button className="accent" onClick={onDone}>다 골랐어요 →</button></div>
    </section>
  )
}

type Leave = { onDone: () => void; onBack: () => void }
const SUITS: Record<Look['gender'], string[]> = { m: ['사각', '5부', '전신'], f: ['원피스', '반신', '긴소매'] }

export function LockerPanel({ look, onChange, ...leave }: { look: Look; onChange: (l: Look) => void } & Leave) {
  return (
    <Dresser title="탈의실" worn={look} {...leave} onChange={(key, patch) => onChange({ ...look, [key]: { ...look[key], ...patch } })}
      tabs={[['suit', '🩱 수영복', SUITS[look.gender]], ['cap', '🌼 수모', ['기본', '줄무늬', '꽃무늬']], ['goggles', '🥽 수경', ['둥근', '레이싱', '마스크']], ['fins', '🦶 오리발']]}
      more={(tab) => tab === 'fins' && <ColorField label="오리발 끝단 색상" name="fins-tip" value={look.fins.tip} onChange={(tip) => onChange({ ...look, fins: { ...look.fins, tip } })} />} />
  )
}

const BANDS: Tab<'band'> = ['band', '🎀 머리띠', ['얇은', '넓은', '리본', '없음']]
const HALL_TABS: Record<HallArea, Tab<keyof Outfit>[]> = {
  gym: [['top', '👕 옷', ['민소매', '반팔', '후드']], ['bottom', '🩳 바지', ['반바지', '조거', '레깅스']], ['feet', '👟 신발', ['러닝화', '하이탑', '단화']], BANDS],
  yoga: [['top', '🧘 옷', ['민소매', '반팔', '랩 긴소매']], ['bottom', '👖 바지', ['레깅스', '와이드', '하렘']], ['feet', '🧦 양말', ['발목', '긴', '발가락']], BANDS],
}

export function HallLockerPanel({ hall, outfit, onChange, ...leave }: { hall: HallArea; outfit: Outfit; onChange: (o: Outfit) => void } & Leave) {
  return <Dresser title={`${hall === 'gym' ? '헬스장' : '요가원'} 탈의실`} tabs={HALL_TABS[hall]} worn={outfit} {...leave} onChange={(key, patch) => onChange({ ...outfit, [key]: { ...outfit[key], ...patch } })} />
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
