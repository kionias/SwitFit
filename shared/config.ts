/**
 * Room routing configuration for SwitFit.
 *
 * - `'single'`: All visitors share one server room (`defaultRoomCode`),
 *   regardless of whether they open `/` or `/r/<code>`.
 * - `'personal'`: Visitors at `/` create a new personal room (`/r/<code>`)
 *   that friends can join via the invite link.
 */
export type RoomMode = 'single' | 'personal'

export const ROOM_CONFIG: {
  readonly mode: RoomMode
  readonly defaultRoomCode: string
} = {
  mode: 'single',
  defaultRoomCode: 'switfitmain2',
}

/**
 * Resolves which room code a client at `path` should join, or `null` if the path is invalid.
 */
export function resolveRoomForPath(
  path: string,
  roomFromPath: (p: string) => string | null,
  config = ROOM_CONFIG,
): string | null {
  const pathRoom = roomFromPath(path)
  if (config.mode === 'single') {
    return path === '/' || pathRoom ? config.defaultRoomCode : null
  }
  return pathRoom
}

/**
 * Resolves which Durable Object room name the Worker should route a WebSocket request to.
 */
export function resolveWorkerRoom(requestedRoom: string, config = ROOM_CONFIG): string {
  return config.mode === 'single' ? config.defaultRoomCode : requestedRoom
}
