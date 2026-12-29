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
