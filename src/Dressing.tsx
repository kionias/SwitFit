import { type ReactNode, type RefObject, useEffect, useState } from 'react'
import type { HallArea } from '../shared/motion'
import { CAP_INKS, type Goggles, type Look, NO_BAND, type Outfit, type Suit } from '../shared/protocol'
import { CAPS, capInk, GOGGLES, type Hsl, hexToHsl, hslToHex, PRESETS, SWIMSUITS, WARDROBE } from './colors'
import { type Part, type Wash, scrub, toggleWater, washAt } from './shower'

type FieldProps = {
  label: string; name: string; value: string; onChange: (hex?: string) => void
  /** What is stored now, which cancelling puts back; nothing if the colour is only a default. */ saved: string | undefined
}
/** The browser's own colour window has no button to close it, so this one is part of the page. */
function FreeColor({ label, value, saved, onChange }: Omit<FieldProps, 'name'>) {
  const [open, setOpen] = useState<{ saved: string | undefined; hsl: Hsl }>()
  if (!open) return <button className="free-color" onClick={() => setOpen({ saved, hsl: hexToHsl(value) })}>직접 고르기<i style={{ background: value }} /></button>
  // A swatch or product chosen meanwhile moves the sliders too.
  const hsl = hslToHex(...open.hsl) === value ? open.hsl : hexToHsl(value)
  const pick = (next: Hsl) => { setOpen({ ...open, hsl: next }); onChange(hslToHex(...next)) }
  const Dropper = (window as { EyeDropper?: new () => { open(): Promise<{ sRGBHex: string }> } }).EyeDropper
  // Closing the eyedropper with Escape rejects, which is not an error.
  const drop = () => new Dropper!().open().then((r) => pick(hexToHsl(r.sRGBHex.toLowerCase())), () => {})
  const close = () => setOpen(undefined)
  const hue = (s: number, l: number) => `linear-gradient(to right, ${[0, 60, 120, 180, 240, 300, 360].map((h) => `hsl(${h} ${s}% ${l}%)`)})`
  const [h, s, l] = hsl
  const tracks = [hue(s, l), `linear-gradient(to right, hsl(${h} 0% ${l}%), hsl(${h} 100% ${l}%))`, `linear-gradient(to right, #000, hsl(${h} ${s}% 50%), #fff)`]
  return (
    <div className="picker" role="group" aria-label={`${label} 직접 고르기`} ref={(el) => el?.scrollIntoView({ block: 'nearest' })}
      onKeyDown={(e) => { if (e.key === 'Escape') { onChange(open.saved); close() } }}>
      <i style={{ background: value }} />
      {['색조', '채도', '밝기'].map((text, i) => (
        <label key={text}>{text}<input type="range" max={i ? 100 : 360} value={Math.round(hsl[i])} style={{ background: tracks[i] }} onChange={(e) => pick(hsl.map((v, j) => j === i ? +e.target.value : v) as Hsl)} /></label>
      ))}
      <div className="next">
        {Dropper && <button onClick={drop}>스포이드</button>}
        <button onClick={() => { onChange(open.saved); close() }}>✕ 취소</button>
        <button className="accent" onClick={close}>확인</button>
      </div>
    </div>
  )
}

function ColorField({ label, name, value, saved, onChange }: FieldProps) {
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
      <FreeColor key={name} label={label} value={value} saved={saved} onChange={onChange} />
    </fieldset>
  )
}

type Tab<K> = [key: K, name: string, styles?: string[]]
type Worn = { style?: number; color: string }
type DresserProps<K extends string> = {
  title: string; tabs: Tab<K>[]; worn: Record<K, Worn>; onChange: (key: K, patch: Partial<Worn>) => void
  more?: (tab: K) => ReactNode; /** Instead of the one colour. */ own?: (tab: K) => ReactNode; onDone: () => void; onBack: () => void
}
/** Shapes and colours for one thing to wear at a time. */
function Dresser<K extends string>({ title, tabs, worn, onChange, more, own, onDone, onBack }: DresserProps<K>) {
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
      {own?.(tab) || !(tab === 'band' && style === NO_BAND) && <ColorField label={`${label} 색상`} name={`${tab}-color`} value={color} saved={color} onChange={(hex) => onChange(tab, { color: hex! })} />}
      {more?.(tab)}
      <div className="next"><button onClick={onBack}>← 광장</button><button className="accent" onClick={onDone}>다 골랐어요 →</button></div>
    </section>
  )
}

type Leave = { onDone: () => void; onBack: () => void }
const SUITS: Record<Look['gender'], string[]> = { m: ['사각', '5부', '전신', '숏사각', '보드 쇼츠', '래쉬가드', '민소매 래쉬', '래쉬 레깅스'], f: ['원피스', '반신', '긴소매', '탱크탑 쇼츠', '탱크탑 레깅스', '스커트', '래쉬가드', '커버업'] }

type Hues = Record<string, string | number | boolean | undefined>
type PickerProps<T> = {
  id: string; item: T; onChange: (item: T) => void; products: (T & { name: string })[]
  /** Colours of the little picture of a product: middle, edge, and outline. */
  chip: (p: T) => [string?, string?, string?]
  /** The parts with a colour of their own, and that colour now. */
  parts: [key: keyof T & string, name: string, hex: string][]; children?: (part: keyof T) => ReactNode
}
/** Ready-made products, or a colour for each part. */
function Picker<T extends object>({ id, item, onChange, products, chip, parts, children }: PickerProps<T>) {
  const [part, setPart] = useState<string>(parts[0][0])
  // The chosen part may be gone after changing shape or pattern.
  const [key, label, hex] = parts.find(([p]) => p === part) ?? parts[0]
  const same = (a: Hues, b: Hues) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => a[k] === b[k])
  return (
    <>
      <fieldset>
        <legend>추천 제품</legend>
        <div className="products">
          {products.map(({ name, ...rest }) => {
            const p = rest as unknown as T
            const [middle, edge, outline] = chip(p)
            return (
              <button key={name} aria-label={name} title={name} aria-pressed={same(p as Hues, item as Hues)} onClick={() => onChange(p)}>
                <span style={{ background: middle, borderColor: edge, outlineColor: outline }} />
              </button>
            )
          })}
        </div>
      </fieldset>
      <div className="tabs parts" role="group" aria-label="색을 바꿀 부분">
        {parts.map(([p, name]) => <button key={p} aria-pressed={key === p} onClick={() => setPart(p)}>{name}</button>)}
      </div>
      <ColorField label={`${label} 색상`} name={`${id}-${key}`} value={hex} saved={(item as Hues)[key] as string | undefined} onChange={(c) => {
        const next = { ...item, [key]: c }
        // A part without a colour of its own goes back to following its default.
        if (c === undefined) delete next[key]
        onChange(next)
      }} />
      {children?.(key)}
    </>
  )
}

const GoggleColors = ({ goggles, onChange }: { goggles: Goggles; onChange: (g: Goggles) => void }) => (
  <Picker id="goggles" item={goggles} onChange={onChange} products={GOGGLES} chip={(g) => [g.lens, g.color, g.strap]}
    parts={[['color', '테', goggles.color], ['strap', '끈', goggles.strap ?? goggles.color], ['lens', '렌즈', goggles.lens ?? '#8fd3e6']]}>
    {(part) => part === 'lens' && (
      <div className="choices">
        {([['투명', undefined], ['미러', true]] as const).map(([name, on]) => (
          <label key={name}><input type="radio" name="goggles-mirror" checked={goggles.mirror === on} onChange={() => { const { mirror, ...rest } = goggles; onChange(on ? { ...rest, mirror: on } : rest) }} />{name}</label>
        ))}
      </div>
    )}
  </Picker>
)

const PRINTS = ['무지', '빔', '결', '꽃', '그래픽', '옆선', '그라데이션']
const CAP_PRINTS = ['무지', '물방울', '하트', '체크', '리본', '물결', '별', '오리', '펭귄', '곰돌이', '고양이', '상어', '드래곤', '인어', '딸기', '꽃다발', '물고기', '토끼']
type SuitProps = { id: string; item: Suit; onChange: (s: Suit) => void; products: (Suit & { name: string })[]; /** What the second colour is for, if anything. */ second?: string; /** Until one is chosen. */ plain?: string; /** Names of the patterns to choose from. */ prints?: string[] }
const SuitColors = ({ id, item, onChange, products, second, plain = '#ffffff', prints }: SuitProps) => (
  <>
    {prints && (
      <fieldset>
        <legend>무늬</legend>
        <div className="choices">
          {prints.map((name, i) => (
            <label key={name}><input type="radio" name={`${id}-pattern`} checked={(item.pattern ?? 0) === i} onChange={() => { const { pattern, ...rest } = item; onChange(i ? { ...rest, pattern: i } : rest) }} />{name}</label>
          ))}
        </div>
      </fieldset>
    )}
    <Picker id={id} item={item} onChange={onChange} products={products} chip={(s) => [s.accent ?? s.color, s.color, s.color]}
      parts={[['color', '바탕', item.color], ...(second ? [['accent', second, item.accent ?? plain] as [keyof Suit & string, string, string]] : [])]} />
  </>
)

export function LockerPanel({ look, onChange, ...leave }: { look: Look; onChange: (l: Look) => void } & Leave) {
  return (
    <Dresser title="탈의실" worn={look} {...leave} onChange={(key, patch) => onChange({ ...look, [key]: { ...look[key], ...patch } })}
      own={(tab) => tab === 'goggles' ? <GoggleColors goggles={look.goggles} onChange={(goggles) => onChange({ ...look, goggles })} />
        : tab === 'cap' ? <SuitColors id="cap" item={look.cap} products={CAPS} prints={CAP_PRINTS} plain={capInk(look.cap)} second={look.cap.pattern && look.cap.pattern <= CAP_INKS ? '무늬' : undefined} onChange={(cap) => onChange({ ...look, cap })} />
        : tab === 'suit' && <SuitColors key={look.gender} id="suit" item={look.suit} products={SWIMSUITS[look.gender]} second="무늬·하의" prints={PRINTS} onChange={(suit) => onChange({ ...look, suit })} />}
      tabs={[['suit', '🩱 수영복', SUITS[look.gender]], ['cap', '🌼 수모', ['기본', '줄무늬', '꽃무늬']], ['goggles', '🥽 수경', ['둥근', '레이싱', '마스크', '슬림', '선수용', '각진', '와이드']], ['fins', '🦶 오리발']]}
      more={(tab) => tab === 'fins' && <ColorField label="오리발 끝단 색상" name="fins-tip" value={look.fins.tip} saved={look.fins.tip} onChange={(tip) => onChange({ ...look, fins: { ...look.fins, tip: tip! } })} />} />
  )
}

const BANDS: Tab<'band'> = ['band', '🎀 머리띠', ['얇은', '넓은', '리본', '없음']]
const HALL_TABS: Record<HallArea, Tab<keyof Outfit>[]> = {
  gym: [['top', '👕 옷', ['민소매', '반팔', '후드', '머슬핏', '긴팔', '반집업', '나시']], ['bottom', '🩳 바지', ['반바지', '조거', '레깅스', '와이드 5부', '레깅스 반바지', '스커트']], ['feet', '👟 신발', ['러닝화', '하이탑', '단화', '청키', '다이얼', '슬립온', '레이싱']], BANDS],
  yoga: [['top', '🧘 옷', ['민소매', '반팔', '랩 긴소매', '크롭 집업', '힙커버', '슬림 긴팔', '레이서백']], ['bottom', '👖 바지', ['레깅스', '와이드', '하렘', '부츠컷', '반바지 레깅스', '스커트 레깅스']], ['feet', '🧦 양말', ['발목', '긴', '발가락']], BANDS],
}

export function HallLockerPanel({ hall, outfit, onChange, ...leave }: { hall: HallArea; outfit: Outfit; onChange: (o: Outfit) => void } & Leave) {
  const own = (tab: keyof Outfit) => {
    const products = tab !== 'band' && WARDROBE[hall][tab]
    if (!products) return null
    const second = { top: '무늬', bottom: outfit.bottom.style > 3 && '속바지', feet: '밑창' }[tab] || undefined
    return <SuitColors key={tab} id={tab} item={outfit[tab]} products={products} second={second} plain={{ top: '#ffffff', bottom: '#2b3036', feet: '#f2f2f2' }[tab]} prints={tab === 'top' ? PRINTS : undefined} onChange={(item) => onChange({ ...outfit, [tab]: item })} />
  }
  return <Dresser own={own} title={`${hall === 'gym' ? '헬스장' : '요가원'} 탈의실`} tabs={HALL_TABS[hall]} worn={outfit} {...leave} onChange={(key, patch) => onChange({ ...outfit, [key]: { ...outfit[key], ...patch } })} />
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
