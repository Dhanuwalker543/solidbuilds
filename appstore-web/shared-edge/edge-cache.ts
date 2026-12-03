export interface EdgeEnv {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  EDGE_CACHE_SECRET?: string;
  RENDER_ORIGIN?: string;
}

export interface SnapshotRecord {
  found: boolean;
  statusCode?: number;
  contentType?: string;
  bodyText?: string;
}

export interface MediaAssetRecord {
  found: boolean;
  contentType?: string;
  base64Data?: string;
}

export interface CfCacheStorage {
  default: Cache;
}

export const DEFAULT_RENDER_ORIGIN = 'https://solidbuilds.onrender.com';

export function buildUpstreamHeaders(incoming: Request): Headers {
  const out = new Headers();
  for (const name of ['authorization', 'content-type', 'accept', 'x-client-signals', 'x-human-pass', 'user-agent']) {
    const val = incoming.headers.get(name);
    if (val) out.set(name, val);
  }
  const clientIp = incoming.headers.get('cf-connecting-ip') || incoming.headers.get('x-forwarded-for');
  if (clientIp) {
    out.set('x-forwarded-for', clientIp);
  }
  return out;
}

export async function callEdgeRpc<T>(
  env: EdgeEnv,
  fnName: string,
  params: Record<string, unknown>,
  timeoutMs = 2500,
): Promise<T | null> {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY || !env.EDGE_CACHE_SECRET) {
    return null;
  }
  const endpoint = `${env.SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/rpc/${fnName}`;
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apikey: env.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${env.SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_auth: env.EDGE_CACHE_SECRET, ...params }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const raw = await res.text();
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response | null> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    return null;
  }
}

export function decodeBase64Bytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}
