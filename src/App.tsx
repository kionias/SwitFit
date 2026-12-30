import { Component, type ReactNode, Suspense, lazy, useEffect, useState } from 'react'
import { ROOM_CONFIG, resolveRoomForPath } from '../shared/config'
import { newRoomCode, roomFromPath } from '../shared/protocol'
import { Entry } from './Entry'
import type { Profile } from './profile'

const PoolRoom = lazy(() => import('./PoolRoom'))
const Scene = lazy(() => import('./scene/Scene'))

const webgl = (() => {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
})()

class Failure extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="card">
        <h1>수영장을 열지 못했어요</h1>
        <p>인터넷 연결을 확인하고 다시 시도해 주세요.</p>
        <button className="primary" onClick={() => location.reload()}>다시 열기</button>
      </main>
    )
  }
}

export function App() {
  const [path, setPath] = useState(location.pathname)
  const [profile, setProfile] = useState<Profile | null>(null)
  useEffect(() => {
    const onPop = () => { setProfile(null); setPath(location.pathname) }
    addEventListener('popstate', onPop)
    return () => removeEventListener('popstate', onPop)
  }, [])

  if (!webgl) {
    return (
      <main className="card">
        <h1>3D 화면을 볼 수 없어요</h1>
        <p>이 브라우저에서는 3D 화면을 볼 수 없어요. Chrome이나 Safari로 열어 주세요.</p>
      </main>
    )
  }

  const go = (to: string) => {
    history.pushState(null, '', to)
    setPath(to)
  }
  const pathRoom = roomFromPath(path)
  const room = resolveRoomForPath(path, roomFromPath)
  const singleRoom = ROOM_CONFIG.mode === 'single'
  if (room && profile) {
    return <Failure><Suspense fallback={<p className="loading" role="status">광장을 준비하고 있어요…</p>}><PoolRoom key={room} room={room} profile={profile} /></Suspense></Failure>
  }
  return (
    <Failure>
      <Suspense fallback={null}><Scene now={Date.now} /></Suspense>
      {room || path === '/' ? (
        <Entry key={path} invited={!!pathRoom} singleRoom={singleRoom} onEnter={(p) => {
          setProfile(p)
          if (!singleRoom && !pathRoom) go(`/r/${newRoomCode()}`)
        }} />
      ) : (
        <main className="card">
          <h1>SwitFit</h1>
          <p role="alert">링크가 올바르지 않아요. 친구에게 다시 받아 주세요.</p>
          <button className="primary" onClick={() => go('/')}>{singleRoom ? '광장으로 가기' : '새 수영장 만들기'}</button>
        </main>
      )}
    </Failure>
  )
}
