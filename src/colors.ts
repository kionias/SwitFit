import type { Goggles, Look, Suit } from '../shared/protocol'

export const PRESETS = [
  { name: '남색', hex: '#3b5b9a' }, { name: '산호', hex: '#ff7d6b' }, { name: '민트', hex: '#4fcfae' }, { name: '레몬', hex: '#ffd35c' },
  { name: '하늘', hex: '#56b4f0' }, { name: '보라', hex: '#a586e0' }, { name: '하양', hex: '#ffffff' }, { name: '먹색', hex: '#43505c' },
]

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

/** Ready-made swimsuits. Patterns: 1 beams, 2 brushed, 3 flowers, 4 graphic, 5 side panels. */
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
