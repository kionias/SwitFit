import { type BufferGeometry, CylinderGeometry, Euler, type Object3D, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from 'three'
import { CRANK, FLYWHEEL, POLE, STEP, stride } from '../exercises'
import type { locate } from './figure'
import { box } from './kit'
import { model, part } from './shapes'

type Vec = [number, number, number]
/** What the person moves, drawn at the hands, knees, or feet. `rest` is where it waits, `cable` where its rope comes from (mirrored for each hand). */
export type Grip = { kind: 'bar' | 'barbell' | 'handles' | 'dumbbells' | 'kettlebell' | 'roller' | 'plate' | 'pads'; rest?: Vec; cable?: Vec }
type Body = 'handL' | 'handR' | 'kneeL' | 'kneeR' | 'footL' | 'footR' | 'hips'
/** Where a part of the person is, measured from the middle of the machine on the floor. */
type Where = (part: Body) => Vector3
export const whereabouts = (at: ReturnType<typeof locate>): Where => (part) => at[part].clone().add(at.place)
/** A part of the machine itself that moves: `start` is the person at the beginning of a round, `turn` counts the rounds. */
export type Mover = { shape: BufferGeometry; soft?: true; move: (o: Object3D, now: Where, start: Where, turn: number) => void }
/** Built round the exercise of the same number in `EXERCISES`: the person faces +z with the floor at 0. */
type Machine = { steel: BufferGeometry[]; soft: BufferGeometry[]; grip?: Grip; movers?: Mover[] }

const FRAME = '#56636f'
const DARK = '#2c343c'
const LIGHT = '#dfe6ea'
const CORAL = '#ff7d6b'
const TEAL = '#3f9fa3'
const YELLOW = '#ffc93c'

const UP = new Vector3(0, 1, 0)
const rod = (a: Vec, b: Vec, r = 0.026, hex = FRAME) => {
  const [from, to] = [new Vector3(...a), new Vector3(...b)]
  const way = to.clone().sub(from)
  const turn = new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(UP, way.clone().normalize()))
  return part(new CylinderGeometry(r, r, way.length(), 12), hex, { at: from.add(to).multiplyScalar(0.5).toArray(), turn: [turn.x, turn.y, turn.z] })
}
/** The same rod on both sides. */
const rods = ([x, y, z]: Vec, [u, v, w]: Vec, r?: number, hex?: string) => [-1, 1].map((s) => rod([s * x, y, z], [s * u, v, w], r, hex))
const slab = (w: number, h: number, d: number, at: Vec, hex = FRAME, turn: Vec = [0, 0, 0]) => part(box(w, h, d, Math.min(w, h, d) * 0.35), hex, { at, turn })
const disc = (r: number, w: number, at: Vec, hex = DARK) => part(new CylinderGeometry(r, r, w, 28), hex, { at, turn: [0, 0, Math.PI / 2] })
const knob = (at: Vec, size = 0.035, hex = CORAL) => part(new SphereGeometry(1, 14, 10), hex, { at, size })
const feet = (width = 0.6, depth = 0.9, z = 0) => [
  ...[-1, 1].map((s) => slab(0.07, 0.05, depth, [s * width / 2, 0.025, z])), slab(width, 0.05, 0.07, [0, 0.026, z - depth / 2 + 0.04]),
]
/** A tower of weight plates with its guide rods. */
const stack = (x: number, z: number, high = 1.5) => [
  slab(0.42, 0.06, 0.3, [x, 0.03, z]), slab(0.42, 0.07, 0.3, [x, high, z]),
  ...[-0.13, 0.13].map((d) => rod([x + d, 0, z], [x + d, high, z], 0.016, LIGHT)),
  ...[-0.19, 0.19].map((d) => rod([x + d, 0, z], [x + d, high, z], 0.028)),
  ...[0, 1, 2, 3].map((i) => slab(0.31, 0.046, 0.2, [x, 0.09 + i * 0.052, z], DARK)),
]
/** How hard the muscles work, 0 to 1 and back in every round. */
const effort = (turn: number) => (1 - Math.cos(turn * Math.PI * 2)) / 2
/** The plates of a `stack` that the cable pulls up. */
const lifted = (x: number, z: number): Mover => ({
  shape: model(...[4, 5, 6, 7, 8].map((i) => slab(0.31, 0.046, 0.2, [x, 0.09 + i * 0.052, z], DARK)), knob([x, 0.29, z + 0.11], 0.018, YELLOW), rod([x, 0.5, z], [x, 0.72, z], 0.012, LIGHT)),
  move: (o, _now, _start, turn) => { o.position.y = effort(turn) * 0.26 },
})
/** Goes wherever that part of the person goes, along the given directions. */
const following = (part: Body, axes: ('y' | 'z')[], ...shapes: BufferGeometry[]): Mover => ({
  shape: model(...shapes),
  move: (o, now, start) => { for (const a of axes) o.position[a] = now(part)[a] - start(part)[a] },
})
const spinning = (y: number, z: number, speed: number, ...shapes: BufferGeometry[]): Mover => ({
  shape: model(...shapes),
  move: (o, _now, _start, turn) => { o.position.set(0, y, z); o.rotation.x = ((turn * speed) % 1) * Math.PI * 2 },
})
/** Spokes, so that a wheel can be seen to turn. */
const spokes = (r: number, w: number, hex = LIGHT) => [0, 1, 2].map((i) => slab(w, r * 1.8, 0.035, [0, 0, 0], hex, [(i * Math.PI) / 3, 0, 0]))
/** Seat and back rest for hips at height `y`. */
const chair = (y = 0.32, z = 0, lean = 0, hex = CORAL) => ({
  soft: [slab(0.38, 0.08, 0.36, [0, y - 0.11, z + 0.03], hex), slab(0.34, 0.54, 0.075, [0, y + 0.31, z - 0.2 + lean * 0.3], hex, [lean, 0, 0])],
  steel: [rod([0, 0, z], [0, y - 0.13, z], 0.045), rod([0, 0.03, z - 0.3], [0, y + 0.5, z - 0.27 + lean * 0.5], 0.032), ...feet(0.52, 0.8, z - 0.04)],
})
const wheel = (r: number, at: Vec, hex = FRAME) => part(new TorusGeometry(r, 0.03, 10, 36), hex, { at, turn: [0, Math.PI / 2, 0] })
const screen = (y: number, z: number) => [slab(0.34, 0.2, 0.04, [0, y, z], DARK, [-0.45, 0, 0]), slab(0.28, 0.14, 0.012, [0, y + 0.012, z - 0.022], '#8fe0ef', [-0.45, 0, 0])]
/** A flat or sloping bench under somebody lying down, with the head towards -z. */
const bench = (y: number, from: number, to: number, hex = TEAL) => ({
  soft: [slab(0.32, 0.08, to - from, [0, y, (from + to) / 2], hex)],
  steel: [rod([0, 0, from + 0.12], [0, y, from + 0.12], 0.04), rod([0, 0, to - 0.12], [0, y, to - 0.12], 0.04), slab(0.46, 0.05, 0.07, [0, 0.025, from + 0.12]), slab(0.46, 0.05, 0.07, [0, 0.025, to - 0.12]), rod([0, 0.06, from + 0.12], [0, 0.06, to - 0.12], 0.026)],
})
const posts = (x: number, z: number, h: number) => [...rods([x, 0, z], [x, h, z], 0.035), ...[-1, 1].map((s) => slab(0.08, 0.05, 0.5, [s * x, 0.025, z]))]
const hooks = (x: number, y: number, z: number) => [-1, 1].map((s) => slab(0.06, 0.05, 0.12, [s * x, y, z + 0.05], YELLOW))

export const machines = (): Machine[] => [
  // Treadmill
  { steel: [slab(0.66, 0.11, 1.45, [0, 0.055, 0.05]), slab(0.48, 0.03, 1.36, [0, 0.122, 0.03], DARK), slab(0.6, 0.12, 0.26, [0, 0.12, 0.66]), ...rods([0.31, 0.08, 0.6], [0.31, 1.02, 0.72], 0.032), ...rods([0.31, 0.82, 0.68], [0.31, 0.78, 0.22], 0.024, LIGHT), ...screen(1.04, 0.72)],
    soft: [slab(0.5, 0.05, 0.08, [0, 0.93, 0.68], CORAL)],
    // Marks on the belt running back under the feet, from under the hood to the end.
    movers: [{ shape: model(...[0, 1, 2, 3, 4].map((i) => slab(0.46, 0.006, 0.035, [0, 0.1375, -0.38 + i * 0.22], '#7d8a95'))), move: (o, _now, _start, turn) => { o.position.z = -((turn * 4) % 1) * 0.22 } }] },
  // Exercise bike
  { steel: [...feet(0.44, 1, 0.1), rod([0, 0.05, -0.25], [0, 0.45, -0.17], 0.04), rod([0, 0.22, -0.2], [0, 0.26, 0.42], 0.045), rod([0, 0.28, 0.44], [0, 0.72, 0.44], 0.034), rod([-0.24, 0.68, 0.41], [0.24, 0.68, 0.41], 0.02, DARK), ...screen(0.84, 0.46)],
    soft: [slab(0.24, 0.07, 0.28, [0, 0.455, -0.17], CORAL)],
    movers: [
      spinning(0.3, 0.44, 3, wheel(0.25, [0, 0, 0], CORAL), disc(0.23, 0.05, [0, 0, 0]), ...spokes(0.22, 0.06)),
      spinning(CRANK.y, CRANK.z, 1, disc(0.07, 0.06, [0, 0, 0], LIGHT), ...[1, -1].map((s) => slab(0.02, CRANK.r + 0.03, 0.03, [s * 0.04, (s * CRANK.r) / 2, 0], LIGHT))),
      ...(['footL', 'footR'] as const).map((foot, i): Mover => ({ shape: slab(0.12, 0.028, 0.12, [i ? 0.01 : -0.01, -0.02, 0], DARK), move: (o, now) => { o.position.copy(now(foot)) } })),
    ] },
  // Elliptical
  { steel: [...feet(0.6, 1.3), rod([0, 0.05, 0.62], [0, 1.12, 0.52], 0.045), rod([0, POLE.y, 0.57], [0, POLE.y, POLE.z], 0.03), rod([-0.2, POLE.y, POLE.z], [0.2, POLE.y, POLE.z], 0.02), slab(0.1, FLYWHEEL.y, 0.1, [0, FLYWHEEL.y / 2, FLYWHEEL.z]), ...screen(1.18, 0.5)],
    soft: [],
    movers: [
      spinning(FLYWHEEL.y, FLYWHEEL.z, 1, disc(0.25, 0.12, [0, 0, 0]), wheel(0.25, [0, 0, 0], TEAL), ...spokes(0.24, 0.13)),
      ...[1, -1].flatMap((s): Mover[] => {
        const side = (turn: number) => stride(s > 0 ? turn : turn + 0.5)
        return [
          { shape: model(rod([s * 0.2, -POLE.down, 0], [s * 0.2, POLE.up + 0.08, 0], 0.02, LIGHT), rod([s * 0.2, POLE.up - 0.09, 0], [s * 0.2, POLE.up + 0.09, 0], 0.032, TEAL)),
            move: (o, _now, _start, turn) => { o.position.set(0, POLE.y, POLE.z); o.rotation.x = side(turn).lean } },
          // The bar under the foot, one metre long and stretched to fit.
          { shape: slab(0.035, 0.035, 1, [s * 0.15, 0, 0.5], FRAME), move: (o, _now, _start, turn) => {
            const { back: [z, y], front } = side(turn)
            o.position.set(0, y, z)
            o.rotation.x = -Math.atan2(front[1] - y, front[0] - z)
            o.scale.z = Math.hypot(front[0] - z, front[1] - y)
          } },
          { shape: slab(0.15, 0.03, 0.34, [0, -0.018, 0.03], DARK), move: (o, now) => { o.position.copy(now(s > 0 ? 'footL' : 'footR')) } },
        ]
      }),
    ] },
  // Rowing machine
  { steel: [slab(0.12, 0.07, 1.3, [0, 0.16, -0.05]), slab(0.05, 0.02, 1.2, [0, 0.2, -0.05], LIGHT), slab(0.4, 0.05, 0.08, [0, 0.03, -0.62]), rod([0, 0.03, -0.62], [0, 0.16, -0.62], 0.03), slab(0.4, 0.05, 0.1, [0, 0.03, 0.7]), ...[-1, 1].map((s) => slab(0.11, 0.24, 0.03, [s * 0.1, 0.22, 0.5], DARK, [-0.55, 0, 0])), rod([0, 0.5, 0.74], [0, 0.86, 0.72], 0.02), ...screen(0.92, 0.7)],
    soft: [], grip: { kind: 'bar', cable: [0, 0.4, 0.7] },
    movers: [
      { shape: slab(0.3, 0.06, 0.26, [0, 0.235, 0], CORAL), soft: true, move: (o, now) => { o.position.z = now('hips').z } },
      spinning(0.33, 0.7, 2, disc(0.24, 0.16, [0, 0, 0]), wheel(0.24, [0, 0, 0], CORAL), ...spokes(0.22, 0.17)),
    ] },
  // Stair climber
  { steel: [slab(0.72, 0.22, 1.1, [0, 0.11, 0]), slab(0.58, 0.56, 0.26, [0, 0.46, 0.7]), ...[-1, 1].map((s) => slab(0.06, 0.2, 0.72, [s * 0.32, 0.26, 0.24])), ...rods([0.32, 0.5, -0.4], [0.27, 0.86, 0.1], 0.024, LIGHT), ...rods([0.27, 0.86, 0.1], [0.27, 0.98, 0.52], 0.024, LIGHT), ...rods([0.32, 0.6, 0.55], [0.27, 1.2, 0.58], 0.03), ...screen(1.24, 0.56)],
    soft: [slab(0.66, 0.05, 0.05, [0, 0.93, 0.52], CORAL)],
    // Steps come out of the box in front and sink into the base; two of them pass in a round.
    movers: [{ shape: model(...[0, 1, 2, 3].map((i) => slab(0.52, 0.07, 0.24, [0, STEP.y + i * STEP.high, STEP.z + i * STEP.deep], '#7d8a95')), ...[0, 1, 2, 3].map((i) => slab(0.52, 0.02, 0.02, [0, STEP.y + 0.03 + i * STEP.high, STEP.z - 0.112 + i * STEP.deep], YELLOW))),
      move: (o, _now, _start, turn) => { const down = (turn * 2) % 1; o.position.set(0, -down * STEP.high, -down * STEP.deep) } }] },
  // Calf raise
  { steel: [...feet(0.6, 0.9, -0.1), slab(0.5, 0.14, 0.24, [0, 0.07, 0.07], DARK), rod([0, 0.03, -0.45], [0, 1.4, -0.45], 0.045)],
    soft: [], movers: [following('hips', ['y'], ...rods([0, 1.2, -0.45], [0.17, 1.02, 0.02], 0.026), slab(0.13, 0.16, 0.13, [0, 1.18, -0.45]), rod([-0.2, 0.62, -0.45], [0.2, 0.62, -0.45], 0.03), slab(0.05, 0.6, 0.05, [0, 0.9, -0.51]), ...[-1, 1].map((s) => disc(0.17, 0.05, [s * 0.16, 0.62, -0.45])), ...[-1, 1].map((s) => slab(0.13, 0.08, 0.24, [s * 0.19, 1.0, 0.02], CORAL)))] },
  // Bench press
  (() => { const b = bench(0.2, -0.62, 0.32); return { soft: b.soft, steel: [...b.steel, ...posts(0.42, -0.32, 0.98), ...hooks(0.42, 0.72, -0.32)], grip: { kind: 'barbell', rest: [0, 0.79, -0.25] } } })(),
  // Incline bench press
  { steel: [...feet(0.44, 0.9, -0.08), rod([0, 0.03, 0.1], [0, 0.2, 0.1], 0.04), rod([0, 0.03, -0.42], [0, 0.55, -0.42], 0.035), ...posts(0.5, -0.38, 0.72), ...hooks(0.5, 0.66, -0.38)],
    soft: [slab(0.34, 0.08, 0.34, [0, 0.205, 0.17], TEAL), slab(0.32, 0.72, 0.08, [0, 0.5, -0.2], TEAL, [-0.73, 0, 0])], grip: { kind: 'dumbbells', rest: [0.28, 0.07, 0.62] } },
  // Chest press machine
  (() => { const c = chair(0.32, 0, -0.12); return { soft: c.soft, steel: [...c.steel, ...stack(0, -0.55), ...rods([0.24, 1.3, -0.45], [0.4, 0.62, 0.0], 0.026)], grip: { kind: 'handles', cable: [0.4, 0.62, 0.0] }, movers: [lifted(0, -0.55)] } })(),
  // Pec deck
  (() => { const c = chair(0.32, 0, -0.08); return { soft: c.soft, steel: [...c.steel, ...stack(0, -0.55), rod([-0.32, 1.24, -0.3], [0.32, 1.24, -0.3], 0.03), ...rods([0.32, 1.24, -0.3], [0.32, 1.24, -0.02], 0.026)], grip: { kind: 'handles', cable: [0.32, 1.24, -0.02] }, movers: [lifted(0, -0.55)] } })(),
  // Cable crossover
  { steel: [...stack(-0.72, -0.3, 1.62), ...stack(0.72, -0.3, 1.62), rod([-0.72, 1.62, -0.3], [0.72, 1.62, -0.3], 0.034), ...[-1, 1].map((s) => disc(0.05, 0.03, [s * 0.7, 1.45, -0.13], YELLOW))],
    soft: [], grip: { kind: 'handles', rest: [0.68, 1.1, -0.1], cable: [0.7, 1.45, -0.13] }, movers: [lifted(-0.72, -0.3), lifted(0.72, -0.3)] },
  // Dip bars
  { steel: [...feet(0.62, 0.9), ...rods([0.31, 0, -0.32], [0.31, 0.7, -0.26], 0.032), ...rods([0.31, 0, 0.32], [0.31, 0.7, 0.26], 0.032), ...rods([0.31, 0.7, -0.3], [0.21, 0.7, -0.2], 0.026), ...rods([0.21, 0.69, -0.24], [0.21, 0.69, 0.24], 0.026, LIGHT), ...rods([0.31, 0.7, 0.3], [0.21, 0.7, 0.2], 0.026), slab(0.5, 0.05, 0.2, [0, 0.26, -0.3], DARK)],
    soft: rods([0.21, 0.69, -0.1], [0.21, 0.69, 0.1], 0.034, CORAL) },
  // Lat pulldown
  (() => { const c = chair(0.32, 0, 0); return { soft: [c.soft[0], slab(0.38, 0.09, 0.12, [0, 0.37, 0.2], CORAL)], steel: [rod([0, 0, 0], [0, 0.2, 0], 0.045), ...feet(0.52, 1.1, -0.12), ...stack(0, -0.55, 1.75), rod([0, 1.72, -0.55], [0, 1.72, 0.14], 0.036), rod([0, 0.03, 0.2], [0, 0.34, 0.2], 0.026), disc(0.06, 0.035, [0, 1.66, 0.1], YELLOW)], grip: { kind: 'bar', cable: [0, 1.66, 0.1] }, movers: [lifted(0, -0.55)] } })(),
  // Seated row
  { steel: [slab(0.12, 0.08, 1, [0, 0.09, 0.05]), slab(0.44, 0.05, 0.08, [0, 0.03, -0.42]), ...stack(0, 0.72, 1.2), ...[-1, 1].map((s) => slab(0.13, 0.24, 0.03, [s * 0.13, 0.17, 0.45], DARK, [-0.25, 0, 0])), disc(0.05, 0.03, [0, 0.42, 0.55], YELLOW)],
    soft: [slab(0.34, 0.08, 0.5, [0, 0.16, -0.16], CORAL)], grip: { kind: 'bar', cable: [0, 0.42, 0.55] }, movers: [lifted(0, 0.72)] },
  // Pull-up bar
  { steel: [...posts(0.62, 0, 1.52), rod([-0.62, 1.5, 0], [0.62, 1.5, 0], 0.024, LIGHT), rod([-0.62, 0.3, -0.02], [0.62, 0.3, -0.02], 0.02), slab(0.6, 0.18, 0.3, [0, 0.09, 0.05], DARK)],
    soft: [...[-1, 1].map((s) => rod([s * 0.14, 1.5, 0], [s * 0.42, 1.5, 0], 0.031, CORAL))] },
  // Leg raise tower
  { steel: [...feet(0.62, 0.9, -0.1), ...rods([0.29, 0, -0.32], [0.29, 1.4, -0.32], 0.035), rod([-0.29, 1.38, -0.32], [0.29, 1.38, -0.32], 0.03), ...rods([0.27, 0.8, -0.32], [0.23, 0.8, 0.22], 0.026), ...rods([0.23, 0.8, 0.2], [0.23, 0.92, 0.2], 0.024, LIGHT), slab(0.56, 0.05, 0.2, [0, 0.24, -0.16], DARK)],
    soft: [slab(0.32, 0.5, 0.08, [0, 1.0, -0.27], CORAL), ...[-1, 1].map((s) => slab(0.1, 0.06, 0.3, [s * 0.23, 0.835, 0.02], CORAL))] },
  // Back extension
  { steel: [...feet(0.5, 1), rod([0, 0.04, 0.2], [0, 0.38, 0.12], 0.04), rod([0, 0.38, 0.14], [0, 0.08, -0.4], 0.034), slab(0.46, 0.04, 0.2, [0, 0.09, -0.4], DARK, [0.7, 0, 0])],
    soft: [slab(0.36, 0.09, 0.24, [0, 0.4, 0.16], TEAL, [-0.8, 0, 0]), ...[-1, 1].map((s) => part(new CylinderGeometry(0.045, 0.045, 0.16, 16), TEAL, { at: [s * 0.13, 0.28, -0.33], turn: [0, 0, Math.PI / 2] }))] },
  // Deadlift platform
  { steel: [slab(1.5, 0.012, 1.1, [0, 0.006, 0.05], '#c69260'), ...[-1, 1].map((s) => slab(0.36, 0.016, 1.1, [s * 0.57, 0.008, 0.05], DARK))], soft: [], grip: { kind: 'barbell', rest: [0, 0.15, 0.17] } },
  // Shoulder press machine
  (() => { const c = chair(0.32, 0, -0.08); return { soft: c.soft, steel: [...c.steel, ...stack(0, -0.55), ...rods([0.2, 1.3, -0.45], [0.44, 1.12, -0.2], 0.026)], grip: { kind: 'handles', cable: [0.44, 1.12, -0.2] }, movers: [lifted(0, -0.55)] } })(),
  // Lateral raises, with a small rack of dumbbells
  rack(TEAL),
  // Preacher curl bench
  { steel: [...feet(0.46, 0.9, 0.1), rod([0, 0, 0], [0, 0.18, 0], 0.045), rod([0, 0.03, 0.42], [0, 0.42, 0.34], 0.036), ...rods([0.2, 0.42, 0.5], [0.2, 0.5, 0.55], 0.02, YELLOW), rod([-0.2, 0.42, 0.5], [0.2, 0.42, 0.5], 0.022)],
    soft: [slab(0.36, 0.08, 0.34, [0, 0.21, 0.02], CORAL), slab(0.46, 0.32, 0.07, [0, 0.47, 0.3], CORAL, [0.75, 0, 0])], grip: { kind: 'barbell', rest: [0, 0.53, 0.56] } },
  // Cable pushdown
  { steel: [...stack(0, 0.66, 1.72), rod([0, 1.7, 0.66], [0, 1.66, 0.3], 0.034), disc(0.055, 0.035, [0, 1.6, 0.3], YELLOW), slab(0.6, 0.03, 0.6, [0, 0.005, 0.1], DARK)], soft: [], grip: { kind: 'bar', cable: [0, 1.6, 0.3] }, movers: [lifted(0, 0.66)] },
  // Dumbbell curls
  rack(CORAL),
  // Kettlebell swing
  { steel: [slab(1.2, 0.02, 1.1, [0, 0.006, 0.1], '#59636c'), ...[-0.4, -0.13, 0.13, 0.4].flatMap((x, i) => [knob([x, 0.11, -0.55], 0.075 + i * 0.012, [TEAL, YELLOW, CORAL, FRAME][i]), part(new TorusGeometry(0.05, 0.014, 8, 20), DARK, { at: [x, 0.2 + i * 0.01, -0.55] })])], soft: [], grip: { kind: 'kettlebell', rest: [0, 0.23, 0.35] } },
  // Squat rack
  { steel: [...posts(0.52, -0.5, 1.6), rod([-0.52, 1.58, -0.5], [0.52, 1.58, -0.5], 0.034), ...rods([0.52, 1.58, -0.5], [0.52, 1.58, 0.45], 0.028), ...posts(0.52, 0.45, 1.6), rod([-0.52, 1.58, 0.45], [0.52, 1.58, 0.45], 0.034), ...hooks(0.52, 0.72, 0.4), slab(1, 0.012, 1.1, [0, 0.006, 0], DARK), ...rods([0.52, 0.34, -0.5], [0.52, 0.34, 0.45], 0.022, YELLOW)], soft: [], grip: { kind: 'barbell', rest: [0, 0.78, 0.47] } },
  // Leg press
  { steel: [...feet(0.62, 1.3, 0.05), rod([0, 0.04, -0.2], [0, 0.18, -0.2], 0.05), rod([0, 0.03, -0.62], [0, 0.6, -0.5], 0.035), ...rods([0.3, 0.05, -0.2], [0.3, 0.86, 0.66], 0.03), ...rods([0.3, 0.86, 0.66], [0.3, 0, 0.66], 0.03), rod([-0.3, 0.86, 0.66], [0.3, 0.86, 0.66], 0.03)],
    soft: [slab(0.36, 0.08, 0.32, [0, 0.2, -0.16], CORAL), slab(0.36, 0.72, 0.08, [0, 0.5, -0.5], CORAL, [-0.7, 0, 0])], grip: { kind: 'plate' },
    movers: [following('footL', ['y', 'z'], rod([-0.4, 0.62, 0.42], [0.4, 0.62, 0.42], 0.02), ...[-1, 1].flatMap((s) => [disc(0.16, 0.06, [s * 0.38, 0.62, 0.42]), disc(0.05, 0.1, [s * 0.38, 0.62, 0.42], YELLOW)]))] },
  // Leg extension
  (() => { const c = chair(0.38, 0, -0.16); return { soft: c.soft, steel: [...c.steel, ...stack(0, -0.6, 1.3), ...rods([0.22, 0.2, 0.02], [0.22, 0.32, 0.02], 0.02, LIGHT), ...rods([0.2, 0.3, 0.16], [0.2, 0.3, 0.24], 0.04, DARK)], grip: { kind: 'roller', cable: [0, 0.33, 0.2] }, movers: [lifted(0, -0.6)] } })(),
  // Leg curl
  (() => { const b = bench(0.3, -0.3, 0.42, CORAL); return { soft: b.soft, steel: [...b.steel, ...stack(0, 0.74, 1.2), ...rods([0.2, 0.3, 0.42], [0.2, 0.4, 0.56], 0.022, LIGHT), ...rods([0.2, 0.3, -0.3], [0.2, 0.42, -0.3], 0.036, DARK)], grip: { kind: 'roller', cable: [0, 0.42, -0.3] }, movers: [lifted(0, 0.74)] } })(),
  // Hip abduction
  (() => { const c = chair(0.32, 0, -0.12); return { soft: c.soft, steel: [...c.steel, ...stack(0, -0.55, 1.3), rod([0, 0.06, 0], [0, 0.06, 0.34], 0.034), ...rods([0.24, 0.13, -0.05], [0.24, 0.13, 0.16], 0.022, LIGHT)], grip: { kind: 'pads', cable: [0, 0.08, 0.3] }, movers: [lifted(0, -0.55)] } })(),
  // Crunch bench
  (() => { const b = bench(0.25, -0.62, 0.14); return { soft: [...b.soft, ...[-1, 1].map((s) => part(new CylinderGeometry(0.05, 0.05, 0.18, 16), TEAL, { at: [s * 0.13, 0.2, 0.34], turn: [0, 0, Math.PI / 2] }))], steel: [...b.steel, rod([0, 0.1, 0.02], [0, 0.2, 0.36], 0.03), rod([-0.2, 0.2, 0.34], [0.2, 0.2, 0.34], 0.018, LIGHT)] } })(),
]

/** Two shelves of dumbbells behind somebody standing. */
function rack(hex: string): Machine {
  return {
    steel: [...rods([0.6, 0, -0.62], [0.6, 0.66, -0.62], 0.03), ...[0.3, 0.6].flatMap((y) => [slab(1.2, 0.03, 0.2, [0, y, -0.6]),
      ...[-0.42, -0.14, 0.14, 0.42].flatMap((x) => [rod([x, y + 0.075, -0.7], [x, y + 0.075, -0.5], 0.014, LIGHT), ...[-0.69, -0.51].map((z) => part(new CylinderGeometry(0.058, 0.058, 0.055, 18), y > 0.5 ? hex : DARK, { at: [x, y + 0.075, z], turn: [Math.PI / 2, 0, 0] }))])]),
    slab(0.9, 0.02, 0.7, [0, 0.005, 0.05], '#59636c')],
    soft: [], grip: { kind: 'dumbbells', rest: [0.3, 0.06, 0.3] },
  }
}

const cross = (r: number, w: number, at: Vec, hex: string) => disc(r, w, at, hex)
export const grips = (): Record<Grip['kind'], { one?: BufferGeometry; each?: BufferGeometry }> => ({
  bar: { one: model(rod([-0.44, 0, 0], [0.44, 0, 0], 0.014, LIGHT), ...rods([0.12, 0, 0], [0.44, 0, 0], 0.021, DARK)) },
  barbell: { one: model(rod([-0.66, 0, 0], [0.66, 0, 0], 0.014, LIGHT), ...[-1, 1].flatMap((s) => [cross(0.14, 0.04, [s * 0.5, 0, 0], CORAL), cross(0.11, 0.035, [s * 0.545, 0, 0], TEAL), cross(0.03, 0.05, [s * 0.59, 0, 0], YELLOW)])) },
  handles: { each: model(rod([-0.075, 0, 0], [0.075, 0, 0], 0.022, DARK), ...[-1, 1].map((s) => knob([s * 0.08, 0, 0], 0.026, YELLOW))) },
  dumbbells: { each: model(rod([-0.08, 0, 0], [0.08, 0, 0], 0.015, LIGHT), ...[-1, 1].flatMap((s) => [cross(0.058, 0.05, [s * 0.09, 0, 0], CORAL), cross(0.045, 0.03, [s * 0.125, 0, 0], DARK)])) },
  kettlebell: { one: model(knob([0, -0.13, 0], 0.095, CORAL), part(new TorusGeometry(0.066, 0.017, 10, 24), DARK, { at: [0, -0.03, 0], size: [1.3, 1, 1] })) },
  roller: { one: model(part(new CylinderGeometry(0.05, 0.05, 0.42, 20), CORAL, { turn: [0, 0, Math.PI / 2] }), rod([-0.24, 0, 0], [0.24, 0, 0], 0.018, LIGHT)) },
  plate: { one: model(slab(0.56, 0.44, 0.05, [0, 0.02, 0.055], DARK), slab(0.5, 0.38, 0.02, [0, 0.02, 0.028], '#7d8a95')) },
  pads: { each: model(slab(0.07, 0.12, 0.16, [0.075, 0, 0], CORAL)) },
})
