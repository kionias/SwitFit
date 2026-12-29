import { type Frame, type Limb, type Pose, frame, mix } from './scene/figure'

type Entry = { name: string; feature: string; effect: string; pose: Pose; /** The other end of a pose that moves. */ to?: Pose }

const joined: Limb = [179, 27, 84, -89]
const crossed: Limb = [86, 48, 122, 84, 20]

const LIST: Entry[] = [
  { name: '산 자세', feature: '두 발로 바르게 서서 정수리를 위로 끌어올리는 기본자세예요.', effect: '바른 자세를 익히고 온몸의 균형을 잡아 줘요.',
    pose: { arms: [4, 16, 4], legs: [0, 1] } },
  { name: '가부좌', feature: '다리를 포개고 앉아 허리를 세운 채 편안히 호흡해요.', effect: '마음을 가라앉히고 골반 주변을 부드럽게 해요.',
    pose: { arms: [38, 22, 14], legs: crossed } },
  { name: '나무 자세', feature: '한 발을 반대쪽 허벅지에 대고 두 손을 머리 위로 모아요.', effect: '균형 감각과 집중력, 발목 힘을 길러 줘요.',
    pose: { arms: joined, legs: [0, 0], legR: [0, 52, 134, 90, 30] } },
  { name: '의자 자세', feature: '보이지 않는 의자에 앉듯 엉덩이를 낮추고 팔을 들어요.', effect: '허벅지와 엉덩이를 단단하게 하고 지구력을 키워요.',
    pose: { lean: 30, nod: -20, arms: [150, 14, 0], legs: [70, 3, 84] } },
  { name: '서서 앞으로 굽히기', feature: '선 자세에서 상체를 접어 머리를 아래로 늘어뜨려요.', effect: '허벅지 뒤쪽과 등을 늘이고 긴장을 풀어 줘요.',
    pose: { lean: 118, arms: [14, 8, 60], legs: [2, 3, 4] } },
  { name: '낙타 자세', feature: '무릎으로 서서 가슴을 열고 손으로 발뒤꿈치를 잡아요.', effect: '굽은 어깨와 가슴을 펴고 척추를 유연하게 해요.',
    pose: { lean: -32, nod: -28, arms: [-28, 10, 20], legs: [-7, 7, 80, 0, 60] } },
  { name: '로우 런지', feature: '한 다리를 크게 내딛고 뒤쪽 무릎을 바닥에 내려놓아요.', effect: '오래 앉아 굳은 고관절 앞쪽을 시원하게 늘여요.',
    pose: { lean: -6, arms: [172, 26, 0], legs: [92, 3, 78], legR: [-22, 3, 46, 0, 85] } },
  { name: '전사 자세 1', feature: '앞무릎을 굽히고 뒷다리를 곧게 뻗은 채 팔을 들어 올려요.', effect: '하체 힘을 기르고 가슴과 어깨를 열어 줘요.',
    pose: { arms: joined, legs: [75, 3, 80], legR: [-47, 4, 0, 0, -50] } },
  { name: '전사 자세 2', feature: '두 다리를 넓게 벌려 앞무릎을 굽히고 양팔을 옆으로 뻗어요.', effect: '허벅지와 어깨의 지구력을 키우고 골반을 열어요.',
    pose: { look: 75, arms: [8, 90, 0], legs: [0, 66, 79, 90], legR: [0, 33, 0] } },
  { name: '전사 자세 3', feature: '한 다리로 서서 몸과 뒷다리를 바닥과 나란히 뻗어요.', effect: '코어와 다리 힘, 균형 감각을 함께 길러요.',
    pose: { lean: 84, nod: -35, arms: [98, 20, 0], legs: [0, 0, 3], legR: [-88, 0, 0, 0, 20] } },
  { name: '삼각 자세', feature: '다리를 벌리고 옆으로 기울여 한 손은 발목, 한 손은 하늘로 뻗어요.', effect: '옆구리와 다리 안쪽을 늘이고 소화를 도와요.',
    pose: { side: 60, look: 30, arms: [0, 178, 0], armR: [0, -9, 0], legs: [0, 22], legR: [0, 37] } },
  { name: '측면각 자세', feature: '앞무릎을 굽히고 옆으로 기울여 몸을 한 줄로 길게 뻗어요.', effect: '옆구리 전체와 고관절을 늘이고 하체를 단련해요.',
    pose: { side: 48, look: 25, arms: [0, 238, 0], armR: [0, 1, 36], legs: [0, 26], legR: [0, 85, 92, 90] } },
  { name: '여신 자세', feature: '다리를 넓게 벌려 무릎을 굽히고 팔꿈치를 직각으로 세워요.', effect: '허벅지 안쪽과 골반을 강화하고 자신감을 높여요.',
    pose: { arms: [90, 88, 90], legs: [0, 66, 64, 90] } },
  { name: '독수리 자세', feature: '한 다리로 서서 팔과 다리를 서로 꼬아 몸을 모아요.', effect: '어깨뼈 사이를 풀고 집중력과 균형을 키워요.',
    pose: { lean: 22, nod: -12, arms: [82, -22, 104], armR: [66, -24, 112], legs: [42, 0, 52], legR: [62, -26, 78, 0, 20] } },
  { name: '춤의 왕 자세', feature: '한 발을 뒤로 들어 손으로 잡고 반대 팔을 앞으로 뻗어요.', effect: '허벅지 앞쪽을 늘이고 균형과 유연성을 길러요.',
    pose: { lean: 24, nod: -25, arms: [118, 6, 0], armR: [-84, 2, 0], legs: [0, 0, 2], legR: [-84, 4, 64, 0, 30] } },
  { name: '플랭크', feature: '손과 발끝으로 버티며 머리부터 발까지 일직선을 만들어요.', effect: '복부와 허리를 받치는 코어 전체를 단련해요.',
    pose: { lean: 61, nod: -20, arms: [10, 4, 0], legs: [-62, 3, 0] } },
  { name: '사이드 플랭크', feature: '한 손과 발 옆면으로 버티며 몸을 옆으로 길게 들어요.', effect: '옆구리와 어깨, 손목 힘을 길러 줘요.',
    pose: { side: 51, arms: [0, 178, 0], armR: [0, -13, 0], legs: [0, 38], legR: [0, -43] } },
  { name: '다운독', feature: '엉덩이를 높이 들어 몸으로 산 모양을 만들어요.', effect: '종아리와 어깨를 늘이고 온몸에 활력을 줘요.',
    pose: { lean: 116, arms: [48, 8, 0], legs: [-20, 5, 0, 0, -20] } },
  { name: '코브라 자세', feature: '엎드려 다리를 붙인 채 손으로 밀며 가슴을 들어 올려요.', effect: '허리를 튼튼하게 하고 굽은 등을 펴 줘요.',
    pose: { lean: 43, nod: -24, arms: [6, 8, 81], legs: [-86, 3, 0, 0, 70] } },
  { name: '메뚜기 자세', feature: '배만 바닥에 대고 팔과 다리, 가슴을 함께 들어요.', effect: '등과 엉덩이를 강화해 바른 자세를 도와줘요.',
    pose: { lean: 72, nod: -30, arms: [-104, 14, 0], legs: [-112, 5, 0, 0, 60] } },
  { name: '활 자세', feature: '엎드려 발목을 잡고 몸을 활처럼 둥글게 휘어요.', effect: '몸 앞쪽 전체를 늘이고 척추에 탄력을 줘요.',
    pose: { lean: 72, nod: -28, arms: [-134, 8, 0], legs: [-135, 9, 66, 0, 20] } },
  { name: '고양이-소 자세', feature: '네발로 엎드려 숨에 맞춰 등을 말았다가 펴요.', effect: '척추를 풀어 허리와 목의 뻐근함을 덜어 줘요.',
    pose: { lean: 99, nod: 34, arms: [47, 6, 38], legs: [8, 6, 91, 0, 70] }, to: { lean: 77, nod: -44, arms: [13, 6, 63], legs: [6, 6, 89, 0, 70] } },
  { name: '아기 자세', feature: '무릎을 꿇고 이마를 바닥에 내려 온몸을 쉬게 해요.', effect: '허리와 어깨의 피로를 풀고 마음을 안정시켜요.',
    pose: { lean: 96, nod: 12, arms: [72, 12, 0], legs: [64, 14, 154, 0, 70] } },
  { name: '다리 자세', feature: '누워서 무릎을 세우고 엉덩이를 천장 쪽으로 들어요.', effect: '엉덩이와 허리를 강화하고 가슴을 열어 줘요.',
    pose: { lean: -118, tuck: 1, nod: -20, arms: [74, 12, 0], legs: [96, 5, 100] } },
  { name: '어깨서기', feature: '어깨로 받치고 두 다리를 하늘로 곧게 뻗어요.', effect: '다리의 붓기를 빼고 혈액 순환을 도와줘요.',
    pose: { lean: -174, tuck: 1, nod: 20, arms: [62, 10, 98], legs: [180, 2, 0, 0, 40] } },
  { name: '행복한 아기 자세', feature: '누워서 무릎을 가슴 옆으로 당기고 두 손으로 발을 잡아요.', effect: '허리 아래와 골반을 풀어 주고 스트레스를 덜어 줘요.',
    pose: { lean: -90, arms: [147, 22, 13], legs: [218, 28, 46] } },
  { name: '앉아 앞으로 굽히기', feature: '다리를 펴고 앉아 상체를 숙이며 발끝을 잡아요.', effect: '허벅지 뒤쪽과 허리를 늘이고 긴장을 낮춰요.',
    pose: { lean: 52, nod: 8, arms: [52, 4, 18], legs: [90, 2] } },
  { name: '나비 자세', feature: '발바닥을 맞대고 앉아 무릎을 양옆으로 내려요.', effect: '골반과 허벅지 안쪽을 풀고 생리통을 덜어 줘요.',
    pose: { lean: 8, arms: [50, 4, 14], legs: [84, 60, 116, 88] } },
  { name: '보트 자세', feature: '엉덩이로 균형을 잡고 다리와 상체를 V자로 들어요.', effect: '복근과 허벅지 앞쪽을 단련하고 균형을 길러요.',
    pose: { lean: -34, arms: [88, 6, 0], legs: [128, 2, 0, 0, 30] } },
  { name: '송장 자세', feature: '등을 대고 누워 팔다리를 편히 내려놓고 눈을 쉬게 해요.', effect: '몸의 긴장을 모두 풀고 깊은 휴식을 줘요.',
    pose: { lean: -90, arms: [84, 28, 0], legs: [88, 14, 0, 0, 30] } },
]

export const YOGA = LIST.map((y) => ({ ...y, a: frame(y.pose), b: frame(y.to ?? y.pose) }))

/** A held pose, moving only with the breath. */
export function yogaAt(n: number, t: number): Frame {
  const { a, b, to } = YOGA[n]
  const breath = (1 - Math.cos((t / 5) * Math.PI * 2)) / 2
  if (to) return mix(a, b, breath)
  const f = [...a]
  f[2] -= breath * 0.04
  f[7] += breath * 0.02
  f[12] -= breath * 0.02
  return f
}
