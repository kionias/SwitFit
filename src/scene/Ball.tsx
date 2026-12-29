import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { type Group, SphereGeometry } from 'three'
import { type Ball as BallState, ballAt, inPool, sample } from '../../shared/motion'
import type { Player } from '../../shared/protocol'
import { DECK_Y, TAP_PX, painted } from './kit'
import { model, part } from './shapes'

const R = 0.32
const shape = model(...['#ff7d6b', '#ffffff', '#56b4f0', '#ffffff', '#ffc93c', '#ffffff'].map((c, i) =>
  part(new SphereGeometry(R, 10, 20, (i * Math.PI) / 3, Math.PI / 3), c)))
const touch = new SphereGeometry(0.65, 8, 6)

export function Ball({ ball, players, now, onBall }: { ball: BallState; players: ReadonlyMap<string, Player>; now: () => number; onBall?: () => void }) {
  const root = useRef<Group>(null)
  useFrame(() => {
    const g = root.current!
    const t = now()
    if ('holder' in ball) {
      const p = players.get(ball.holder)
      g.visible = !!p
      if (!p) return
      const pose = sample(p.act, t)
      g.position.set(pose.x, pose.inWater ? 0.72 : DECK_Y + 1.5, pose.z)
      return
    }
    g.visible = true
    const { x, z, h } = ballAt(ball, t)
    const wet = inPool({ x, z })
    g.position.set(x, h + (wet ? 0.16 + Math.sin(t / 700) * 0.03 : DECK_Y + R), z)
    const rolled = Math.min(t - ball.t0, 2000) / 1000
    g.rotation.set(0.5 + rolled * (ball.to.z - ball.from.z) * 0.6, 0.4, 0.3 - rolled * (ball.to.x - ball.from.x) * 0.6)
  })
  return (
    <group ref={root}>
      <mesh geometry={shape} material={painted} castShadow />
      <mesh geometry={touch} visible={false} onClick={(e) => {
        if ('holder' in ball) return
        e.stopPropagation()
        if (e.delta <= TAP_PX) onBall?.()
      }} />
    </group>
  )
}
