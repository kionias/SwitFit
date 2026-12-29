import { exports } from 'cloudflare:workers'
import { expect, test } from 'vitest'

test('plain HTTP request to /socket is told to upgrade', async () => {
  const res = await exports.default.fetch('https://pool.test/socket')
  expect(res.status).toBe(426)
})
