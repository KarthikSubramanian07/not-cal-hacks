import { vi } from 'vitest'

export interface FakeCall {
  method: string
  path: string
  body: unknown
  keepalive: boolean
}

type Reply = { status?: number; body?: unknown }

/**
 * Stands in for the server at the fetch boundary. `reply` may return a promise,
 * which is how a test decides the order in which responses arrive.
 */
export function fakeApi(reply: (call: FakeCall) => Reply | Promise<Reply>): FakeCall[] {
  const calls: FakeCall[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const call: FakeCall = {
      method: init.method ?? 'GET',
      path: url.replace(/^\/api/, ''),
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
      keepalive: init.keepalive ?? false,
    }
    calls.push(call)
    const { status = 200, body = {} } = await reply(call)
    return new Response(JSON.stringify(body), { status })
  })
  return calls
}

/** A promise a test settles by hand. */
export function deferred<T = void>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}
