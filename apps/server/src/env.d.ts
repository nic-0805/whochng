/** Bindings declared in wrangler.jsonc. */
interface Env {
  ROOMS: DurableObjectNamespace<import('./room-object').RoomObject>;
  CREATE_LIMIT: RateLimit;
  JOIN_LIMIT: RateLimit;
}

declare namespace Cloudflare {
  interface Env extends globalThis.Env {}
}
