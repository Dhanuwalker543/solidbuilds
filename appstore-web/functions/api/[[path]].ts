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
  /^\/api\/settings$/i,
  /^\/api\/coffee$/i,
  /^\/api\/reviews$/i,
  /^\/api\/reviews\/application\/\d+\/breakdown$/i,
];

const FRESH_EDGE_TTL_MS = 60_000;
const RENDER_RACE_MS = 800;
const MAX_SNAPSHOT_BYTES = 450_000;

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const reqUrl = new URL(request.url);
  const renderOrigin = (env.RENDER_ORIGIN || DEFAULT_RENDER_ORIGIN).replace(/\/+$/, '');
  const upstreamUrl = `${renderOrigin}${reqUrl.pathname}${reqUrl.search}`;

  if (isCacheablePublicGet(request, reqUrl)) {
    return handleCachedPublicGet(context, reqUrl, upstreamUrl);
  }

  // Never stall page load waiting for background visit analytics if Render sleeps
  if (request.method === 'POST' && /^\/api\/analytics\/track-visit$/i.test(reqUrl.pathname)) {
    const body = await request.arrayBuffer();
    const headers = buildUpstreamHeaders(request);
    const fast = await fetchWithTimeout(upstreamUrl, { method: 'POST', headers, body }, RENDER_RACE_MS);
    if (fast) {
      const outHeaders = new Headers(fast.headers);
      outHeaders.set('Cache-Control', 'no-store');
      outHeaders.set('X-Edge-Cache', 'TRACK-LIVE');
      return new Response(fast.body, { status: fast.status, headers: outHeaders });
    }
    context.waitUntil(fetchWithTimeout(upstreamUrl, { method: 'POST', headers, body }, 55_000));
    return buildEdgeResponse(200, 'application/json; charset=utf-8', '{"success":true,"message":"Visit recorded."}', 'TRACK-ASYNC');
  }

  // Accelerate storefront download clicks when Render is asleep via direct Supabase RPC
  const dlMatch = request.method === 'POST' ? /^\/api\/applications\/(\d+)\/download$/i.exec(reqUrl.pathname) : null;
  if (dlMatch) {
    const body = await request.arrayBuffer();
    const headers = buildUpstreamHeaders(request);
    const fast = await fetchWithTimeout(upstreamUrl, { method: 'POST', headers, body }, 1500);
    if (fast && fast.status < 500) {
      const outHeaders = new Headers(fast.headers);
      outHeaders.set('Cache-Control', 'no-store');
      outHeaders.set('X-Edge-Cache', 'DL-LIVE');
      return new Response(fast.body, { status: fast.status, headers: outHeaders });
    }
    const appId = Number(dlMatch[1]);
    const pgDl = await callEdgeRpc<{ found: boolean; body?: unknown }>(
      env,
      'edge_store_record_download',
      {
        p_app_id: appId,
        p_platform: reqUrl.searchParams.get('platform') ?? '',
        p_ip: request.headers.get('cf-connecting-ip') ?? '',
        p_ua: request.headers.get('user-agent') ?? '',
      },
      3000,
    );
    if (pgDl?.found && pgDl.body) {
      context.waitUntil(fetchWithTimeout(`${renderOrigin}/api/categories/public`, { method: 'GET' }, 55_000));
      return buildEdgeResponse(200, 'application/json; charset=utf-8', JSON.stringify(pgDl.body), 'DL-EDGE-PG');
    }
    const coldDl = await fetch(upstreamUrl, { method: 'POST', headers, body });
    const outHeaders = new Headers(coldDl.headers);
    outHeaders.set('Cache-Control', 'no-store');
    return new Response(coldDl.body, { status: coldDl.status, headers: outHeaders });
  }

  // Forward mutating, admin, and auth routes directly to Render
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
  if (url.searchParams.get('publicOnly')?.toLowerCase() === 'false') return false;
  if (/^\/api\/reviews$/i.test(url.pathname)) {
    if (url.searchParams.get('reportedOnly')?.toLowerCase() === 'true') return false;
    const status = url.searchParams.get('status');
    if (status && status.toLowerCase() !== 'approved') return false;
    if (url.searchParams.get('search')) return false;
  }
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

  // Strip Authorization for public GETs so signed-in storefront visits hit fast shared reads too
  const publicHeaders = buildUpstreamHeaders(request);
  publicHeaders.delete('authorization');

  const fastUpstream = await fetchWithTimeout(
    upstreamUrl,
    { method: 'GET', headers: publicHeaders },
    RENDER_RACE_MS,
  );

  if (fastUpstream && fastUpstream.ok) {
    const bodyText = await fastUpstream.text();
    const contentType = fastUpstream.headers.get('content-type') || 'application/json; charset=utf-8';
    const edgeResp = buildEdgeResponse(fastUpstream.status, contentType, bodyText, 'MISS-LIVE');
    context.waitUntil(persistCaches(edgeCache, cacheReq, rpcKey, fastUpstream.status, contentType, bodyText, env));
    return edgeResp;
  }

  // Render sleeping or slow -> wake Render quietly in background while serving direct Postgres RPC immediately (~50ms)
  context.waitUntil(refreshLiveIntoCache(edgeCache, cacheReq, rpcKey, upstreamUrl, env, request));

  const pgFallback = await queryDirectSupabaseStorefront(env, reqUrl);
  if (pgFallback) {
    const edgeResp = buildEdgeResponse(pgFallback.status, 'application/json; charset=utf-8', pgFallback.bodyText, 'EDGE-PG');
    if (pgFallback.status === 200) {
      context.waitUntil(edgeCache.put(cacheReq, buildCacheEntry(200, 'application/json; charset=utf-8', pgFallback.bodyText, Date.now())));
    }
    return edgeResp;
  }

  const snapshot = await callEdgeRpc<SnapshotRecord>(env, 'edge_cache_get', { p_key: rpcKey }, 2500);
  if (snapshot?.found && snapshot.bodyText) {
    const contentType = snapshot.contentType || 'application/json; charset=utf-8';
    const status = snapshot.statusCode || 200;
    const edgeResp = buildEdgeResponse(status, contentType, snapshot.bodyText, 'SUPABASE-SNAPSHOT');
    context.waitUntil(edgeCache.put(cacheReq, buildCacheEntry(status, contentType, snapshot.bodyText, Date.now() - FRESH_EDGE_TTL_MS)));
    return edgeResp;
  }

  // Last resort if RPCs are not yet initialized on a fresh DB
  const coldUpstream = await fetch(upstreamUrl, { method: 'GET', headers: publicHeaders });
  const coldText = await coldUpstream.text();
  const coldType = coldUpstream.headers.get('content-type') || 'application/json; charset=utf-8';
  if (coldUpstream.ok) {
    context.waitUntil(persistCaches(edgeCache, cacheReq, rpcKey, coldUpstream.status, coldType, coldText, env));
  }
  return buildEdgeResponse(coldUpstream.status, coldType, coldText, 'COLD-ORIGIN');
}

async function queryDirectSupabaseStorefront(
  env: EdgeEnv,
  url: URL,
): Promise<{ status: number; bodyText: string } | null> {
  const path = url.pathname.toLowerCase();

  if (path === '/api/applications') {
    const queryObj: Record<string, string> = {};
    url.searchParams.forEach((v, k) => {
      queryObj[k] = v;
    });
    const payload = await callEdgeRpc<unknown>(env, 'edge_store_applications', { p_query: queryObj }, 3500);
    return payload ? { status: 200, bodyText: JSON.stringify(payload) } : null;
  }

  const detailMatch = /^\/api\/applications\/(\d+)$/i.exec(path);
  if (detailMatch) {
    const res = await callEdgeRpc<{ found: boolean; body?: unknown }>(
      env,
      'edge_store_application_detail',
      { p_id: Number(detailMatch[1]) },
      3500,
    );
    if (!res) return null;
    if (!res.found) {
      return { status: 404, bodyText: JSON.stringify({ success: false, message: 'Application not found.' }) };
    }
    return { status: 200, bodyText: JSON.stringify(res.body) };
  }

  if (path === '/api/categories/public') {
    const payload = await callEdgeRpc<unknown>(env, 'edge_store_categories', {}, 3000);
    return payload ? { status: 200, bodyText: JSON.stringify(payload) } : null;
  }

  if (path === '/api/settings') {
    const payload = await callEdgeRpc<unknown>(env, 'edge_store_settings', {}, 3000);
    return payload ? { status: 200, bodyText: JSON.stringify(payload) } : null;
  }

  if (path === '/api/coffee') {
    const payload = await callEdgeRpc<unknown>(env, 'edge_store_coffee', {}, 3000);
    return payload ? { status: 200, bodyText: JSON.stringify(payload) } : null;
  }

  if (path === '/api/reviews') {
    const appIdRaw = url.searchParams.get('applicationId');
    const payload = await callEdgeRpc<unknown>(
      env,
      'edge_store_reviews',
      {
        p_app_id: appIdRaw ? Number(appIdRaw) : null,
        p_page: Number(url.searchParams.get('page') || '1'),
        p_page_size: Number(url.searchParams.get('pageSize') || '10'),
      },
      3000,
    );
    return payload ? { status: 200, bodyText: JSON.stringify(payload) } : null;
  }

  const bdMatch = /^\/api\/reviews\/application\/(\d+)\/breakdown$/i.exec(path);
  if (bdMatch) {
    const res = await callEdgeRpc<{ found: boolean; body?: unknown }>(
      env,
      'edge_store_rating_breakdown',
      { p_app_id: Number(bdMatch[1]) },
      3000,
    );
    if (!res) return null;
    if (!res.found) {
      return { status: 404, bodyText: JSON.stringify({ success: false, message: 'Application not found.' }) };
    }
    return { status: 200, bodyText: JSON.stringify(res.body) };
  }

  return null;
}

async function refreshLiveIntoCache(
  edgeCache: Cache,
  cacheReq: Request,
  rpcKey: string,
  upstreamUrl: string,
  env: EdgeEnv,
  incoming: Request,
): Promise<void> {
  const headers = buildUpstreamHeaders(incoming);
  headers.delete('authorization');
  const res = await fetchWithTimeout(upstreamUrl, { method: 'GET', headers }, 60_000);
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
    `${origin}/api/settings`,
    `${origin}/api/coffee`,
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
