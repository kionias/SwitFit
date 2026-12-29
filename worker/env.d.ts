declare namespace Cloudflare {
  interface GlobalProps {
    mainModule: typeof import('./index')
    durableNamespaces: 'Room'
  }
  interface Env {
    ROOM: DurableObjectNamespace<import('./room').Room>
  }
}
