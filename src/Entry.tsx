import { type FormEvent, useState } from 'react'
import { MAX_NAME, cleanName } from '../shared/protocol'
import { type Profile, loadProfile, saveProfile } from './profile'

export function Entry({ invited, onEnter }: { invited: boolean; onEnter: (p: Profile) => void }) {
  const [saved] = useState(loadProfile)
  const [name, setName] = useState(saved.name)
  const [gender, setGender] = useState(saved.look.gender)
  const [checked, setChecked] = useState(false)
  const noName = checked && !cleanName(name)
  const noGender = checked && !gender

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setChecked(true)
    const clean = cleanName(name)
    if (!clean || !gender) return
    const profile = { name: clean, look: { ...saved.look, gender } }
    saveProfile(profile)
    onEnter(profile)
  }
  return (
    <main className="card">
      <h1>우리끼리 수영장</h1>
      <p>{invited ? '친구들이 기다리는 광장으로 들어가요.' : '링크 하나면 친구 30명까지 모여 함께 수영할 수 있어요.'}</p>
      <form onSubmit={submit} noValidate>
        <label className="field">
          닉네임
          <input value={name} maxLength={MAX_NAME * 2} autoComplete="nickname" aria-invalid={noName} aria-describedby="name-help" onChange={(e) => setName(e.target.value)} />
        </label>
        <p id="name-help" className={noName ? 'help error' : 'help'} role={noName ? 'alert' : undefined}>
          {noName ? '닉네임을 입력해 주세요.' : `최대 ${MAX_NAME}자`}
        </p>
        <fieldset aria-describedby={noGender ? 'gender-help' : undefined}>
          <legend>캐릭터</legend>
          <div className="choices">
            {([['m', '남'], ['f', '여']] as const).map(([g, label]) => (
              <label key={g}><input type="radio" name="gender" checked={gender === g} onChange={() => setGender(g)} />{label}</label>
            ))}
          </div>
          {noGender && <p id="gender-help" className="help error" role="alert">남, 여 중 하나를 골라 주세요.</p>}
        </fieldset>
        <button className="primary">광장으로 가기</button>
      </form>
      <p className="help">링크를 아는 사람은 누구나 들어올 수 있어요.</p>
    </main>
  )
}
