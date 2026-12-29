# 우리끼리 수영장 개발 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**목표:** 링크 하나로 친구 30명까지 들어와 나란히 헤엄치는 3D 웹 수영장을 만든다.

**구조:** 서버는 방마다 Durable Object 하나를 두고 "누가 언제 무슨 행동을 시작했는지"만 중계한다. 화면과 서버는 `shared/motion.ts`의 같은 함수로 위치를 계산한다. 화면 파일과 실시간 서버는 Cloudflare Worker 하나로 배포한다.

**기술:** TypeScript 7, Vite 8, React 19.3, Three.js 0.188, React Three Fiber 9, drei 10, Wrangler 4, `@cloudflare/vite-plugin` 2, Vitest 5, `@cloudflare/vitest-plugin` 1

**설계서:** [plan.md](plan.md)

## 공통 조건

- 방 정원 30명, 레인 6개, 레인당 5줄(track)
- 이름 최대 10자, 메시지 최대 512자
- 방 코드는 `/^[a-z2-7]{12}$/`, 주소는 `/r/<코드>`
- 단위는 m와 ms, 시각은 서버의 `Date.now()`
- 풀은 x -7.5~7.5, z 0~25. 레인 폭 2.5, 줄 간격 0.5. 이동 가능 영역은 x -11.5~11.5, z -5~30
- 속도(m/s): 자유형 1.5, 접영 1.4, 배영 1.25, 평영 1.1, 이동 2.0
- 개인정보는 접속 중에만 WebSocket attachment에 보관하고 Durable Object 저장소에는 쓰지 않는다
- 화면 문구는 한국어. 참고 사이트의 코드·로고·음원·문구를 복사하지 않는다
- 위 표에 없는 의존성은 추가하지 않는다

## 특히 살필 경우

1. 이름이 공백, 이모지, 제어 문자뿐이거나 매우 긴 경우 → 정리한 뒤 비면 입장 거부 (작업 3)
2. 휴대폰을 잠갔다가 몇 분 뒤 돌아온 경우 → 위치와 기록이 실제 지난 시간만큼 정확함 (작업 2, 8)
3. 수영 중 연결이 끊긴 경우 → 자동으로 다시 들어와 같은 레인·영법으로 이어짐 (작업 7)
4. 링크 일부가 잘려 전달된 경우 → 빈 방에 혼자 들어가지 않고 안내가 나옴 (작업 3, 7)
5. 브라우저 저장소가 막혔거나 값이 깨진 경우 → 기록만 남지 않고 수영은 가능함 (작업 8)

## 파일 구성

| 파일 | 책임 |
|---|---|
| `shared/motion.ts` | 풀 치수, 행동 타입, 시간 → 위치·거리 |
| `shared/protocol.ts` | 메시지 타입, 입력 검증, 방 코드 |
| `worker/index.ts` | `/socket` 연결 검사와 방 연결 |
| `worker/room.ts` | 입장·퇴장, 줄 배정, 중계, 정리 |
| `src/net.ts` | 소켓, 재연결, 서버 시각 |
| `src/App.tsx`, `Entry.tsx`, `Hud.tsx` | 화면 전환, 입장, 조작 버튼 |
| `src/scene/Pool.tsx`, `Swimmer.tsx`, `Scene.tsx` | 수영장, 캐릭터, 카메라와 터치 입력 |
| `src/records.ts`, `src/sound.ts` | 기록, 소리 |
| `scripts/bots.mjs` | 가상 접속자 |
| `test/*.test.ts`, `test/worker/*.test.ts` | 일반 테스트, Worker 환경 테스트 |

---

### 작업 1: 프로젝트 뼈대

**파일:** 생성 `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `wrangler.jsonc`, `.gitignore`, `index.html`, `src/main.tsx`, `src/App.tsx`, `worker/index.ts`, `worker/room.ts` · 테스트 `test/worker/index.test.ts`

**제공:** 명령 `npm run dev`, `npm test`, `npm run check`(타입 검사), `npm run build`, `npm run deploy`. 바인딩 `env.ROOM: DurableObjectNamespace<Room>`

- [ ] `git init` 후 의존성 설치. `.gitignore`에 `node_modules`, `dist`, `.wrangler`, `.dev.vars`
- [ ] `wrangler.jsonc` 작성

```jsonc
{
  "name": "swim-pool",
  "main": "worker/index.ts",
  "compatibility_date": "2026-12-28",
  "assets": {
    "not_found_handling": "single-page-application",
    "run_worker_first": ["/socket"]
  },
  "durable_objects": { "bindings": [{ "name": "ROOM", "class_name": "Room" }] },
  "migrations": [{ "tag": "v1", "new_sqlite_classes": ["Room"] }]
}
```

- [ ] `vitest.config.ts`에 프로젝트 둘을 둔다. `unit`은 `test/*.test.ts`를 Node에서, `worker`는 `test/worker/*.test.ts`를 `cloudflareTest({ wrangler: { configPath: './wrangler.jsonc' } })`로 실행
- [ ] 실패하는 테스트 작성: `exports.default.fetch('https://pool.test/socket')`에 Upgrade 헤더가 없으면 상태 426
- [ ] `npm test` → 실패 확인. `worker/index.ts`에 426 응답 구현, `Room`은 빈 클래스 → 통과 확인
- [ ] `src/App.tsx`에 빈 `<Canvas>`를 띄우고 `npm run dev`로 화면, `npm run check && npm run build`로 오류 없음 확인
- [ ] 커밋 `chore: scaffold app and worker`

---

### 작업 2: 움직임 계산

**파일:** 생성 `shared/motion.ts` · 테스트 `test/motion.test.ts`

**제공:**

```ts
export type Point = { x: number; z: number }
export type Stroke = 'free' | 'back' | 'breast' | 'fly'
export type MoveAct = { k: 'move'; from: Point; to: Point; t0: number }
export type SwimAct = {
  k: 'swim'; from: Point; lane: number; track: number; stroke: Stroke
  z0: number; dir: 1 | -1; t0: number; enterMs: number
}
export type Act = MoveAct | SwimAct
export type Pose = Point & { heading: number; moving: boolean; inWater: boolean; entering: boolean }

export const SPEED: Record<Stroke, number>
export const inPool: (p: Point) => boolean
export const clampPoint: (p: Point) => Point
export const trackX: (lane: number, track: number) => number   // -7.5 + lane*2.5 + 0.25 + track*0.5
export function sample(act: Act, now: number): Pose
export function distanceAt(act: Act, now: number): number      // 입수 이동과 걷기는 0
export function startMove(prev: Act, to: Point, now: number): MoveAct
export function startSwim(prev: Act, lane: number, track: number, stroke: Stroke, now: number): SwimAct
export function joinSwim(prev: Act, leader: SwimAct, track: number, now: number): SwimAct
```

**계산 규칙**

- 왕복: `s = speed * (now - t0 - enterMs) / 1000`, `u = (dir > 0 ? z0 : 50 - z0) + s`를 50으로 나눈 나머지. `u <= 25`이면 `z = u`, 아니면 `z = 50 - u`
- 입수: `from`에서 시작 지점까지 직선으로 이동. `enterMs = clamp(거리 / 3 * 1000, 400, 6000)`
- 새 수영: `z0 = clamp(현재 z, 0, 25)`, `dir`은 z0이 12.5 미만이면 1, 아니면 -1
- 같은 레인에서 영법만 변경: 현재 z와 방향을 유지하고 `enterMs = 0`
- 나란히: 도착 시각을 기준으로 친구의 z와 방향을 계산한다. 도착 시각과 거리가 서로 물려 있으므로 3회 반복해 맞춘다. 친구가 아직 입수 중이면 친구의 시작 시각 이후로 늦춘다
- `now`가 `t0`보다 이르면 시작 위치를 돌려준다

- [ ] 실패하는 테스트 작성

| 테스트 | 기대값 |
|---|---|
| 자유형, z0 0, 10초 | z 15, 거리 15 |
| 자유형, z0 0, 20초 (벽에서 턴) | z 20, 방향 반대, 거리 30 |
| 자유형 10분 뒤 한 번에 계산 | 거리 900, z 0 이상 25 이하 |
| 입수 중 | `entering` 참, 거리 0 |
| `now < t0` | 위치가 `from`, 거리 0 |
| 이동 완료 후 | 위치가 `to`, `moving` 거짓 |
| 수영 중 `startMove` | 시작점이 그 순간의 위치 |
| 영법만 변경 | 바꾸기 전후 z 차이 0.001 미만, 방향 같음 |
| `joinSwim` 도착 후 0·10·37초 | 친구와 z 차이 0.01 미만, 방향 같음 |
| 친구가 입수 중일 때 `joinSwim` | 도착 후 위와 같음 |
| 30개 (레인, 줄) 조합의 `trackX` | 모두 다르고 풀 안 |

- [ ] `npx vitest run --project unit` 실패 확인 → 구현 → 통과 확인
- [ ] 커밋 `feat: add shared motion model`

---

### 작업 3: 메시지 규약

**파일:** 생성 `shared/protocol.ts` · 테스트 `test/protocol.test.ts`

**사용:** 작업 2의 `Act`, `Point`, `Stroke`

**제공:**

```ts
export const CAPACITY = 30
export const MAX_MESSAGE = 512
export type Look = { cap: number; suit: number }                 // 각각 0~7
export type Player = { id: string; name: string; look: Look; act: Act }
export type ClientMsg =
  | { t: 'join'; name: string; look: Look; clientId: string }
  | { t: 'move'; to: Point }
  | { t: 'swim'; lane: number; stroke: Stroke }
  | { t: 'with'; id: string }
  | { t: 'say'; n: number }
  | { t: 'time'; c: number }
export type ErrorCode = 'bad-request' | 'room-full' | 'lane-full' | 'not-swimming'
export type ServerMsg =
  | { t: 'welcome'; id: string; now: number; players: Player[] } // 나를 포함
  | { t: 'joined'; player: Player }
  | { t: 'left'; id: string }
  | { t: 'act'; id: string; act: Act }
  | { t: 'say'; id: string; n: number }
  | { t: 'time'; c: number; now: number }
  | { t: 'error'; code: ErrorCode }
export const SAYINGS: readonly string[]
export function cleanName(raw: string): string
export function parseClientMsg(raw: unknown): ClientMsg | null
export function newRoomCode(): string                             // crypto.getRandomValues 사용
export function roomFromPath(path: string): string | null
```

`SAYINGS`: `❤️`, `👏`, `😂`, `🏊`, `안녕!`, `같이 수영하자`, `조금만 쉬자`, `한 바퀴 더!`, `수고했어`, `먼저 갈게`

- [ ] 실패하는 테스트 작성
  - `cleanName`: `'  민지 '` → `'민지'`, 제어 문자와 방향 전환 문자(U+202E) 제거, 11자는 10자로, 이모지가 반으로 잘리지 않음, 공백뿐이면 `''`
  - `parseClientMsg`: 정상 메시지 6종 통과. 깨진 JSON, 바이너리, 513자, 모르는 `t`, 빈 이름, 레인 -1·6·1.5, `NaN`과 문자열 좌표, 범위를 벗어난 색과 문구 번호, UUID가 아닌 `clientId`는 `null`
  - `move`의 목적지는 이동 가능 영역 안으로 당겨짐
  - 정의되지 않은 추가 필드는 결과에 남지 않음
  - `newRoomCode()`는 형식에 맞고 1,000번 만들어 중복 없음
  - `roomFromPath`: `/r/abcdefgh2345` 통과. 11자, 대문자, 뒤에 다른 글자가 붙은 주소는 `null`
- [ ] 실패 확인 → 구현 → 통과 확인
- [ ] 커밋 `feat: add validated room protocol`

---

### 작업 4: 방 서버

**파일:** 수정 `worker/index.ts`, `worker/room.ts` · 테스트 `test/worker/room.test.ts`, `test/worker/index.test.ts`

**사용:** 작업 2의 `startMove`, `startSwim`, `joinSwim`, 작업 3 전체

**제공:** `GET /socket?room=<코드>` WebSocket. 종료 코드 4001 정원 초과, 4002 같은 사용자의 새 연결로 교체, 1008 규칙 위반

**동작 규칙**

- `index.ts`: Upgrade가 없으면 426, 방 코드가 틀리면 400, `Origin`의 host가 요청 host와 다르면 403. 통과하면 `env.ROOM.getByName(room).fetch(request)`
- `Room`은 Hibernation API(`ctx.acceptWebSocket`)를 쓰고, 접속자 정보 `{ player, clientId, joinedAt }`를 attachment에 둔다. 메모리에만 있는 상태에 의존하지 않는다
- 입장 위치는 `{ x: -9.5, z: 2 + (접속자 수 % 10) * 2 }`, 제자리 `move`로 시작
- 같은 `clientId`가 있으면 이전 연결을 4002로 닫고 `left`를 알린 뒤 입장. `clientId`는 다른 사람에게 보내지 않는다
- 정원은 입장을 마친 사람만 센다. 초과하면 `room-full`을 보내고 4001로 닫는다
- 줄은 비어 있는 것 중 `[2, 1, 3, 0, 4]` 순으로 배정. `with`는 친구 줄과 가장 가까운 빈 줄. 이미 그 레인에 있으면 자기 줄은 빈 것으로 본다
- `act`, `say`는 본인을 포함한 모두에게 보낸다. 시각은 서버가 기록한다
- 소켓당 10초에 20개를 넘는 메시지는 버리고, 60개를 넘으면 1008로 닫는다
- `ctx.setWebSocketAutoResponse`로 `ping` → `pong`. 접속자가 있으면 30초마다 alarm을 돌려, 마지막 ping(없으면 `joinedAt`)이 60초를 넘은 연결을 닫고 `left`를 알린다. 아무도 없으면 alarm을 다시 걸지 않는다
- 퇴장 알림은 정상 종료, 오류, 정리, 교체 중 무엇이 겹쳐도 한 번만 보낸다

- [ ] 실패하는 테스트 작성
  - 틀린 방 코드 400, 다른 Origin 403
  - A가 헤엄치는 방에 B가 들어가면 `welcome.players`에 A의 `act`가 그대로 있음
  - 다른 방에는 어떤 메시지도 전달되지 않음
  - 입장 전에 보낸 `swim`은 `bad-request`
  - 30명 입장 성공, 31번째는 `room-full`과 4001. 한 명이 나가면 입장 가능
  - 한 레인에 5명이 서로 다른 줄, 6번째는 `lane-full`이고 기존 행동 유지
  - `with` 후 두 사람의 레인이 같고 줄이 다르며 `sample`의 z가 일치. 걷는 친구에게 보내면 `not-swimming`
  - 같은 `clientId`로 재입장하면 접속자는 한 명이고 `left`가 한 번
  - `clientId`가 어떤 서버 메시지에도 없음
  - 21번째 메시지는 중계되지 않음
  - `evictDurableObject`로 방을 내렸다 올려도 접속자와 행동 유지
  - `joinedAt`을 61초 전으로 바꾸고 alarm을 실행하면 정리되고 `left` 전달
- [ ] 실패 확인 → 구현 → `npm test` 통과 확인
- [ ] 커밋 `feat: add friend room server`

---

### 작업 5: 수영장 장면

**파일:** 생성 `src/scene/Pool.tsx`, `src/scene/Scene.tsx` · 수정 `src/App.tsx`

**사용:** 작업 2의 풀 치수

**제공:** `<Pool onLane={(lane: number) => void} onFloor={(p: Point) => void} />`, `<Scene>{children}</Scene>`

- [ ] 풀, 타일 바닥, 레인선, 벽과 창, 하늘, 물가 바닥을 기본 도형으로 제작. 부표는 `InstancedMesh`
- [ ] 물은 `shaderMaterial` 하나로 잔물결, 반짝임, 바닥 빛무늬 표현. `prefers-reduced-motion`이면 물결을 느리게 하고 카메라 관성을 끈다
- [ ] 카메라는 drei `OrbitControls`. 바닥 아래와 건물 밖으로 나가지 않게 각도와 거리 제한. 세로 화면에서도 풀 전체가 보이는 시작 위치
- [ ] 누르기와 드래그 구분: 누른 자리에서 6px 넘게 움직이면 `onLane`/`onFloor`를 부르지 않음
- [ ] `<Canvas dpr={[1, 1.5]} frameloop="demand">`. 평소 30fps, 조작 중과 이후 1.5초는 60fps로 `invalidate()`. 탭이 가려지면 중지
- [ ] PC와 휴대폰 크기(390×844)에서 스크린샷 확인, 콘솔 오류 없음
- [ ] 커밋 `feat: add pool scene`

---

### 작업 6: 캐릭터와 영법

**파일:** 생성 `src/scene/Swimmer.tsx`, `src/scene/strokes.ts` · 테스트 `test/strokes.test.ts`

**사용:** `sample(act, now)`, `Player`

**제공:**

```ts
export type Limbs = {
  armL: number; armR: number; legL: number; legR: number; roll: number; lift: number
}
export function limbs(stroke: Stroke, seconds: number): Limbs
```

`<Swimmer player={Player} now={() => number} self={boolean} saying={string | null} onPick={() => void} />`

- [ ] 실패하는 테스트 작성: 자유형과 배영은 두 팔이 반 박자 어긋남, 평영과 접영은 두 팔이 같음, 배영은 몸이 뒤집힘, 모든 값이 유한하고 한 박자 뒤 처음 값으로 돌아옴
- [ ] 실패 확인 → `limbs` 구현 → 통과 확인
- [ ] 큰 머리, 수모, 수경, 짧은 팔다리로 캐릭터 제작. 도형과 재질은 모듈에서 한 번만 만들어 30명이 공유. 바닥 그림자는 둥근 평면 한 장
- [ ] 매 프레임 `sample` 결과를 ref에 직접 반영(React 상태 갱신 없음). 화면의 z는 0.6~24.4로 제한해 벽을 뚫지 않게 하고 방향은 0.25초에 걸쳐 회전
- [ ] 이름표와 말풍선은 drei `Html`에 글자로만 표시. 내 캐릭터는 이름표 색으로 구분
- [ ] 자유형을 먼저 스크린샷으로 확인한 뒤 배영, 평영, 접영 확인
- [ ] **사용자 확인:** 수영장과 캐릭터 화면을 보여 주고 화풍을 확정
- [ ] 커밋 `feat: add swimmers and strokes`

---

### 작업 7: 입장과 친구 연결

**파일:** 생성 `src/net.ts`, `src/Entry.tsx`, `src/Hud.tsx` · 수정 `src/App.tsx`, `src/scene/Scene.tsx` · 테스트 `test/net.test.ts`

**제공:**

```ts
export type RoomState = {
  status: 'connecting' | 'open' | 'reconnecting' | 'full' | 'replaced'
  selfId: string | null
  players: ReadonlyMap<string, Player>
  sayings: ReadonlyMap<string, { n: number; until: number }>
  error: ErrorCode | null
}
export function connectRoom(opts: {
  room: string; name: string; look: Look; clientId: string
  onState: (s: RoomState) => void
  onAct: (previous: Act, next: Act) => void     // 내 행동이 바뀔 때, 기록용
}): {
  send(m: Exclude<ClientMsg, { t: 'join' } | { t: 'time' }>): void
  now(): number
  close(): void
}
```

**동작 규칙**

- `clientId`는 `sessionStorage`에 둔다. 새로고침에는 유지되고 탭마다 다르다. 저장할 수 없으면 메모리에만 둔다
- 서버 시각은 입장 직후와 5분마다 `time` 왕복의 중간값으로 맞춘다
- 20초마다 `ping`, 45초 동안 수신이 없으면 다시 연결. 재연결 간격은 1초부터 두 배씩 최대 15초, `online` 이벤트가 오면 즉시. 4001과 4002에는 재연결하지 않는다
- 끊기기 전에 헤엄치고 있었다면 재입장 뒤 같은 `swim`을 한 번 보낸다
- 말풍선은 4초 표시

- [ ] 가짜 WebSocket과 가짜 타이머로 실패하는 테스트 작성: 입장 후 목록 반영, `left` 제거, 서버와 5분 어긋난 시계 보정, 재연결 간격 1·2·4·8·15·15초, 4001에 재연결 없음, 수영 중 끊기면 재입장 뒤 `swim` 한 번 전송, `close()` 뒤 타이머 없음
- [ ] 실패 확인 → 구현 → 통과 확인
- [ ] 첫 화면 `/`: 소개 한 줄과 **우리 수영장 만들기** 버튼. 누르면 `/r/<새 코드>`로 이동
- [ ] 입장 화면 `/r/<코드>`: 이름과 색 선택, **풍덩!** 버튼. 이름과 색은 `localStorage`에 저장. "링크를 아는 사람은 누구나 들어올 수 있어요" 안내
- [ ] 틀린 코드에는 "링크가 올바르지 않아요. 친구에게 다시 받아 주세요."와 새 수영장 버튼 표시
- [ ] 수영장 버튼: 영법 4개, 쉬기, 인사, 친구 목록(접속 `n/30`), 초대. 레인을 누르면 현재 영법으로 `swim`, 바닥을 누르면 `move`
- [ ] 친구 캐릭터나 목록의 이름을 누르면 **나란히 수영** 표시. 수영 중이 아닌 친구는 비활성화
- [ ] 초대는 `navigator.share`, 없으면 클립보드 복사, 둘 다 안 되면 선택 가능한 주소 표시. 공유창을 닫은 것은 오류로 보지 않음
- [ ] 정원 초과, 레인 만석, 재연결 중, 다른 창에서 접속됨을 한국어로 안내하고 `aria-live`로 읽히게 함
- [ ] 모든 조작이 키보드로 가능: 레인 숫자 키 1~6, 버튼은 Tab. 입력란에서는 숫자 키를 가로채지 않음
- [ ] 브라우저 창 둘로 확인: 같은 위치에 보임, 나란히 수영, 늦은 입장, 네트워크 끊고 복구
- [ ] 커밋 `feat: connect friends in a shared pool`

---

### 작업 8: 수영 기록

**파일:** 생성 `src/records.ts` · 수정 `src/App.tsx`, `src/Hud.tsx` · 테스트 `test/records.test.ts`

**사용:** `connectRoom`의 `onAct`, `distanceAt`

**제공:**

```ts
export type DayRecord = { day: string; meters: Record<Stroke, number>; swimMs: number }  // day는 기기 날짜 YYYY-MM-DD
export function addSwim(records: DayRecord[], act: Act, until: number, day: string): DayRecord[]
export function pacePer100(r: DayRecord): number | null    // 초, 50m 미만이면 null
export function loadRecords(): DayRecord[]                 // 최근 30일
export function saveRecords(r: DayRecord[]): void
```

- [ ] 실패하는 테스트 작성: 영법별 합산, 입수 시간 제외, 이동은 0m, 10분 동안 화면이 멈췄어도 자유형 900m, 자유형 100m 페이스 약 67초, 0m면 `null`, 깨진 JSON과 저장소 예외에서 `[]`, 31일째에 가장 오래된 날 제거
- [ ] 실패 확인 → 구현 → 통과 확인
- [ ] 행동이 바뀔 때, 연결이 끊길 때, `pagehide`일 때 저장. 같은 구간을 두 번 더하지 않도록 저장한 시각을 기억. 끊긴 뒤의 시간은 기록하지 않음
- [ ] 하단에 이번 거리와 시간, 펼치면 오늘 합계와 지난 기록 표시
- [ ] 새로고침 후 유지되는지 확인하고 커밋 `feat: add personal swim records`

---

### 작업 9: 소리와 마무리

**파일:** 생성 `src/sound.ts`, `public/audio/*`, `public/_headers`, `public/og.png`, `public/favicon.svg`, `CREDITS.md` · 수정 `index.html`, `src/Hud.tsx`

**제공:** `createSound(): { start(): void; setMuted(m: boolean): void; splash(): void }`

- [ ] CC0 실내 수영장 녹음을 골라 라이선스를 원 출처에서 확인하고 `CREDITS.md`에 주소와 함께 기록. 반복 재생용으로 줄여 500KB 이하
- [ ] **풍덩!**을 누를 때 재생 시작, 내가 입수할 때 첨벙 소리, 켜기/끄기 상태 저장, 탭이 가려지면 정지. 파일을 받지 못해도 수영은 계속됨
- [ ] `_headers`: `/r/*`에 `X-Robots-Tag: noindex`, 전체에 `Referrer-Policy: same-origin`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`
- [ ] 제목, 설명, 1200×630 공유 이미지. 공유 이미지는 완성된 우리 장면을 촬영해 사용
- [ ] WebGL을 쓸 수 없으면 "이 브라우저에서는 3D 화면을 볼 수 없어요. Chrome이나 Safari로 열어 주세요." 표시
- [ ] 휴대폰 노치와 하단 바 여백, 버튼 최소 44px, 글자 대비 확인
- [ ] `npm test && npm run check && npm run build` 통과 후 커밋 `feat: add sound and finishing touches`

---

### 작업 10: 30명 점검과 배포

**파일:** 생성 `scripts/bots.mjs`, `README.md`

**제공:** `node scripts/bots.mjs <주소> <방 코드> [수=29]`

- [ ] 가상 접속자 스크립트 작성: 레인당 최대 5명으로 입장해 영법과 레인을 10초마다 바꾸고 60초 뒤 종료. 연결 실패나 예기치 않은 종료가 있으면 종료 코드 1
- [ ] 로컬에서 29명과 함께 60초 실행. 모두 연결 유지, 브라우저 콘솔 오류 없음, PC에서 조작 중 60fps
- [ ] `README.md`에 실행, 테스트, 배포 방법 작성
- [ ] 배포 전 `/security-review` 실행 후 지적 사항 처리
- [ ] **사용자 확인:** Cloudflare 로그인, 서비스 이름, 공개 배포 승인
- [ ] `npm run deploy` 후 배포 주소에 가상 접속자 29명으로 다시 실행. `/r/<코드>` 응답에 `noindex` 헤더 확인
- [ ] **사용자 확인:** iPhone, Android, 카카오톡 내부 브라우저에서 접속, 소리, 공유, 30명일 때 30fps 이상인지 확인
- [ ] 30fps에 못 미치면 멀리 있는 캐릭터의 수경과 손발을 먼저 생략하고 다시 측정
- [ ] 커밋 `docs: add run and deploy guide`

---

## 진행 순서

```
1 뼈대 → 2 움직임 → 3 규약 → 4 서버 ┐
               └→ 5 장면 → 6 캐릭터 ┴→ 7 연결 → 8 기록 → 9 마무리 → 10 배포
```

사용자 확인은 세 번이다: 화풍(작업 6), 배포 승인(작업 10), 실제 휴대폰(작업 10).

## 알려진 한계

- 나란히 수영은 시작할 때의 속도와 영법을 맞춘다. 이후 친구가 영법을 바꾸면 자동으로 따라가지 않으므로 다시 눌러야 한다.
- 사람끼리의 충돌은 계산하지 않는다. 수영 중에는 줄이 나뉘어 겹치지 않지만, 걸을 때는 겹칠 수 있다.
- 기록은 각자의 브라우저에만 남는다.

## 비용 참고

2026-12-29에 확인한 Cloudflare 무료 한도는 하루 요청 100,000건, 실행 13,000 GB-s이다. 들어오는 WebSocket 메시지는 20개가 요청 1건으로 계산되고 나가는 메시지는 무료다. 30명이 20초마다 `ping`을 보내면 시간당 요청 270건 정도로 계산되므로 요청 한도에는 여유가 크다. 실행 시간은 배포 후 대시보드에서 확인한다.

## 구현하면서 바뀐 점

- `@cloudflare/vite-plugin`과 drei를 쓰지 않는다. 앞의 것은 `wrangler.jsonc`를 읽지 않고, 뒤의 것은 이름표가 표시되지 않았다. 개발 서버는 Vite 프록시로 연결하고, 이름표와 카메라는 직접 구성했다.
- 카메라는 내 캐릭터를 따라가며, 축소하면 풀 전체가 보인다.
- 무응답 기준을 클라이언트 45초 → 90초, 서버 60초 → 150초로 늘렸다. 숨긴 탭은 브라우저가 1분에 한 번만 동작시켜 정상 연결도 끊기기 때문이다.
- 기록은 연결된 시간만 센다. 휴대폰을 잠가 연결이 끊기면 그 뒤의 거리는 더하지 않는다.
- PC에서는 초대 버튼이 링크를 바로 복사하고, 휴대폰에서는 공유창을 연다.
- 입장하지 않고 열어만 둔 연결도 정리한다.
- 3D 개선: 실제 그림자와 창문 햇살, 주변광 반사, 둥근 입체 도형, 타일 질감, 수심 표현, 물방울을 넣었다. 기기가 느리면 해상도와 그림자를 차례로 자동으로 낮춘다.
