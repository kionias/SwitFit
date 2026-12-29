# 우리끼리 수영장

링크 하나로 친구 30명까지 광장에 모여, 수영장에서 나란히 헤엄치고 헬스장과 요가원에서 함께 운동하는 3D 웹 공간.

- 설계: [docs/plan.md](docs/plan.md)
- 개발 계획: [docs/development-plan.md](docs/development-plan.md)

## 실행

```bash
npm install
npm start          # 빌드 후 http://localhost:8787
```

화면을 고치면서 볼 때는 터미널 두 개를 쓴다.

```bash
npm run build && npm run dev:server   # 방 서버
npm run dev                           # http://localhost:5173
```

## 확인

```bash
npm test                                                    # 전체 테스트
npm run check                                               # 타입 검사
node scripts/bots.mjs http://localhost:8787 <방 코드> 29     # 가상 친구 29명, 60초. 뒤에 `60 plaza`를 붙이면 광장, `gym`은 헬스장, `yoga`는 요가원
```

방 코드는 주소 `/r/` 뒤의 12자이다.

## 배포

Cloudflare의 **Workers**에서 이 GitHub 저장소를 연결한다. Pages가 아니다.

| 항목 | 값 |
|---|---|
| 프로젝트 이름 | `swim-pool` (`wrangler.jsonc`의 `name`과 같아야 한다) |
| 프로덕션 브랜치 | `main` |
| 빌드 명령어 | `npm run build` |
| 배포 명령어 | `npx wrangler deploy` |

환경 변수는 필요 없다. 연결한 뒤에는 `main`에 올릴 때마다 배포된다. 직접 배포하려면 `npx wrangler login` 후 `npm run deploy`를 실행한다.

공유 이미지가 보이지 않는 메신저가 있으면 `index.html`의 `og:image`를 배포 주소를 포함한 전체 주소로 바꾼다.
