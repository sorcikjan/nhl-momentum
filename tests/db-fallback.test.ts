import { beforeEach, describe, expect, it, vi } from 'vitest';

const blobs = new Map<string, unknown>();
vi.mock('@netlify/blobs', () => ({
  getStore: () => ({
    get: async (k: string) => blobs.get(k) ?? null,
    set: async (k: string, v: unknown) => { blobs.set(k, v); },
    setJSON: async (k: string, v: unknown) => { blobs.set(k, v); },
    delete: async (k: string) => { blobs.delete(k); },
    list: async ({ prefix }: { prefix: string }) => ({ blobs: [...blobs.keys()].filter(k => k.startsWith(prefix)).map(key => ({ key })) }),
  }),
}));
let tags: string[] | undefined = ['_N_T_/layout', '_N_T_/players/[id]/[slug]/page', '_N_T_/players/9/connor-mcdavid'];
vi.mock('next/dist/server/app-render/work-unit-async-storage.external', () => ({
  workUnitAsyncStorage: { getStore: () => (tags ? { implicitTags: { tags } } : undefined) },
}));
let route: string | undefined = '/players/[id]/[slug]';
vi.mock('next/dist/server/app-render/work-async-storage.external', () => ({
  workAsyncStorage: { getStore: () => (route ? { route } : undefined) },
}));
vi.mock('next/server', () => ({ after: () => { throw new Error('outside request'); } }));

const URL_ = 'https://x.supabase.co/rest/v1/players?select=id&limit=1';
const ok = (body: string) => new Response(body, { status: 200, headers: { 'content-type': 'application/json' } });
const flush = () => new Promise(r => setTimeout(r, 0));

describe('fetchWithFallback', () => {
  beforeEach(() => { vi.resetModules(); blobs.clear(); route = '/players/[id]/[slug]'; });

  it('saves a good answer and serves it, however old, when the database fails', async () => {
    const { fetchWithFallback, databaseDown, bumpGeneration } = await import('@/lib/db-fallback');
    await fetchWithFallback(URL_, {}, async () => ok('[{"id":1}]'));
    await flush();
    await bumpGeneration();
    const res = await fetchWithFallback(URL_, {}, async () => { throw new Error('timeout'); });
    expect(await res.json()).toEqual([{ id: 1 }]);
    expect(res.headers.get('x-db-fallback')).toBe('1');
    expect(databaseDown()).toBe(true);
  });

  it('skips the database while it is down (no wait per query)', async () => {
    const { fetchWithFallback, markDatabaseDown } = await import('@/lib/db-fallback');
    markDatabaseDown();
    const doFetch = vi.fn(async () => ok('[]'));
    const res = await fetchWithFallback(URL_, {}, doFetch);
    expect(doFetch).not.toHaveBeenCalled();
    expect(res.status).toBe(503);
  });

  it('serves the saved answer on a 5xx from the gateway', async () => {
    const { fetchWithFallback, bumpGeneration } = await import('@/lib/db-fallback');
    await fetchWithFallback(URL_, {}, async () => ok('[{"id":2}]'));
    await flush();
    await bumpGeneration();
    const res = await fetchWithFallback(URL_, {}, async () => new Response('', { status: 503 }));
    expect(await res.json()).toEqual([{ id: 2 }]);
  });

  it('never answers pipeline routes or writes from saved data', async () => {
    const { fetchWithFallback } = await import('@/lib/db-fallback');
    await fetchWithFallback(URL_, {}, async () => ok('[{"id":3}]'));
    await flush();
    const fail = async () => { throw new Error('timeout'); };
    route = '/api/ingest/metrics';
    await expect(fetchWithFallback(URL_, {}, fail)).rejects.toThrow('timeout');
    route = undefined; // background functions: outside Next.js
    await expect(fetchWithFallback(URL_, {}, fail)).rejects.toThrow('timeout');
    route = '/players/[id]/[slug]';
    await expect(fetchWithFallback(URL_, { method: 'POST' }, fail)).rejects.toThrow('timeout');
  });

  it('keys queries by shape: exact timestamps collapse, dates do not', async () => {
    const { fallbackKey } = await import('@/lib/db-fallback');
    const at = (t: string) => fallbackKey(`https://x.supabase.co/rest/v1/soft_signals?fetched_at=gte.${t}`);
    expect(at('2026-10-23T10:01:56.123Z')).toBe(at('2026-10-23T11:42:07.900Z'));
    expect(fallbackKey('https://x.supabase.co/rest/v1/games?game_date=eq.2026-10-22'))
      .not.toBe(fallbackKey('https://x.supabase.co/rest/v1/games?game_date=eq.2026-10-23'));
    expect(at('2026-10-23T10:01:56Z').startsWith('soft_signals/')).toBe(true);
  });
});

describe('fresh saved answers spare the database', () => {
  beforeEach(() => { vi.resetModules(); blobs.clear(); route = '/players/[id]/[slug]'; });

  it('answers from the saved copy while it is fresh, without asking the database', async () => {
    const { fetchWithFallback } = await import('@/lib/db-fallback');
    await fetchWithFallback(URL_, {}, async () => ok('[{"id":4}]'));
    await flush();
    const doFetch = vi.fn(async () => ok('[{"id":5}]'));
    const res = await fetchWithFallback(URL_, {}, doFetch);
    expect(doFetch).not.toHaveBeenCalled();
    expect(await res.json()).toEqual([{ id: 4 }]);
    expect(res.headers.get('x-db-cache')).toBe('1');
  });

  it('after a deploy, a copy hours old but newer than the last pipeline write still spares the database', async () => {
    const { fetchWithFallback, fallbackKey, bumpGeneration } = await import('@/lib/db-fallback');
    await bumpGeneration();                          // the 08:00 run wrote
    await new Promise(r => setTimeout(r, 2));
    await fetchWithFallback(URL_, {}, async () => ok('[{"id":4}]'));
    await flush();
    const key = fallbackKey(URL_);
    blobs.set(key, { ...(blobs.get(key) as object), at: Date.now() - 7 * 3_600_000 + 60_000 });
    blobs.set('meta/generation', new Date(Date.now() - 7 * 3_600_000).toISOString());
    vi.resetModules();                               // the deploy: a fresh instance
    const fresh = await import('@/lib/db-fallback');
    const doFetch = vi.fn(async () => ok('[{"id":5}]'));
    const res = await fresh.fetchWithFallback(URL_, {}, doFetch);
    expect(doFetch).not.toHaveBeenCalled();
    expect(await res.json()).toEqual([{ id: 4 }]);
  });

  it('asks the database again once the pipeline wrote (new generation)', async () => {
    const { fetchWithFallback, bumpGeneration } = await import('@/lib/db-fallback');
    await fetchWithFallback(URL_, {}, async () => ok('[{"id":4}]'));
    await flush();
    await new Promise(r => setTimeout(r, 2));
    await bumpGeneration();
    const res = await fetchWithFallback(URL_, {}, async () => ok('[{"id":5}]'));
    expect(await res.json()).toEqual([{ id: 5 }]);
  });

  it('asks the database again after FRESH_MS, and for copies saved without a time', async () => {
    const { fetchWithFallback, fallbackKey, FRESH_MS } = await import('@/lib/db-fallback');
    await fetchWithFallback(URL_, {}, async () => ok('[{"id":4}]'));
    await flush();
    const key = fallbackKey(URL_);
    const saved = blobs.get(key) as { at: number };
    blobs.set(key, { ...saved, at: Date.now() - FRESH_MS - 1 });
    const doFetch = vi.fn(async () => ok('[{"id":6}]'));
    expect(await (await fetchWithFallback(URL_, {}, doFetch)).json()).toEqual([{ id: 6 }]);
    await flush();
    blobs.set(key, { ...saved, at: undefined });
    await fetchWithFallback(URL_, {}, doFetch);
    expect(doFetch).toHaveBeenCalledTimes(2);
  });

  it('pipeline routes never read the saved copy, fresh or not', async () => {
    const { fetchWithFallback } = await import('@/lib/db-fallback');
    await fetchWithFallback(URL_, {}, async () => ok('[{"id":4}]'));
    await flush();
    route = '/api/ingest/metrics';
    const doFetch = vi.fn(async () => ok('[{"id":7}]'));
    expect(await (await fetchWithFallback(URL_, {}, doFetch)).json()).toEqual([{ id: 7 }]);
  });
});

describe('fallback store safety', () => {
  beforeEach(() => { vi.resetModules(); blobs.clear(); route = '/players/[id]/[slug]'; });

  it('a single failing statement (HTTP 500) does not switch off the database', async () => {
    const { fetchWithFallback, databaseDown } = await import('@/lib/db-fallback');
    const res = await fetchWithFallback(URL_, {}, async () => new Response('{}', { status: 500 }));
    expect(res.status).toBe(500);
    expect(databaseDown()).toBe(false);
  });
});

describe('healing pages cached while the database was down', () => {
  beforeEach(() => {
    vi.resetModules(); blobs.clear(); route = '/players/[id]/[slug]'; process.env.INGEST_API_KEY = 'k';
    tags = ['_N_T_/layout', '_N_T_/players/[id]/[slug]/page', '_N_T_/players/9/connor-mcdavid'];
  });

  const marks = () => [...blobs.entries()].filter(([k]) => k.startsWith('meta/degraded/')).map(([, v]) => v as { path: string; at: string });
  const age = () => { for (const [k, v] of blobs) if (k.startsWith('meta/degraded/')) blobs.set(k, { ...(v as object), at: new Date(Date.now() - 120_000).toISOString() }); };

  it('a fallback render marks its own page; recovery revalidates just that page once the mark is a minute old', async () => {
    const { fetchWithFallback, healDegradedPages, markDatabaseDown } = await import('@/lib/db-fallback');
    markDatabaseDown();
    await fetchWithFallback(URL_, {}, async () => ok('[]'));
    await flush();
    expect(marks().map(m => m.path)).toEqual(['/players/9/connor-mcdavid']);

    const calls: { url: string; body: unknown }[] = [];
    vi.stubGlobal('fetch', async (u: string, init: RequestInit) => { calls.push({ url: u, body: JSON.parse(String(init.body)) }); return new Response('{}'); });
    healDegradedPages();                       // mark too young: nothing yet
    await new Promise(r => setTimeout(r, 10));
    expect(calls).toEqual([]);

    vi.resetModules();                         // a new minute / instance
    age();
    const again = await import('@/lib/db-fallback');
    again.healDegradedPages();
    await new Promise(r => setTimeout(r, 10));
    expect(calls).toEqual([{ url: expect.stringMatching(/\/api\/revalidate$/), body: { paths: ['/players/9/connor-mcdavid'] } }]);
    expect(marks()).toEqual([]);
    vi.unstubAllGlobals();
  });

  it('a render it cannot name, or an old-style mark, heals the summary pages — never the whole site', async () => {
    tags = undefined;
    const { fetchWithFallback, markDatabaseDown } = await import('@/lib/db-fallback');
    markDatabaseDown();
    await fetchWithFallback(URL_, {}, async () => ok('[]'));
    await flush();
    age();
    blobs.set('meta/degraded', new Date(Date.now() - 120_000).toISOString());
    const calls: unknown[] = [];
    vi.stubGlobal('fetch', async (_u: string, init: RequestInit) => { calls.push(JSON.parse(String(init.body))); return new Response('{}'); });
    vi.resetModules();
    (await import('@/lib/db-fallback')).healDegradedPages();
    await new Promise(r => setTimeout(r, 10));
    expect(calls).toEqual([{ scope: 'summary', paths: [] }]);
    expect(blobs.has('meta/degraded')).toBe(false);
    vi.unstubAllGlobals();
  });
});

describe('renderedPath', () => {
  it('finds the concrete page among the implicit tags', async () => {
    const { renderedPath } = await import('@/lib/db-fallback');
    expect(renderedPath(['_N_T_/layout', '_N_T_/players/layout', '_N_T_/players/[id]/[slug]/page', '_N_T_/players/9/x'])).toBe('/players/9/x');
    expect(renderedPath(['_N_T_/layout', '_N_T_/page', '_N_T_/index'])).toBe('/');
    expect(renderedPath(['_N_T_/layout'])).toBeNull();
    expect(renderedPath(undefined)).toBeNull();
  });
});
