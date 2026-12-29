import { type Anchor, type Frame, type Limb, type Pose, frame, mix } from './scene/figure'

export const MUSCLES = {
  chest: '가슴', shoulders: '어깨', biceps: '이두근', triceps: '삼두근', forearms: '전완근', abs: '복근', obliques: '옆구리',
  lats: '광배근', traps: '승모근', lowerBack: '척추기립근', glutes: '엉덩이', quads: '허벅지 앞쪽', hams: '허벅지 뒤쪽', calves: '종아리',
} as const
export type Muscle = keyof typeof MUSCLES

/** `alt` moves left and right in turn, arms against legs. */
type Entry = { name: string; muscles: Muscle[]; at: Anchor; from: Pose; to: Pose; alt?: true; cardio?: true; seconds?: number }

const sit: Limb = [82, 8, 78]
const seat = (z = 0): Anchor => ['hips', 0.32, z]
const floor: Anchor = ['feet', 0, 0]

const LIST: Entry[] = [
  { name: '러닝머신', muscles: ['quads', 'hams', 'calves'], at: ['feet', 0.14, 0], alt: true, cardio: true, seconds: 0.75,
    from: { lean: 8, arms: [50, 10, 85], legs: [55, 0, 65] }, to: { lean: 8, arms: [-40, 10, 75], legs: [-32, 0, 35, 0, 25] } },
  { name: '실내 자전거', muscles: ['quads', 'glutes', 'calves'], at: ['hips', 0.56, -0.16], alt: true, cardio: true, seconds: 0.9,
    from: { lean: 24, arms: [62, 6, 18], legs: [88, 3, 88] }, to: { lean: 24, arms: [62, 6, 18], legs: [34, 3, 28] } },
  { name: '일립티컬', muscles: ['quads', 'glutes', 'shoulders'], at: ['feet', 0.2, 0], alt: true, cardio: true, seconds: 1.5,
    from: { lean: 5, arms: [88, 8, 20], legs: [32, 0, 34] }, to: { lean: 5, arms: [30, 8, 75], legs: [-20, 0, 14, 0, 12] } },
  { name: '로잉머신', muscles: ['lats', 'hams', 'biceps'], at: ['feet', 0.14, 0.42], cardio: true, seconds: 2.2,
    from: { lean: 28, arms: [82, 5, 0], legs: [112, 6, 118] }, to: { lean: -18, arms: [-10, 16, 105], legs: [76, 4, 6] } },
  { name: '천국의 계단', muscles: ['glutes', 'quads', 'calves'], at: ['feet', 0.3, 0], alt: true, cardio: true, seconds: 1.6,
    from: { lean: 14, arms: [58, 12, 30], legs: [78, 0, 80] }, to: { lean: 14, arms: [58, 12, 30], legs: [-4, 0, 4] } },
  { name: '카프 레이즈 머신', muscles: ['calves'], at: ['feet', 0.16, 0],
    from: { arms: [30, 22, 135] }, to: { arms: [30, 22, 135], legs: [0, 0, 0, 0, 38] } },

  { name: '벤치프레스', muscles: ['chest', 'triceps', 'shoulders'], at: ['hips', 0.38, 0.2],
    from: { lean: -90, arms: [180, 12, 0], legs: [58, 14, 58] }, to: { lean: -90, arms: [98, 68, 88], legs: [58, 14, 58] } },
  { name: '인클라인 벤치프레스', muscles: ['chest', 'shoulders'], at: ['hips', 0.32, 0.12],
    from: { lean: -42, arms: [165, 12, 0], legs: [76, 14, 72] }, to: { lean: -42, arms: [66, 66, 98], legs: [76, 14, 72] } },
  { name: '체스트프레스 머신', muscles: ['chest', 'triceps'], at: seat(),
    from: { lean: -8, arms: [8, 62, 92], legs: sit }, to: { lean: -8, arms: [88, 10, 6], legs: sit } },
  { name: '펙덱 플라이', muscles: ['chest'], at: seat(),
    from: { lean: -5, arms: [90, 82, 90], legs: sit }, to: { lean: -5, arms: [90, 2, 90], legs: sit } },
  { name: '케이블 크로스오버', muscles: ['chest', 'shoulders'], at: floor,
    from: { lean: 10, arms: [70, 82, 18], legs: [12, 6, 12], legR: [-14, 6, 6] }, to: { lean: 14, arms: [52, 4, 14], legs: [12, 6, 12], legR: [-14, 6, 6] } },
  { name: '딥스 바', muscles: ['triceps', 'chest'], at: ['hands', 0.72, 0],
    from: { lean: 6, arms: [0, 10, 0], legs: [-8, 4, 60] }, to: { lean: 22, arms: [-68, 10, 78], legs: [-8, 4, 60] } },

  { name: '랫풀다운', muscles: ['lats', 'biceps'], at: seat(),
    from: { lean: -4, arms: [165, 34, 0], legs: sit }, to: { lean: -12, nod: -8, arms: [38, 48, 142], legs: sit } },
  { name: '시티드 로우', muscles: ['lats', 'traps', 'biceps'], at: ['hips', 0.27, -0.12],
    from: { lean: 18, arms: [82, 5, 0], legs: [84, 8, 16] }, to: { lean: -6, arms: [-32, 14, 118], legs: [84, 8, 16] } },
  { name: '풀업 바', muscles: ['lats', 'biceps', 'forearms'], at: ['hands', 1.5, 0],
    from: { arms: [176, 32, 0], legs: [-8, 3, 42] }, to: { lean: -8, arms: [48, 46, 134], legs: [-8, 3, 42] } },
  { name: '레그레이즈 타워', muscles: ['abs', 'obliques'], at: ['hands', 0.86, 0.2],
    from: { arms: [8, 14, 84], legs: [0, 3, 4] }, to: { lean: -6, arms: [8, 14, 84], legs: [98, 3, 14] } },
  { name: '백 익스텐션', muscles: ['lowerBack', 'glutes'], at: ['hips', 0.52, 0.05],
    from: { lean: 48, arms: [-14, -4, 130], legs: [-46, 5, 0] }, to: { lean: 108, arms: [-74, -4, 130], legs: [-46, 5, 0] } },
  { name: '데드리프트 플랫폼', muscles: ['lowerBack', 'hams', 'glutes'], at: floor,
    from: { lean: 72, nod: -35, arms: [4, 12, 0], legs: [58, 10, 74] }, to: { lean: 0, arms: [6, 12, 0], legs: [0, 10, 0] } },

  { name: '숄더프레스 머신', muscles: ['shoulders', 'triceps'], at: seat(),
    from: { lean: -5, arms: [92, 64, 98], legs: sit }, to: { lean: -5, arms: [168, 30, 8], legs: sit } },
  { name: '사이드 레터럴 레이즈', muscles: ['shoulders', 'traps'], at: floor,
    from: { arms: [6, 10, 12], legs: [0, 7] }, to: { arms: [10, 86, 14], legs: [0, 7] } },
  { name: '프리처 컬 벤치', muscles: ['biceps', 'forearms'], at: seat(),
    from: { lean: 16, arms: [56, 6, 8], legs: sit }, to: { lean: 16, arms: [56, 6, 122], legs: sit } },
  { name: '케이블 푸시다운', muscles: ['triceps'], at: floor,
    from: { lean: 12, arms: [2, 8, 122], legs: [6, 6, 10] }, to: { lean: 12, arms: [2, 8, 12], legs: [6, 6, 10] } },
  { name: '덤벨 컬', muscles: ['biceps', 'forearms'], at: floor, alt: true,
    from: { arms: [2, 10, 8], legs: [0, 7] }, to: { arms: [10, 10, 136], legs: [0, 7] } },
  { name: '케틀벨 스윙', muscles: ['glutes', 'hams', 'lowerBack'], at: floor,
    from: { lean: 62, nod: -30, arms: [-16, 0, 0], legs: [38, 16, 48] }, to: { lean: -2, arms: [88, -4, 4], legs: [0, 16, 0] } },

  { name: '스쿼트 랙', muscles: ['quads', 'glutes', 'lowerBack'], at: floor,
    from: { lean: 4, arms: [-12, 52, 148], legs: [0, 12, 0] }, to: { lean: 34, nod: -20, arms: [-42, 52, 148], legs: [88, 16, 112] } },
  { name: '레그프레스', muscles: ['quads', 'glutes', 'hams'], at: ['hips', 0.3, -0.2],
    from: { lean: -40, arms: [2, 16, 10], legs: [112, 8, 4] }, to: { lean: -40, arms: [2, 16, 10], legs: [152, 14, 92] } },
  { name: '레그 익스텐션', muscles: ['quads'], at: ['hips', 0.38, 0],
    from: { lean: -10, arms: [-14, 14, 8], legs: [86, 5, 92] }, to: { lean: -10, arms: [-14, 14, 8], legs: [86, 5, 6] } },
  { name: '레그 컬', muscles: ['hams', 'calves'], at: ['hips', 0.46, -0.1],
    from: { lean: 90, nod: -40, arms: [62, 10, 40], legs: [-90, 4, 4] }, to: { lean: 90, nod: -40, arms: [62, 10, 40], legs: [-90, 4, 104] } },
  { name: '힙 어브덕션 머신', muscles: ['glutes'], at: seat(),
    from: { lean: -8, arms: [12, 14, 20], legs: [84, 2, 80] }, to: { lean: -8, arms: [12, 14, 20], legs: [84, 42, 80] } },
  { name: '크런치 벤치', muscles: ['abs'], at: ['hips', 0.42, 0.08],
    from: { lean: -84, arms: [212, 40, 138], legs: [70, 6, 76] }, to: { lean: -34, nod: 14, arms: [162, 40, 138], legs: [70, 6, 76] } },
]

export const EXERCISES = LIST.map(({ seconds = 3, ...e }) => ({ ...e, seconds, a: frame(e.from), b: frame(e.to) }))

/** How somebody on machine `n` is moving. */
export function exerciseAt(n: number, t: number): Frame {
  const { a, b, seconds, alt } = EXERCISES[n]
  const k = (shift: number) => (1 - Math.cos((t / seconds + shift) * Math.PI * 2)) / 2
  const f = mix(a, b, k(0))
  if (!alt) return f
  // Left arm and right leg together, the other two half a turn later.
  const other = mix(a, b, k(0.5))
  return f.map((v, i) => ((i >= 9 && i < 19) ? other[i] : v))
}
