/** @jest-environment node */
/** Sen bot routes: screenshot status and reading (with a fake OpenAI), and the all-or-nothing batch save. */
import type { Entry } from '../src/domain/types';
import { handle, type ApiDeps } from './api';
import type { Snapshot } from './db/repo';
import type { Sql } from './db/sql';
import { aiConfigFromEnv, DEFAULT_OPENAI_MODEL, RECEIPT_PROMPT, type AiConfig } from './openai';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createTestDb } from './test/testDb';
import { atlasReading } from '../src/domain/__fixtures__/senBot';

let sql: Sql;
let reset: () => Promise<void>;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ sql, reset, close } = await createTestDb());
});
beforeEach(() => reset());
afterAll(() => close());

const log = jest.fn();
beforeEach(() => log.mockReset());

/** A tiny synthetic JPEG-ish data URL (the server only checks its form; the fake reads nothing). */
const IMAGE = `data:image/jpeg;base64,${Buffer.from('synthetic test picture').toString('base64')}`;

interface FakeCall {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

/** A fake OpenAI Responses endpoint. `reply` builds the answer; every call is recorded. */
function fakeAi(reply: (call: FakeCall) => Response | Promise<Response>): AiConfig & { calls: FakeCall[] } {
  const calls: FakeCall[] = [];
  return {
    key: 'test-key-not-real',
    model: 'test-model',
    baseUrl: 'https://fake-openai.test/v1',
    timeoutMs: 200,
    calls,
    fetch: (async (url: string | URL | Request, init?: RequestInit) => {
      const call = { url: String(url), headers: init?.headers as Record<string, string>, body: JSON.parse(String(init?.body)) };
      calls.push(call);
      if (init?.signal?.aborted) throw new DOMException('aborted', 'AbortError');
      return reply(call);
    }) as typeof fetch,
  };
}

/** The Responses API's shape around a JSON answer. */
const responseWith = (text: string) =>
  new Response(
    JSON.stringify({
      id: 'resp_test',
      status: 'completed',
      output: [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text, annotations: [] }] }],
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );

async function call(method: string, path: string, opts: { token?: string; body?: unknown; raw?: string; ai?: AiConfig } = {}) {
  const headers: Record<string, string> = {};
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  const deps: ApiDeps = { sql, today: () => '2027-01-02', log, ai: opts.ai };
  const res = await handle(
    new Request(`https://sen.example/api${path}`, {
      method,
      headers,
      body: opts.raw ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)),
    }),
    deps,
  );
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function newHousehold() {
  const r = await call('POST', '/households', { body: { householdName: 'Sharma Family', myName: 'Sunita', otherNames: ['Rahul'] } });
  expect(r.status).toBe(201);
  return r.body as { token: string; snapshot: Snapshot };
}

const spend = (s: Snapshot, i: number, over: Partial<Entry> = {}): Entry =>
  ({ id: `b${i}`, kind: 'expense', date: '2027-01-02', amount: (i + 1) * 100_00, cat: s.household.categories[0].id, mode: 'upi', from: 'household', by: s.me, note: `Spend ${i}`, createdAt: i, ...over }) as Entry;

describe('GET /api/bot/status', () => {
  test('false without a key (ai not configured), true with one', async () => {
    const { token } = await newHousehold();
    expect((await call('GET', '/bot/status', { token })).body).toEqual({ screenshots: false });
    const ai = fakeAi(() => responseWith('{}'));
    expect((await call('GET', '/bot/status', { token, ai })).body).toEqual({ screenshots: true });
  });

  test('needs a joined phone', async () => {
    expect((await call('GET', '/bot/status')).status).toBe(401);
  });

  test('the env: no key → off; SEN_AI_OFF=1 → off; otherwise on, with the default model unless OPENAI_MODEL is set', async () => {
    const { token } = await newHousehold();
    const status = async (env: Record<string, string>) => (await call('GET', '/bot/status', { token, ai: aiConfigFromEnv(env) })).body;
    expect(await status({})).toEqual({ screenshots: false });
    expect(await status({ OPENAI_API_KEY: 'test-key-not-real', SEN_AI_OFF: '1' })).toEqual({ screenshots: false });
    expect(await status({ OPENAI_API_KEY: 'test-key-not-real' })).toEqual({ screenshots: true });
    expect(aiConfigFromEnv({ OPENAI_API_KEY: 'k' })).toMatchObject({ model: DEFAULT_OPENAI_MODEL, baseUrl: 'https://api.openai.com/v1' });
    expect(aiConfigFromEnv({ OPENAI_API_KEY: 'k', OPENAI_MODEL: 'other-model', OPENAI_BASE_URL: 'http://localhost:9/v1' })).toMatchObject({
      model: 'other-model',
      baseUrl: 'http://localhost:9/v1',
    });
  });
});

describe('POST /api/bot/read', () => {
  test('sends the image and the prompt, with no member or household names, and returns a payment', async () => {
    const { token } = await newHousehold();
    const ai = fakeAi(() => responseWith(JSON.stringify(atlasReading)));
    const r = await call('POST', '/bot/read', { token, ai, body: { image: IMAGE } });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({
      kind: 'payment',
      amount: 1560000,
      amountCheck: false,
      payee: 'Atlas Visa Services',
      date: '2026-12-24',
      dateCheck: false,
      mode: 'upi',
      modeCheck: false,
    });
    expect(ai.calls).toHaveLength(1);
    const sent = ai.calls[0];
    expect(sent.url).toBe('https://fake-openai.test/v1/responses');
    expect(sent.headers.authorization).toBe('Bearer test-key-not-real');
    const body = JSON.stringify(sent.body);
    expect(body).toContain(IMAGE);
    expect(body).toContain(JSON.stringify(RECEIPT_PROMPT).slice(1, 40));
    expect(sent.body).toMatchObject({ model: 'test-model', store: false, text: { format: { type: 'json_schema', strict: true } } });
    expect(body).not.toMatch(/Sharma|Sunita|Rahul/);
  });

  test('a reply that isn’t JSON → unreadable (200), and only a reason is logged', async () => {
    const { token } = await newHousehold();
    const r = await call('POST', '/bot/read', { token, ai: fakeAi(() => responseWith('I think it says fifteen thousand')), body: { image: IMAGE } });
    expect(r).toEqual({ status: 200, body: { kind: 'unreadable' } });
    expect(log).toHaveBeenCalledWith('Sen bot read failed', 'bad json');
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/fifteen|base64/);
  });

  test('OpenAI failing (a fetch that throws, an error status, a timeout) → error, not the picture’s fault', async () => {
    const { token } = await newHousehold();
    const thrown = fakeAi(() => {
      throw new TypeError('network down');
    });
    expect((await call('POST', '/bot/read', { token, ai: thrown, body: { image: IMAGE } })).body).toEqual({ kind: 'error' });
    expect(log).toHaveBeenLastCalledWith('Sen bot read failed', 'network');
    const status = fakeAi(() => new Response('{}', { status: 500 }));
    expect(await call('POST', '/bot/read', { token, ai: status, body: { image: IMAGE } })).toEqual({ status: 200, body: { kind: 'error' } });
    expect(log).toHaveBeenLastCalledWith('Sen bot read failed', 'status 500');
    const slow = fakeAi(() => responseWith('{}'));
    // Never answers; only the server's own timeout (200 ms here) ends it.
    slow.fetch = ((_url: string, init?: RequestInit) =>
      new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))) as typeof fetch;
    expect((await call('POST', '/bot/read', { token, ai: slow, body: { image: IMAGE } })).body).toEqual({ kind: 'error' });
    expect(log).toHaveBeenLastCalledWith('Sen bot read failed', 'timeout');
    const badKey = fakeAi(() => new Response('{"error":{"message":"bad key"}}', { status: 401 }));
    expect((await call('POST', '/bot/read', { token, ai: badKey, body: { image: IMAGE } })).body).toEqual({ kind: 'error' });
  });

  test('a refusal, or an answer with no output → unreadable', async () => {
    const { token } = await newHousehold();
    const refusal = fakeAi(
      () => new Response(JSON.stringify({ status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'no' }] }] }), { status: 200 }),
    );
    expect((await call('POST', '/bot/read', { token, ai: refusal, body: { image: IMAGE } })).body).toEqual({ kind: 'unreadable' });
    expect(log).toHaveBeenLastCalledWith('Sen bot read failed', 'refusal');
    const empty = fakeAi(() => new Response(JSON.stringify({ status: 'completed', output: [] }), { status: 200 }));
    expect((await call('POST', '/bot/read', { token, ai: empty, body: { image: IMAGE } })).body).toEqual({ kind: 'unreadable' });
  });

  test('no key → unavailable (200), and nothing is sent anywhere', async () => {
    const { token } = await newHousehold();
    expect(await call('POST', '/bot/read', { token, body: { image: IMAGE } })).toEqual({ status: 200, body: { kind: 'unavailable' } });
  });

  test('a 4 MB body → 413; other routes still stop at 64 KB', async () => {
    const { token } = await newHousehold();
    const big = `data:image/jpeg;base64,${'A'.repeat(4 * 1024 * 1024)}`;
    expect((await call('POST', '/bot/read', { token, ai: fakeAi(() => responseWith('{}')), body: { image: big } })).status).toBe(413);
    const twoHundredK = `data:image/jpeg;base64,${'A'.repeat(200 * 1024)}`;
    const ok = fakeAi(() => responseWith(JSON.stringify(atlasReading)));
    expect((await call('POST', '/bot/read', { token, ai: ok, body: { image: twoHundredK } })).status).toBe(200);
    expect((await call('POST', '/categories', { token, raw: JSON.stringify({ name: 'x'.repeat(70 * 1024) }) })).status).toBe(413);
  });

  test('something that isn’t a picture → 400', async () => {
    const { token } = await newHousehold();
    expect((await call('POST', '/bot/read', { token, body: { image: 'hello' } })).status).toBe(400);
  });

  test('needs a joined phone', async () => {
    expect((await call('POST', '/bot/read', { body: { image: IMAGE } })).status).toBe(401);
  });
});

describe('POST /api/entries/batch', () => {
  test('5 valid entries → 5 saved', async () => {
    const { token, snapshot } = await newHousehold();
    const entries = [0, 1, 2, 3, 4].map((i) => spend(snapshot, i));
    const r = await call('POST', '/entries/batch', { token, body: { entries } });
    expect(r.status).toBe(200);
    expect(r.body.entries).toHaveLength(5);
    const state = await call('GET', '/state', { token });
    expect(state.body.entries.map((e: Entry) => e.id).sort()).toEqual(['b0', 'b1', 'b2', 'b3', 'b4']);
  });

  test('4 valid + 1 invalid → 400 and nothing saved', async () => {
    const { token, snapshot } = await newHousehold();
    const entries = [0, 1, 2, 3].map((i) => spend(snapshot, i));
    entries.push(spend(snapshot, 4, { cat: 'no-such-category' }));
    const r = await call('POST', '/entries/batch', { token, body: { entries } });
    expect(r.status).toBe(400);
    expect(r.body.error).toBe('Pick a category.');
    expect((await call('GET', '/state', { token })).body.entries).toHaveLength(0);
  });

  test('a future date in the batch → 400, nothing saved', async () => {
    const { token, snapshot } = await newHousehold();
    const r = await call('POST', '/entries/batch', { token, body: { entries: [spend(snapshot, 0), spend(snapshot, 1, { date: '2027-01-03' })] } });
    expect(r.status).toBe(400);
    expect((await call('GET', '/state', { token })).body.entries).toHaveLength(0);
  });

  test('0 or 31 entries → 400', async () => {
    const { token, snapshot } = await newHousehold();
    expect((await call('POST', '/entries/batch', { token, body: { entries: [] } })).status).toBe(400);
    const many = Array.from({ length: 31 }, (_, i) => spend(snapshot, i, { amount: 100 }));
    expect((await call('POST', '/entries/batch', { token, body: { entries: many } })).status).toBe(400);
  });

  test('a signed-out phone → 401', async () => {
    const { snapshot } = await newHousehold();
    expect((await call('POST', '/entries/batch', { token: 'nope', body: { entries: [spend(snapshot, 0)] } })).status).toBe(401);
  });
});

describe('over real HTTP to a fake OpenAI server', () => {
  let server: Server;
  let bodies: string[] = [];
  beforeAll(async () => {
    server = createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        bodies.push(`${req.method} ${req.url} ${req.headers.authorization} ${body}`);
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(
          JSON.stringify({
            status: 'completed',
            output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(atlasReading) }] }],
          }),
        );
      });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));
  beforeEach(() => {
    bodies = [];
  });

  test('the env config and global fetch reach {OPENAI_BASE_URL}/responses and read the payment', async () => {
    const { token } = await newHousehold();
    const { port } = server.address() as AddressInfo;
    const ai = aiConfigFromEnv({ OPENAI_API_KEY: 'test-key-not-real', OPENAI_BASE_URL: `http://127.0.0.1:${port}/v1` });
    const r = await call('POST', '/bot/read', { token, ai, body: { image: IMAGE } });
    expect(r.body).toMatchObject({ kind: 'payment', amount: 1560000, payee: 'Atlas Visa Services' });
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatch(/^POST \/v1\/responses Bearer test-key-not-real /);
    expect(bodies[0]).toContain(`"model":"${DEFAULT_OPENAI_MODEL}"`);
  });
});
