import { Bone, Euler, Object3D, Vector3 } from 'three'

/**
 * Degrees. `swing` is where the limb points in the world, whatever the body does: 0 down, 90 forward, 180 up.
 * `spread` opens it sideways, `bend` is the elbow or knee, `twist` turns it about itself (a bent elbow or knee then points in or out),
 * and `point` stretches the toes.
 */
export type Limb = [swing: number, spread?: number, bend?: number, twist?: number, point?: number]
/** `lean` tips the body forward (90 is face down, -90 on the back), `side` to its right. `arms` and `legs` mean both unless the right one is given. */
export type Pose = { lean?: number; side?: number; nod?: number; look?: number; /** 0 to 1, chin to the chest. */ tuck?: number; arms?: Limb; armR?: Limb; legs?: Limb; legR?: Limb }
/** What must stay in place: this point at a height and distance forward, or the whole figure resting on the mat. */
export type Anchor = 'mat' | [part: 'feet' | 'hips' | 'hands', y: number, z: number]

/** Radians: lean, side, nod, look, then swing, twist, bend, spread, and point for the left arm, right arm, left leg, right leg, and last `tuck`; one flat list, so blending is simple. */
export type Frame = number[]

const RAD = Math.PI / 180
export function frame({ lean = 0, side = 0, nod = 0, look = 0, tuck = 0, arms = [0, 10], armR = arms, legs = [0], legR = legs }: Pose): Frame {
  const limb = ([swing, spread = 0, bend = 0, twist = 0, point = 0]: Limb, s: 1 | -1, knee: 1 | -1) =>
    [-swing - lean, s * twist, knee * bend, s * spread - side, point]
  return [lean, side, nod, look, ...limb(arms, 1, -1), ...limb(armR, -1, -1), ...limb(legs, 1, 1), ...limb(legR, -1, 1), tuck / RAD].map((d) => d * RAD)
}
export const mix = (a: Frame, b: Frame, k: number): Frame => a.map((v, i) => v + (b[i] - v) * k)

/** Metres from the shoulder or hip: where it is on the body, the middle of the elbow or knee, half the length that bends, the ankle,
 * and `reach`, how much longer it gets for training. */
export const LIMBS = {
  arm: { x: 0.142, y: 0.14, bend: 0.13, zone: 0.03, ankle: 0.25, reach: 0.096 },
  leg: { x: 0.075, y: -0.15, bend: 0.145, zone: 0.035, ankle: 0.265, reach: 0.045 },
}
/** People in the gym and yoga room have longer limbs and a smaller head, or their hands could not meet above it. */
export const LIMB_SCALE = 1.25
export const HEAD_Y = 0.4
/** Height of the body's middle when standing, soles included. */
export const STAND_Y = 0.638

/** Bones of one arm or leg. Two half bends keep the limb round where one sharp bend would flatten it. */
export function joint(kind: keyof typeof LIMBS, long = false) {
  const { bend, zone, ankle, reach } = LIMBS[kind]
  const more = long ? reach / 3 : 0
  const [root, mid, low, end] = [0, 1, 2, 3].map(() => new Bone())
  root.add(mid)
  mid.add(low)
  low.add(end)
  mid.position.y = zone - bend - more
  low.position.y = -2 * zone - more
  end.position.y = bend + zone - ankle - more
  return { root, mid, low, end }
}
export type Joint = ReturnType<typeof joint>
export function flex(j: Joint, angle: number, point = 0) {
  j.mid.rotation.x = j.low.rotation.x = angle / 2
  j.end.rotation.x = point
}
/** Takes the limb's five numbers from `at` on; twisting comes first so it turns the limb about itself. */
export function pose(limb: Object3D, j: Joint, f: Frame, at: number) {
  limb.rotation.set(f[at], f[at + 1], f[at + 3], 'XZY')
  flex(j, f[at + 2], f[at + 4])
}

/** Where the head sits on the body. Lying down it comes up a little, as on a pillow, because it is bigger than the chest is deep. */
export function headAt(f: Frame): { y: number; z: number } {
  const tuck = f[24]
  return { y: HEAD_Y - 0.13 * tuck, z: -0.1 * Math.sin(f[0]) + 0.17 * tuck }
}

const BLINK_S = 0.14
/** Whether somebody's eyes are closed for a blink; `seed` (0 to 1) gives everyone their own rhythm. */
export function eyesShut(seconds: number, seed: number): boolean {
  const every = 3 + seed * 2
  const at = seconds + seed * 97
  const since = at % every
  // Now and then twice in a row.
  return since < BLINK_S || (Math.floor(at / every) % 4 === 0 && since > 0.3 && since < 0.3 + BLINK_S)
}

export const turnTowards = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k

const body = new Object3D()
const rig = (['armL', 'armR', 'legL', 'legR'] as const).map((name) => {
  const kind = name.startsWith('arm') ? 'arm' : 'leg'
  const holder = new Object3D()
  const j = joint(kind, true)
  holder.position.set(LIMBS[kind].x * (name.endsWith('L') ? 1 : -1), LIMBS[kind].y, 0)
  holder.scale.setScalar(LIMB_SCALE)
  holder.add(j.root)
  body.add(holder)
  return { holder, j }
})
const HAND = new Vector3(0, 0.25 - 0.27, 0.005)
const HEEL = new Vector3(0, 0.265 - 0.325, -0.05)
const TOE = new Vector3(0, 0.265 - 0.325, 0.12)
const HEAD = new Vector3()
/** Balls the figure rests on: x, y, z, radius. */
const TRUNK = [[0, -0.07, 0, 0.14], [0, 0.08, 0, 0.13]].map(([x, y, z, r]) => ({ at: new Vector3(x, y, z), r }))

const spots = () => ({ handL: new Vector3(), handR: new Vector3(), elbowL: new Vector3(), elbowR: new Vector3(), kneeL: new Vector3(), kneeR: new Vector3(), footL: new Vector3(), footR: new Vector3(), hips: new Vector3() })
const euler = new Euler()

/**
 * Where hands, feet, and joints are, measured from the middle of the body, the lowest point of all,
 * and `place`: how far to move the body so that `anchor` holds, with the floor at 0.
 */
export function locate(f: Frame, anchor: Anchor = 'mat') {
  body.rotation.copy(euler.set(f[0], 0, f[1]))
  rig.forEach(({ holder, j }, i) => pose(holder, j, f, 4 + i * 5))
  body.updateMatrixWorld(true)
  const at = spots()
  /** Lowest point of the left and right foot. */
  const soles: number[] = []
  const touching: [Vector3, number][] = []
  rig.forEach(({ j }, i) => {
    const side = i % 2 ? 'R' : 'L'
    const joint = at[`${i < 2 ? 'elbow' : 'knee'}${side}`].setFromMatrixPosition(j.mid.matrixWorld).lerp(HEAD.setFromMatrixPosition(j.low.matrixWorld), 0.5)
    touching.push([joint, i < 2 ? 0.055 : 0.072])
    if (i < 2) touching.push([at[`hand${side}`].copy(HAND).applyMatrix4(j.end.matrixWorld), 0.055])
    else {
      const heel = HEEL.clone().applyMatrix4(j.end.matrixWorld)
      const toe = TOE.clone().applyMatrix4(j.end.matrixWorld)
      at[`foot${side}`].copy(heel).lerp(toe, 0.4)
      soles.push(Math.min(heel.y, toe.y) - 0.012)
      touching.push([heel, 0.012], [toe, 0.012])
    }
  })
  at.hips.set(0, LIMBS.leg.y, 0).applyMatrix4(body.matrixWorld)
  for (const t of TRUNK) touching.push([t.at.clone().applyMatrix4(body.matrixWorld), t.r])
  const { y: headY, z: headZ } = headAt(f)
  const head = new Vector3(0, 0.02, 0).applyEuler(new Euler(f[2], f[3], 0)).add(HEAD.set(0, headY, headZ)).applyMatrix4(body.matrixWorld)
  touching.push([head, 0.24])
  const range = (axis: 'x' | 'y' | 'z') => [Math.min(...touching.map(([p, r]) => p[axis] - r)), Math.max(...touching.map(([p, r]) => p[axis] + r))]
  const lowest = range('y')[0]
  const middle = (axis: 'x' | 'z') => -(range(axis)[0] + range(axis)[1]) / 2
  const place = new Vector3()
  if (anchor === 'mat') place.set(middle('x'), -lowest, middle('z'))
  else {
    const [part, y, z] = anchor
    const held = part === 'hips' ? at.hips : at[part === 'feet' ? 'footL' : 'handL'].clone().lerp(at[part === 'feet' ? 'footR' : 'handR'], 0.5)
    place.set(0, y - (part === 'feet' ? lowest : held.y), z - held.z)
  }
  return { ...at, head, soles, lowest, place }
}

/** Bends the left arm or leg until its hand or foot is at [forward, height]; a foot stays level as far as the ankle lets it. */
export function reachFor(start: Frame, limb: 'arm' | 'leg', anchor: Anchor, [z, y]: readonly [number, number]): Frame {
  const f = [...start]
  const [swing, bend] = limb === 'arm' ? [4, 6] : [14, 16]
  const miss = () => {
    if (limb === 'leg') f[18] = Math.min(0.7, Math.max(-0.6, -(f[0] + f[swing] + f[bend])))
    const at = locate(f, anchor)
    const end = limb === 'arm' ? at.handL : at.footL
    return [end.z + at.place.z - z, end.y + at.place.y - y]
  }
  for (let i = 0; i < 15; i++) {
    const [a, b] = miss()
    if (Math.hypot(a, b) < 1e-4) break
    // Newton's method, with the slopes measured by a tiny step in each angle.
    const [[p, q], [r, s]] = [swing, bend].map((k) => {
      f[k] += 1e-4
      const [c, d] = miss()
      f[k] -= 1e-4
      return [(c - a) / 1e-4, (d - b) / 1e-4]
    })
    const det = p * s - r * q || 1e-6
    const step = (v: number) => Math.min(0.3, Math.max(-0.3, v))
    f[swing] -= step((a * s - b * r) / det)
    f[bend] -= step((b * p - a * q) / det)
    // Elbows bend one way, knees the other.
    f[bend] = limb === 'arm' ? Math.min(-0.05, f[bend]) : Math.max(0.05, f[bend])
  }
  miss()
  return f
}
