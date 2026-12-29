import { type RefObject, useEffect, useState } from 'react'
import {
  BufferGeometry, CapsuleGeometry, CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, LatheGeometry, MeshStandardMaterial, type Object3D, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three'
import type { Look } from '../../shared/protocol'
import type { Street } from '../street'
import { box, canvasTexture, painted } from './kit'
import { model, part } from './shapes'
import { textured } from './texture'

const SKIN = '#ffd4b8'
const HAIR = ['#241d1d', '#2c2423', '#1d1718', '#322827']
/** Multiplied with the chosen colour, so it always reads as a darker shade of it. */
const TRIM = '#8e9dab'

const ball = new SphereGeometry(1, 24, 18)
const PROFILE = [[0, -0.2], [0.09, -0.195], [0.142, -0.13], [0.15, -0.03], [0.137, 0.07], [0.125, 0.14], [0.085, 0.195], [0, 0.21]]
const lathe = (points: number[][], grow = 0) => new LatheGeometry(points.map(([x, y]) => new Vector2(x && x + grow, y - (y < -0.19 ? grow : 0))), 26)
const hoop = (r: number, y: number, hex = TRIM) => part(new TorusGeometry(r, 0.008, 6, 28), hex, { at: [0, y, 0], turn: [Math.PI / 2, 0, 0] })
const tube = (r: number, from: number, to: number) => model(
  part(new CylinderGeometry(r, r * 1.02, to - from, 18, 1), '#ffffff', { at: [0, -(from + to) / 2, 0] }),
  hoop(r * 1.02, -to + 0.008),
)
const sides = [-1, 1]
const pipe = (points: [number, number, number][], radius: number, steps: number) =>
  new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), steps, radius, 12)
const HEAD: [number, number, number] = [0.236, 0.212, 0.218]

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
  arm: model(part(new CapsuleGeometry(0.046, 0.2, 6, 14), SKIN, { at: [0, -0.11, 0] }), part(ball, SKIN, { at: [0, -0.265, 0.005], size: [0.05, 0.058, 0.04] })),
  leg: model(part(new CapsuleGeometry(0.06, 0.2, 6, 14), SKIN, { at: [0, -0.13, 0] }), part(ball, SKIN, { at: [0, -0.29, 0.035], size: [0.057, 0.042, 0.092] })),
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
const band = (r: number, y: number, thick: number, hex: string) => part(new TorusGeometry(r, thick, 8, 30), hex, { at: [0, y, 0], turn: [Math.PI / 2, 0, 0] })
const hoodie = model(
  ...loose(),
  part(new TorusGeometry(0.108, 0.04, 12, 28), '#f1f1f1', { at: [0, 0.19, -0.025], turn: [Math.PI / 2 - 0.35, 0, 0] }),
  part(new TorusGeometry(0.168, 0.02, 10, 30), '#d9d9d9', { at: [0, -0.185, 0], turn: [Math.PI / 2, 0, 0] }),
  part(box(0.17, 0.085, 0.03, 0.014), '#e4e4e4', { at: [0, -0.085, 0.178], turn: [-0.02, 0, 0] }),
  ...sides.map((s) => part(new CapsuleGeometry(0.0075, 0.09, 4, 8), '#ffffff', { at: [s * 0.04, 0.1, 0.152], turn: [0.32, 0, 0] })),
)
const sleeve = model(
  part(new CapsuleGeometry(0.07, 0.13, 8, 18), '#ffffff', { at: [0, -0.1, 0] }),
  part(new TorusGeometry(0.05, 0.017, 8, 20), '#d9d9d9', { at: [0, -0.205, 0], turn: [Math.PI / 2, 0, 0] }),
)
const STRIPE = '#5b6b7a'
const tops = {
  hoodie,
  tee: model(...loose(), band(0.082, 0.193, 0.014, '#e0e0e0'), part(ball, '#ffffff', { at: [0, 0.0, 0.176], size: [0.05, 0.05, 0.012] })),
  stripes: model(...loose(), band(0.082, 0.193, 0.018, STRIPE), ...[[0.183, -0.14], [0.188, -0.06], [0.177, 0.02], [0.161, 0.095]].map(([r, y]) => band(r, y, 0.0085, STRIPE))),
}
const sleeves = {
  hoodie: sleeve,
  tee: model(part(new CylinderGeometry(0.066, 0.084, 0.13, 18, 1), '#ffffff', { at: [0, -0.045, 0] }), band(0.082, -0.108, 0.008, '#e0e0e0')),
  stripes: model(part(new CapsuleGeometry(0.066, 0.13, 8, 18), '#ffffff', { at: [0, -0.1, 0] }), ...[-0.05, -0.105, -0.16].map((y) => band(0.066, y, 0.0075, STRIPE))),
}
const trousers = model(
  part(new CylinderGeometry(0.083, 0.094, 0.27, 20, 1), '#ffffff', { at: [0, -0.12, 0] }),
  part(new TorusGeometry(0.089, 0.011, 8, 22), '#dcdcdc', { at: [0, -0.25, 0], turn: [Math.PI / 2, 0, 0] }),
)
const shorts = model(
  part(new CylinderGeometry(0.084, 0.098, 0.16, 20, 1), '#ffffff', { at: [0, -0.065, 0] }),
  part(new TorusGeometry(0.095, 0.009, 8, 22), '#dcdcdc', { at: [0, -0.142, 0], turn: [Math.PI / 2, 0, 0] }),
)
const skirt = model(
  part(new CylinderGeometry(0.15, 0.225, 0.2, 14, 1), '#ffffff', { at: [0, -0.245, 0] }),
  part(new TorusGeometry(0.224, 0.009, 8, 28), '#dcdcdc', { at: [0, -0.343, 0], turn: [Math.PI / 2, 0, 0] }),
)
const shoe = model(
  part(ball, '#ffffff', { at: [0, -0.292, 0.04], size: [0.07, 0.05, 0.11] }),
  part(box(0.145, 0.03, 0.225, 0.014), '#4c5560', { at: [0, -0.33, 0.04] }),
  part(box(0.13, 0.014, 0.05, 0.006), '#ff7d6b', { at: [0, -0.262, 0.08], turn: [0.5, 0, 0] }),
)
const legs = { short: tube(0.071, 0.0, 0.1), knee: tube(0.07, 0.0, 0.2) }
const arms = { short: tube(0.057, -0.03, 0.1), long: tube(0.055, -0.03, 0.225) }
type Cut = { body: keyof typeof garment; leg?: keyof typeof legs; arm?: keyof typeof arms }

const SUITS: Record<Look['gender'], Cut[]> = {
  m: [{ body: 'lower', leg: 'short' }, { body: 'lower', leg: 'knee' }, { body: 'full', leg: 'knee' }],
  f: [{ body: 'suit' }, { body: 'suit', leg: 'knee' }, { body: 'full', leg: 'short', arm: 'long' }],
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

/** Big drawn eyes under soft lids. The canvas spans 2 rad by 1.6 rad of the head. */
const drawFace = (girl: boolean) => canvasTexture(1024, 820, (g) => {
  const x = (rad: number) => 512 + rad * 512
  const y = (rad: number) => 410 + rad * 512
  g.lineCap = g.lineJoin = 'round'
  for (const s of sides) {
    const cx = x(s * 0.375)
    const cy = y(0.01)
    const blush = g.createRadialGradient(cx + s * 34, cy + 118, 0, cx + s * 34, cy + 118, 84)
    blush.addColorStop(0, 'rgba(255,120,104,0.55)')
    blush.addColorStop(1, 'rgba(255,120,104,0)')
    g.fillStyle = blush
    g.fillRect(cx - 120, cy, 260, 220)
    const [w, h] = [98, girl ? 88 : 74]
    const eye = () => {
      g.beginPath()
      g.moveTo(cx - w, cy + 12)
      g.bezierCurveTo(cx - w * 0.7, cy - h * 0.95, cx + w * 0.7, cy - h * 0.95, cx + w, cy + 12)
      g.bezierCurveTo(cx + w * 0.62, cy + h * 0.86, cx - w * 0.62, cy + h * 0.86, cx - w, cy + 12)
    }
    g.save()
    eye()
    g.clip()
    g.fillStyle = '#fffdfa'
    g.fillRect(cx - w, cy - h, w * 2, h * 2)
    const iris = g.createRadialGradient(cx, cy + 14, 6, cx, cy + 2, 62)
    iris.addColorStop(0, '#6b4a3a')
    iris.addColorStop(0.75, '#3a2620')
    iris.addColorStop(1, '#1d1312')
    g.fillStyle = iris
    g.beginPath()
    g.arc(cx, cy, 62, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#0f0a0a'
    g.beginPath()
    g.arc(cx, cy, 31, 0, Math.PI * 2)
    g.fill()
    const lid = g.createLinearGradient(0, cy - h, 0, cy - 12)
    lid.addColorStop(0, 'rgba(60,30,30,0.6)')
    lid.addColorStop(1, 'rgba(60,30,30,0)')
    g.fillStyle = lid
    g.fillRect(cx - w, cy - h, w * 2, h)
    g.fillStyle = '#ffffff'
    g.beginPath()
    g.arc(cx + 21, cy - 23, 15, 0, Math.PI * 2)
    g.arc(cx - 22, cy + 25, 7, 0, Math.PI * 2)
    g.fill()
    g.restore()
    g.strokeStyle = '#2a1a18'
    g.lineWidth = girl ? 14 : 12
    g.beginPath()
    g.moveTo(cx - w, cy + 12)
    g.bezierCurveTo(cx - w * 0.7, cy - h * 0.95, cx + w * 0.7, cy - h * 0.95, cx + w, cy + 12)
    if (girl) g.lineTo(cx + s * w + s * 18, cy - 8)
    g.stroke()
    if (girl) {
      g.lineWidth = 8
      g.beginPath()
      g.moveTo(cx + s * 70, cy - 40)
      g.lineTo(cx + s * 100, cy - 62)
      g.stroke()
    }
    g.strokeStyle = 'rgba(160,90,72,0.5)'
    g.lineWidth = 5
    g.beginPath()
    g.moveTo(cx - w * 0.66, cy - h * 0.72)
    g.quadraticCurveTo(cx, cy - h * 1.18, cx + w * 0.66, cy - h * 0.72)
    g.stroke()
    g.strokeStyle = '#33241f'
    g.lineWidth = girl ? 13 : 24
    g.beginPath()
    g.moveTo(cx - s * 62, cy - 116)
    g.quadraticCurveTo(cx + s * 12, cy - (girl ? 146 : 142), cx + s * 86, cy - (girl ? 116 : 122))
    g.stroke()
  }
  g.strokeStyle = '#a8453c'
  g.lineWidth = 9
  g.beginPath()
  g.moveTo(x(0) - 34, y(0.375))
  g.quadraticCurveTo(x(0), y(0.375) + 30, x(0) + 34, y(0.375))
  g.stroke()
})
const face = {
  m: new MeshStandardMaterial({ map: drawFace(false), transparent: true, roughness: 0.32 }),
  f: new MeshStandardMaterial({ map: drawFace(true), transparent: true, roughness: 0.32 }),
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

const strap = part(new TorusGeometry(0.246, 0.012, 8, 36, Math.PI * 2 - 1.7), '#ffffff', { at: [0, 0.02, 0], turn: [Math.PI / 2, 0, Math.PI / 2 + 0.85] })
const goggles = [
  {
    frame: model(strap, part(box(0.05, 0.014, 0.014, 0.006), '#ffffff', { at: [0, 0.014, 0.228] }),
      ...sides.map((s) => part(new TorusGeometry(0.055, 0.016, 8, 24), '#ffffff', { at: [s * 0.079, 0.012, 0.212], turn: [0, s * 0.33, 0] }))),
    lens: model(...sides.map((s) => part(ball, '#1d3a52', { at: [s * 0.079, 0.012, 0.206], turn: [0, s * 0.33, 0], size: [0.053, 0.053, 0.026] }))),
  },
  {
    frame: model(strap, part(new TorusGeometry(0.246, 0.008, 8, 36, Math.PI * 2 - 1.9), '#ffffff', { at: [0, 0.055, -0.01], turn: [Math.PI / 2 - 0.12, 0, Math.PI / 2 + 0.95] }),
      part(box(0.05, 0.01, 0.012, 0.004), '#ffffff', { at: [0, 0.016, 0.226] }),
      ...sides.map((s) => part(new TorusGeometry(0.05, 0.01, 8, 24), '#ffffff', { at: [s * 0.08, 0.014, 0.21], turn: [0, s * 0.4, s * 0.22], size: [1.15, 0.62, 1] }))),
    lens: model(...sides.map((s) => part(ball, '#c9f0ff', { at: [s * 0.08, 0.014, 0.205], turn: [0, s * 0.4, s * 0.22], size: [0.057, 0.032, 0.026] }))),
  },
  {
    frame: model(strap, part(new TorusGeometry(0.1, 0.02, 10, 32), '#ffffff', { at: [0, 0.016, 0.205], size: [1.36, 0.68, 1] })),
    lens: model(part(ball, '#3f7f9e', { at: [0, 0.016, 0.182], size: [0.134, 0.066, 0.052] })),
  },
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
  lens: new MeshStandardMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.5 }),
  foam: new MeshStandardMaterial({ color: '#ffffff', emissive: '#8aa0aa', emissiveIntensity: 0.35, roughness: 0.35 }),
}

export type Part = 'armL' | 'armR' | 'legL' | 'legR' | 'head' | 'board' | 'finL' | 'finR' | 'snorkel' | 'hairFoam' | 'bodyFoam'
export type Parts = Partial<Record<Part, Object3D | null>>

type ClothProps = { shape: BufferGeometry; color: string; roughness?: number }
const Cloth = ({ shape, color, roughness = 0.5 }: ClothProps) => (
  <mesh geometry={shape} castShadow><meshStandardMaterial vertexColors color={color} roughness={roughness} /></mesh>
)
const Fabric = ({ shape, color, weave = 'knit' }: ClothProps & { weave?: 'knit' | 'cord' }) => {
  const [material] = useState(() => textured(new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), weave, weave === 'knit' ? 36 : 30))
  useEffect(() => () => material.dispose(), [material])
  material.color.set(color)
  return <mesh geometry={shape} material={material} castShadow />
}

type AvatarProps = { look: Look; parts: RefObject<Parts> } & ({ outfit: 'swim' | 'shower'; street?: undefined } | { outfit: 'street'; street: Street })

/** A friend standing at the origin with feet at -0.5; `parts` lets the owner move the limbs. */
export function Avatar({ look, outfit, parts, street }: AvatarProps) {
  const suit = SUITS[look.gender][look.suit.style]
  const set = (key: Part) => (o: Object3D | null) => { parts.current[key] = o }
  const limb = (key: 'armL' | 'armR' | 'legL' | 'legR') => {
    const arm = key.startsWith('arm')
    const side = key.endsWith('L') ? 1 : -1
    const tubeOf = arm ? suit.arm && arms[suit.arm] : suit.leg && legs[suit.leg]
    return (
      <mesh key={key} ref={set(key)} geometry={arm ? geo.arm : geo.leg} material={mat.skin} castShadow
        position={[side * (arm ? 0.142 : 0.075), arm ? 0.14 : -0.15, 0]}>
        {!street ? tubeOf && <Cloth shape={tubeOf} color={look.suit.color} /> : arm ? <Fabric shape={sleeves[street.top]} color={street.topColor} /> : (
          <>{street.bottom !== 'skirt' && <Fabric weave="cord" shape={street.bottom === 'shorts' ? shorts : trousers} color={street.bottomColor} />}<mesh geometry={shoe} material={painted} castShadow /></>
        )}
        {!arm && outfit === 'swim' && (
          <group ref={set(side > 0 ? 'finL' : 'finR')} position-y={-0.285} visible={false}><Fin look={look} /></group>
        )}
      </mesh>
    )
  }
  const decor = capDecor[look.cap.style]
  return (
    <>
      <mesh geometry={geo.torso} material={mat.skin} castShadow />
      {street ? <><Fabric shape={tops[street.top]} color={street.topColor} /><Fabric weave="cord" shape={street.bottom === 'skirt' ? skirt : garment.lower} color={street.bottomColor} /></>
        : <Cloth shape={garment[suit.body]} color={look.suit.color} />}
      {limb('armL')}{limb('armR')}{limb('legL')}{limb('legR')}
      <group position-y={0.44} scale={1.24} ref={set('head')}>
        <mesh geometry={geo.head} material={mat.skin} castShadow />
        <mesh geometry={geo.face} material={face[look.gender]} />
        {outfit === 'swim' ? (
          <>
            <group rotation-x={-0.26} scale={[1.035, 0.96, 0.985]}>
              <Cloth shape={cap} color={look.cap.color} roughness={0.3} />
              {decor && <mesh geometry={decor} material={painted} />}
            </group>
            <Cloth shape={goggles[look.goggles.style].frame} color={look.goggles.color} roughness={0.35} />
            <mesh geometry={goggles[look.goggles.style].lens} material={mat.lens} />
            <group ref={set('snorkel')} visible={false}><Cloth shape={geo.snorkel} color={look.goggles.color} roughness={0.35} /></group>
          </>
        ) : <mesh geometry={hair[look.gender]} material={mat.hair} castShadow />}
        {outfit === 'shower' && <mesh ref={set('hairFoam')} geometry={foam.hair} material={mat.foam} visible={false} />}
      </group>
      {outfit === 'shower' && <mesh ref={set('bodyFoam')} geometry={foam.body} material={mat.foam} visible={false} />}
      {outfit === 'swim' && <mesh ref={set('board')} geometry={geo.board} material={painted} visible={false} castShadow />}
    </>
  )
}
