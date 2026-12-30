import { resolveWorkerRoom } from '../shared/config'
import { isRoomCode } from '../shared/protocol'

export { Room } from './room'

export default {
  async fetch(request: Request, env: Cloudflare.Env): Promise<Response> {
    const url = new URL(request.url)
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket required', { status: 426 })
    const room = url.searchParams.get('room') ?? ''
    if (!isRoomCode(room)) return new Response('Bad room', { status: 400 })
    // Browsers always send Origin, so other sites cannot open a pool on a visitor's behalf.
    const origin = request.headers.get('Origin') ?? ''
    if (!URL.canParse(origin) || new URL(origin).host !== url.host) return new Response('Bad origin', { status: 403 })
    return env.ROOM.getByName(resolveWorkerRoom(room)).fetch(request)
  },
}
