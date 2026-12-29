import type { HallArea } from '../shared/motion'
import type { Goggles, Look, Suit } from '../shared/protocol'

export const PRESETS = [
  { name: '남색', hex: '#3b5b9a' }, { name: '산호', hex: '#ff7d6b' }, { name: '민트', hex: '#4fcfae' }, { name: '레몬', hex: '#ffd35c' },
  { name: '하늘', hex: '#56b4f0' }, { name: '보라', hex: '#a586e0' }, { name: '하양', hex: '#ffffff' }, { name: '먹색', hex: '#43505c' },
]

/** Hue 0–360, then saturation and lightness 0–100, for the sliders. */
export type Hsl = [h: number, s: number, l: number]
export function hexToHsl(hex: string): Hsl {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b), l = max - d / 2
  const h = !d ? 0 : max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [(h * 60 + 360) % 360, d && (d / (1 - Math.abs(2 * l - 1))) * 100, l * 100]
}
export function hslToHex(h: number, s: number, l: number) {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100)
  const channel = (n: number) => {
    const k = (n + h / 30) % 12
    return Math.round((l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255).toString(16).padStart(2, '0')
  }
  return `#${channel(0)}${channel(8)}${channel(4)}`
}

/** Ready-made goggles for the locker room, in the colours swimmers like to wear. */
export const GOGGLES: (Goggles & { name: string })[] = [
  { name: '슬림 블랙 골드', style: 3, color: '#1f2226', strap: '#1f2226', lens: '#ffc21f', mirror: true },
  { name: '슬림 화이트 골드', style: 3, color: '#f4f5f6', strap: '#1f2226', lens: '#ffb52e', mirror: true },
  { name: '선수용 레드 실버', style: 4, color: '#c81f33', strap: '#c81f33', lens: '#c3ccd6', mirror: true },
  { name: '선수용 블루 네온', style: 4, color: '#1d3fb8', strap: '#1d3fb8', lens: '#d8f03c', mirror: true },
  { name: '선수용 옐로 파이어', style: 4, color: '#f5b91f', strap: '#f5b91f', lens: '#ff6a2e', mirror: true },
  { name: '선수용 네이비 퍼플', style: 4, color: '#1f2542', strap: '#1f2542', lens: '#e04fe0', mirror: true },
  { name: '각진 민트 핑크', style: 5, color: '#cfeef2', strap: '#5fcbd6', lens: '#ee8fe0', mirror: true },
  { name: '각진 블랙 오로라', style: 5, color: '#1f2226', strap: '#1f2226', lens: '#4fd8d0', mirror: true },
  { name: '각진 핫핑크', style: 5, color: '#f04fa8', strap: '#f04fa8', lens: '#ffa04a', mirror: true },
  { name: '둥근 블루', style: 0, color: '#2f8fe8', strap: '#dfe6ea', lens: '#2f7ff0', mirror: true },
  { name: '둥근 투명', style: 0, color: '#eef1f3', strap: '#eef1f3', lens: '#dff2fa' },
  { name: '와이드 라벤더', style: 6, color: '#e3b0e6', strap: '#e3b0e6', lens: '#ffb3c0' },
  { name: '와이드 오렌지', style: 6, color: '#e8492f', strap: '#6b727a', lens: '#8a4a1c' },
  { name: '와이드 청록', style: 6, color: '#f4f5f6', strap: '#7d878f', lens: '#0f7f80', mirror: true },
]

/** The colour of a pattern on a cap whose owner did not choose one. */
export const capInk = (cap: Suit) => cap.accent ?? (cap.color === '#ffffff' ? '#3b5b9a' : '#ffffff')
/** Ready-made caps, patterns in the order of `CAP_PRINTS` in Dressing; on a picture `accent` only shows on its button. */
export const CAPS: (Suit & { name: string })[] = [
  { name: '오리 화이트', style: 0, color: '#ffffff', accent: '#ffd84d', pattern: 7 },
  { name: '펭귄 하늘', style: 0, color: '#bfe6fa', accent: '#3a4458', pattern: 8 },
  { name: '곰돌이 화이트', style: 0, color: '#ffffff', accent: '#c98d5e', pattern: 9 },
  { name: '고양이 민트', style: 0, color: '#c8f0e2', accent: '#ffb95e', pattern: 10 },
  { name: '상어 차콜', style: 0, color: '#3c4047', accent: '#5d7fa6', pattern: 11 },
  { name: '상어 화이트', style: 0, color: '#ffffff', accent: '#5d7fa6', pattern: 11 },
  { name: '드래곤 블랙', style: 0, color: '#17181b', accent: '#27b58d', pattern: 12 },
  { name: '인어 화이트', style: 0, color: '#ffffff', accent: '#a586e0', pattern: 13 },
  { name: '딸기 화이트', style: 0, color: '#ffffff', accent: '#f2455c', pattern: 14 },
  { name: '꽃다발 화이트', style: 0, color: '#ffffff', accent: '#ff7d9c', pattern: 15 },
  { name: '토끼 핑크', style: 0, color: '#ffd3dc', accent: '#56b4f0', pattern: 17 },
  { name: '리본 핑크', style: 0, color: '#f8cdd3', accent: '#8a5f4d', pattern: 4 },
  { name: '체크 블랙', style: 0, color: '#ffffff', accent: '#17181b', pattern: 3 },
  { name: '무지 블루', style: 0, color: '#1668b0' },
]

/** Ready-made swimsuits. Patterns: 1 beams, 2 brushed, 3 flowers, 4 graphic, 5 side panels, 6 fading. */
export const SWIMSUITS: Record<Look['gender'], (Suit & { name: string })[]> = {
  m: [
    { name: '결 무늬 블랙', style: 0, color: '#1d1f22', accent: '#4a4e55', pattern: 2 },
    { name: '빔 네이비', style: 1, color: '#12305f', accent: '#38a6f0', pattern: 1 },
    { name: '빔 블랙', style: 1, color: '#25222a', accent: '#a9a3b5', pattern: 1 },
    { name: '메탈릭 다크그린', style: 0, color: '#0f5a63', accent: '#1f7f88', pattern: 2 },
    { name: '옆선 네이비', style: 0, color: '#1f2b4d', accent: '#ffffff', pattern: 5 },
    { name: '퍼플 5부', style: 1, color: '#4f2bd0' },
    { name: '숏사각 산호초', style: 3, color: '#14161a', accent: '#5cc4e8', pattern: 4 },
    { name: '숏사각 하늘', style: 3, color: '#7fb8ea', accent: '#e8f4ff', pattern: 3 },
    { name: '숏사각 체크 레드', style: 3, color: '#2b2f45', accent: '#d8412f', pattern: 4 },
    { name: '보드 쇼츠 라이트그린', style: 4, color: '#9be59a' },
    { name: '보드 쇼츠 옐로', style: 4, color: '#f8dd7a' },
    { name: '래쉬가드 딥블루', style: 5, color: '#3b62d8', accent: '#1d1f22' },
    { name: '민소매 래쉬가드 블루', style: 6, color: '#7fb2ec', accent: '#1d1f22' },
    { name: '래쉬가드 레깅스 민트', style: 7, color: '#93e3dc', accent: '#1d1f22' },
  ],
  f: [
    { name: '빔 네이비', style: 0, color: '#12305f', accent: '#38a6f0', pattern: 1 },
    { name: '메탈릭 다크그린', style: 0, color: '#0f5a63', accent: '#2a8d94', pattern: 1 },
    { name: '결 무늬 라임', style: 0, color: '#8fbf2a', accent: '#2f4a1c', pattern: 2 },
    { name: '그래픽 퍼플', style: 0, color: '#4b5fd0', accent: '#e58ab5', pattern: 4 },
    { name: '옆선 네이비', style: 0, color: '#1f2b4d', accent: '#7f9cc4', pattern: 5 },
    { name: '꽃무늬 코랄', style: 0, color: '#ee7f7a', accent: '#ffe3dc', pattern: 3 },
    { name: '꽃무늬 라벤더', style: 0, color: '#8c9cf0', accent: '#f3c4ea', pattern: 3 },
    { name: '핫핑크', style: 0, color: '#f5308a' },
    { name: '반신 그래픽 블루', style: 1, color: '#14306e', accent: '#2f86e0', pattern: 4 },
    { name: '반신 옆선 블랙', style: 1, color: '#1d1f22', accent: '#6b78d8', pattern: 5 },
    { name: '탱크탑 쇼츠 핑크', style: 3, color: '#ffc4d8', accent: '#ff8fa8' },
    { name: '스커트 레깅스 블랙', style: 5, color: '#ffffff', accent: '#1d1f22' },
    { name: '래쉬가드 블루', style: 6, color: '#6f9fe8', accent: '#1d1f22' },
    { name: '커버업 민트', style: 7, color: '#93e3d2', accent: '#8fdccb' },
  ],
}

/** Ready-made clothes for the gym and yoga room; socks only come in single colours. */
export const WARDROBE: Record<HallArea, Partial<Record<'top' | 'bottom' | 'feet', (Suit & { name: string })[]>>> = {
  gym: {
    top: [
      { name: '블랙 쿨 반팔', style: 1, color: '#1f2226' },
      { name: '화이트 반팔', style: 1, color: '#ffffff' },
      { name: '머슬핏 블랙', style: 3, color: '#1f2226' },
      { name: '머슬핏 네이비', style: 3, color: '#25365c' },
      { name: '그라데이션 화이트', style: 1, color: '#ffffff', accent: '#1f2226', pattern: 6 },
      { name: '그라데이션 민트', style: 1, color: '#8fe0b8', accent: '#1f2226', pattern: 6 },
      { name: '그라데이션 레드', style: 1, color: '#1f2226', accent: '#d8322f', pattern: 6 },
      { name: '긴팔 블랙', style: 4, color: '#1f2226' },
      { name: '반집업 블랙', style: 5, color: '#1f2226' },
      { name: '반집업 화이트', style: 5, color: '#ffffff' },
      { name: '나시 블루', style: 6, color: '#3f9be8' },
      { name: '나시 블랙', style: 6, color: '#1f2226' },
      { name: '집업 라이트핑크', style: 5, color: '#f6dbe3' },
      { name: '옆선 그레이', style: 3, color: '#7d8791', accent: '#1f2226', pattern: 5 },
    ],
    bottom: [
      { name: '반바지 블랙', style: 0, color: '#1f2226' },
      { name: '와이드 5부 블랙', style: 3, color: '#1f2226' },
      { name: '와이드 5부 그레이', style: 3, color: '#9aa3ab' },
      { name: '조거 블랙', style: 1, color: '#1f2226' },
      { name: '레깅스 블랙', style: 2, color: '#1f2226' },
      { name: '레깅스 반바지 블랙', style: 4, color: '#30353c', accent: '#1f2226' },
      { name: '화이트 스커트', style: 5, color: '#ffffff', accent: '#ffffff' },
    ],
    feet: [
      { name: '러닝화 화이트 라임', style: 6, color: '#ffffff', accent: '#d8f03c' },
      { name: '다이얼 블랙', style: 4, color: '#25282c', accent: '#3a3f45' },
      { name: '러닝화 네이비', style: 0, color: '#1d2438', accent: '#141926' },
      { name: '러닝화 라이트그레이', style: 0, color: '#dfe5ee', accent: '#ffffff' },
      { name: '슬립온 와인', style: 5, color: '#a63a48', accent: '#4a4340' },
      { name: '레이싱 화이트 오렌지', style: 6, color: '#ffffff', accent: '#f2933c' },
      { name: '청키 화이트', style: 3, color: '#ffffff', accent: '#eef0f2' },
      { name: '청키 블랙 화이트', style: 3, color: '#25282c', accent: '#ffffff' },
      { name: '러닝화 블랙 화이트', style: 0, color: '#1f2226', accent: '#ffffff' },
      { name: '청키 그레이', style: 3, color: '#b4b9be', accent: '#d9dcdf' },
      { name: '하이탑 베이지', style: 1, color: '#e2cfa8', accent: '#2b2a28' },
      { name: '다이얼 그레이', style: 4, color: '#6b7076', accent: '#25282c' },
      { name: '단화 크림', style: 2, color: '#f1e6d2', accent: '#c89a5e' },
      { name: '레이싱 민트', style: 6, color: '#bdeee6', accent: '#ffffff' },
    ],
  },
  yoga: {
    top: [
      { name: '크롭 집업 블랙', style: 3, color: '#1f2226' },
      { name: '크롭 집업 블루그레이', style: 3, color: '#a9b8dc' },
      { name: '크롭 집업 화이트', style: 3, color: '#ffffff' },
      { name: '힙커버 블랙', style: 4, color: '#1f2226' },
      { name: '힙커버 블루그레이', style: 4, color: '#8c9cc4' },
      { name: '슬림 긴팔 베이지', style: 5, color: '#c9bbab' },
      { name: '슬림 긴팔 모브', style: 5, color: '#a5809c' },
      { name: '슬림 긴팔 핑크', style: 5, color: '#dcb0be' },
      { name: '반팔 핑크', style: 1, color: '#efbdb4' },
      { name: '반팔 라이트그레이', style: 1, color: '#dcdee2' },
      { name: '반팔 블루', style: 1, color: '#a9c0e6' },
      { name: '랩 크림', style: 2, color: '#f6efe0' },
      { name: '레이서백 블랙', style: 6, color: '#1f2226' },
      { name: '반팔 차콜', style: 1, color: '#6a6f7d' },
    ],
    bottom: [
      { name: '하렘 브라운', style: 2, color: '#5b4a3c' },
      { name: '하렘 화이트', style: 2, color: '#f4f2ec' },
      { name: '하렘 와인브라운', style: 2, color: '#4a2f2c' },
      { name: '하렘 모카', style: 2, color: '#a08672' },
      { name: '와이드 블랙', style: 1, color: '#1f2226' },
      { name: '와이드 크림', style: 1, color: '#eee4cf' },
      { name: '와이드 그레이', style: 1, color: '#8f9398' },
      { name: '부츠컷 블랙', style: 3, color: '#1f2226' },
      { name: '레깅스 차콜', style: 0, color: '#4a4e55' },
      { name: '레깅스 플럼', style: 0, color: '#6b4557' },
      { name: '반바지 레깅스 블랙', style: 4, color: '#1f2226', accent: '#1f2226' },
      { name: '반바지 레깅스 그레이', style: 4, color: '#63686f', accent: '#4a4e55' },
      { name: '스커트 레깅스 퍼플', style: 5, color: '#5b5470', accent: '#5b5e68' },
      { name: '화이트 스커트', style: 5, color: '#ffffff', accent: '#ffffff' },
    ],
  },
}
