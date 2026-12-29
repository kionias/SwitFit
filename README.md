# 우리끼리 수영장

링크 하나로 친구 30명까지 모여 나란히 헤엄치는 3D 웹 수영장.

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
node scripts/bots.mjs http://localhost:8787 <방 코드> 29     # 가상 친구 29명, 60초
```

방 코드는 주소 `/r/` 뒤의 12자이다.

## 배포

Cloudflare 계정이 필요하다.

```bash
npx wrangler login
npm run deploy     # 타입 검사와 테스트를 통과해야 배포된다
```

공유 이미지가 보이지 않는 메신저가 있으면 `index.html`의 `og:image`를 배포 주소를 포함한 전체 주소로 바꾼다.
