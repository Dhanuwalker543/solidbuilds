import {
  CfCacheStorage,
  DEFAULT_RENDER_ORIGIN,
  EdgeEnv,
  MediaAssetRecord,
  callEdgeRpc,
  decodeBase64Bytes,
  fetchWithTimeout,
} from '../../shared-edge/edge-cache';

interface PagesContext {
  request: Request;
  env: EdgeEnv;
  waitUntil(promise: Promise<unknown>): void;
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const reqUrl = new URL(request.url);
  const renderOrigin = (env.RENDER_ORIGIN || DEFAULT_RENDER_ORIGIN).replace(/\/+$/, '');
  const upstreamUrl = `${renderOrigin}${reqUrl.pathname}${reqUrl.search}`;

  // Only accelerate public /storage/Media/* via edge cache + StoredAssets fallback
  const mediaMatch = /^\/storage\/(Media\/.+)$/i.exec(reqUrl.pathname);
  if (!mediaMatch) {
    return fetch(upstreamUrl, { method: request.method });
  }

  const cacheStorage = caches as unknown as CfCacheStorage;
  const edgeCache = cacheStorage.default;
  const cacheReq = new Request(`${reqUrl.origin}${reqUrl.pathname}`, { method: 'GET' });
  const cached = await edgeCache.match(cacheReq);
  if (cached) {
    const headers = new Headers(cached.headers);
    headers.set('X-Edge-Cache', 'MEDIA-HIT');
    return new Response(cached.body, { status: cached.status, headers });
  }

  const fastUpstream = await fetchWithTimeout(upstreamUrl, { method: 'GET' }, 1200);
  if (fastUpstream && fastUpstream.ok) {
    const bytes = await fastUpstream.arrayBuffer();
    const contentType = fastUpstream.headers.get('content-type') || 'application/octet-stream';
    const cacheable = new Response(bytes, {
      status: 200,
      headers: { 'Content-Type': contentType, 'Cache-Control': 'public, max-age=86400' },
    });
    context.waitUntil(edgeCache.put(cacheReq, cacheable.clone()));
    const outHeaders = new Headers(cacheable.headers);
    outHeaders.set('X-Edge-Cache', 'MEDIA-LIVE');
    return new Response(bytes, { status: 200, headers: outHeaders });
  }

  // Fallback directly to StoredAssets in Supabase if Render is waking up
  const storageKey = decodeURIComponent(mediaMatch[1]);
  const asset = await callEdgeRpc<MediaAssetRecord>(env, 'edge_get_media_asset', { p_storage_path: storageKey }, 3500);
  if (asset?.found && asset.base64Data) {
    const raw = decodeBase64Bytes(asset.base64Data);
    const contentType = asset.contentType || 'application/octet-stream';
    const cacheable = new Response(raw as BodyInit, {
      status: 200,
      headers: { 'Content-Type': contentType, 'Cache-Control': 'public, max-age=86400' },
    });
    context.waitUntil(edgeCache.put(cacheReq, cacheable.clone()));
    const outHeaders = new Headers(cacheable.headers);
    outHeaders.set('X-Edge-Cache', 'MEDIA-SUPABASE');
    return new Response(raw as BodyInit, { status: 200, headers: outHeaders });
  }

  // Last resort wait for cold Render
  return fetch(upstreamUrl, { method: request.method });
}
