// Fills a pool with pretend friends: node scripts/bots.mjs <url> <room> [count=29] [seconds=60]
const [base, room, count = '29', seconds = '60'] = process.argv.slice(2)
if (!base || !room) {
  console.error('usage: node scripts/bots.mjs <url> <room> [count=29] [seconds=60]')
  process.exit(2)
}
const { origin } = new URL(base)
const strokes = ['free', 'back', 'breast', 'fly']
const names = ['민지', '준호', '서연', '도윤', '하은', '지우', '수아', '예준', '유나', '시우']
let failures = 0
let stopping = false
let received = 0

function bot(i) {
  return new Promise((ready) => {
    const ws = new WebSocket(`${origin.replace(/^http/, 'ws')}/socket?room=${room}`, { headers: { Origin: origin } })
    const send = (m) => ws.readyState === WebSocket.OPEN && ws.send(typeof m === 'string' ? m : JSON.stringify(m))
    // Five bots share a lane; lanes rotate together so none overflows, except where a real person is.
    const swim = (round) => send({ t: 'swim', lane: (Math.floor(i / 5) + round) % 6, stroke: strokes[(i + round) % 4] })
    ws.onopen = () => send({ t: 'join', name: `${names[i % 10]}${Math.floor(i / 10) || ''}`, look: { cap: i % 8, suit: (i * 3) % 8 }, clientId: crypto.randomUUID() })
    ws.onmessage = (e) => {
      received++
      if (e.data === 'pong' || JSON.parse(e.data).t !== 'welcome') return
      let round = 0
      if (i % 10 !== 9) swim(0)
      setInterval(() => {
        if (i % 10 === 9) send({ t: 'say', n: round % 10 })
        else swim(++round)
      }, 10_000)
      setInterval(() => send('ping'), 20_000)
      ready()
    }
    ws.onclose = (e) => {
      if (stopping) return
      failures++
      console.error(`bot ${i} closed early: ${e.code} ${e.reason}`)
      ready()
    }
  })
}

await Promise.all(Array.from({ length: Number(count) }, (_, i) => bot(i)))
console.log(`${Number(count) - failures}/${count} bots in the pool`)
setTimeout(() => {
  stopping = true
  console.log(`received ${received} messages, ${failures} failures`)
  process.exit(failures ? 1 : 0)
}, Number(seconds) * 1000)
