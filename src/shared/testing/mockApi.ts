/* eslint-env jest */
// Test-only helpers. Programs the global fetch mock installed in jest.setup.js
// so tests exercise the real API client (middleware included) end to end.

type Reply = { status?: number; body?: unknown };
type Handler = (request: Request) => Reply | Promise<Reply>;

export type RecordedCall = { method: string; path: string; headers: Headers; body: unknown };

/**
 * `routes` keys look like "POST /collections/{id}/items"; `{x}` matches one
 * path segment. Returns the list of calls made, in order.
 */
export function mockApi(routes: Record<string, Handler | Reply>) {
  const calls: RecordedCall[] = [];
  const matchers = Object.entries(routes).map(([key, handler]) => {
    const [method, pattern] = key.split(' ');
    const regex = new RegExp(`/api/v1${pattern.replace(/\{[^}]+\}/g, '[^/]+')}$`);
    return { method, regex, handler };
  });

  jest.mocked(globalThis.fetch).mockImplementation(async (input: RequestInfo | URL) => {
    const request = input as Request;
    const path = new URL(request.url).pathname;
    const text = await request.clone().text();
    calls.push({ method: request.method, path: path.replace(/^\/api\/v1/, ''), headers: request.headers, body: text ? JSON.parse(text) : undefined });

    const match = matchers.find(m => m.method === request.method && m.regex.test(path));
    if (!match) {
      throw new Error(`mockApi: no route for ${request.method} ${path}`);
    }
    const reply = typeof match.handler === 'function' ? await match.handler(request) : match.handler;
    const status = reply.status ?? 200;
    return new Response(reply.body === undefined || status === 204 ? null : JSON.stringify(reply.body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  });

  return calls;
}
