import { type CanvasTexture, Matrix4, Quaternion, RepeatWrapping, SphereGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { CAP_INKS } from '../../shared/protocol'
import { canvasTexture } from './kit'

const R = 0.2412 // Just outside the cap.
const TILES = 3
const CHECKS = 3
/** Checks look the same from four sides, not three. */
const tiles = (pattern: number) => (pattern === CHECKS ? 4 : TILES)
const DOWN = Math.PI * 0.46
const SIZE = 512
const INK = '#2b2f3a'

type G = CanvasRenderingContext2D
const heart = 'M0 9 C-15 -2 -10 -13 -4 -11 Q0 -10 0 -5 Q0 -10 4 -11 C10 -13 15 -2 0 9 Z'
const star = 'M0 -12 L3.5 -4 L12 -3.6 L5.4 1.8 L7.6 10 L0 5.4 L-7.6 10 L-5.4 1.8 L-12 -3.6 L-3.5 -4 Z'
const bow = 'M0 0 C-6 -10 -15 -10 -15 -3 C-15 5 -6 5 0 0 C6 -10 15 -10 15 -3 C15 5 6 5 0 0 M-1 1 L-9 13 L-4 12 Z M1 1 L9 13 L4 12 Z'

/** Scatters a shape in staggered rows, wider towards the top where the cap narrows. */
const scatter = (shape: string, size: number) => (g: G) => {
  for (let row = 0; row < 6; row++) {
    const down = 0.14 + row * 0.235
    const n = Math.max(1, Math.round(Math.sin(down) * 5))
    for (let i = -1; i <= n; i++) {
      g.save()
      g.translate(((i + (row % 2 ? 0.5 : 0)) / n) * SIZE, (down / DOWN) * SIZE)
      g.scale((size * TILES) / (Math.PI * 2) / Math.sin(down), size / DOWN)
      g.fill(new Path2D(shape))
      g.restore()
    }
  }
}
/** One-colour patterns all over the cap, drawn in white and tinted: a third of the way round, top to edge. */
const ALL_OVER: ((g: G) => void)[] = [
  scatter('M-8 0 A8 8 0 1 0 8 0 A8 8 0 1 0 -8 0 Z', 3.1),
  scatter(heart, 3.1),
  // Checks, by the angle to the left and to the front, so the lines do not meet at the top.
  (g) => {
    const image = g.createImageData(SIZE, SIZE)
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const down = (y / SIZE) * DOWN
      const round = ((x / SIZE - 0.5) / tiles(CHECKS)) * Math.PI * 2
      const on = (v: number) => (((Math.asin(v) * 9 + 0.5) % 2) + 2) % 2 < 1 ? 1 : 0
      const i = (y * SIZE + x) * 4
      image.data.fill(255, i, i + 3)
      image.data[i + 3] = 115 * (on(Math.sin(down) * Math.sin(round)) + on(Math.sin(down) * Math.cos(round)))
    }
    g.putImageData(image, 0, 0)
  },
  scatter(bow, 2.8),
  (g) => {
    g.lineWidth = 13
    for (let y = 70; y < SIZE; y += 62) {
      g.beginPath()
      for (let x = -10; x <= SIZE + 10; x += 4) g.lineTo(x, y + Math.sin((x / SIZE) * Math.PI * 8) * 13)
      g.stroke()
    }
  },
  scatter(star, 3),
]

/** Draws within about 100 of the middle. */
type Pen = { d: (path: string, fill?: string, line?: string, width?: number) => void; e: (x: number, y: number, rx: number, ry: number, fill: string, turn?: number, line?: string) => void }
const pen = (g: G): Pen => {
  const paint = (p: Path2D, fill = '', line = INK, width = 4) => {
    if (fill) { g.fillStyle = fill; g.fill(p) }
    if (line) { g.strokeStyle = line; g.lineWidth = width; g.stroke(p) }
  }
  return {
    d: (path, fill, line, width) => paint(new Path2D(path), fill, line, width),
    e: (x, y, rx, ry, fill, turn = 0, line) => { const p = new Path2D(); p.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2); paint(p, fill, line) },
  }
}
const wave = ({ d }: Pen, y: number, hex = '#3fb6e8') => d(`M-84 ${y} q14 -13 28 0 t28 0 t28 0 t28 0 t28 0 t28 0`, '', hex, 7)
const eyes = ({ e }: Pen, x: number, y: number, gap: number) => [-gap, gap].forEach((s) => { e(x + s, y, 5, 6, INK); e(x + s + 1.5, y - 2, 1.6, 1.6, '#ffffff', 0, '#ffffff') })
const blush = ({ e }: Pen, x: number, y: number, gap: number) => [-gap, gap].forEach((s) => e(x + s, y, 8, 5, '#ff9aa8', 0, '#ff9aa8'))
const flower = ({ e }: Pen, x: number, y: number, r: number, hex: string) => {
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 - Math.PI / 2; e(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.72, r * 0.72, hex, 0, hex) }
  e(x, y, r * 0.5, r * 0.5, '#ffd35c', 0, '#ffd35c')
}
/** Swimming goggles across a face. */
const specs = ({ d, e }: Pen, y: number, gap: number, wide: number, hex: string) => {
  d(`M${-wide} ${y} H${wide}`, '', hex, 9)
  for (const s of [-gap, gap]) { e(s, y, 17, 14, '#c9f0ff'); e(s - 5, y - 4, 4, 3, '#ffffff', 0, '#ffffff'); e(s + 1, y + 2, 4, 5, INK) }
}

/** Pictures in their own colours, all drawn for this place. */
const PICTURES: ((p: Pen) => void)[] = [
  // Duck in a cap.
  (p) => {
    p.d('M-52 6 C-66 44 -30 60 10 58 C58 57 76 22 70 -14 C52 6 30 8 6 2 Z', '#ffd84d')
    p.e(-26, -20, 34, 31, '#ffd84d')
    p.d('M-60 -26 A34 31 0 0 1 8 -26 Q-26 -40 -60 -26 Z', '#ff6b5e')
    p.d('M-56 -14 C-78 -24 -90 -10 -80 -2 C-70 5 -58 2 -52 -4 Z', '#ff9d3c')
    p.e(-38, -18, 4.5, 6, INK); p.e(-18, -6, 7, 5, '#ffab8f', 0, '#ffab8f')
    p.d('M8 20 C22 40 46 36 52 16 C38 22 24 18 8 20 Z', '#ffc21f')
    wave(p, 62)
  },
  // Penguin in a swim ring.
  (p) => {
    p.e(-44, 8, 12, 30, '#3a4458', 0.6); p.e(44, 8, 12, 30, '#3a4458', -0.6)
    p.e(-18, 76, 16, 8, '#ff9d3c'); p.e(18, 76, 16, 8, '#ff9d3c')
    p.e(0, 4, 44, 68, '#3a4458'); p.e(0, 18, 30, 50, '#ffffff'); p.e(-12, -26, 18, 20, '#ffffff', 0, '#ffffff'); p.e(12, -26, 18, 20, '#ffffff', 0, '#ffffff')
    eyes(p, 0, -28, 13); p.d('M-9 -18 H9 L0 -7 Z', '#ff9d3c'); blush(p, 0, -12, 22)
    p.d('M-60 34 C-60 10 60 10 60 34 C60 62 -60 62 -60 34 Z', '#ff7d8f')
    for (const x of [-40, 0, 40]) p.d(`M${x - 8} ${x ? 18 : 16} L${x - 8} ${x ? 50 : 55} H${x + 8} L${x + 8} ${x ? 18 : 16} Z`, '#ffffff', '#ffffff', 1)
    p.d('M-60 34 C-60 10 60 10 60 34 C60 62 -60 62 -60 34 Z')
  },
  // Bear in goggles.
  (p) => {
    for (const s of [-1, 1]) { p.e(s * 44, -44, 20, 20, '#c98d5e'); p.e(s * 44, -44, 10, 10, '#f6c9a4', 0, '#f6c9a4') }
    p.e(0, 4, 66, 58, '#c98d5e'); p.e(0, 28, 26, 20, '#fbe6d0'); p.e(0, 18, 9, 6, INK); p.d('M-10 32 Q0 42 10 32', '', INK, 4)
    blush(p, 0, 24, 44); specs(p, -10, 24, 64, '#ff6b5e')
  },
  // Cat.
  (p) => {
    for (const s of [-1, 1]) { p.d(`M${s * 58} -14 L${s * 52} -72 L${s * 14} -46 Z`, '#ffb95e'); p.d(`M${s * 49} -30 L${s * 46} -56 L${s * 28} -43 Z`, '#ff9aa8', '#ff9aa8', 1) }
    p.e(0, 4, 64, 54, '#ffb95e')
    for (const x of [-14, 0, 14]) p.d(`M${x} -46 V${x ? -32 : -26}`, '', '#e58a2c', 7)
    eyes(p, 0, 0, 24); p.d('M-6 12 H6 L0 19 Z', '#ff7d8f'); p.d('M-14 24 Q-7 32 0 22 Q7 32 14 24', '', INK, 4); blush(p, 0, 18, 42)
    for (const s of [-1, 1]) for (const y of [8, 20]) p.d(`M${s * 50} ${y + 2} L${s * 82} ${y - 4 + (y - 8)}`, '', INK, 3)
  },
  // Shark.
  (p) => {
    p.d('M-8 -34 C-2 -64 14 -74 30 -78 C24 -58 30 -44 38 -30 Z', '#5d7fa6')
    p.d('M-88 4 C-66 -34 -10 -46 40 -26 C58 -18 66 -10 74 -8 L94 -40 C96 -14 92 14 94 38 L70 14 C44 40 -14 54 -52 40 L-34 22 L-74 20 Z', '#5d7fa6')
    p.d('M-52 40 L-34 22 C0 28 44 22 70 14 C44 40 -14 54 -52 40 Z', '#f3f7fa')
    p.d('M-74 20 L-66 30 L-60 20 L-53 31 L-47 21 L-41 30 L-34 22 Z', '#ffffff')
    p.d('M0 26 C2 48 16 62 32 64 C28 48 32 36 36 24 Z', '#4a6888'); p.e(-48, -6, 7, 7, '#ffffff'); p.e(-49, -5, 3, 3, INK); p.d('M-60 -18 L-38 -12', '', INK, 5)
    for (const x of [-8, 2, 12]) p.d(`M${x} -10 q-5 10 0 20`, '', '#3f5a78', 4)
    wave(p, 78)
  },
  // Dragon breathing fire.
  (p) => {
    for (const [x, y, t] of [[22, -62, -0.2], [48, -44, 0.3], [62, -16, 0.8], [66, 16, 1.2], [60, 46, 1.5]]) p.d(`M${x - 14 * Math.cos(t)} ${y - 14 * Math.sin(t)} L${x + 24 * Math.sin(t)} ${y - 24 * Math.cos(t)} L${x + 14 * Math.cos(t)} ${y + 14 * Math.sin(t)} Z`, '#ffc21f')
    p.d('M-2 -44 C-6 -70 -24 -80 -36 -82 C-34 -62 -30 -48 -18 -36 Z', '#ffe7b0')
    p.d('M-64 -2 C-58 -20 -40 -22 -28 -34 C-6 -62 40 -58 58 -14 C70 16 66 54 58 80 H0 C10 58 8 44 -4 36 C-26 40 -48 36 -60 24 C-52 20 -44 18 -36 16 L-62 12 C-68 8 -68 2 -64 -2 Z', '#27b58d')
    p.d('M22 80 C32 54 30 34 18 18 C34 24 46 48 42 80 Z', '#c9f2dc', '#1c8f70', 3)
    p.d('M-52 13 L-48 22 L-43 14 M-36 15 L-32 24 L-26 14', '#ffffff', INK, 3)
    p.e(-10, -18, 10, 10, '#fff3a8'); p.e(-12, -17, 3, 7, INK); p.d('M-26 -32 L4 -28', '', INK, 6); p.e(-54, -4, 2.5, 2.5, INK)
    p.d('M-66 26 C-84 20 -96 30 -90 48 C-88 42 -84 40 -82 42 C-84 56 -72 62 -64 54 C-56 46 -58 34 -66 26 Z', '#ff6b3c', '#d8322f', 3); p.e(-74, 45, 5, 7, '#ffd84d', 0, '#ffd84d')
  },
  // A mermaid's tail and a shell.
  (p) => {
    p.d('M-34 62 C-44 20 -26 -16 14 -34 L30 -24 C16 0 18 40 6 70 Z', '#35c3b5')
    p.d('M12 -32 C0 -58 20 -80 42 -84 C38 -68 42 -56 46 -50 C56 -56 70 -56 84 -46 C72 -26 48 -14 28 -22 Z', '#a586e0')
    p.d('M20 -36 L36 -66 M26 -30 L66 -44', '', '#7a5bc0', 3)
    for (const [x, y] of [[-22, 44], [-4, 46], [-18, 24], [-2, 26], [-10, 6], [6, 6], [2, -12]]) p.d(`M${x - 9} ${y} q9 13 18 0`, '', '#1c8f88', 4)
    p.d('M36 58 C26 30 44 14 60 14 C78 14 92 32 82 58 Q60 68 36 58 Z', '#ff9aa8'); p.d('M58 60 V22 M46 56 L42 32 M71 56 L77 32', '', '#d8607a', 4)
    p.d('M-62 -36 l4 -12 l4 12 l12 4 l-12 4 l-4 12 l-4 -12 l-12 -4 Z', '#ffd84d', '#ffd84d', 2); p.e(-70, 10, 7, 7, '#d4f4ff', 0, '#56b4f0')
    wave(p, 78)
  },
  // Strawberries.
  (p) => {
    for (const [x, y, k] of [[-40, -22, 1], [38, -28, 1], [0, 32, 1.25]]) {
      p.d(`M${x} ${y + 40 * k} C${x - 40 * k} ${y + 16 * k} ${x - 34 * k} ${y - 20 * k} ${x} ${y - 14 * k} C${x + 34 * k} ${y - 20 * k} ${x + 40 * k} ${y + 16 * k} ${x} ${y + 40 * k} Z`, '#f2455c')
      for (const [a, b] of [[-14, 0], [0, 6], [14, 0], [-8, 16], [8, 16]]) p.e(x + a * k, y + b * k, 1.6, 2.6, '#ffe7b0', 0, '#ffe7b0')
      p.d(`M${x} ${y - 10 * k} l${-20 * k} ${-1 * k} l${12 * k} ${-8 * k} l${-2 * k} ${-11 * k} l${10 * k} ${7 * k} l${10 * k} ${-7 * k} l${-2 * k} ${11 * k} l${12 * k} ${8 * k} Z`, '#48b86a')
    }
    flower(p, 0, -58, 9, '#ff9fc0'); flower(p, -58, 42, 9, '#ff9fc0'); flower(p, 58, 40, 9, '#ff9fc0')
  },
  // Flowers.
  (p) => {
    for (const [x, y, a] of [[-44, 24, 0.7], [44, 24, -0.7], [0, 58, 1.57], [-28, -52, -0.8], [30, -52, 0.8]]) p.e(x, y, 17, 7, '#4db873', a, '#4db873')
    flower(p, 0, -4, 24, '#ff7d9c'); flower(p, -58, -18, 16, '#7a9cf0'); flower(p, 58, -18, 16, '#a586e0'); flower(p, -28, 48, 15, '#ffab5e'); flower(p, 32, 48, 15, '#56b4f0'); flower(p, 0, -64, 14, '#ffab5e')
  },
  // Fish with bubbles.
  (p) => {
    p.d('M36 0 L84 -36 C76 -12 76 14 84 38 Z', '#ff8a3c'); p.d('M-20 -34 C-8 -66 26 -62 34 -28 Z', '#ff8a3c')
    p.e(-10, 2, 60, 42, '#ffd84d'); p.d('M-14 -39 Q2 2 -14 43 L10 41 Q24 2 10 -37 Z', '#56b4f0'); p.d('M4 6 C18 2 28 14 24 28 C14 28 6 20 4 6 Z', '#ff8a3c')
    p.e(-42, -8, 13, 13, '#ffffff'); p.e(-44, -7, 6, 7, INK); p.d('M-64 16 Q-54 24 -44 18', '', INK, 4)
    for (const [x, y, r] of [[-80, -24, 7], [-70, -48, 10], [-50, -66, 6]]) p.e(x, y, r, r, '#d4f4ff', 0, '#56b4f0')
    wave(p, 68)
  },
  // Rabbit in goggles.
  (p) => {
    for (const s of [-1, 1]) { p.e(s * 24, -56, 15, 36, '#ffffff', s * 0.16); p.e(s * 24, -54, 7, 24, '#ffb3c4', s * 0.16, '#ffb3c4') }
    p.e(0, 18, 58, 48, '#ffffff'); p.d('M-6 24 H6 L0 31 Z', '#ff7d8f'); p.d('M-12 36 Q-6 43 0 34 Q6 43 12 36', '', INK, 4)
    blush(p, 0, 34, 38); specs(p, 8, 22, 56, '#56b4f0')
  },
]

/** The whole cap, for patterns, and three round patches of it, for pictures: in front and behind each ear. */
const dome = new SphereGeometry(R, 36, 16, 0, Math.PI * 2, 0, DOWN)
const PATCH = 0.54
const patches = mergeGeometries([0, 1, 2].map((i) => {
  const g = new SphereGeometry(R, 28, 8, 0, Math.PI * 2, 0, PATCH)
  const { position: p, uv } = g.attributes
  // Flat round the middle of the patch, so nothing is stretched.
  for (let n = 0; n < p.count; n++) {
    const flat = Math.hypot(p.getX(n), p.getZ(n))
    const k = flat ? Math.acos(Math.min(1, p.getY(n) / R)) / flat / PATCH / 2 : 0
    uv.setXY(n, 0.5 + p.getX(n) * k, 0.5 - p.getZ(n) * k)
  }
  const lean = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.98)
  const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (i / 3) * Math.PI * 2)
  return g.applyMatrix4(new Matrix4().makeRotationFromQuaternion(turn.multiply(lean)))
}))

const canvas = () => {
  const c = document.createElement('canvas')
  c.width = c.height = SIZE
  return c
}
function paint(pattern: number) {
  if (pattern <= CAP_INKS) {
    const map = canvasTexture(SIZE, SIZE, (g) => {
      g.fillStyle = g.strokeStyle = '#ffffff'
      ALL_OVER[pattern - 1](g)
    })
    map.wrapS = RepeatWrapping
    map.repeat.x = tiles(pattern)
    // The middle of a tile in front.
    map.offset.x = 0.5 - tiles(pattern) / 4
    return map
  }
  return canvasTexture(SIZE, SIZE, (g) => {
    const art = canvas()
    const a = art.getContext('2d')!
    a.translate(SIZE / 2, SIZE / 2)
    a.scale(SIZE / 212, SIZE / 212)
    a.lineCap = a.lineJoin = 'round'
    PICTURES[pattern - CAP_INKS - 1](pen(a))
    // A white edge like a sticker, to stand out on dark caps.
    const edge = canvas()
    const w = edge.getContext('2d')!
    for (let i = 0; i < 16; i++) w.drawImage(art, Math.cos((i / 8) * Math.PI) * 7, Math.sin((i / 8) * Math.PI) * 7)
    w.globalCompositeOperation = 'source-in'
    w.fillStyle = '#ffffff'
    w.fillRect(0, 0, SIZE, SIZE)
    g.drawImage(edge, 0, 0)
    g.drawImage(art, 0, 0)
  })
}
const drawn = new Map<number, CanvasTexture>()
/** What to lay over a cap for `Look.cap.pattern` from 1; drawn when somebody first wears it, and shared. */
export function capArt(pattern: number) {
  let map = drawn.get(pattern)
  if (!map) drawn.set(pattern, map = paint(pattern))
  return { shape: pattern <= CAP_INKS ? dome : patches, map }
}
