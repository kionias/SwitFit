import { useFrame } from '@react-three/fiber'
import { type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from 'react'
import {
  type Bone, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, Color, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, MathUtils, Matrix4, type Mesh, MeshBasicMaterial, MeshStandardMaterial, type Object3D, Shape, Skeleton, type SkinnedMesh, Sphere, SphereGeometry, TorusGeometry, TubeGeometry, Uint16BufferAttribute, Vector2, Vector3,
} from 'three'
import type { HallArea } from '../../shared/motion'
import { CAP_INKS, type Look, NO_BAND, type Outfit } from '../../shared/protocol'
import { capInk } from '../colors'
import type { Muscle } from '../exercises'
import type { Street } from '../street'
import { capArt } from './capArt'
import { type Frame, HEAD_Y, type Joint, LIMB_SCALE, LIMBS, eyesShut, headAt, joint, pose } from './figure'
import { box, calm, canvasTexture, once, painted } from './kit'
import { model, part, turned } from './shapes'
import { printed, textured } from './texture'

const SKIN = '#ffd4b8'
const HAIR = ['#241d1d', '#2c2423', '#1d1718', '#322827']
/** Multiplied with the chosen colour, so it always reads as a darker shade of it. */
const TRIM = '#8e9dab'

const ball = new SphereGeometry(1, 24, 18)
const PROFILE = [[0, -0.2], [0.09, -0.195], [0.142, -0.13], [0.15, -0.03], [0.137, 0.07], [0.125, 0.14], [0.085, 0.195], [0, 0.21]]
const lathe = (points: number[][], grow = 0) => turned(points.map(([x, y]) => [x && x + grow, y - (y < -0.19 ? grow : 0)]), 26)
/** Makes the hips as thin as the legs, front to back, so trousers run on into them. */
const slim = (g: BufferGeometry) => {
  const { position: p, normal: n } = g.attributes
  for (let i = 0; i < p.count; i++) {
    const k = 1 - 0.5 * MathUtils.smoothstep(-p.getY(i), 0.03, 0.2)
    p.setZ(i, p.getZ(i) * k)
    n.setZ(i, n.getZ(i) / k)
  }
  g.normalizeNormals()
  return g
}
const hoop = (r: number, y: number, hex = TRIM, thick = 0.008) => part(new TorusGeometry(r, thick, 8, 28), hex, { at: [0, y, 0], turn: [Math.PI / 2, 0, 0] })
/** Rounds off a sleeve or trouser leg, so no skin shows when the limb swings far. */
const rounded = (r: number) => part(ball, '#ffffff', { at: [0, -0.005, 0], size: r })
const tube = (r: number, from: number, to: number) => model(
  part(new CylinderGeometry(r, r * 1.02, to - from, 18, 8), '#ffffff', { at: [0, -(from + to) / 2, 0] }), rounded(r),
  hoop(r * 1.02, -to + 0.008),
)
/** Bones in one arm or leg; the skeleton holds them in the order of `LIMB_NAMES`. */
const BONES = 4
/** Ties everything on a limb to its bones by height, so skin and clothes bend together at the elbow or knee. Holds the left and the right one, so a pair is drawn at once. */
function bendable(kind: keyof typeof LIMBS, left: BufferGeometry, right = left): BufferGeometry {
  const first = kind === 'arm' ? 0 : 2 * BONES
  return model(tied(kind, left, first), tied(kind, right, first + BONES))
}
function tied(kind: keyof typeof LIMBS, g: BufferGeometry, from: number): BufferGeometry {
  const { bend, zone, ankle } = LIMBS[kind]
  const { position } = g.attributes
  const bones: number[] = []
  const weights: number[] = []
  // How far down the limb each bone hands over to the next; the whole hand belongs to the last one, so it stays round what it holds.
  const last = ankle - (kind === 'arm' ? 0.06 : 0.02)
  const steps = [[bend - 2 * zone, bend], [bend, bend + 2 * zone], [last, last + 0.03]]
  for (let i = 0; i < position.count; i++) {
    const down = -position.getY(i)
    const n = steps.findLastIndex(([from]) => down > from)
    const k = n < 0 ? 0 : Math.min(1, (down - steps[n][0]) / (steps[n][1] - steps[n][0]))
    bones.push(Math.max(0, n), n + 1, 0, 0)
    weights.push(1 - k, k, 0, 0)
  }
  const one = g.clone()
  one.setAttribute('skinIndex', new Uint16BufferAttribute(bones.map((b, i) => (i % 4 < 2 ? from + b : 0)), 4))
  one.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4))
  return one
}
const eachBendable = <K extends string>(kind: keyof typeof LIMBS, shapes: Record<K, BufferGeometry>) =>
  Object.fromEntries(Object.entries<BufferGeometry>(shapes).map(([k, g]) => [k, bendable(kind, g)])) as Record<K, BufferGeometry>
const sides = [-1, 1]
const pipe = (points: [number, number, number][], radius: number, steps: number) =>
  new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), steps, radius, 12)
const HEAD: [number, number, number] = [0.236, 0.212, 0.218]

/** Four fingers and a thumb: stretched out, or closed round whatever a machine gives to hold. `s` is 1 for the left hand; the thumb is on the inside. */
const hand = (s: number, closed: boolean) => {
  const fingers = [-0.036, -0.012, 0.012, 0.036]
  return closed ? [
    part(ball, SKIN, { at: [0, -0.252, 0.018], size: [0.047, 0.036, 0.026] }),
    ...fingers.map((x) => part(new TorusGeometry(0.03, 0.0125, 8, 14, Math.PI * 1.45), SKIN, { at: [x, -0.27, 0.005], turn: [0, Math.PI / 2, Math.PI] })),
    part(new CapsuleGeometry(0.0135, 0.034, 5, 10), SKIN, { at: [-s * 0.034, -0.252, -0.026], turn: [0, 0, s * 0.9] }),
  ] : [
    part(ball, SKIN, { at: [0, -0.256, 0], size: [0.047, 0.036, 0.028] }),
    ...fingers.map((x, i) => {
      const long = [0.026, 0.034, 0.034, 0.026][i]
      return part(new CapsuleGeometry(0.0118, long, 5, 10), SKIN, { at: [x * 1.08, -0.28 - long / 2, -0.003], turn: [0.1, 0, x * 3] })
    }),
    part(new CapsuleGeometry(0.0135, 0.03, 5, 10), SKIN, { at: [-s * 0.052, -0.264, 0.004], turn: [0, 0, -s * 0.6] }),
  ]
}
const arm = (s: number, closed: boolean) => model(part(new CapsuleGeometry(0.046, 0.185, 6, 14, 10), SKIN, { at: [0, -0.1025, 0] }), ...hand(s, closed))
const bare = (closed: boolean) => model(
  bendable('arm', arm(1, closed), arm(-1, closed)),
  bendable('leg', model(part(new CapsuleGeometry(0.06, 0.2, 6, 14, 10), SKIN, { at: [0, -0.13, 0] }), part(ball, SKIN, { at: [0, -0.29, 0.035], size: [0.057, 0.042, 0.092] }))),
)

// Shared by everyone, so thirty friends cost draw calls but only one set of buffers.
/** Half the width of a short training fin at `z` metres from the ankle. */
const finEdge = (z: number) => 0.062 + 0.05 * Math.sin(Math.min(1, z / 0.3) * 1.35)
/** A flat piece of the blade between two lengths; the last one ends in a soft wave. */
const blade = (from: number, to: number, wavy: boolean) => {
  const steps = Array.from({ length: 9 }, (_, i) => from + ((to - from) * i) / 8)
  const end = Array.from({ length: 9 }, (_, i) => new Vector2(finEdge(to) * (1 - i / 4), to + (wavy ? 0.022 * Math.cos(((i / 4 - 1) * Math.PI) / 1) + 0.008 : 0)))
  const outline = new Shape([...steps.map((z) => new Vector2(finEdge(z), z)), ...end, ...steps.reverse().map((z) => new Vector2(-finEdge(z), z))])
  return new ExtrudeGeometry(outline, { depth: 0.008, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }).rotateX(Math.PI / 2)
}
/** The upright rails that stiffen both edges, growing towards the end. */
const rails = (from: number, to: number) => sides.map((s) => {
  const rail = new Shape([[from, 0], [to, 0], [to, 0.012 + to * 0.12], [from, 0.012 + from * 0.12]].map(([z, y]) => new Vector2(z, y)))
  const lean = Math.atan2(finEdge(to) - finEdge(from), to - from)
  return new ExtrudeGeometry(rail, { depth: 0.008, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 })
    .translate(-from, 0, -0.004).rotateY(-Math.PI / 2 + s * lean).translate(s * (finEdge(from) - 0.004), 0, from)
})
const fin = {
  body: model(
    part(blade(0.02, 0.29, false), '#ffffff', { at: [0, -0.032, 0] }),
    ...rails(0.05, 0.17).map((g) => part(g, '#ffffff', { at: [0, -0.036, 0] })), ...rails(0.17, 0.29).map((g) => part(g, '#ffffff', { at: [0, -0.036, 0] })),
    // The pocket over the toes, and the strap behind the heel.
    part(ball, '#ffffff', { at: [0, -0.012, 0.115], size: [0.07, 0.05, 0.115] }),
    part(pipe([[-0.064, -0.01, 0.05], [-0.068, 0.012, 0], [-0.045, 0.03, -0.055], [0, 0.036, -0.075], [0.045, 0.03, -0.055], [0.068, 0.012, 0], [0.064, -0.01, 0.05]], 0.011, 32), '#ffffff'),
  ),
  tip: model(
    part(blade(0.29, 0.345, true), '#ffffff', { at: [0, -0.032, 0] }),
    ...rails(0.29, 0.34).map((g) => part(g, '#ffffff', { at: [0, -0.036, 0] })),
    part(box(0.052, 0.012, 0.034, 0.005), '#ffffff', { at: [0, 0.032, 0.15], turn: [0.32, 0, 0] }),
  ),
}
export const Fin = ({ look }: { look: Look }) => (
  <><Cloth shape={fin.body} color={look.fins.color} roughness={0.42} /><Cloth shape={fin.tip} color={look.fins.tip} roughness={0.42} /></>
)

const geo = {
  head: model(
    part(ball, SKIN, { size: HEAD }),
    part(ball, '#ffbd98', { at: [0, -0.042, 0.216], size: [0.017, 0.014, 0.014] }),
    ...sides.flatMap((s) => [
      part(ball, SKIN, { at: [s * 0.228, -0.045, -0.01], size: [0.034, 0.052, 0.036] }),
      part(ball, '#f2a988', { at: [s * 0.24, -0.045, 0.012], size: [0.018, 0.03, 0.02] }),
    ]),
  ),
  /** The front of the head, a hair larger, carrying the drawn face. */
  face: new SphereGeometry(1.006, 40, 30, Math.PI / 2 - 1, 2, Math.PI / 2 - 0.8, 1.6).scale(...HEAD),
  torso: model(part(lathe(PROFILE), SKIN), part(ball, SKIN, { at: [0, 0.165, 0], size: [0.115, 0.06, 0.09] })),
  /** Arms and legs of bare skin. */
  limbs: { open: bare(false), closed: bare(true) },
  /** A swimmer's front snorkel: up the middle of the face, over the forehead, and back over the head. */
  snorkel: model(
    part(pipe([[0, -0.085, 0.225], [0, -0.115, 0.27], [0, -0.07, 0.31], [0, 0.04, 0.318], [0, 0.15, 0.285], [0, 0.25, 0.2], [0, 0.32, 0.08], [0, 0.37, -0.08], [0, 0.41, -0.22]], 0.021, 48), '#ffffff'),
    part(pipe([[0, 0.395, -0.165], [0, 0.41, -0.22]], 0.028, 4), '#ff6a4d'),
    // Mouthpiece, forehead rest, and the strap holding it.
    part(ball, TRIM, { at: [0, -0.085, 0.222], size: [0.05, 0.024, 0.026] }),
    part(box(0.12, 0.05, 0.05, 0.02), TRIM, { at: [0, 0.145, 0.235], turn: [-0.75, 0, 0] }),
    part(new TorusGeometry(1, 0.045, 8, 48), TRIM, { at: [0, 0.1, 0], turn: [Math.PI / 2 + 0.12, 0, 0], size: [0.232, 0.215, 0.25] }),
  ),
  board: model(part(box(0.34, 0.46, 0.055, 0.026), '#ffc93c'), part(box(0.35, 0.07, 0.058, 0.026), '#ff7d6b', { at: [0, 0.1, 0] })),
}

const garment = {
  lower: model(part(lathe([...PROFILE.slice(0, 4), [0.146, 0.0]], 0.007), '#ffffff'), hoop(0.153, 0)),
  suit: model(
    part(lathe(PROFILE.slice(0, 6), 0.007), '#ffffff'), hoop(0.13, 0.14),
    ...sides.map((s) => part(new TorusGeometry(0.078, 0.014, 8, 16, Math.PI), '#ffffff', { at: [s * 0.062, 0.14, 0], turn: [0, Math.PI / 2, 0] })),
  ),
  full: model(part(lathe(PROFILE.slice(0, 7), 0.01), '#ffffff'), part(ball, '#ffffff', { at: [0, 0.16, 0], size: [0.125, 0.058, 0.098] }), hoop(0.064, 0.212)),
}
const loose = () => [
  part(lathe([[0, -0.2], [0.15, -0.2], [0.182, -0.15], [0.186, -0.05], [0.17, 0.06], [0.15, 0.13], [0.105, 0.185], [0.07, 0.2]], 0.004), '#ffffff'),
  part(ball, '#ffffff', { at: [0, 0.14, 0], size: [0.158, 0.07, 0.128] }),
]
const hoodie = model(
  ...loose(),
  part(new TorusGeometry(0.108, 0.04, 12, 28), '#f1f1f1', { at: [0, 0.19, -0.025], turn: [Math.PI / 2 - 0.35, 0, 0] }),
  hoop(0.168, -0.185, '#d9d9d9', 0.02),
  part(box(0.17, 0.085, 0.03, 0.014), '#e4e4e4', { at: [0, -0.085, 0.178], turn: [-0.02, 0, 0] }),
  ...sides.map((s) => part(new CapsuleGeometry(0.0075, 0.09, 4, 8), '#ffffff', { at: [s * 0.04, 0.1, 0.152], turn: [0.32, 0, 0] })),
)
const sleeve = model(
  part(new CapsuleGeometry(0.07, 0.13, 8, 18, 8), '#ffffff', { at: [0, -0.1, 0] }),
  hoop(0.05, -0.205, '#d9d9d9', 0.017),
)
const STRIPE = '#5b6b7a'
const tops = {
  hoodie,
  tee: model(...loose(), hoop(0.082, 0.193, '#e0e0e0', 0.014), part(ball, '#ffffff', { at: [0, 0.0, 0.176], size: [0.05, 0.05, 0.012] })),
  stripes: model(...loose(), hoop(0.082, 0.193, STRIPE, 0.018), ...[[0.183, -0.14], [0.188, -0.06], [0.177, 0.02], [0.161, 0.095]].map(([r, y]) => hoop(r, y, STRIPE))),
}
const sleeves = eachBendable('arm', {
  hoodie: sleeve,
  tee: model(part(new CylinderGeometry(0.066, 0.084, 0.13, 18, 5), '#ffffff', { at: [0, -0.045, 0] }), rounded(0.066), hoop(0.082, -0.108, '#e0e0e0')),
  soft: model(part(new CylinderGeometry(0.058, 0.072, 0.115, 18, 5), '#ffffff', { at: [0, -0.045, 0] }), rounded(0.059), hoop(0.071, -0.101, TRIM, 0.005)),
  stripes: model(part(new CapsuleGeometry(0.066, 0.13, 8, 18, 8), '#ffffff', { at: [0, -0.1, 0] }), ...[-0.05, -0.105, -0.16].map((y) => hoop(0.066, y, STRIPE))),
})
const streetLegs = eachBendable('leg', {
  trousers: model(
    part(new CylinderGeometry(0.083, 0.094, 0.27, 20, 10), '#ffffff', { at: [0, -0.12, 0] }), rounded(0.083),
    hoop(0.089, -0.25, '#dcdcdc', 0.011),
  ),
  shorts: model(
    part(new CylinderGeometry(0.084, 0.098, 0.16, 20, 6), '#ffffff', { at: [0, -0.065, 0] }), rounded(0.084),
    hoop(0.095, -0.142, '#dcdcdc'),
  ),
  shoe: model(
    part(ball, '#ffffff', { at: [0, -0.292, 0.04], size: [0.07, 0.05, 0.11] }),
    part(box(0.145, 0.03, 0.225, 0.014), '#4c5560', { at: [0, -0.33, 0.04] }),
    part(box(0.13, 0.014, 0.05, 0.006), '#ff7d6b', { at: [0, -0.262, 0.08], turn: [0.5, 0, 0] }),
  ),
})
const skirt = model(
  part(new CylinderGeometry(0.15, 0.225, 0.2, 14, 1), '#ffffff', { at: [0, -0.245, 0] }),
  hoop(0.224, -0.343, '#dcdcdc'),
)
const legs = eachBendable('leg', {
  short: tube(0.071, 0.0, 0.1), knee: tube(0.07, 0.0, 0.2), long: tube(0.068, 0.0, 0.25),
  loose: model(part(new CylinderGeometry(0.082, 0.1, 0.15, 20, 6), '#ffffff', { at: [0, -0.06, 0] }), rounded(0.082), hoop(0.099, -0.132)),
})
const arms = eachBendable('arm', { short: tube(0.057, -0.03, 0.1), long: tube(0.055, -0.03, 0.225) })

const sole = (y: number, h: number, hex: string) => part(new CylinderGeometry(1, 0.96, h, 28), hex, { at: [0, y, 0.04], size: [0.071, 1, 0.118] })
const upper = (size: [number, number, number]) => part(ball, '#ffffff', { at: [0, -0.292, 0.04], size })
const feet = (shapes: BufferGeometry[]) => shapes.map((g) => bendable('leg', g))
/** Laces across the front of a shoe. */
const laces = (y: number, zs: number[]) => zs.map((z) => part(box(0.072, 0.009, 0.012, 0.004), '#5d646c', { at: [0, y - (z - 0.06) * 0.6, z], turn: [0.4, 0, 0] }))
const flash = (hex: string, tilt: number, z = 0.04, h = 0.016) => sides.map((s) => part(box(0.008, h, 0.09, 0.003), hex, { at: [s * 0.068, -0.293, z], turn: [tilt, 0, 0] }))
const thick = (y: number, w: number, h: number, l: number, z = 0.042) => part(ball, '#ffffff', { at: [0, y, z], size: [w, h, l] })
/** Shoes for the gym by `Outfit.feet.style`, the soles apart because they have their own colour. */
const shoes = [
  // Running shoes.
  { upper: [upper([0.07, 0.052, 0.112]), ...flash('#5d646c', 0.35), ...laces(-0.258, [0.06, 0.085])], sole: [sole(-0.33, 0.036, '#ffffff'), sole(-0.345, 0.012, '#8a8f96')] },
  // High tops.
  { upper: [upper([0.071, 0.056, 0.11]), part(new CylinderGeometry(0.074, 0.076, 0.075, 20, 2), '#ffffff', { at: [0, -0.242, 0] }), hoop(0.075, -0.206, '#c2c8ce'), ...[-0.232, -0.25].map((y) => part(box(0.06, 0.009, 0.012, 0.004), '#5d646c', { at: [0, y, 0.077] }))],
    sole: [sole(-0.33, 0.028, '#ffffff'), part(ball, '#ffffff', { at: [0, -0.302, 0.118], size: [0.05, 0.03, 0.04] })] },
  // Flat training shoes.
  { upper: [upper([0.072, 0.046, 0.108]), part(box(0.15, 0.016, 0.05, 0.007), '#7d858d', { at: [0, -0.258, 0.055], turn: [0.35, 0, 0] })], sole: [sole(-0.328, 0.022, '#ffffff')] },
  // Chunky ones on a wavy sole.
  { upper: [upper([0.072, 0.055, 0.112]), ...flash('#aeb6be', 0.5, 0.075, 0.022), ...flash('#aeb6be', -0.6, 0.0, 0.022), part(ball, '#c2c8ce', { at: [0, -0.285, -0.055], size: [0.05, 0.045, 0.022] }), ...laces(-0.254, [0.055, 0.075, 0.095])],
    sole: [thick(-0.322, 0.082, 0.026, 0.13), ...sides.flatMap((s) => [-0.05, -0.012, 0.028, 0.068, 0.106].map((z, i) => part(ball, i % 2 ? '#dfe3e6' : '#ffffff', { at: [s * (0.064 - Math.abs(z - 0.03) * 0.22), -0.332, z], size: [0.022, 0.016, 0.022] })))] },
  // Closed with a dial, on air cushions.
  { upper: [upper([0.071, 0.055, 0.113]), part(box(0.1, 0.012, 0.075, 0.005), '#5d646c', { at: [0, -0.25, 0.062], turn: [0.55, 0, 0] }), part(new CylinderGeometry(0.021, 0.023, 0.014, 20), '#d5dade', { at: [0, -0.239, 0.066], turn: [0.55, 0, 0] }), part(new TorusGeometry(0.02, 0.004, 6, 20), '#ff6a4d', { at: [0, -0.235, 0.069], turn: [Math.PI / 2 + 0.55, 0, 0] }), ...flash('#5d646c', 0.2, 0.03, 0.02)],
    sole: [sole(-0.322, 0.022, '#ffffff'), sole(-0.344, 0.01, '#7d858d'), ...sides.flatMap((s) => [-0.045, -0.018, 0.009].map((z) => part(ball, '#eaf6fb', { at: [s * 0.056, -0.333, z], size: [0.015, 0.012, 0.012] })))] },
  // Slip-ons with stretchy sides.
  { upper: [upper([0.071, 0.054, 0.11]), hoop(0.058, -0.25, '#7d858d', 0.01), ...sides.map((s) => part(ball, '#7d858d', { at: [s * 0.055, -0.276, 0.025], size: [0.018, 0.026, 0.024] }))], sole: [sole(-0.33, 0.034, '#ffffff')] },
  // Racing shoes on a tall curved sole.
  { upper: [upper([0.066, 0.048, 0.116]), ...[0.02, 0.05, 0.08].flatMap((z) => flash('#ffffff', 0.9, z, 0.007)), ...laces(-0.262, [0.06, 0.085])], sole: [thick(-0.318, 0.076, 0.031, 0.138, 0.046), part(ball, '#ff6a4d', { at: [0, -0.34, 0.04], size: [0.05, 0.007, 0.1] })] },
].map(({ upper: u, sole: s }) => ({ upper: bendable('leg', model(...u)), sole: bendable('leg', model(...s)) }))
/** Ankle socks, knee socks, and grip socks with toes. */
const socks = feet([
    model(part(ball, '#ffffff', { at: [0, -0.29, 0.035], size: [0.063, 0.047, 0.098] }), part(new CylinderGeometry(0.063, 0.063, 0.03, 18), '#ffffff', { at: [0, -0.258, 0] }), hoop(0.064, -0.244)),
    model(part(ball, '#ffffff', { at: [0, -0.29, 0.035], size: [0.063, 0.047, 0.098] }), part(new CylinderGeometry(0.0745, 0.073, 0.12, 18, 5), '#ffffff', { at: [0, -0.21, 0] }), hoop(0.075, -0.152), hoop(0.075, -0.172, '#f2f2f2')),
    model(part(ball, '#ffffff', { at: [0, -0.29, 0.025], size: [0.063, 0.047, 0.088] }), part(new CylinderGeometry(0.063, 0.063, 0.03, 18), '#ffffff', { at: [0, -0.258, 0] }), hoop(0.064, -0.244),
      ...[-2, -1, 0, 1, 2].map((i) => part(ball, '#ffffff', { at: [i * 0.0225, -0.305, 0.112 - Math.abs(i) * 0.008], size: [0.0125, 0.02, 0.024] })),
      ...[-0.02, 0.02, 0.06].flatMap((z) => sides.map((s) => part(ball, TRIM, { at: [s * 0.025, -0.334, z], size: 0.009 })))),
  ])

/** Round the head over the hair: a thin sports band, a wide soft band, and one with a bow. */
const loopOf = (thick: number, tall: number) => {
  const g = new TorusGeometry(1, 1, 12, 48)
  const p = g.attributes.position
  // A torus of radius one, squashed into a band: [distance from the head, height].
  for (let i = 0; i < p.count; i++) {
    const a = Math.floor(i / 49) * ((Math.PI * 2) / 12)
    const round = (i % 49) * ((Math.PI * 2) / 48)
    const r = 1 + Math.cos(a) * thick
    p.setXYZ(i, Math.sin(round) * 0.272 * r, Math.sin(a) * tall, Math.cos(round) * 0.262 * r - 0.01)
  }
  g.computeVertexNormals()
  return part(g, '#ffffff')
}
const bow = [
  ...sides.map((s) => part(ball, '#ffffff', { at: [s * 0.055, 0.045, 0.257], size: [0.055, 0.035, 0.02], turn: [0, s * 0.2, s * 0.35] })),
  part(ball, TRIM, { at: [0, 0.03, 0.267], size: [0.02, 0.022, 0.018] }),
]
const bands = [model(loopOf(0.035, 0.016)), model(loopOf(0.04, 0.04)), model(loopOf(0.035, 0.02), ...bow)]

/** One leg of a pair of trousers through [down the leg, half width], rounded at the hip and smooth enough to bend. */
const trouser = (stops: [number, number][], ...trims: BufferGeometry[]) => {
  const curve = new CatmullRomCurve3(stops.map(([down, r]) => new Vector3(r, -down, 0)))
  return bendable('leg', model(part(turned(curve.getPoints(18).reverse().map(({ x, y }) => [x, y]), 22), '#ffffff'), rounded(stops[0][1]), ...trims))
}
/** A stripe down both sides. */
const piping = (from: number, to: number, r: number) => sides.map((s) => part(box(0.008, to - from, 0.022, 0.003), '#eef1f4', { at: [s * r, -(from + to) / 2, 0] }))
const leggings = trouser([[0, 0.07], [0.08, 0.071], [0.16, 0.069], [0.245, 0.066]], hoop(0.066, -0.243, TRIM, 0.005))
const tights = trouser([[0, 0.068], [0.08, 0.069], [0.15, 0.069]], hoop(0.068, -0.15, TRIM, 0.005))
/** Shorts and skirts over tights; each half of the skirt moves with its leg. */
const overShorts = trouser([[0, 0.071], [0.05, 0.081], [0.115, 0.091]], hoop(0.09, -0.114, TRIM, 0.005))
const skort = trouser([[0, 0.076], [0.05, 0.098], [0.115, 0.118]], hoop(0.117, -0.114, TRIM, 0.005))
const wide = trouser([[0, 0.07], [0.08, 0.078], [0.16, 0.093], [0.255, 0.112]], hoop(0.111, -0.254, TRIM, 0.005))
type Bottom = { leg: BufferGeometry; /** Seen below it, in the second colour. */ under?: BufferGeometry; /** Open at the ankle and drawn over long socks. */ over?: true }
/** By `Outfit.bottom.style`: shorts, joggers, leggings, long shorts, shorts and skirt over tights; leggings, wide, harem, and flared trousers, shorts and skirt over leggings. */
const BOTTOMS: Record<HallArea, Bottom[]> = {
  gym: [
    { leg: trouser([[0, 0.07], [0.05, 0.077], [0.125, 0.087]], hoop(0.086, -0.124, TRIM, 0.005), ...piping(0.03, 0.12, 0.081)) },
    { leg: trouser([[0, 0.07], [0.08, 0.079], [0.15, 0.08], [0.21, 0.074], [0.235, 0.064]], hoop(0.061, -0.24, '#d5d9de', 0.014), ...piping(0.03, 0.19, 0.078)) },
    { leg: leggings },
    { leg: trouser([[0, 0.071], [0.07, 0.084], [0.14, 0.095], [0.195, 0.1]], hoop(0.099, -0.194, TRIM, 0.005), ...piping(0.12, 0.185, 0.096)) },
    { leg: overShorts, under: leggings },
    { leg: skort, under: tights },
  ],
  yoga: [
    { leg: leggings },
    { leg: wide, over: true },
    { leg: trouser([[0, 0.071], [0.07, 0.085], [0.14, 0.094], [0.2, 0.088], [0.24, 0.063]], hoop(0.061, -0.243, '#d5d9de', 0.01)) },
    { leg: trouser([[0, 0.07], [0.1, 0.071], [0.17, 0.07], [0.215, 0.082], [0.255, 0.106]], hoop(0.105, -0.254, TRIM, 0.005)), over: true },
    { leg: overShorts, under: leggings },
    { leg: skort, under: leggings },
  ],
}
/** Hips and waistband that run smoothly into both legs. */
const hips = slim(model(
  part(turned([[0, -0.214], [0.1, -0.212], [0.146, -0.195], [0.158, -0.15], [0.163, -0.08], [0.164, -0.03], [0.157, 0.018]]), '#ffffff'),
  part(new CylinderGeometry(0.158, 0.1635, 0.034, 30, 1, true), TRIM, { at: [0, 0.012, 0] }),
))
const slimTorso = slim(geo.torso.clone())

const upTo = (y: number, grow: number) => slim(part(lathe([...PROFILE.slice(2).filter(([, h]) => h < y), [y > 0.18 ? 0.085 : 0.118, y]], grow), '#ffffff'))
// Tight all the way down over the waistband.
const fitted = () => [slim(part(turned([[0.172, -0.085], [0.173, -0.07], [0.173, -0.03], [0.166, 0.018], [0.151, 0.07], [0.138, 0.14], [0.097, 0.195]]), '#ffffff')), slim(hoop(0.173, -0.083))]
const shoulders = (w = 0.126, y = 0.16) => part(ball, '#ffffff', { at: [0, y, 0], size: [w, 0.058, 0.098] })
/** A zip through these points down the chest, with its pull. */
const zip = (points: [number, number, number][]) => [part(pipe(points, 0.0055, 24), '#5d646c'), part(box(0.012, 0.026, 0.008, 0.003), '#d5dade', { at: [points[0][0], points[0][1] - 0.012, points[0][2] + 0.01] })]
const collar = (r: number, y: number, h = 0.04) => part(new CylinderGeometry(r, r * 1.12, h, 26, 1), '#ffffff', { at: [0, y, 0] })
const tank = model(upTo(0.15, 0.008), ...sides.map((s) => part(new TorusGeometry(0.083, 0.021, 10, 20, Math.PI), '#ffffff', { at: [s * 0.078, 0.128, 0], turn: [0, Math.PI / 2, 0], size: [1.12, 0.92, 1] })), hoop(0.127, 0.146))
/** A loose vest with narrow straps that meet between the shoulder blades. */
const racer = model(
  part(turned([[0.178, -0.1], [0.176, -0.085], [0.17, -0.01], [0.156, 0.06], [0.134, 0.13]]), '#ffffff'), hoop(0.178, -0.098), hoop(0.133, 0.13),
  ...sides.map((s) => part(pipe([[s * 0.066, 0.122, 0.112], [s * 0.074, 0.185, 0.06], [s * 0.064, 0.208, 0], [s * 0.036, 0.18, -0.068], [s * 0.014, 0.122, -0.128]], 0.0145, 24), '#ffffff')),
)
// Follows the body and falls over the waistband.
const softBody = () => [part(turned([[0.18, -0.085], [0.178, -0.07], [0.173, -0.01], [0.167, 0.035], [0.153, 0.085], [0.14, 0.13], [0.1, 0.188], [0.07, 0.202]]), '#ffffff'), shoulders(0.148, 0.148), hoop(0.18, -0.083), hoop(0.072, 0.2)]
type Top = { shape: BufferGeometry; arm?: BufferGeometry; /** Knitted cloth. */ knit?: true }
/** By `Outfit.top.style`. */
const HALL_TOPS: Record<HallArea, Top[]> = {
  gym: [
    { shape: tank },
    { shape: tops.tee, arm: sleeves.tee, knit: true },
    { shape: hoodie, arm: sleeves.hoodie, knit: true },
    // Tight, with seams over the chest.
    { shape: model(...fitted(), shoulders(), hoop(0.07, 0.205), ...sides.map((s) => part(pipe([[s * 0.06, 0.2, 0.05], [s * 0.1, 0.13, 0.088], [s * 0.142, 0.05, 0.058]], 0.004, 20), TRIM))), arm: arms.short },
    { shape: model(...fitted(), shoulders(), collar(0.072, 0.208, 0.026)), arm: arms.long },
    // Half zip.
    { shape: model(...loose(), collar(0.082, 0.208), hoop(0.17, -0.186, '#e0e0e0', 0.012), ...zip([[0, 0.222, 0.086], [0, 0.18, 0.112], [0, 0.12, 0.158], [0, 0.05, 0.177]]), ...sides.map((s) => part(box(0.01, 0.1, 0.012, 0.004), TRIM, { at: [s * 0.13, 0.03, 0.115], turn: [0, s * 0.85, 0] }))), arm: sleeves.hoodie },
    { shape: racer },
  ],
  yoga: [
    { shape: tank },
    { shape: model(...softBody()), arm: sleeves.soft },
    // Two fronts crossing over the chest, tied at the side.
    { shape: model(
      upTo(0.2, 0.011), shoulders(),
      ...sides.map((s) => part(pipe([[s * 0.062, 0.205, 0.03], [s * 0.052, 0.165, 0.106], [s * 0.012, 0.09, 0.146], [-s * 0.062, 0.02, 0.146], [-s * 0.128, -0.012, 0.094]], 0.0085, 28), TRIM)),
      hoop(0.158, 0.022, TRIM, 0.014),
      ...[0.03, -0.03].map((x) => part(ball, TRIM, { at: [0.118 + x * 0.6, 0.014 + Math.abs(x) * 0.4, 0.118 - x * 0.6], size: [0.03, 0.017, 0.014], turn: [0, 0.75, x * 12] })),
      ...[0.1, 0.13].map((x, i) => part(new CapsuleGeometry(0.0075, 0.075, 4, 8), TRIM, { at: [x, -0.045, 0.135 - i * 0.022], turn: [0.1, 0, i ? 0.22 : -0.1] })),
    ), arm: arms.long },
    // A short jacket with a full zip.
    { shape: model(part(turned([[0.169, 0.0], [0.17, 0.012], [0.165, 0.04], [0.152, 0.085], [0.138, 0.13], [0.1, 0.186], [0.078, 0.2]]), '#ffffff'), shoulders(0.146, 0.148), collar(0.078, 0.212, 0.036), hoop(0.169, 0.004, TRIM, 0.008),
      ...zip([[0, 0.226, 0.082], [0, 0.19, 0.104], [0, 0.12, 0.144], [0, 0.055, 0.162], [0, 0.004, 0.173]])), arm: arms.long },
    // Long enough to cover the hips, with a slit at each side.
    { shape: model(part(turned([[0.197, -0.17], [0.195, -0.155], [0.184, -0.06], [0.172, 0.03], [0.154, 0.095], [0.138, 0.14], [0.1, 0.188], [0.07, 0.202]]), '#ffffff'), shoulders(0.15, 0.148), hoop(0.196, -0.168), hoop(0.072, 0.2), ...sides.map((s) => part(box(0.006, 0.075, 0.014, 0.002), TRIM, { at: [s * 0.193, -0.13, 0], turn: [0, 0, s * 0.1] }))), arm: arms.long },
    { shape: model(...softBody()), arm: arms.long },
    { shape: racer },
  ],
}

/** Glowing patches over each muscle, on the trunk or on the bone that carries them. */
const patch = (x: number, y: number, z: number, w: number, h: number, d: number) => part(ball, '#ffffff', { at: [x, y, z], size: [w, h, d] })
const both = (x: number, y: number, z: number, w: number, h: number, d: number) => model(...sides.map((s) => patch(s * x, y, z, w, h, d)))
const GLOW: Record<Muscle, { on: 'trunk' | 'armTop' | 'armLow' | 'legTop' | 'legLow'; shape: BufferGeometry }> = {
  chest: { on: 'trunk', shape: both(0.056, 0.068, 0.12, 0.052, 0.042, 0.034) },
  abs: { on: 'trunk', shape: model(...[-0.12, -0.065, -0.01].flatMap((y) => sides.map((s) => patch(s * 0.032, y, 0.152, 0.027, 0.023, 0.022)))) },
  obliques: { on: 'trunk', shape: both(0.132, -0.055, 0.05, 0.028, 0.07, 0.05) },
  lats: { on: 'trunk', shape: both(0.078, 0.015, -0.115, 0.055, 0.085, 0.036) },
  traps: { on: 'trunk', shape: model(patch(0, 0.11, -0.115, 0.045, 0.075, 0.03), ...sides.map((s) => patch(s * 0.07, 0.17, -0.04, 0.05, 0.028, 0.04))) },
  lowerBack: { on: 'trunk', shape: both(0.032, -0.085, -0.146, 0.026, 0.075, 0.026) },
  glutes: { on: 'trunk', shape: both(0.068, -0.165, -0.115, 0.062, 0.055, 0.05) },
  shoulders: { on: 'armTop', shape: patch(0, 0.0, 0, 0.068, 0.06, 0.068) },
  biceps: { on: 'armTop', shape: patch(0, -0.075, 0.042, 0.034, 0.046, 0.026) },
  triceps: { on: 'armTop', shape: patch(0, -0.075, -0.042, 0.036, 0.052, 0.026) },
  forearms: { on: 'armLow', shape: patch(0, -0.015, 0, 0.052, 0.05, 0.052) },
  quads: { on: 'legTop', shape: patch(0, -0.075, 0.055, 0.052, 0.072, 0.032) },
  hams: { on: 'legTop', shape: patch(0, -0.075, -0.055, 0.05, 0.07, 0.032) },
  calves: { on: 'legLow', shape: patch(0, -0.015, -0.05, 0.042, 0.05, 0.03) },
}
for (const { on, shape } of Object.values(GLOW)) if (on === 'trunk') slim(shape)
/** Mine are seen through clothes and body, so a muscle on the far side still shows; `Gym` makes them pulse. */
export const glowing = new MeshBasicMaterial({ color: '#ff3a1f', transparent: true, opacity: 0.6, depthTest: false, depthWrite: false })
/** A friend's show through their clothes, but not through whatever stands in front of them. */
export const glowingFar = new MeshBasicMaterial({ color: '#ff3a1f', transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetUnits: -6000 })
type GlowProps = { muscles?: readonly Muscle[]; mine?: boolean }
const Glow = ({ muscles, mine, on }: GlowProps & { on: string }) =>
  muscles?.filter((m) => GLOW[m].on === on).map((m) => <mesh key={m} geometry={GLOW[m].shape} material={mine ? glowing : glowingFar} renderOrder={5} />)
/** Shorts and a skirt worn over a top or another suit. */
const waist = [
  part(lathe([...PROFILE.slice(0, 4), [0.148, -0.01]], 0.016), '#ffffff'), hoop(0.164, -0.012, TRIM, 0.011),
  ...sides.map((s) => part(new CapsuleGeometry(0.0055, 0.045, 4, 8), '#f4f4f4', { at: [s * 0.014, -0.045, 0.17], turn: [0, 0, s * 0.3] })),
]
const lowers = {
  brief: garment.lower,
  shorts: model(...waist),
  skirt: model(...waist, part(new CylinderGeometry(0.166, 0.215, 0.16, 24, 3), '#ffffff', { at: [0, -0.175, 0] }), hoop(0.214, -0.254)),
}
const uppers = { suit: garment.suit, full: garment.full, hoodie: tops.hoodie }
/** `lower` is in the second colour when there is an upper part too. */
type Cut = { upper?: keyof typeof uppers; lower?: keyof typeof lowers; leg?: keyof typeof legs; arm?: BufferGeometry }

const SUITS: Record<Look['gender'], Cut[]> = {
  m: [
    { lower: 'brief', leg: 'short' }, { lower: 'brief', leg: 'knee' }, { upper: 'full', leg: 'knee' }, { lower: 'brief' }, { lower: 'shorts', leg: 'loose' },
    { upper: 'full', arm: arms.long, lower: 'shorts', leg: 'loose' }, { upper: 'full', lower: 'shorts', leg: 'loose' }, { upper: 'full', arm: arms.long, lower: 'shorts', leg: 'long' },
  ],
  f: [
    { upper: 'suit' }, { upper: 'suit', leg: 'knee' }, { upper: 'full', leg: 'short', arm: arms.long }, { upper: 'suit', lower: 'shorts', leg: 'loose' }, { upper: 'suit', lower: 'shorts', leg: 'long' },
    { upper: 'suit', lower: 'skirt', leg: 'long' }, { upper: 'full', arm: arms.long, lower: 'shorts', leg: 'loose' }, { upper: 'hoodie', arm: sleeves.hoodie, lower: 'shorts', leg: 'loose' },
  ],
}

/**
 * One thick strand lying on the scalp, from polar angle `from` to `to` (0 is the crown), turning from azimuth `a` to `b`
 * (0 is the face). It tapers at the tip and lifts off by `lift`.
 */
function strand(i: number, a: number, b: number, from: number, to: number, width: number, lift = 0.02) {
  const rows = 9
  const around = 7
  const points: number[] = []
  const index: number[] = []
  const at = (t: number) => {
    const polar = from + (to - from) * t
    const turn = a + (b - a) * t * t
    const r = 1.03 + lift * Math.sin(t * 2.2)
    // Past the widest point hair hangs down instead of curling under the chin.
    const wide = Math.sin(Math.min(polar, 1.75))
    return new Vector3(wide * Math.sin(turn) * HEAD[0] * r, Math.cos(polar) * HEAD[1] * r, wide * Math.cos(turn) * HEAD[2] * r)
  }
  for (let n = 0; n <= rows; n++) {
    const t = n / rows
    const p = at(t)
    const out = p.clone().normalize()
    const along = at(Math.min(1, t + 0.02)).sub(at(Math.max(0, t - 0.02))).normalize()
    const side = new Vector3().crossVectors(out, along).normalize()
    const w = width * (0.55 + 0.45 * Math.sin(Math.min(1, t * 2) * (Math.PI / 2))) * Math.sqrt(Math.max(0.004, 1 - t ** 3))
    for (let k = 0; k < around; k++) {
      const c = (k / around) * Math.PI * 2
      const q = p.clone().addScaledVector(side, Math.cos(c) * w).addScaledVector(out, Math.sin(c) * w * 0.5)
      points.push(q.x, q.y, q.z)
      if (n === rows) continue
      const j = n * around + k
      const next = n * around + ((k + 1) % around)
      index.push(j, next, j + around, next, next + around, j + around)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(points, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return part(g, HAIR[i % HAIR.length])
}
const scalp = (down: number) => part(new SphereGeometry(1.02, 30, 18, 0, Math.PI * 2, 0, down), HAIR[2], { size: HEAD, turn: [-0.5, 0, 0] })
const fan = (n: number, from: number, to: number, make: (a: number, i: number) => BufferGeometry) =>
  Array.from({ length: n }, (_, i) => make(from + ((to - from) * i) / (n - 1), i))
/** Closes the small gap where all strands start. */
const crown = part(ball, HAIR[0], { at: [0, HEAD[1] * 1.0, 0], size: [0.05, 0.02, 0.05] })
const hair = {
  // Short sides, a side parting, and a fringe swept away from it.
  m: model(
    scalp(1.75),
    crown,
    ...fan(29, 0.95, Math.PI * 2 - 0.95, (a, i) => strand(i, a, a + 0.12 + (i % 3) * 0.05, 0.12, Math.abs(a - Math.PI) > 1.5 ? 1.5 + (i % 2) * 0.08 : 1.92 + (i % 3) * 0.09, 0.034, 0.05 + (i % 3) * 0.025)),
    ...fan(8, 0.22, 1.05, (a, i) => strand(i, a - 0.1, a + 0.32, 0.18, 1.0 + i * 0.065, 0.034, 0.1 + (i % 2) * 0.05)),
    ...fan(11, 0.12, -1.1, (a, i) => strand(i + 1, a + 0.25, a - 0.3, 0.18, 0.92 + i * 0.058, 0.034, 0.12 + (i % 2) * 0.05)),
  ),
  // A full straight fringe, chin-length sides, and a high ponytail.
  f: model(
    scalp(1.95),
    crown,
    ...fan(36, 1.0, Math.PI * 2 - 1.0, (a, i) => strand(i, a, a + ((i % 3) - 1) * 0.03, 0.1, 2.12 + (i % 4) * 0.045, 0.032, 0.045 + (i % 3) * 0.018)),
    ...fan(15, -0.74, 0.74, (a, i) => strand(i, a * 0.75, a, 0.15, 1.19 + (i % 3) * 0.022, 0.025, 0.06 + (i % 2) * 0.02)),
    ...sides.map((s, i) => strand(i, s * 0.8, s * 0.98, 0.3, 2.1, 0.042, 0.1)),
    ...fan(6, -0.55, 0.55, (x, i) => part(ball, HAIR[i % 4], { at: [x * 0.13, 0.03 - (i % 2) * 0.03, -0.31 - Math.cos(x * 2.4) * 0.03], size: [0.035, 0.16, 0.04], turn: [0.3, 0, x * 0.35] })),
    part(new TorusGeometry(0.045, 0.02, 10, 18), '#ff7d6b', { at: [0, 0.13, -0.225], turn: [0.7, 0, 0] }),
  ),
}

type Face = {
  /** Half the width of an eye, its height above and below the corners, and how far the outer corner drops. */
  eye: [wide: number, up: number, down: number, drop: number]
  iris: string
  /** Height over the eye, how much the outer end drops, and the arch between. */
  brow: [lift: number, drop: number, arch: number]
  mouth: 'smile' | 'laugh' | 'smirk' | 'small'
  mark?: 'freckles' | 'mole' | 'dimples'
}
/** By gender and `faceFor`. Girls have big eyes with lashes, thin arched brows, and coloured lips; boys narrower eyes, thick straight brows, and bare lips. */
const LOOKS: Record<Look['gender'], Face[]> = {
  m: [
    { eye: [76, 54, 44, 0], iris: '#5b3d2f', brow: [96, 2, 8], mouth: 'smile' },
    { eye: [86, 36, 30, -20], iris: '#3a3236', brow: [74, -20, 2], mouth: 'smirk' },
    { eye: [82, 50, 26, 4], iris: '#4a3026', brow: [104, 6, 20], mouth: 'laugh', mark: 'dimples' },
    { eye: [78, 40, 44, 18], iris: '#7a5230', brow: [92, 24, 6], mouth: 'small', mark: 'freckles' },
  ],
  f: [
    { eye: [100, 90, 74, 0], iris: '#6b4a3a', brow: [142, 6, 26], mouth: 'smile' },
    { eye: [108, 68, 52, -30], iris: '#4a4038', brow: [124, -16, 24], mouth: 'smirk', mark: 'mole' },
    { eye: [98, 84, 46, 4], iris: '#5a3a2c', brow: [138, 8, 30], mouth: 'laugh', mark: 'dimples' },
    { eye: [98, 72, 74, 22], iris: '#8a5f38', brow: [138, 24, 22], mouth: 'small', mark: 'freckles' },
  ],
}

/** Eyes, brows, and mouth. The canvas spans 2 rad by 1.6 rad of the head. Closed eyes show only for a moment, so half the detail will do. */
const drawFace = (girl: boolean, shut: boolean, { eye: [w, up, down, drop], iris: tint, brow: [lift, browDrop, arch], mouth, mark }: Face) => canvasTexture(shut ? 512 : 1024, shut ? 410 : 820, (g) => {
  if (shut) g.scale(0.5, 0.5)
  const x = (rad: number) => 512 + rad * 512
  const y = (rad: number) => 410 + rad * 512
  const line = (color: string, width: number, path: () => void) => {
    g.strokeStyle = color
    g.lineWidth = width
    g.beginPath()
    path()
    g.stroke()
  }
  const dot = (cx: number, cy: number, r: number) => {
    g.beginPath()
    g.arc(cx, cy, r, 0, Math.PI * 2)
    g.fill()
  }
  g.lineCap = g.lineJoin = 'round'
  for (const s of sides) {
    const cx = x(s * 0.375)
    const cy = y(0.01)
    const cheek = [cx + s * 34, cy + 118] as const
    const blush = g.createRadialGradient(...cheek, 0, ...cheek, 84)
    blush.addColorStop(0, girl ? 'rgba(255,104,112,0.62)' : 'rgba(224,120,84,0.22)')
    blush.addColorStop(1, 'rgba(255,120,104,0)')
    g.fillStyle = blush
    g.fillRect(cx - 120, cy, 260, 220)
    const inner = [cx - s * w, cy + 12 - drop / 2] as const
    const outer = [cx + s * w, cy + 12 + drop] as const
    /** The upper lid, from the inner corner to the outer one. */
    const lid = (over = 0) => {
      g.moveTo(inner[0], inner[1] - over)
      g.bezierCurveTo(cx - s * w * 0.7, inner[1] - up * 1.2 - over, cx + s * w * 0.7, outer[1] - up * 1.2 - over, outer[0], outer[1] - over)
    }
    if (!shut) {
      g.save()
      g.beginPath()
      lid()
      g.bezierCurveTo(cx + s * w * 0.62, outer[1] + down, cx - s * w * 0.62, inner[1] + down, ...inner)
      g.clip()
      g.fillStyle = '#fffdfa'
      g.fillRect(cx - w, cy - 140, w * 2, 280)
      const r = girl ? 62 : 47
      const iris = g.createRadialGradient(cx, cy + 14, 6, cx, cy + 2, r)
      iris.addColorStop(0, tint)
      iris.addColorStop(0.75, '#35231d')
      iris.addColorStop(1, '#1d1312')
      g.fillStyle = iris
      dot(cx, cy, r)
      g.fillStyle = '#0f0a0a'
      dot(cx, cy, r / 2)
      const shade = g.createLinearGradient(0, cy - up, 0, cy - 12)
      shade.addColorStop(0, 'rgba(60,30,30,0.6)')
      shade.addColorStop(1, 'rgba(60,30,30,0)')
      g.fillStyle = shade
      g.fillRect(cx - w, cy - 140, w * 2, 128)
      g.fillStyle = '#ffffff'
      dot(cx + r / 3, cy - r * 0.37, r / 4)
      if (girl) dot(cx - 22, cy + 25, 7)
      g.restore()
      if (girl) line('rgba(214,104,112,0.34)', 20, () => lid(14))
      line('#2a1a18', girl ? 15 : 10, () => lid())
      if (!girl) line('rgba(150,84,64,0.45)', 5, () => { g.moveTo(cx - w * 0.5, cy + down * 0.86 + 6); g.quadraticCurveTo(cx, cy + down + 10, cx + w * 0.5, cy + down * 0.86 + 6) })
    } else line('#2a1a18', girl ? 15 : 12, () => { g.moveTo(...inner); g.quadraticCurveTo(cx, cy + 20 + down * 1.1, ...outer) })
    // Three lashes sweeping out from the corner, up along the open lid or down along the closed one.
    if (girl) for (const [back, height, reach] of [[0, 14, 34], [20, 34, 26], [44, 48, 16]]) {
      const from = [outer[0] - s * back, outer[1] + back * (shut ? down / 110 : -up / 66)] as const
      const rise = shut ? -height * 0.6 : height
      line('#2a1a18', 9, () => { g.moveTo(...from); g.quadraticCurveTo(from[0] + s * reach * 0.7, from[1] - rise * 0.3, from[0] + s * reach, from[1] - rise) })
    }
    line(girl ? '#54392f' : '#241816', girl ? 11 : 29, () => {
      const end = cy - lift + browDrop
      g.moveTo(cx - s * 60, cy - lift)
      g.quadraticCurveTo(cx + s * 14, cy - lift - arch * 2 + browDrop / 2, cx + s * (girl ? 84 : 92), end)
    })
    g.fillStyle = 'rgba(150,84,58,0.55)'
    if (mark === 'freckles') for (const [dx, dy, r] of [[-30, 84, 6], [0, 96, 7], [30, 86, 6], [-12, 116, 5], [20, 118, 6]]) dot(cx + s * dx, cy + dy + 10, r)
    if (mark === 'dimples') line('rgba(160,80,64,0.5)', 6, () => { g.moveTo(x(0) + s * 86, y(0.35) - 4); g.quadraticCurveTo(x(0) + s * 98, y(0.35) + 14, x(0) + s * 86, y(0.35) + 32) })
  }
  g.fillStyle = '#4a2a22'
  if (mark === 'mole') dot(x(0.375) + 20, y(0.01) + 104, 8)

  const [mx, my] = [x(0), y(0.375)]
  const half = { smile: 36, laugh: 46, smirk: 38, small: 22 }[mouth] * (girl ? 1 : 1.2)
  const tilt = mouth === 'smirk' ? 12 : 0
  const curve = { smile: 30, laugh: 0, smirk: 20, small: 12 }[mouth]
  if (mouth === 'laugh') {
    const open = () => {
      g.moveTo(mx - half, my - 8)
      g.quadraticCurveTo(mx, my + 4, mx + half, my - 8)
      g.bezierCurveTo(mx + half * 0.8, my + 62, mx - half * 0.8, my + 62, mx - half, my - 8)
      g.closePath()
    }
    g.beginPath()
    open()
    g.save()
    g.fillStyle = '#8c2f33'
    g.fill()
    g.clip()
    g.fillStyle = '#ffffff'
    g.fillRect(mx - half, my - 14, half * 2, 24)
    g.fillStyle = '#f08a86'
    dot(mx, my + 48, 24)
    g.restore()
    return line(girl ? '#e0525f' : '#8a4a3c', girl ? 11 : 7, open)
  }
  if (girl) {
    // Full lips, the lower one a little lighter.
    for (const [color, lower] of [['#f0737c', 1], ['#d9475a', 0]] as const) {
      g.fillStyle = color
      g.beginPath()
      g.moveTo(mx - half, my)
      if (lower) g.quadraticCurveTo(mx, my + curve + 40, mx + half, my - tilt)
      else {
        g.quadraticCurveTo(mx - half * 0.4, my - 20, mx, my - 6)
        g.quadraticCurveTo(mx + half * 0.4, my - 20 - tilt / 2, mx + half, my - tilt)
      }
      g.quadraticCurveTo(mx, my + curve, mx - half, my)
      g.fill()
    }
  }
  line(girl ? '#a8303f' : '#8a4a3c', girl ? 6 : 11, () => { g.moveTo(mx - half, my); g.quadraticCurveTo(mx, my + curve, mx + half, my - tilt) })
})
/** Drawn when somebody first wears it. */
const faces = { m: LOOKS.m.map((f) => faceOnce(false, f)), f: LOOKS.f.map((f) => faceOnce(true, f)) }
function faceOnce(girl: boolean, f: Face) {
  const drawn = (shut: boolean) => once(() => new MeshStandardMaterial({ map: drawFace(girl, shut, f), transparent: true, roughness: 0.32 }))
  return { open: drawn(false), shut: drawn(true) }
}

const cap = model(
  part(new SphereGeometry(0.24, 30, 16, 0, Math.PI * 2, 0, Math.PI * 0.46), '#ffffff'),
  part(new TorusGeometry(0.238, 0.012, 8, 36), '#ffffff', { at: [0, 0.03, 0], turn: [Math.PI / 2, 0, 0] }),
)
/** Points on the cap for flowers: angle round the head, angle down from the top. */
const FLOWERS = [[0, 0.75], [1.3, 0.9], [2.5, 0.7], [3.8, 0.95], [5.1, 0.8], [0.4, 0.05]]
const capDecor: (BufferGeometry | null)[] = [
  null,
  model(...[-0.085, 0, 0.085].map((x) => {
    const r = Math.sqrt(0.243 ** 2 - x * x)
    return part(new TorusGeometry(r, 0.011, 6, 30, Math.PI * 0.92), '#ffffff', { at: [x, 0, 0], turn: [0.1, Math.PI / 2, 0], size: [1, 1, x ? 1 : 2] })
  })),
  model(...FLOWERS.flatMap(([round, down]) => {
    const at = (a: number, d: number, r: number): [number, number, number] => [Math.sin(d) * Math.sin(a) * r, Math.cos(d) * r, Math.sin(d) * Math.cos(a) * r]
    const out = at(round, down, 1)
    const u = [Math.cos(round), 0, -Math.sin(round)]
    const v = [out[1] * u[2] - out[2] * u[1], out[2] * u[0] - out[0] * u[2], out[0] * u[1] - out[1] * u[0]]
    return [0, 1, 2, 3, 4, 5].map((i) => {
      const a = (i / 5) * Math.PI * 2
      const p = out.map((o, n) => o * 0.245 + (i < 5 ? (u[n] * Math.cos(a) + v[n] * Math.sin(a)) * 0.034 : 0)) as [number, number, number]
      return part(ball, i < 5 ? '#ffffff' : '#ffc93c', { at: p, size: i < 5 ? 0.022 : 0.019 })
    })
  })),
]

const loop = (r: number, thick: number, y: number, z: number, gap: number, tilt = 0) =>
  part(new TorusGeometry(r, thick, 8, 36, Math.PI * 2 - gap), '#ffffff', { at: [0, y, z], turn: [Math.PI / 2 + tilt, 0, Math.PI / 2 + gap / 2] })
const strap = model(loop(0.246, 0.012, 0.02, 0, 1.7))
/** Splits in two behind the head. */
const twin = model(loop(0.246, 0.009, 0.026, 0, 1.75, -0.13), loop(0.246, 0.009, 0.012, 0, 1.75, 0.1))
type Size = [number, number, number]
/** Turns darker and a little purple towards the bottom, like a mirror coating. */
const shaded = (parts: BufferGeometry[]) => {
  const g = model(...parts)
  const { position: p, color: c } = g.attributes
  for (let i = 0; i < p.count; i++) {
    const k = MathUtils.clamp((p.getY(i) + 0.03) / 0.08, 0, 1)
    c.setXYZ(i, 0.62 + 0.38 * k, 0.5 + 0.5 * k, 0.72 + 0.28 * k)
  }
  return g
}
/** A lens lies at `x` from the nose, turned round the face by `round` and up at the outer end by `up`. */
const lenses = (x: number, z: number, round: number, up: number, size: Size) =>
  shaded(sides.map((s) => part(ball, '#ffffff', { at: [s * x, 0.013, z], turn: [0, s * round, s * up], size })))
const rims = (r: number, tube: number, x: number, z: number, round: number, up: number, size: Size) =>
  sides.map((s) => part(new TorusGeometry(r, tube, 8, 28), '#ffffff', { at: [s * x, 0.013, z], turn: [0, s * round, s * up], size }))
const nose = (w: number, h: number, y: number, z: number) => part(box(w, h, 0.014, Math.min(h, 0.014) / 2.2), '#ffffff', { at: [0, y, z] })
/** Joins the frame to the strap at the temples. */
const temples = (w: number, h: number) => sides.map((s) => part(box(w, h, 0.016, 0.006), '#ffffff', { at: [s * 0.162, 0.017, 0.158], turn: [0, s * 0.95, 0] }))
/** An almond with corners, thick in the middle: a lens for each eye, or the rim around it. */
const facets = (z: number, rim = false) => {
  const outline = (grow: number) => ([[-0.052, -0.006], [-0.034, -0.03], [0.03, -0.028], [0.072, 0.016], [0.034, 0.034], [-0.036, 0.03]] as const).map(([x, y]) => new Vector2(x * grow, y * grow))
  const shape = new Shape(outline(rim ? 1.2 : 1))
  if (rim) shape.holes.push(new Shape(outline(1.08)))
  return sides.map((s) => {
    const g = new ExtrudeGeometry(shape, { depth: 0.012, bevelSize: 0.01, bevelThickness: 0.012, bevelSegments: 3 })
    // Turned round for the other eye.
    if (s < 0) g.rotateY(Math.PI).translate(0, 0, 0.012)
    return part(g, '#ffffff', { at: [s * 0.079, 0.012, z], turn: [0, s * 0.42, 0] })
  })
}
/** By `Look.goggles.style`; `tint` is the lens of somebody who did not choose one. */
const goggles: { frame: BufferGeometry; strap: BufferGeometry; lens: BufferGeometry; tint: string }[] = [
  // Round.
  { tint: '#1d3a52', strap, frame: model(nose(0.05, 0.014, 0.014, 0.228), ...rims(0.055, 0.016, 0.079, 0.212, 0.33, 0, [1, 1, 1])), lens: lenses(0.079, 0.206, 0.33, 0, [0.053, 0.053, 0.026]) },
  // Small racing goggles.
  { tint: '#c9f0ff', strap: model(strap, loop(0.246, 0.008, 0.055, -0.01, 1.9, -0.12)), frame: model(nose(0.05, 0.01, 0.016, 0.226), ...rims(0.05, 0.01, 0.08, 0.21, 0.4, 0.22, [1.15, 0.62, 1])), lens: lenses(0.08, 0.205, 0.4, 0.22, [0.057, 0.032, 0.026]) },
  // One wide mask.
  { tint: '#3f7f9e', strap, frame: model(part(new TorusGeometry(0.1, 0.02, 10, 32), '#ffffff', { at: [0, 0.016, 0.205], size: [1.36, 0.68, 1] })), lens: shaded([part(ball, '#ffffff', { at: [0, 0.016, 0.182], size: [0.134, 0.066, 0.052] })]) },
  // Slim and swept back.
  { tint: '#ffb52e', strap: twin, frame: model(nose(0.052, 0.012, 0.014, 0.226), ...rims(0.05, 0.009, 0.084, 0.206, 0.46, 0.12, [1.34, 0.76, 1]), ...temples(0.07, 0.03)), lens: lenses(0.084, 0.2, 0.46, 0.12, [0.066, 0.038, 0.032]) },
  // A visor wrapping the eyes, for competitions.
  { tint: '#8f9aa6', strap: twin, frame: model(
    part(pipe([[-0.17, 0.02, 0.148], [-0.11, 0.054, 0.194], [-0.03, 0.046, 0.228], [0.03, 0.046, 0.228], [0.11, 0.054, 0.194], [0.17, 0.02, 0.148]], 0.0115, 40), '#ffffff'),
    ...sides.map((s) => part(pipe([[s * 0.17, 0.02, 0.148], [s * 0.12, -0.026, 0.188], [s * 0.06, -0.032, 0.218], [s * 0.018, 0.004, 0.23], [s * 0.014, 0.04, 0.23]], 0.0095, 30), '#ffffff')), ...temples(0.05, 0.034)),
    lens: lenses(0.078, 0.193, 0.44, 0.06, [0.08, 0.045, 0.036]) },
  // Lenses with corners.
  { tint: '#e58bd8', strap: twin, frame: model(nose(0.05, 0.016, 0.018, 0.226), ...facets(0.2, true), ...temples(0.05, 0.026)), lens: shaded(facets(0.205)) },
  // Big and soft all round.
  { tint: '#8fd3e6', strap: model(loop(0.25, 0.017, 0.02, 0, 1.75)), frame: model(nose(0.06, 0.03, 0.022, 0.218), ...rims(0.058, 0.018, 0.084, 0.2, 0.42, 0.1, [1.28, 0.92, 1]), ...temples(0.07, 0.05)), lens: lenses(0.084, 0.196, 0.42, 0.1, [0.068, 0.049, 0.03]) },
]

const spread = (n: number, place: (i: number) => [number, number, number], size: number) =>
  model(...Array.from({ length: n }, (_, i) => part(ball, '#ffffff', { at: place(i), size: size * (0.75 + ((i * 7) % 5) * 0.13) })))
const foam = {
  hair: spread(44, (i) => {
    const d = 0.15 + (i / 44) * 1.15
    return [Math.sin(d) * Math.sin(i * 2.4) * 0.22, Math.cos(d) * 0.23, Math.sin(d) * Math.cos(i * 2.4) * 0.22 - 0.02]
  }, 0.052),
  body: spread(70, (i) => [Math.sin(i * 2.4) * 0.145, -0.2 + (i / 70) * 0.38, Math.cos(i * 2.4) * 0.14], 0.038),
}

const mat = {
  // Smooth vinyl that glows a little, like light passing through skin.
  skin: textured(new MeshStandardMaterial({ vertexColors: true, roughness: 0.46, emissive: '#ff8a66', emissiveIntensity: 0.06 }), 'skin', 1),
  hair: textured(new MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }), 'hair', 70),
  foam: new MeshStandardMaterial({ color: '#ffffff', emissive: '#8aa0aa', emissiveIntensity: 0.35, roughness: 0.35 }),
}

export type Part = 'armL' | 'armR' | 'legL' | 'legR' | 'head' | 'board' | 'finL' | 'finR' | 'snorkel' | 'hairFoam' | 'bodyFoam'
type Side = 'L' | 'R'
/** `joints` holds the elbow or knee of each limb; bend them with `flex`. */
export type Parts = Partial<Record<Part, Object3D | null>> & { joints?: Partial<Record<`${'arm' | 'leg'}${Side}`, Joint>> }

const STILL = new Matrix4()
/** Holds all limbs however they bend, so those out of sight are not drawn. */
const LIMB_BOUNDS = new Sphere(new Vector3(), 1)
/** `bones` makes a mesh bend with its limbs; the skin alone then casts the shadow, which clothes would only repeat. */
type MeshProps = { shape: BufferGeometry; material?: MeshStandardMaterial; bones?: Skeleton; children?: ReactNode }
const Shaped = ({ shape, material, bones, children }: MeshProps) => bones
  ? <skinnedMesh geometry={shape} material={material} castShadow={material === mat.skin} boundingSphere={LIMB_BOUNDS} ref={(m: SkinnedMesh | null) => { m?.bind(bones, STILL) }}>{children}</skinnedMesh>
  : <mesh geometry={shape} material={material} castShadow>{children}</mesh>

type ClothProps = { shape: BufferGeometry; color: string; roughness?: number; bones?: Skeleton }
const Cloth = ({ shape, color, roughness = 0.5, bones }: ClothProps) => (
  <Shaped shape={shape} bones={bones}><meshStandardMaterial vertexColors color={color} roughness={roughness} /></Shaped>
)
type PrintProps = { shape: BufferGeometry; suit: Look['suit']; /** Of the body or limb it goes round. */ radius: number; bones?: Skeleton }
function Print({ shape, suit: { color, accent = '#ffffff', pattern }, radius, bones }: PrintProps) {
  const made = useMemo(() => {
    const second = new Color()
    return pattern ? { second, material: printed(new MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), pattern, radius, second) } : null
  }, [pattern, radius])
  useEffect(() => () => made?.material.dispose(), [made])
  if (!made) return <Cloth shape={shape} color={color} bones={bones} />
  made.material.color.set(color)
  made.second.set(accent)
  return <Shaped shape={shape} material={made.material} bones={bones} />
}
const Fabric = ({ shape, color, weave = 'knit', bones }: ClothProps & { weave?: 'knit' | 'cord' }) => {
  const [material] = useState(() => textured(new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), weave, weave === 'knit' ? 36 : 30))
  useEffect(() => () => material.dispose(), [material])
  material.color.set(color)
  return <Shaped shape={shape} material={material} bones={bones} />
}

/** Puts the head, arms, and legs of an avatar into a frame; the owner leans and places the body. */
export function strike(parts: Parts, f: Frame) {
  const { y, z } = headAt(f)
  parts.head!.position.set(0, y, z)
  parts.head!.rotation.set(f[2], f[3], 0)
  LIMB_NAMES.forEach((name, i) => pose(parts[name]!, parts.joints![name]!, f, 4 + i * 5))
}
export const LIMB_NAMES = ['armL', 'armR', 'legL', 'legR'] as const
type LimbName = (typeof LIMB_NAMES)[number]
const kindOf = (name: LimbName) => (name.startsWith('arm') ? 'arm' : 'leg')
/** Elbows and knees, and one skeleton for everything that bends with them. `long` limbs are stronger, for training. */
function useRig(long: boolean) {
  const rig = useMemo(() => {
    const joints = {} as Record<LimbName, Joint>
    const bones: Bone[] = []
    const rest: Matrix4[] = []
    for (const name of LIMB_NAMES) {
      const j = joints[name] = joint(kindOf(name), long)
      const drawn = joint(kindOf(name))
      // Clothes and skin are drawn at the short length; longer bones then stretch them.
      let down = 0
      for (const bone of ['root', 'mid', 'low', 'end'] as const) {
        bones.push(j[bone])
        rest.push(new Matrix4().makeTranslation(0, -(down += drawn[bone].position.y), 0))
      }
    }
    return { joints, bones: new Skeleton(bones, rest) }
  }, [long])
  useEffect(() => () => rig.bones.dispose(), [rig])
  return rig
}

type LimbProps = { name: LimbName; parts: RefObject<Parts>; j: Joint; long: boolean; /** Moves with the hand or foot. */
  children?: ReactNode } & GlowProps
/** The bones of an arm or leg, and what is fastened to them. */
function Limb({ name, parts, j, long, muscles, mine, children }: LimbProps) {
  const kind = kindOf(name)
  const { x, y } = LIMBS[kind]
  return (
    <group ref={(o) => {
      parts.current[name] = o
      parts.current.joints = { ...parts.current.joints, [name]: j }
    }} position={[name.endsWith('L') ? x : -x, y, 0]} scale={long ? LIMB_SCALE : 1}>
      <primitive object={j.root}>
        <Glow muscles={muscles} mine={mine} on={`${kind}Top`} />
        <primitive object={j.mid}><primitive object={j.low}>
          <Glow muscles={muscles} mine={mine} on={`${kind}Low`} />
          <primitive object={j.end}>{children}</primitive>
        </primitive></primitive>
      </primitive>
    </group>
  )
}

function Goggles({ look: { style, color, strap, lens, mirror } }: { look: Look['goggles'] }) {
  const g = goggles[style]
  const tint = lens ?? g.tint
  return (
    <>
      <Cloth shape={g.frame} color={color} roughness={0.35} />
      <Cloth shape={g.strap} color={strap ?? color} roughness={0.35} />
      <mesh key={`${mirror}`} geometry={g.lens}>
        {mirror ? <meshStandardMaterial vertexColors color={tint} emissive={tint} emissiveIntensity={0.28} roughness={0.12} metalness={0.35} />
          : <meshStandardMaterial vertexColors color={tint} roughness={0.05} metalness={0.3} transparent opacity={0.5} />}
      </mesh>
    </>
  )
}

type AvatarProps = { look: Look; /** From `faceFor`. */ face?: number; parts: RefObject<Parts> } & GlowProps & (
  | { outfit: 'swim' | 'shower'; street?: undefined; active?: undefined }
  | { outfit: 'street'; street: Street; active?: undefined }
  | { outfit: HallArea; active: Outfit; street?: undefined })

/** A friend standing at the origin with feet at -0.5; `parts` lets the owner move the limbs. */
export function Avatar({ look, face = 0, outfit, parts, street, active, muscles, mine }: AvatarProps) {
  const suit = SUITS[look.gender][look.suit.style]
  const twoPiece = suit.upper && suit.lower
  const second = look.suit.accent ?? '#43505c'
  const { joints, bones } = useRig(!!active)
  const eyes = useRef<Mesh>(null)
  const [rhythm] = useState(Math.random)
  const looks = faces[look.gender][face]
  useFrame(({ clock }) => { if (!calm) eyes.current!.material = eyesShut(clock.elapsedTime, rhythm) ? looks.shut() : looks.open() })
  const set = (key: Part) => (o: Object3D | null) => { parts.current[key] = o }
  const wear = active && { top: HALL_TOPS[outfit][active.top.style], bottom: BOTTOMS[outfit][active.bottom.style] }
  const topCloth = (shape: BufferGeometry, radius: number, bent?: Skeleton) => active!.top.pattern ? <Print bones={bent} shape={shape} suit={active!.top} radius={radius} />
    : wear!.top.knit ? <Fabric bones={bent} shape={shape} color={active!.top.color} /> : <Cloth bones={bent} shape={shape} color={active!.top.color} roughness={0.75} />
  const sleeveOf = () => {
    if (street) return <Fabric bones={bones} shape={sleeves[street.top]} color={street.topColor} />
    if (!wear) return suit.arm && <Print bones={bones} shape={suit.arm} suit={look.suit} radius={0.055} />
    return wear.top.arm && topCloth(wear.top.arm, 0.055, bones)
  }
  const legOf = () => {
    if (street) {
      return (
        <>
          {street.bottom !== 'skirt' && <Fabric bones={bones} weave="cord" shape={streetLegs[street.bottom]} color={street.bottomColor} />}
          <Shaped bones={bones} shape={streetLegs.shoe} material={painted} />
        </>
      )
    }
    if (!wear) return suit.leg && (twoPiece ? <Cloth bones={bones} shape={legs[suit.leg]} color={second} /> : <Print bones={bones} shape={legs[suit.leg]} suit={look.suit} radius={0.07} />)
    return (
      <>
        <Cloth bones={bones} shape={wear.bottom.leg} color={active.bottom.color} roughness={0.8} />
        {wear.bottom.under && <Cloth bones={bones} shape={wear.bottom.under} color={active.bottom.accent ?? '#2b3036'} roughness={0.7} />}
        {outfit === 'yoga' ? <Fabric bones={bones} shape={socks[wear.bottom.over && active.feet.style === 1 ? 0 : active.feet.style]} color={active.feet.color} /> : (
          <>
            <Cloth bones={bones} shape={shoes[active.feet.style].upper} color={active.feet.color} roughness={0.6} />
            <Cloth bones={bones} shape={shoes[active.feet.style].sole} color={active.feet.accent ?? '#f2f2f2'} roughness={0.55} />
          </>
        )}
      </>
    )
  }
  const decor = capDecor[look.cap.style]
  const art = outfit === 'swim' && look.cap.pattern ? capArt(look.cap.pattern) : null
  return (
    <>
      <mesh geometry={wear ? slimTorso : geo.torso} material={mat.skin} castShadow={!wear} />
      {street ? <><Fabric shape={tops[street.top]} color={street.topColor} /><Fabric weave="cord" shape={street.bottom === 'skirt' ? skirt : garment.lower} color={street.bottomColor} /></>
        : !wear ? (
          <>
            {suit.upper && <Print shape={uppers[suit.upper]} suit={look.suit} radius={0.15} />}
            {suit.lower && (twoPiece ? <Cloth shape={lowers[suit.lower]} color={second} /> : <Print shape={lowers[suit.lower]} suit={look.suit} radius={0.15} />)}
          </>
        ) : (
          <>
            {topCloth(wear.top.shape, 0.15)}
            <mesh geometry={hips}><meshStandardMaterial vertexColors color={active.bottom.color} roughness={0.8} /></mesh>
          </>
        )}
      <Glow muscles={muscles} mine={mine} on="trunk" />
      <Shaped shape={outfit === 'gym' ? geo.limbs.closed : geo.limbs.open} material={mat.skin} bones={bones} />
      {sleeveOf()}
      {legOf()}
      {LIMB_NAMES.map((name) => (
        <Limb key={name} name={name} parts={parts} j={joints[name]} long={!!active} muscles={muscles} mine={mine}>
          {outfit === 'swim' && name.startsWith('leg') && <group ref={set(name === 'legL' ? 'finL' : 'finR')} position-y={LIMBS.leg.ankle - 0.285} visible={false}><Fin look={look} /></group>}
        </Limb>
      ))}
      <group position-y={active ? HEAD_Y : 0.44} scale={active ? 1 : 1.24} ref={set('head')}>
        <mesh geometry={geo.head} material={mat.skin} castShadow />
        <mesh ref={eyes} geometry={geo.face} material={looks.open()} />
        {outfit === 'swim' ? (
          <>
            <group rotation-x={-0.26} scale={[1.035, 0.96, 0.985]}>
              <Cloth shape={cap} color={look.cap.color} roughness={0.3} />
              {art && <mesh geometry={art.shape}><meshStandardMaterial map={art.map} color={look.cap.pattern! > CAP_INKS ? '#ffffff' : capInk(look.cap)} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2} roughness={0.35} /></mesh>}
              {decor && <mesh geometry={decor} material={painted} />}
            </group>
            <Goggles look={look.goggles} />
            <group ref={set('snorkel')} visible={false}><Cloth shape={geo.snorkel} color={look.goggles.color} roughness={0.35} /></group>
          </>
        ) : <mesh geometry={hair[look.gender]} material={mat.hair} castShadow />}
        {active && active.band.style !== NO_BAND && <group position-y={0.075} rotation-x={-0.16}><Fabric shape={bands[active.band.style]} color={active.band.color} /></group>}
        {outfit === 'shower' && <mesh ref={set('hairFoam')} geometry={foam.hair} material={mat.foam} visible={false} />}
      </group>
      {outfit === 'shower' && <mesh ref={set('bodyFoam')} geometry={foam.body} material={mat.foam} visible={false} />}
      {outfit === 'swim' && <mesh ref={set('board')} geometry={geo.board} material={painted} visible={false} castShadow />}
    </>
  )
}
