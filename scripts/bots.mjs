// Fills a pool with pretend friends: node scripts/bots.mjs <url> <room> [count=29] [seconds=60] [pool|plaza|gym|yoga]
const [base, room, count = '29', seconds = '60', place = 'pool'] = process.argv.slice(2)
if (!base || !room) {
  console.error('usage: node scripts/bots.mjs <url> <room> [count=29] [seconds=60] [pool|plaza|gym|yoga]')
  process.exit(2)
}
const { origin } = new URL(base)
const strokes = ['free', 'back', 'breast', 'fly', 'under']
const names = ['민지', '준호', '서연', '도윤', '하은', '지우', '수아', '예준', '유나', '시우']
const colors = ['#ff7d6b', '#ffd35c', '#4fcfae', '#56b4f0', '#3b5b9a', '#a586e0', '#ffffff', '#43505c']
const item = (n) => ({ style: n % 3, color: colors[n % 8] })
let failures = 0
let stopping = false
let received = 0

function bot(i) {
  return new Promise((ready) => {
    const ws = new WebSocket(`${origin.replace(/^http/, 'ws')}/socket?room=${room}`, { headers: { Origin: origin } })
    const send = (m) => ws.readyState === WebSocket.OPEN && ws.send(typeof m === 'string' ? m : JSON.stringify(m))
    // Five bots share a lane; lanes rotate together so none overflows, except where a real person is.
    const swim = (round) => send({ t: 'swim', lane: (Math.floor(i / 5) + round) % 6, stroke: strokes[(i + round) % strokes.length] })
    ws.onopen = () => send({ t: 'join', name: `${names[i % 10]}${Math.floor(i / 10) || ''}`, look: { gender: 'mf'[i % 2], suit: item(i), cap: { ...item(i + 3), pattern: i % 18 }, goggles: item(i + 5), fins: { color: item(i + 2).color, tip: item(i + 7).color } }, clientId: crypto.randomUUID() })
    ws.onmessage = (e) => {
      received++
      if (e.data === 'pong' || JSON.parse(e.data).t !== 'welcome') return
      let round = 0
      const hall = place === 'gym' || place === 'yoga'
      if (hall) send({ t: 'wear', area: place, outfit: { top: item(i), bottom: item(i + 7), feet: item(i + 3), band: { ...item(i + 5), style: i % 4 } } })
      send({ t: 'go', area: place })
      if (hall) send({ t: 'use', n: i })
      if (place === 'pool' && i % 4 === 1) send({ t: 'gear', gear: 'board', on: true })
      if (place === 'pool' && i % 4 === 2) for (const gear of ['fins', 'snorkel']) send({ t: 'gear', gear, on: true })
      if (place === 'pool' && i % 10 !== 9) swim(0)
      setInterval(() => {
        if (i % 10 === 9) send({ t: 'say', n: round % 10 })
        else if (place === 'pool') swim(++round)
        // One machine each, moving on together so nobody finds one taken for long.
        else if (hall) send({ t: 'use', n: (i + ++round) % 30 })
        else send({ t: 'move', to: { x: Math.random() * 24 - 12, z: Math.random() * 24 - 12 } })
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
