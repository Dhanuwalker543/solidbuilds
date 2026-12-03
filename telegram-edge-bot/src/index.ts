import { decryptSourceId, encryptSourceId, timingSafeEqual } from './crypto';

export interface Env {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SUPABASE_WORKER_SECRET: string;
}

interface TelegramConfig {
  botToken: string;
  botUsername: string;
  sourceGroupId: string;
  notifyInSourceGroup: boolean;
  webhookSecret: string;
  encryptionSecret: string;
}

interface DeliveryRecord {
  found: boolean;
  active: boolean;
  fileId?: string;
  fileName?: string;
  fileSizeBytes?: number;
  appName?: string | null;
  appVersion?: string | null;
  modTag?: string | null;
}

interface UpsertSourceResult {
  status: 'inserted' | 'updated';
  id: number;
  encryptedToken: string;
  botDeepLink: string;
  applicationId?: number | null;
  applicationName?: string | null;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/health')) {
      return jsonResponse({
        ok: true,
        service: 'solidbuilds-telegram-bot',
        runtime: 'cloudflare-worker',
        timestamp: new Date().toISOString(),
      });
    }

    if (request.method === 'POST' && (url.pathname === '/webhook' || url.pathname === '/api/telegram/webhook')) {
      return handleWebhook(request, env);
    }

    return jsonResponse({ ok: false, error: 'Not found' }, 404);
  },
};

async function handleWebhook(request: Request, env: Env): Promise<Response> {
  if (!env.SUPABASE_WORKER_SECRET) {
    return jsonResponse({ ok: false, error: 'Worker secret not configured' }, 500);
  }

  let cfg: TelegramConfig;
  try {
    cfg = await callSupabaseRpc<TelegramConfig>(env, 'tg_worker_get_config', {});
  } catch (err) {
    return jsonResponse({ ok: false, error: err instanceof Error ? err.message : 'Supabase RPC failed' }, 500);
  }

  if (cfg.webhookSecret) {
    const provided = request.headers.get('X-Telegram-Bot-Api-Secret-Token')?.trim() ?? '';
    if (!provided || !timingSafeEqual(provided, cfg.webhookSecret)) {
      return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
    }
  }

  let update: Record<string, unknown>;
  try {
    update = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400);
  }

  let errorMsg = '';
  try {
    errorMsg = (await processUpdate(update, cfg, env)) ?? '';
  } catch (err) {
    errorMsg = err instanceof Error ? err.message : String(err);
  }

  try {
    await callSupabaseRpc<null>(env, 'tg_worker_record_webhook', { p_error: errorMsg });
  } catch {
    // Do not fail webhook acknowledgement on telemetry update
  }

  return jsonResponse({ ok: true });
}

async function processUpdate(update: Record<string, unknown>, cfg: TelegramConfig, env: Env): Promise<string | void> {
  const msg = extractMessage(update);
  if (!msg) return;

  const chat = msg['chat'] as Record<string, unknown> | undefined;
  const chatId = typeof chat?.['id'] === 'number' ? chat['id'] : Number(chat?.['id']);
  if (!Number.isFinite(chatId)) return;

  const chatType = String(chat?.['type'] ?? '').toLowerCase();
  const messageId = typeof msg['message_id'] === 'number' ? msg['message_id'] : 0;

  // 1. Utility command /id or /chatid helps admins copy the exact -100... chat ID right inside Telegram
  const msgText = typeof msg['text'] === 'string' ? msg['text'].trim() : '';
  if (/^\/(chatid|id)(?:@[a-z0-9_]+)?(?:\s|$)/i.test(msgText)) {
    if (cfg.botToken) {
      const hint =
        chatType === 'private'
          ? `Your Telegram Chat ID: ${chatId}\n\nTo set up your Source Group/Channel, add this bot as Admin there and send /id inside that group or channel.`
          : `Source Group / Channel Chat ID:\n${chatId}\n\nPaste this ID into Admin -> Telegram Vault -> Source Group / Channel Chat ID and save.`;
      await sendTelegramMessage(cfg.botToken, chatId, hint, messageId > 0 ? messageId : undefined);
    }
    return;
  }

  // 2. User sent /start <encrypted_token> in private chat
  if (chatType === 'private' && msgText.toLowerCase().startsWith('/start')) {
    await handleStartCommand(chatId, msgText, cfg, env);
    return;
  }

  // 3. Capture files uploaded to configured Source Group / Channel
  const media = extractMediaFile(msg, messageId);
  const sourceGroup = cfg.sourceGroupId?.trim();
  if (!sourceGroup) {
    if (media && cfg.botToken && chatType !== 'private') {
      await sendTelegramMessage(
        cfg.botToken,
        chatId,
        `Source Group ID is not set in SolidBuilds Admin yet.\n\nCopy this Chat ID into Admin -> Telegram Vault -> Source Group / Channel Chat ID:\n${chatId}`,
        messageId > 0 ? messageId : undefined,
      );
      return `Ignored file "${media.fileName}" from chat ${chatId}: SourceGroupId is unset.`;
    }
    return;
  }
  if (String(chatId) !== sourceGroup) {
    if (media && chatType !== 'private') {
      return `Ignored file "${media.fileName}" from chat ${chatId}: configured SourceGroupId is ${sourceGroup}.`;
    }
    return;
  }
  if (!media) return;

  const caption = typeof msg['caption'] === 'string' ? msg['caption'].slice(0, 1000) : null;
  const uploadedBy = extractUploaderName(msg, chat);
  const cleanBotUser = cleanUsername(cfg.botUsername);

  const upserted = await callSupabaseRpc<UpsertSourceResult>(env, 'tg_worker_upsert_source_file', {
    p_chat_id: chatId,
    p_message_id: messageId,
    p_file_id: media.fileId,
    p_file_unique_id: media.uniqueId,
    p_file_name: media.fileName,
    p_mime_type: media.mimeType,
    p_file_size: media.fileSize,
    p_caption: caption,
    p_uploaded_by: uploadedBy,
    p_bot_username: cleanBotUser,
  });

  if (upserted.status === 'inserted' && upserted.id > 0) {
    const token = await encryptSourceId(upserted.id, cfg.encryptionSecret);
    const deepLink = buildDeepLink(cleanBotUser, token);
    await callSupabaseRpc(env, 'tg_worker_finalize_source_token', {
      p_id: upserted.id,
      p_encrypted_token: token,
      p_bot_deep_link: deepLink,
    });

    if (cfg.notifyInSourceGroup && cfg.botToken && deepLink) {
      const reply = upserted.applicationId && upserted.applicationName
        ? `SolidBuilds Vault #${upserted.id} saved & linked to ${upserted.applicationName} (#${upserted.applicationId})\nLink: ${deepLink}`
        : `SolidBuilds Vault #${upserted.id} saved: ${media.fileName}\nLink: ${deepLink}`;
      await sendTelegramMessage(cfg.botToken, chatId, reply, messageId > 0 ? messageId : undefined);
    }
  }
}

async function handleStartCommand(chatId: number, text: string, cfg: TelegramConfig, env: Env): Promise<void> {
  if (!cfg.botToken) return;

  const spaceIdx = text.indexOf(' ');
  const payload = spaceIdx >= 0 ? text.slice(spaceIdx + 1).trim() : '';

  if (!payload) {
    await sendTelegramMessage(
      cfg.botToken,
      chatId,
      'Welcome to the SolidBuilds Download Bot. Open a download link from the marketplace to fetch its application package.',
    );
    return;
  }

  const sourceFileId = await decryptSourceId(payload, cfg.encryptionSecret);
  if (!sourceFileId) {
    await sendTelegramMessage(
      cfg.botToken,
      chatId,
      'Invalid or corrupted download link. Please open a fresh link from SolidBuilds Marketplace.',
    );
    return;
  }

  const record = await callSupabaseRpc<DeliveryRecord>(env, 'tg_worker_deliver_file', {
    p_source_file_id: sourceFileId,
  });

  if (!record.found || !record.active || !record.fileId) {
    await sendTelegramMessage(cfg.botToken, chatId, 'This download link is no longer active or the file was removed.');
    return;
  }

  const captionLines: string[] = [];
  if (record.appName) {
    const modSuffix = record.modTag ? ` [${record.modTag}]` : '';
    captionLines.push(`${record.appName} v${record.appVersion ?? '1.0.0'}${modSuffix}`);
  }
  captionLines.push(`${record.fileName ?? 'package'} (${formatSize(record.fileSizeBytes ?? 0)})`);
  captionLines.push('Delivered via SolidBuilds Marketplace');

  const res = await callTelegramApi(cfg.botToken, 'sendDocument', {
    chat_id: chatId,
    document: record.fileId,
    caption: captionLines.join('\n'),
  });

  if (!res.ok) {
    await sendTelegramMessage(
      cfg.botToken,
      chatId,
      `Unable to deliver package right now: ${res.description ?? 'Telegram error'}.`,
    );
  }
}

async function callSupabaseRpc<T = unknown>(
  env: Env,
  fnName: string,
  params: Record<string, unknown>,
): Promise<T> {
  const endpoint = `${env.SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/rpc/${fnName}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      apikey: env.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${env.SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_auth: env.SUPABASE_WORKER_SECRET, ...params }),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Supabase RPC ${fnName} failed (${res.status}): ${text}`);
  }
  return text ? (JSON.parse(text) as T) : (null as T);
}

async function callTelegramApi(
  botToken: string,
  method: string,
  body: Record<string, unknown>,
): Promise<{ ok: boolean; description?: string }> {
  const res = await fetch(`https://api.telegram.org/bot${botToken.trim()}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return (await res.json()) as { ok: boolean; description?: string };
}

async function sendTelegramMessage(
  botToken: string,
  chatId: number,
  text: string,
  replyToMessageId?: number,
): Promise<void> {
  const body: Record<string, unknown> = {
    chat_id: chatId,
    text,
    disable_web_page_preview: true,
  };
  if (replyToMessageId) body['reply_to_message_id'] = replyToMessageId;
  await callTelegramApi(botToken, 'sendMessage', body);
}

function extractMessage(update: Record<string, unknown>): Record<string, unknown> | null {
  for (const key of ['message', 'channel_post', 'edited_message', 'edited_channel_post']) {
    const val = update[key];
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      return val as Record<string, unknown>;
    }
  }
  return null;
}

function extractMediaFile(
  msg: Record<string, unknown>,
  messageId: number,
): { fileId: string; uniqueId: string; fileName: string; mimeType: string | null; fileSize: number } | null {
  for (const kind of ['document', 'video', 'audio']) {
    const doc = msg[kind] as Record<string, unknown> | undefined;
    if (doc && typeof doc === 'object') {
      const fileId = typeof doc['file_id'] === 'string' ? doc['file_id'] : '';
      const uniqueId = typeof doc['file_unique_id'] === 'string' ? doc['file_unique_id'] : '';
      if (!fileId || !uniqueId) continue;

      let fileName = typeof doc['file_name'] === 'string' ? doc['file_name'].trim() : '';
      if (!fileName) {
        const ext = kind === 'video' ? '.mp4' : kind === 'audio' ? '.mp3' : '.bin';
        fileName = `telegram-${kind}-${uniqueId.slice(0, 8) || messageId}${ext}`;
      }
      const mimeType = typeof doc['mime_type'] === 'string' ? doc['mime_type'] : null;
      const fileSize = typeof doc['file_size'] === 'number' ? doc['file_size'] : 0;
      return { fileId, uniqueId, fileName, mimeType, fileSize };
    }
  }
  return null;
}

function extractUploaderName(msg: Record<string, unknown>, chat?: Record<string, unknown>): string {
  const from = msg['from'] as Record<string, unknown> | undefined;
  if (from) {
    if (typeof from['username'] === 'string' && from['username'].trim()) {
      return `@${from['username'].trim()}`;
    }
    const combined = `${from['first_name'] ?? ''} ${from['last_name'] ?? ''}`.trim();
    if (combined) return combined;
  }
  if (typeof chat?.['title'] === 'string' && chat['title'].trim()) {
    return chat['title'].trim();
  }
  return 'Source Group';
}

function cleanUsername(username?: string): string {
  return (username ?? '').trim().replace(/^@+/, '');
}

function buildDeepLink(cleanUser: string, token: string): string {
  return cleanUser && token ? `https://t.me/${cleanUser}?start=${token}` : '';
}

function formatSize(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}
