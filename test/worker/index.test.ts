import { exports } from 'cloudflare:workers'
import { expect, test } from 'vitest'

const get = (query: string, headers: Record<string, string> = {}) =>
  exports.default.fetch(`https://pool.test/socket${query}`, { headers })
const ws = { Upgrade: 'websocket', Origin: 'https://pool.test' }

test('plain HTTP request to /socket is told to upgrade', async () => {
  expect((await get('?room=abcdefgh2345')).status).toBe(426)
})

test.each(['', '?room=short', '?room=ABCDEFGH2345'])('refuses room query %j', async (query) => {
  expect((await get(query, ws)).status).toBe(400)
})

test.each(['https://evil.test', 'null', ''])('refuses origin %j', async (Origin) => {
  expect((await get('?room=abcdefgh2345', { ...ws, Origin })).status).toBe(403)
})

test('accepts a valid room from our own page', async () => {
  const res = await get('?room=abcdefgh2345', ws)
  expect(res.status).toBe(101)
  res.webSocket!.accept()
  res.webSocket!.close()
})

test('routes different room codes to the same shared room in single mode', async () => {
  const item = { style: 0, color: '#12abef' }
  const look = { gender: 'f', suit: item, cap: item, goggles: item, fins: { color: '#c62f9b', tip: '#ffffff' } }
  const resA = await get('?room=abcdefgh2345', ws)
  const resB = await get('?room=zyxwvuts7654', ws)
  expect(resA.status).toBe(101)
  expect(resB.status).toBe(101)

  const wsA = resA.webSocket!
  const wsB = resB.webSocket!
  wsA.accept()
  wsB.accept()

  const nextMsg = (sock: WebSocket) =>
    new Promise<any>((resolve) => sock.addEventListener('message', (e) => resolve(JSON.parse(String(e.data))), { once: true }))

  wsA.send(JSON.stringify({ t: 'join', name: '민지', look, clientId: '3f1c1c9e-6f0a-4f6e-9a55-0d6b7a1f2c3d' }))
  const welcomeA = await nextMsg(wsA)
  expect(welcomeA.t).toBe('welcome')

  wsB.send(JSON.stringify({ t: 'join', name: '철수', look, clientId: '4f1c1c9e-6f0a-4f6e-9a55-0d6b7a1f2c3e' }))
  const welcomeB = await nextMsg(wsB)
  expect(welcomeB.t).toBe('welcome')
  expect(welcomeB.players.map((p: any) => p.name)).toEqual(expect.arrayContaining(['민지', '철수']))

  wsA.close()
  wsB.close()
})
