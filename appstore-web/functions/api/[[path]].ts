import {
  CfCacheStorage,
  DEFAULT_RENDER_ORIGIN,
  EdgeEnv,
  SnapshotRecord,
  buildUpstreamHeaders,
  callEdgeRpc,
  fetchWithTimeout,
} from '../../shared-edge/edge-cache';

interface PagesContext {
  request: Request;
  env: EdgeEnv;
  waitUntil(promise: Promise<unknown>): void;
}

const PUBLIC_GET_PATTERNS = [
  /^\/api\/applications$/i,
  /^\/api\/applications\/\d+$/i,
  /^\/api\/categories\/public$/i,
  /^\/api\/settings\/public$/i,
  /^\/api\/reviews$/i,
  /^\/api\/reviews\/application\/\d+\/breakdown$/i,
  /^\/api\/coffee\/settings$/i,
  /^\/api\/coffee\/donations$/i,
];

const FRESH_EDGE_TTL_MS = 60_000;
const MAX_SNAPSHOT_BYTES = 450_000;

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const reqUrl = new URL(request.url);
  const renderOrigin = (env.RENDER_ORIGIN || DEFAULT_RENDER_ORIGIN).replace(/\/+$/, '');
  const upstreamUrl = `${renderOrigin}${reqUrl.pathname}${reqUrl.search}`;

  const cacheable = isCacheablePublicGet(request, reqUrl);
  if (cacheable) {
    return handleCachedPublicGet(context, reqUrl, upstreamUrl);
  }

  // Forward mutating, admin, auth, and non-cached routes directly to Render
  const upstreamHeaders = buildUpstreamHeaders(request);
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const body = hasBody ? await request.arrayBuffer() : undefined;

  const liveRes = await fetch(upstreamUrl, {
    method: request.method,
    headers: upstreamHeaders,
    body,
  });

  if (
    hasBody &&
    liveRes.ok &&
    /^\/api\/(applications|categories|settings|telegram|reviews|coffee)/i.test(reqUrl.pathname)
  ) {
    context.waitUntil(invalidatePublicSnapshots(env, reqUrl.origin));
  }

  const outHeaders = new Headers(liveRes.headers);
  outHeaders.set('Cache-Control', 'no-store');
  outHeaders.set('X-Edge-Cache', 'BYPASS');
  return new Response(liveRes.body, { status: liveRes.status, headers: outHeaders });
}

function isCacheablePublicGet(request: Request, url: URL): boolean {
  if (request.method !== 'GET') return false;
  if (request.headers.get('authorization')) return false;
  if (url.searchParams.get('publicOnly')?.toLowerCase() === 'false') return false;
  return PUBLIC_GET_PATTERNS.some((re) => re.test(url.pathname));
}

async function handleCachedPublicGet(
  context: PagesContext,
  reqUrl: URL,
  upstreamUrl: string,
): Promise<Response> {
  const { request, env } = context;
  const cacheStorage = caches as unknown as CfCacheStorage;
  const edgeCache = cacheStorage.default;
  const cacheKeyUrl = `${reqUrl.origin}${reqUrl.pathname}${reqUrl.search}`;
  const cacheReq = new Request(cacheKeyUrl, { method: 'GET' });
  const rpcKey = `${reqUrl.pathname}${reqUrl.search}`;

  const cached = await edgeCache.match(cacheReq);
  if (cached) {
    const cachedAt = Number(cached.headers.get('X-Edge-Ts') || '0');
    const ageMs = Date.now() - cachedAt;
    if (ageMs < FRESH_EDGE_TTL_MS) {
      return withCacheStatus(cached, 'HIT');
    }
    context.waitUntil(refreshLiveIntoCache(edgeCache, cacheReq, rpcKey, upstreamUrl, env, request));
    return withCacheStatus(cached, 'STALE-HIT');
  }

  // Try Render fast (2.5s) first; if asleep, serve Supabase snapshot in ~50ms & wake Render in background
  const fastUpstream = await fetchWithTimeout(
    upstreamUrl,
    { method: 'GET', headers: buildUpstreamHeaders(request) },
    2500,
  );

  if (fastUpstream && fastUpstream.ok) {
    const bodyText = await fastUpstream.text();
    const contentType = fastUpstream.headers.get('content-type') || 'application/json; charset=utf-8';
    const edgeResp = buildEdgeResponse(fastUpstream.status, contentType, bodyText, 'MISS-LIVE');
    context.waitUntil(persistCaches(edgeCache, cacheReq, rpcKey, fastUpstream.status, contentType, bodyText, env));
    return edgeResp;
  }

  // Render sleeping or slow -> wake it quietly in background while serving Supabase snapshot immediately
  context.waitUntil(refreshLiveIntoCache(edgeCache, cacheReq, rpcKey, upstreamUrl, env, request));

  const snapshot = await callEdgeRpc<SnapshotRecord>(env, 'edge_cache_get', { p_key: rpcKey }, 2500);
  if (snapshot?.found && snapshot.bodyText) {
    const contentType = snapshot.contentType || 'application/json; charset=utf-8';
    const status = snapshot.statusCode || 200;
    const edgeResp = buildEdgeResponse(status, contentType, snapshot.bodyText, 'SUPABASE-SNAPSHOT');
    context.waitUntil(edgeCache.put(cacheReq, buildCacheEntry(status, contentType, snapshot.bodyText, Date.now() - FRESH_EDGE_TTL_MS)));
    return edgeResp;
  }

  // First ever cold request for an uncached query string -> await Render wake cleanly
  const coldUpstream = await fetch(upstreamUrl, {
    method: 'GET',
    headers: buildUpstreamHeaders(request),
  });
  const coldText = await coldUpstream.text();
  const coldType = coldUpstream.headers.get('content-type') || 'application/json; charset=utf-8';
  if (coldUpstream.ok) {
    context.waitUntil(persistCaches(edgeCache, cacheReq, rpcKey, coldUpstream.status, coldType, coldText, env));
  }
  return buildEdgeResponse(coldUpstream.status, coldType, coldText, 'COLD-ORIGIN');
}

async function refreshLiveIntoCache(
  edgeCache: Cache,
  cacheReq: Request,
  rpcKey: string,
  upstreamUrl: string,
  env: EdgeEnv,
  incoming: Request,
): Promise<void> {
  const res = await fetchWithTimeout(
    upstreamUrl,
    { method: 'GET', headers: buildUpstreamHeaders(incoming) },
    60_000,
  );
  if (!res || !res.ok) return;
  const bodyText = await res.text();
  const contentType = res.headers.get('content-type') || 'application/json; charset=utf-8';
  await persistCaches(edgeCache, cacheReq, rpcKey, res.status, contentType, bodyText, env);
}

async function persistCaches(
  edgeCache: Cache,
  cacheReq: Request,
  rpcKey: string,
  status: number,
  contentType: string,
  bodyText: string,
  env: EdgeEnv,
): Promise<void> {
  await edgeCache.put(cacheReq, buildCacheEntry(status, contentType, bodyText, Date.now()));
  if (bodyText.length <= MAX_SNAPSHOT_BYTES) {
    await callEdgeRpc(env, 'edge_cache_set', {
      p_key: rpcKey,
      p_status: status,
      p_content_type: contentType,
      p_body: bodyText,
    });
  }
}

async function invalidatePublicSnapshots(env: EdgeEnv, origin: string): Promise<void> {
  const cacheStorage = caches as unknown as CfCacheStorage;
  const edgeCache = cacheStorage.default;
  const hotUrls = [
    `${origin}/api/applications`,
    `${origin}/api/categories/public`,
    `${origin}/api/settings/public`,
  ];
  await Promise.all([
    ...hotUrls.map((u) => edgeCache.delete(new Request(u, { method: 'GET' }))),
    callEdgeRpc(env, 'edge_cache_invalidate_prefix', { p_prefix: '/api/' }),
  ]);
}

function buildCacheEntry(status: number, contentType: string, bodyText: string, ts: number): Response {
  return new Response(bodyText, {
    status,
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=86400',
      'X-Edge-Ts': String(ts),
    },
  });
}

function buildEdgeResponse(status: number, contentType: string, bodyText: string, badge: string): Response {
  return new Response(bodyText, {
    status,
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache',
      'X-Edge-Cache': badge,
    },
  });
}

function withCacheStatus(cached: Response, badge: string): Response {
  const headers = new Headers(cached.headers);
  headers.delete('X-Edge-Ts');
  headers.set('Cache-Control', 'no-cache');
  headers.set('X-Edge-Cache', badge);
  return new Response(cached.body, { status: cached.status, headers });
}
