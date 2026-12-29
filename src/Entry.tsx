import { type FormEvent, useState } from 'react'
import { type Look, MAX_NAME, cleanName } from '../shared/protocol'
import { CAPS, SUITS } from './colors'
import { type Profile, loadProfile, saveProfile } from './profile'

export function Entry({ onEnter }: { onEnter: (p: Profile) => void }) {
  const [saved] = useState(loadProfile)
  const [name, setName] = useState(saved.name)
  const [look, setLook] = useState<Look>(saved.look)
  const [missing, setMissing] = useState(false)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const clean = cleanName(name)
    if (!clean) return setMissing(true)
    const profile = { name: clean, look }
    saveProfile(profile)
    onEnter(profile)
  }
  const swatches = (label: string, key: keyof Look, colors: typeof CAPS) => (
    <fieldset>
      <legend>{label}</legend>
      <div className="swatches">
        {colors.map((c, i) => (
          <label key={c.hex} style={{ background: c.hex }}>
            <input type="radio" name={key} aria-label={c.name} checked={look[key] === i} onChange={() => setLook({ ...look, [key]: i })} />
          </label>
        ))}
      </div>
    </fieldset>
  )
  return (
    <main className="card">
      <h1>수영장에 들어가기</h1>
      <form onSubmit={submit} noValidate>
        <label className="field">
          친구들이 알아볼 이름
          <input value={name} maxLength={MAX_NAME * 2} autoComplete="nickname" aria-invalid={missing} aria-describedby="name-help"
            onChange={(e) => { setName(e.target.value); setMissing(false) }} />
        </label>
        <p id="name-help" className={missing ? 'help error' : 'help'} role={missing ? 'alert' : undefined}>
          {missing ? '이름을 입력해 주세요.' : `최대 ${MAX_NAME}자`}
        </p>
        {swatches('수모', 'cap', CAPS)}
        {swatches('수영복', 'suit', SUITS)}
        <button className="primary">풍덩!</button>
      </form>
      <p className="help">링크를 아는 사람은 누구나 들어올 수 있어요.</p>
    </main>
  )
}
