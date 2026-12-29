export { Room } from './room'

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket required', { status: 426 })
    return new Response(null, { status: 501 })
  },
}
