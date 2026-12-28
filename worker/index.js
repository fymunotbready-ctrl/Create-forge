// CreateForge backend: email + password auth + D1 database + R2 file storage.
// Runs on Freebuff Sites (Cloudflare Workers). Bundled to worker.js by scripts/build-worker.mjs.

const CATEGORIES = ['Art', 'Story', 'Game', 'Music', 'Video', 'Comic', 'Other'];
const COLORS = ['#7C5CFF', '#FF5C7A', '#00C2A8', '#F59E0B', '#3B82F6', '#EC4899', '#10B981', '#8B5CF6', '#F97316', '#06B6D4'];
const MAX_COVER = 8 * 1024 * 1024;
const MAX_FILE = 40 * 1024 * 1024;
const ID_RE = /^[a-z0-9_]{6,40}$/;
const SESSION_DAYS = 30;
const MIN_PRICE_CENTS = 100;
const MAX_PRICE_CENTS = 100000;
const DEFAULT_FEE_BPS = 1000;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS profiles (
    user_id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL DEFAULT 'Creator',
    bio TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL DEFAULT '#8E8E93',
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
  `CREATE TABLE IF NOT EXISTS creations (
    id TEXT PRIMARY KEY,
    author_id TEXT NOT NULL,
    title TEXT NOT NULL,
    tagline TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'Other',
    kind TEXT NOT NULL DEFAULT 'file',
    cover_key TEXT,
    file_key TEXT,
    file_name TEXT,
    file_type TEXT,
    file_size INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'draft',
    pledge TEXT NOT NULL DEFAULT '',
    likes_count INTEGER NOT NULL DEFAULT 0,
    views_count INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_creations_status ON creations(status, updated_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_creations_author ON creations(author_id, updated_at DESC)`,
  `CREATE TABLE IF NOT EXISTS likes (
    creation_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (creation_id, user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS follows (
    follower_id TEXT NOT NULL,
    author_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (follower_id, author_id)
  )`,
  `CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    reporter_id TEXT NOT NULL,
    target TEXT NOT NULL,
    reason TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS rate_limits (
    key TEXT PRIMARY KEY,
    count INTEGER NOT NULL DEFAULT 0,
    window_start INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS purchases (
    id TEXT PRIMARY KEY,
    work_id TEXT NOT NULL,
    buyer_id TEXT NOT NULL,
    seller_id TEXT NOT NULL,
    amount_cents INTEGER NOT NULL,
    fee_cents INTEGER NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'usd',
    stripe_session_id TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at INTEGER NOT NULL,
    paid_at INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS idx_purchases_buyer ON purchases(buyer_id, status)`,
  `CREATE INDEX IF NOT EXISTS idx_purchases_seller ON purchases(seller_id, status)`,
  `CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    work_id TEXT NOT NULL,
    buyer_id TEXT NOT NULL,
    seller_id TEXT NOT NULL,
    last_message TEXT NOT NULL DEFAULT '',
    last_at INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    UNIQUE(work_id, buyer_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_conversations_buyer ON conversations(buyer_id, updated_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_conversations_seller ON conversations(seller_id, updated_at DESC)`,
  `CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    work_id TEXT NOT NULL,
    buyer_id TEXT NOT NULL,
    seller_id TEXT NOT NULL,
    amount_cents INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending',
    note TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    paid_at INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS idx_orders_buyer ON orders(buyer_id, status)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_seller ON orders(seller_id, status)`,
];

// Columns added after launch. SQLite has no ADD COLUMN IF NOT EXISTS, so check first.
const COLUMN_MIGRATIONS = [
  ['creations', 'price_cents', `ALTER TABLE creations ADD COLUMN price_cents INTEGER NOT NULL DEFAULT 0`],
  ['profiles', 'stripe_account_id', `ALTER TABLE profiles ADD COLUMN stripe_account_id TEXT`],
  ['profiles', 'stripe_charges_enabled', `ALTER TABLE profiles ADD COLUMN stripe_charges_enabled INTEGER NOT NULL DEFAULT 0`],
  ['profiles', 'stripe_payouts_enabled', `ALTER TABLE profiles ADD COLUMN stripe_payouts_enabled INTEGER NOT NULL DEFAULT 0`],
  ['profiles', 'username', `ALTER TABLE profiles ADD COLUMN username TEXT`],
];

const schemaPromises = new WeakMap();
function ensureSchema(env) {
  let promise = schemaPromises.get(env);
  if (!promise) {
    promise = (async () => {
      await env.DB.batch(SCHEMA.map((sql) => env.DB.prepare(sql)));
      for (const [table, column, sql] of COLUMN_MIGRATIONS) {
        const info = await env.DB.prepare(`PRAGMA table_info(${table})`).all();
        if (!(info.results || []).some((c) => c.name === column)) {
          await env.DB.prepare(sql).run();
        }
      }
    })().catch((err) => {
      schemaPromises.delete(env);
      throw err;
    });
    schemaPromises.set(env, promise);
  }
  return promise;
}

const json = (data, status = 200, extraHeaders = {}) => {
  const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', ...extraHeaders };
  return new Response(JSON.stringify(data), { status, headers });
};

const bad = (message, status = 400) => json({ error: message }, status);

const WORK_SELECT = `SELECT c.*, COALESCE(p.name, 'Creator') AS author_name, COALESCE(p.color, '#8E8E93') AS author_color
  FROM creations c LEFT JOIN profiles p ON p.user_id = c.author_id`;

function toWork(row) {
  return {
    id: row.id,
    title: row.title,
    tagline: row.tagline,
    category: row.category,
    kind: row.kind,
    cover: row.cover_key ? `/api/file/${row.id}/cover?v=${row.updated_at}` : '',
    hasFile: Boolean(row.file_key),
    fileName: row.file_name || '',
    fileType: row.file_type || '',
    fileSize: row.file_size || 0,
    priceCents: row.price_cents || 0,
    authorId: row.author_id,
    authorName: row.author_name,
    authorColor: row.author_color,
    status: row.status,
    likes: row.likes_count,
    views: row.views_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function colorFor(sub) {
  let h = 0;
  for (let i = 0; i < sub.length; i++) h = (h * 31 + sub.charCodeAt(i)) >>> 0;
  return COLORS[h % COLORS.length];
}

function cleanText(value, max) {
  return String(value ?? '').replace(/\p{C}/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function kindFrom(name, mime) {
  const ext = (name || '').split('.').pop().toLowerCase();
  if (ext === 'html' || ext === 'htm') return 'html';
  if (ext === 'pdf') return 'pdf';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'svg'].includes(ext)) return 'image';
  if (['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac'].includes(ext)) return 'audio';
  if (['mp4', 'webm', 'mov', 'm4v'].includes(ext)) return 'video';
  if (['txt', 'md'].includes(ext)) return 'text';
  const type = (mime || '').toLowerCase();
  if (type === 'text/html') return 'html';
  if (type === 'application/pdf') return 'pdf';
  if (type.startsWith('image/') && type !== 'image/x-icon') return 'image';
  if (type.startsWith('audio/')) return 'audio';
  if (type.startsWith('video/')) return 'video';
  if (type.startsWith('text/') && type !== 'text/csv') return 'text';
  return 'file';
}

function mimeFor(kind, storedType, name) {
  if (storedType && storedType !== 'application/octet-stream') return storedType;
  const ext = (name || '').split('.').pop().toLowerCase();
  const map = {
    html: 'text/html; charset=utf-8',
    htm: 'text/html; charset=utf-8',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    avif: 'image/avif',
    svg: 'image/svg+xml',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    m4a: 'audio/mp4',
    mp4: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime',
    pdf: 'application/pdf',
    txt: 'text/plain; charset=utf-8',
    md: 'text/plain; charset=utf-8',
  };
  if (map[ext]) return map[ext];
  if (kind === 'html') return 'text/html; charset=utf-8';
  if (kind === 'text') return 'text/plain; charset=utf-8';
  return 'application/octet-stream';
}

function safeFileName(name) {
  return cleanText(name, 120).replace(/[\\/:*?"<>|]+/g, '-') || 'file';
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, key, 256);
  const toB64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b)));
  return `${toB64(salt.buffer)}:${toB64(bits)}`;
}

async function verifyPassword(password, stored) {
  const [saltB64, hashB64] = String(stored || '').split(':');
  if (!saltB64 || !hashB64) return false;
  const salt = Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, key, 256);
  const hash = btoa(String.fromCharCode(...new Uint8Array(bits)));
  return hash === hashB64;
}

function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function clientIp(request) {
  const cf = request.headers.get('cf-connecting-ip');
  if (cf) return cf.trim();
  const xf = request.headers.get('x-forwarded-for');
  if (xf) return xf.split(',')[0].trim();
  return 'unknown';
}

async function rateLimit(env, key, limit, windowMs) {
  const now = Date.now();
  const row = await env.DB.prepare(`SELECT count, window_start FROM rate_limits WHERE key = ?`).bind(key).first();
  if (!row || now - row.window_start > windowMs) {
    await env.DB.prepare(`INSERT OR REPLACE INTO rate_limits (key, count, window_start) VALUES (?, 1, ?)`).bind(key, now).run();
    return true;
  }
  if (row.count >= limit) return false;
  await env.DB.prepare(`UPDATE rate_limits SET count = count + 1 WHERE key = ?`).bind(key).run();
  return true;
}

function cookieHeader(token, maxAge, secure = false) {
  const parts = [`cf_session=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (typeof maxAge === 'number') parts.push(`Max-Age=${maxAge}`);
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

async function getUser(request, env) {
  const cookie = request.headers.get('cookie') || '';
  const m = cookie.match(/cf_session=([^;]+)/);
  if (!m) return null;
  const token = decodeURIComponent(m[1]);
  const row = await env.DB.prepare(
    `SELECT p.user_id, p.email, p.name, p.bio, p.color FROM sessions s JOIN profiles p ON p.user_id = s.user_id WHERE s.token = ? AND s.expires_at > ?`,
  )
    .bind(token, Date.now())
    .first();
  if (!row) return null;
  return { sub: row.user_id, name: row.name, email: row.email || '', picture: '' };
}

async function createSession(env, userId) {
  const token = newToken();
  const now = Date.now();
  await env.DB.prepare(`INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)`)
    .bind(token, userId, now + SESSION_DAYS * 24 * 60 * 60 * 1000, now)
    .run();
  return token;
}

function isSameOriginRequest(request, env) {
  const origin = env && env.APP_ORIGIN ? env.APP_ORIGIN : new URL(request.url).origin;
  const o = request.headers.get('origin');
  if (!o) return true;
  try {
    return new URL(o).origin === new URL(origin).origin;
  } catch {
    return false;
  }
}

async function ensureProfile(env, user) {
  // profiles are created at signup; this keeps a row if missing.
  const existing = await env.DB.prepare(`SELECT user_id FROM profiles WHERE user_id = ?`).bind(user.sub).first();
  if (!existing) {
    await env.DB.prepare(
      `INSERT OR IGNORE INTO profiles (user_id, email, password_hash, name, bio, color, created_at) VALUES (?, ?, ?, ?, '', ?, ?)`,
    )
      .bind(user.sub, user.email || '', '', user.name || 'Creator', colorFor(user.sub), Date.now())
      .run();
  }
}

async function readProfile(env, sub) {
  return env.DB.prepare(
    `SELECT p.user_id, p.name, p.bio, p.color, p.email, p.username,
      (SELECT COUNT(*) FROM follows f WHERE f.author_id = p.user_id) AS followers,
      (SELECT COUNT(*) FROM follows f WHERE f.follower_id = p.user_id) AS following_count
     FROM profiles p WHERE p.user_id = ?`,
  )
    .bind(sub)
    .first();
}

function toProfile(row) {
  if (!row) return null;
  return {
    id: row.user_id,
    name: row.name,
    bio: row.bio || '',
    color: row.color,
    username: row.username || '',
    followers: row.followers || 0,
    following: row.following_count || 0,
  };
}

async function putObject(env, key, file) {
  const bytes = await file.arrayBuffer();
  const type = file.type || 'application/octet-stream';
  await env.FILES.put(key, bytes, { httpMetadata: { contentType: type } });
  return bytes.byteLength;
}

async function handleUpload(request, env, user, existing) {
  await ensureProfile(env, user);

  let form;
  try {
    form = await request.formData();
  } catch {
    return bad('Could not read the upload. Try again.');
  }

  const status = form.get('status') === 'published' ? 'published' : 'draft';
  const pledge = form.get('pledge') === '1' ? '1' : '';
  const title = cleanText(form.get('title'), 80);
  const tagline = cleanText(form.get('tagline'), 200);
  let category = String(form.get('category') || 'Other');
  if (!CATEGORIES.includes(category)) category = 'Other';

  // Price is optional. Empty or 0 means free. Paid work needs Stripe keys on the server.
  const oldPrice = existing ? existing.price_cents || 0 : 0;
  let priceCents = oldPrice;
  const priceRaw = form.get('price');
  if (priceRaw !== null && priceRaw !== undefined) {
    const text = String(priceRaw).trim();
    if (text === '' || text === '0' || /^0(\.0{1,2})?$/.test(text) || /^free$/i.test(text)) {
      priceCents = 0;
    } else {
      if (!/^\d{1,5}(\.\d{1,2})?$/.test(text)) {
        return bad('Enter the price in US dollars, like 12 or 12.50. Leave it empty for free.');
      }
      priceCents = Math.round(parseFloat(text) * 100);
      if (priceCents < MIN_PRICE_CENTS) return bad('The lowest paid price is $1. Leave it empty for free.');
      if (priceCents > MAX_PRICE_CENTS) return bad('The highest price is $1,000.');
    }
  }
  // Paid work is allowed without Stripe. Payments are settled manually between buyer and seller.

  if (title.length < 2) return bad('Add a title (2 to 80 characters).');
  if (status === 'published' && !pledge) return bad('Please confirm the work is human-made before you publish.');

  const coverFile = form.get('cover');
  const contentFile = form.get('file');
  const hasCover = coverFile && typeof coverFile !== 'string' && coverFile.size > 0;
  const hasFile = contentFile && typeof contentFile !== 'string' && contentFile.size > 0;

  if (hasCover && coverFile.size > MAX_COVER) return bad('The cover image is larger than 8 MB.');
  if (hasCover && !/^image\/(png|jpeg|webp|gif|avif)$/.test(coverFile.type)) {
    return bad('The cover must be a PNG, JPG, WebP, GIF or AVIF image.');
  }
  if (hasFile && contentFile.size > MAX_FILE) return bad('The file is larger than 40 MB.');
  if (status === 'published' && !hasFile && !(existing && existing.file_key)) {
    return bad('Add a file to publish.');
  }

  const now = Date.now();
  const id = existing ? existing.id : `w${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;

  let coverKey = existing ? existing.cover_key : null;
  let fileKey = existing ? existing.file_key : null;
  let fileName = existing ? existing.file_name : null;
  let fileType = existing ? existing.file_type : null;
  let fileSize = existing ? existing.file_size : 0;
  let kind = existing ? existing.kind : 'file';

  if (hasFile) {
    const cleanName = safeFileName(contentFile.name);
    kind = kindFrom(cleanName, contentFile.type);
    const type = mimeFor(kind, contentFile.type, cleanName);
    const oldKey = fileKey;
    fileKey = `files/${id}`;
    fileSize = await putObject(env, fileKey, new Blob([await contentFile.arrayBuffer()], { type }));
    fileName = cleanName;
    fileType = type;
    if (oldKey && oldKey !== fileKey) await env.FILES.delete(oldKey).catch(() => {});
  }

  if (hasCover) {
    const oldKey = coverKey;
    coverKey = `covers/${id}`;
    await env.FILES.put(coverKey, await coverFile.arrayBuffer(), {
      httpMetadata: { contentType: coverFile.type },
    });
    if (oldKey && oldKey !== coverKey) await env.FILES.delete(oldKey).catch(() => {});
  }

  if (!coverKey && fileKey && kind === 'image') {
    const obj = await env.FILES.get(fileKey);
    if (obj) {
      coverKey = `covers/${id}`;
      await env.FILES.put(coverKey, await obj.arrayBuffer(), {
        httpMetadata: { contentType: fileType || 'image/jpeg' },
      });
    }
  }

  if (existing) {
    await env.DB.prepare(
      `UPDATE creations SET title = ?, tagline = ?, category = ?, kind = ?, cover_key = ?, file_key = ?, file_name = ?, file_type = ?, file_size = ?, price_cents = ?, status = ?, pledge = ?, updated_at = ? WHERE id = ? AND author_id = ?`,
    )
      .bind(title, tagline, category, kind, coverKey, fileKey, fileName, fileType, fileSize, priceCents, status, pledge || existing.pledge || '', now, id, user.sub)
      .run();
  } else {
    await env.DB.prepare(
      `INSERT INTO creations (id, author_id, title, tagline, category, kind, cover_key, file_key, file_name, file_type, file_size, price_cents, status, pledge, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(id, user.sub, title, tagline, category, kind, coverKey, fileKey, fileName, fileType, fileSize, priceCents, status, pledge, now, now)
      .run();
  }

  const row = await env.DB.prepare(`${WORK_SELECT} WHERE c.id = ?`).bind(id).first();
  return json({ work: toWork(row) });
}

async function serveFile(request, env, user, id, which) {
  const row = await env.DB.prepare(`SELECT id, author_id, status, kind, cover_key, file_key, file_name, file_type, price_cents, updated_at FROM creations WHERE id = ?`).bind(id).first();
  if (!row) return bad('Not found', 404);
  if (row.status !== 'published') {
    if (!user || user.sub !== row.author_id) return bad('Not found', 404);
  }
  // Paid work: the cover stays public, the file opens only for the owner or a buyer.
  if (which === 'content' && (row.price_cents || 0) > 0 && (!user || user.sub !== row.author_id)) {
    const bought = user
      ? await env.DB.prepare(`SELECT 1 FROM purchases WHERE work_id = ? AND buyer_id = ? AND status = 'paid'`).bind(id, user.sub).first()
      : null;
    if (!bought) return json({ error: 'Buy this work to open it.' }, 402);
  }
  const key = which === 'cover' ? row.cover_key : row.file_key;
  if (!key) return bad('Not found', 404);
  const obj = await env.FILES.get(key);
  if (!obj) return bad('Not found', 404);

  const headers = new Headers();
  headers.set('cache-control', row.status === 'published' ? 'public, max-age=3600' : 'private, no-store');
  headers.set('x-content-type-options', 'nosniff');
  headers.set('accept-ranges', 'none');

  if (which === 'cover') {
    headers.set('content-type', obj.httpMetadata?.contentType || 'image/jpeg');
  } else {
    const type = mimeFor(row.kind, row.file_type, row.file_name);
    headers.set('content-type', type);
    const name = safeFileName(row.file_name || 'file');
    if (row.kind === 'html' || row.kind === 'image' || row.kind === 'audio' || row.kind === 'video' || row.kind === 'pdf' || row.kind === 'text') {
      headers.set('content-disposition', `inline; filename*=UTF-8''${encodeURIComponent(name)}`);
    } else {
      headers.set('content-disposition', `attachment; filename*=UTF-8''${encodeURIComponent(name)}`);
    }
    if (row.kind === 'html' || /svg/.test(type)) {
      headers.set('content-security-policy', 'sandbox allow-scripts allow-forms allow-modals allow-popups allow-downloads');
    }
  }
  return new Response(obj.body, { status: 200, headers });
}

// ---- Stripe (payments + Connect payouts) ----

function stripeKey(env) {
  return String((env && env.STRIPE_SECRET_KEY) || '').trim();
}

function stripeConfigured(env) {
  return Boolean(stripeKey(env));
}

function stripeWebhookSecret(env) {
  return String((env && env.STRIPE_WEBHOOK_SECRET) || '').trim();
}

function platformFeeBps(env) {
  const raw = env && env.PLATFORM_FEE_BPS;
  const n = raw === undefined || raw === null || raw === '' ? NaN : Number.parseInt(String(raw), 10);
  return Number.isFinite(n) && n >= 0 && n <= 5000 ? n : DEFAULT_FEE_BPS;
}

async function stripeRequest(env, method, path, params) {
  const base = String((env && env.STRIPE_API_BASE) || 'https://api.stripe.com').replace(/\/+$/, '');
  let target = `${base}/v1${path}`;
  const init = { method, headers: { authorization: `Bearer ${stripeKey(env)}` } };
  if (params && method === 'GET') {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) qs.append(k, String(v));
    if ([...qs].length) target += `?${qs.toString()}`;
  } else if (params) {
    const body = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) body.append(k, String(v));
    init.body = body;
  }
  let res;
  let data = {};
  try {
    res = await fetch(target, init);
    data = await res.json().catch(() => ({}));
  } catch {
    throw new Error('Could not reach Stripe. Try again.');
  }
  if (!res.ok) {
    const msg = (data && data.error && data.error.message) || 'Stripe request failed. Try again.';
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return data;
}

async function verifyStripeSignature(env, request, rawBody) {
  const secret = stripeWebhookSecret(env);
  if (!secret) return false;
  const header = request.headers.get('stripe-signature') || '';
  let timestamp = null;
  const sigs = [];
  for (const part of header.split(',')) {
    const [k, v] = part.trim().split('=');
    if (k === 't') timestamp = v;
    else if (k === 'v1' && v) sigs.push(v);
  }
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || sigs.length === 0) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - ts) > 300) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`${ts}.${rawBody}`)));
  const expected = Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('');
  return sigs.some((sig) => {
    if (sig.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < expected.length; i++) diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
    return diff === 0;
  });
}

async function markPurchasePaid(env, session) {
  const sessionId = typeof session === 'string' ? session : session && session.id;
  if (!sessionId) return null;
  const row = await env.DB.prepare(`SELECT * FROM purchases WHERE stripe_session_id = ?`).bind(sessionId).first();
  if (!row) return null;
  let paid = session && typeof session === 'object' && session.payment_status ? session.payment_status === 'paid' : null;
  if (paid === null) {
    const fresh = await stripeRequest(env, 'GET', `/checkout/sessions/${encodeURIComponent(sessionId)}`);
    paid = fresh.payment_status === 'paid';
  }
  if (paid && row.status !== 'paid') {
    await env.DB.prepare(`UPDATE purchases SET status = 'paid', paid_at = ? WHERE id = ? AND status != 'paid'`).bind(Date.now(), row.id).run();
  }
  return row;
}

async function refreshStripeAccount(env, userId) {
  const row = await env.DB.prepare(`SELECT stripe_account_id FROM profiles WHERE user_id = ?`).bind(userId).first();
  if (!row || !row.stripe_account_id) return { accountId: null, charges: false, payouts: false };
  const acct = await stripeRequest(env, 'GET', `/accounts/${encodeURIComponent(row.stripe_account_id)}`);
  const charges = Boolean(acct.charges_enabled);
  const payouts = Boolean(acct.payouts_enabled);
  await env.DB.prepare(`UPDATE profiles SET stripe_charges_enabled = ?, stripe_payouts_enabled = ? WHERE user_id = ?`)
    .bind(charges ? 1 : 0, payouts ? 1 : 0, userId)
    .run();
  return { accountId: row.stripe_account_id, charges, payouts };
}

async function handleApi(request, env, url) {
  await ensureSchema(env);
  const method = request.method.toUpperCase();
  const path = url.pathname;

  // Stripe webhook: called by Stripe, not by the browser. Trust comes from the signature.
  if (method === 'POST' && path === '/api/stripe/webhook') {
    if (!stripeWebhookSecret(env)) return bad('Stripe webhook is not set up.', 503);
    const raw = await request.text();
    if (!(await verifyStripeSignature(env, request, raw))) return bad('Invalid signature.', 400);
    let event = {};
    try {
      event = JSON.parse(raw);
    } catch {
      return bad('Bad request');
    }
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      const session = event.data && event.data.object;
      if (session && session.id) await markPurchasePaid(env, { id: session.id, payment_status: session.payment_status });
    } else if (event.type === 'account.updated') {
      const acct = event.data && event.data.object;
      if (acct && acct.id) {
        await env.DB.prepare(`UPDATE profiles SET stripe_charges_enabled = ?, stripe_payouts_enabled = ? WHERE stripe_account_id = ?`)
          .bind(acct.charges_enabled ? 1 : 0, acct.payouts_enabled ? 1 : 0, acct.id)
          .run();
      }
    }
    return json({ received: true });
  }

  const mutating = method !== 'GET' && method !== 'HEAD';
  if (mutating && !isSameOriginRequest(request, env)) {
    return bad('This request must come from the site.', 403);
  }

  const user = await getUser(request, env);

  // ---- auth ----
  if (method === 'GET' && path === '/api/auth/session') {
    if (!user) return json({ user: null });
    return json({ user });
  }

  if (method === 'POST' && path === '/api/auth/signup') {
    if (!(await rateLimit(env, `signup:${clientIp(request)}`, 5, 60 * 60 * 1000))) return bad('Too many attempts. Try again later.', 429);
    let body = {};
    try { body = await request.json(); } catch { return bad('Bad request'); }
    const email = cleanText(body.email, 120).toLowerCase();
    const password = String(body.password || '');
    const name = cleanText(body.name, 32) || email.split('@')[0] || 'Creator';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad('Enter a valid email.');
    if (password.length < 8) return bad('Password must be at least 8 characters.');
    if (name.length < 2) return bad('Name must be at least 2 characters.');
    const existing = await env.DB.prepare(`SELECT user_id FROM profiles WHERE email = ?`).bind(email).first();
    if (existing) return bad('An account with this email already exists.', 409);
    const userId = `u${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const hash = await hashPassword(password);
    const now = Date.now();
    await env.DB.prepare(
      `INSERT INTO profiles (user_id, email, password_hash, name, bio, color, created_at) VALUES (?, ?, ?, ?, '', ?, ?)`,
    )
      .bind(userId, email, hash, name, colorFor(userId), now)
      .run();
    const token = await createSession(env, userId);
    const secure = new URL(env.APP_ORIGIN || request.url).protocol === 'https:';
    return json({ user: { sub: userId, name, email, picture: '' } }, 200, { 'set-cookie': cookieHeader(token, SESSION_DAYS * 24 * 60 * 60, secure) });
  }

  if (method === 'POST' && path === '/api/auth/signin') {
    if (!(await rateLimit(env, `signin:${clientIp(request)}`, 10, 15 * 60 * 1000))) return bad('Too many attempts. Try again later.', 429);
    let body = {};
    try { body = await request.json(); } catch { return bad('Bad request'); }
    const email = cleanText(body.email, 120).toLowerCase();
    const password = String(body.password || '');
    const row = await env.DB.prepare(`SELECT user_id, email, name, password_hash FROM profiles WHERE email = ?`).bind(email).first();
    if (!row) return bad('Invalid email or password.', 401);
    const ok = await verifyPassword(password, row.password_hash);
    if (!ok) return bad('Invalid email or password.', 401);
    const token = await createSession(env, row.user_id);
    const secure = new URL(env.APP_ORIGIN || request.url).protocol === 'https:';
    return json({ user: { sub: row.user_id, name: row.name, email: row.email, picture: '' } }, 200, { 'set-cookie': cookieHeader(token, SESSION_DAYS * 24 * 60 * 60, secure) });
  }

  if (method === 'POST' && path === '/api/auth/signout') {
    const cookie = request.headers.get('cookie') || '';
    const m = cookie.match(/cf_session=([^;]+)/);
    if (m) {
      await env.DB.prepare(`DELETE FROM sessions WHERE token = ?`).bind(decodeURIComponent(m[1])).run();
    }
    const secure = new URL(env.APP_ORIGIN || request.url).protocol === 'https:';
    return json({ ok: true }, 200, { 'set-cookie': cookieHeader('', 0, secure) });
  }

  if (method === 'POST' && path === '/api/auth/password') {
    if (!user) return bad('Sign in required', 401);
    if (!(await rateLimit(env, `password:${user.sub}`, 5, 15 * 60 * 1000))) return bad('Too many attempts. Try again later.', 429);
    let body = {};
    try { body = await request.json(); } catch { return bad('Bad request'); }
    const current = String(body.current || '');
    const next = String(body.next || '');
    if (next.length < 8) return bad('New password must be at least 8 characters.');
    const row = await env.DB.prepare(`SELECT password_hash FROM profiles WHERE user_id = ?`).bind(user.sub).first();
    if (!row || !(await verifyPassword(current, row.password_hash))) return bad('Current password is incorrect.', 401);
    const hash = await hashPassword(next);
    await env.DB.prepare(`UPDATE profiles SET password_hash = ? WHERE user_id = ?`).bind(hash, user.sub).run();
    const cookie = request.headers.get('cookie') || '';
    const m = cookie.match(/cf_session=([^;]+)/);
    const currentToken = m ? decodeURIComponent(m[1]) : null;
    if (currentToken) {
      await env.DB.prepare(`DELETE FROM sessions WHERE user_id = ? AND token != ?`).bind(user.sub, currentToken).run();
    } else {
      await env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(user.sub).run();
    }
    return json({ ok: true });
  }

  // ---- public reads ----
  if (method === 'GET' && path === '/api/works') {
    const rows = await env.DB.prepare(`${WORK_SELECT} WHERE c.status = 'published' ORDER BY c.updated_at DESC LIMIT 500`).all();
    return json({ works: (rows.results || []).map(toWork) });
  }

  let m = path.match(/^\/api\/works\/([a-z0-9_]+)$/);
  if (method === 'GET' && m) {
    const row = await env.DB.prepare(`${WORK_SELECT} WHERE c.id = ? AND c.status = 'published'`).bind(m[1]).first();
    if (!row) return bad('Not found', 404);
    return json({ work: toWork(row) });
  }

  m = path.match(/^\/api\/creators\/([^/]+)$/);
  if (method === 'GET' && m) {
    const profile = await readProfile(env, m[1]);
    if (!profile) return bad('Not found', 404);
    const rows = await env.DB.prepare(`${WORK_SELECT} WHERE c.author_id = ? AND c.status = 'published' ORDER BY c.updated_at DESC LIMIT 100`).bind(m[1]).all();
    return json({ profile: toProfile(profile), works: (rows.results || []).map(toWork) });
  }

  m = path.match(/^\/api\/file\/([a-z0-9_]+)\/(cover|content)$/);
  if (method === 'GET' && m) {
    return serveFile(request, env, user, m[1], m[2]);
  }

  m = path.match(/^\/api\/works\/([a-z0-9_]+)\/view$/);
  if (method === 'POST' && m) {
    await env.DB.prepare(`UPDATE creations SET views_count = views_count + 1 WHERE id = ? AND status = 'published'`).bind(m[1]).run();
    return json({ ok: true });
  }

  // ---- signed-in user ----
  if (path === '/api/me') {
    if (!user) return bad('Sign in required', 401);
    await ensureProfile(env, user);
    const [profileRow, mine, likes, follows, bought] = await env.DB.batch([
      env.DB.prepare(
        `SELECT p.user_id, p.name, p.bio, p.color, p.username,
          (SELECT COUNT(*) FROM follows f WHERE f.author_id = p.user_id) AS followers,
          (SELECT COUNT(*) FROM follows f WHERE f.follower_id = p.user_id) AS following_count
         FROM profiles p WHERE p.user_id = ?`,
      ).bind(user.sub),
      env.DB.prepare(`${WORK_SELECT} WHERE c.author_id = ? ORDER BY c.updated_at DESC`).bind(user.sub),
      env.DB.prepare(`SELECT creation_id FROM likes WHERE user_id = ?`).bind(user.sub),
      env.DB.prepare(`SELECT author_id FROM follows WHERE follower_id = ?`).bind(user.sub),
      env.DB.prepare(`SELECT work_id FROM purchases WHERE buyer_id = ? AND status = 'paid'`).bind(user.sub),
    ]);
    return json({
      user: { sub: user.sub, name: user.name || '', email: user.email || '', picture: user.picture || '' },
      profile: toProfile(profileRow.results?.[0]),
      works: (mine.results || []).map(toWork),
      liked: (likes.results || []).map((r) => r.creation_id),
      following: (follows.results || []).map((r) => r.author_id),
      purchased: (bought.results || []).map((r) => r.work_id),
    });
  }

  if (!user) return bad('Sign in required', 401);

  // ---- payments (Stripe Checkout + Connect payouts) ----

  if (method === 'GET' && path === '/api/payments/status') {
    const configured = stripeConfigured(env);
    const row = await env.DB.prepare(`SELECT stripe_account_id FROM profiles WHERE user_id = ?`).bind(user.sub).first();
    let accountId = row && row.stripe_account_id ? row.stripe_account_id : null;
    let charges = false;
    let payouts = false;
    let stripeError = null;
    if (configured && accountId) {
      try {
        const a = await refreshStripeAccount(env, user.sub);
        charges = a.charges;
        payouts = a.payouts;
      } catch {
        stripeError = 'Could not reach Stripe right now.';
      }
    }
    const earned = await env.DB.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(amount_cents - fee_cents), 0) AS total FROM purchases WHERE seller_id = ? AND status = 'paid'`).bind(user.sub).first();
    return json({
      configured,
      connected: Boolean(accountId),
      chargesEnabled: charges,
      payoutsEnabled: payouts,
      sales: earned?.n || 0,
      earnedCents: earned?.total || 0,
      feeBps: platformFeeBps(env),
      error: stripeError,
    });
  }

  if (method === 'POST' && path === '/api/payments/connect') {
    if (!stripeConfigured(env)) return bad('Payments are not switched on yet. The site owner needs to add Stripe keys.', 503);
    await ensureProfile(env, user);
    const row = await env.DB.prepare(`SELECT stripe_account_id FROM profiles WHERE user_id = ?`).bind(user.sub).first();
    let accountId = row && row.stripe_account_id ? row.stripe_account_id : null;
    try {
      if (!accountId) {
        const acct = await stripeRequest(env, 'POST', '/accounts', {
          type: 'express',
          email: user.email || undefined,
          'capabilities[card_payments][requested]': 'true',
          'capabilities[transfers][requested]': 'true',
          'metadata[user_id]': user.sub,
        });
        accountId = acct.id;
        await env.DB.prepare(`UPDATE profiles SET stripe_account_id = ? WHERE user_id = ?`).bind(accountId, user.sub).run();
      }
      const origin = new URL(request.url).origin;
      const link = await stripeRequest(env, 'POST', '/account_links', {
        account: accountId,
        refresh_url: `${origin}/?payouts=refresh`,
        return_url: `${origin}/?payouts=done`,
        type: 'account_onboarding',
      });
      return json({ url: link.url });
    } catch (e) {
      return bad(e instanceof Error ? e.message : 'Could not open Stripe setup. Try again.', 502);
    }
  }

  if (method === 'POST' && path === '/api/payments/checkout') {
    if (!stripeConfigured(env)) return bad('Payments are not switched on yet. The site owner needs to add Stripe keys.', 503);
    let body = {};
    try {
      body = await request.json();
    } catch {
      return bad('Bad request');
    }
    const workId = cleanText(body.workId, 40);
    const work = await env.DB.prepare(`SELECT id, author_id, title, tagline, price_cents, status FROM creations WHERE id = ?`).bind(workId).first();
    if (!work || work.status !== 'published') return bad('Not found', 404);
    if ((work.price_cents || 0) <= 0) return bad('This work is free to open.');
    if (work.author_id === user.sub) return bad('You made this work. It is already yours.');
    const bought = await env.DB.prepare(`SELECT 1 FROM purchases WHERE work_id = ? AND buyer_id = ? AND status = 'paid'`).bind(workId, user.sub).first();
    if (bought) return bad('You already bought this work.', 409);
    const seller = await env.DB.prepare(`SELECT stripe_account_id, stripe_charges_enabled FROM profiles WHERE user_id = ?`).bind(work.author_id).first();
    if (!seller || !seller.stripe_account_id || !seller.stripe_charges_enabled) {
      return bad('This creator is not ready to receive payments yet. Try again later.', 409);
    }
    const fee = Math.round((work.price_cents * platformFeeBps(env)) / 10000);
    const origin = new URL(request.url).origin;
    const params = {
      mode: 'payment',
      'payment_method_types[0]': 'card',
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'usd',
      'line_items[0][price_data][unit_amount]': String(work.price_cents),
      'line_items[0][price_data][product_data][name]': work.title.slice(0, 120),
      'line_items[0][price_data][product_data][description]': (work.tagline || 'Human-made work on CreateForge').slice(0, 200),
      success_url: `${origin}/?work=${encodeURIComponent(work.id)}&checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/?work=${encodeURIComponent(work.id)}&checkout=cancel`,
      client_reference_id: work.id,
      customer_email: user.email || undefined,
      'metadata[work_id]': work.id,
      'metadata[buyer_id]': user.sub,
      'metadata[seller_id]': work.author_id,
      'payment_intent_data[description]': `CreateForge: ${work.title}`.slice(0, 200),
      'payment_intent_data[transfer_data][destination]': seller.stripe_account_id,
      'payment_intent_data[metadata][work_id]': work.id,
    };
    if (fee > 0) params['payment_intent_data[application_fee_amount]'] = String(fee);
    let session;
    try {
      session = await stripeRequest(env, 'POST', '/checkout/sessions', params);
    } catch (e) {
      return bad(e instanceof Error ? e.message : 'Could not start checkout. Try again.', 502);
    }
    const purchaseId = `pur${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    await env.DB.prepare(
      `INSERT INTO purchases (id, work_id, buyer_id, seller_id, amount_cents, fee_cents, currency, stripe_session_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'usd', ?, 'pending', ?)`,
    )
      .bind(purchaseId, work.id, user.sub, work.author_id, work.price_cents, fee, session.id, Date.now())
      .run();
    return json({ url: session.url, id: session.id });
  }

  if (method === 'GET' && path === '/api/payments/confirm') {
    if (!stripeConfigured(env)) return bad('Payments are not switched on yet.', 503);
    const sessionId = cleanText(url.searchParams.get('session_id'), 200);
    if (!sessionId) return bad('Missing checkout session.');
    const row = await env.DB.prepare(`SELECT * FROM purchases WHERE stripe_session_id = ?`).bind(sessionId).first();
    if (!row || row.buyer_id !== user.sub) return bad('Purchase not found.', 404);
    if (row.status === 'paid') return json({ paid: true, workId: row.work_id });
    try {
      const session = await stripeRequest(env, 'GET', `/checkout/sessions/${encodeURIComponent(sessionId)}`);
      const sameBuyer = !session.metadata || !session.metadata.buyer_id || session.metadata.buyer_id === user.sub;
      if (session.payment_status === 'paid' && sameBuyer) {
        await markPurchasePaid(env, { id: sessionId, payment_status: 'paid' });
        return json({ paid: true, workId: row.work_id });
      }
    } catch {
      /* fall through: the webhook can still mark it paid */
    }
    return json({ paid: false, workId: row.work_id, pending: true });
  }

  if (method === 'POST' && path === '/api/profile') {
    await ensureProfile(env, user);
    let body = {};
    try { body = await request.json(); } catch { return bad('Bad request'); }
    const name = cleanText(body.name, 32);
    const bio = cleanText(body.bio, 160);
    if (name.length < 2) return bad('Your name needs at least 2 characters.');
    // Optional unique @username (3-20 chars, letters, numbers, underscore).
    let username = null;
    if (body.username !== undefined && body.username !== null) {
      const raw = String(body.username).trim().toLowerCase().replace(/^@+/, '');
      if (raw === '') {
        username = '';
      } else {
        if (!/^[a-z0-9_]{3,20}$/.test(raw)) return bad('Username: 3 to 20 letters, numbers or underscores.');
        const taken = await env.DB.prepare(`SELECT user_id FROM profiles WHERE username = ? AND user_id != ?`).bind(raw, user.sub).first();
        if (taken) return bad('That username is taken. Try another.');
        username = raw;
      }
    }
    if (username === null) {
      await env.DB.prepare(`UPDATE profiles SET name = ?, bio = ? WHERE user_id = ?`).bind(name, bio, user.sub).run();
    } else {
      await env.DB.prepare(`UPDATE profiles SET name = ?, bio = ?, username = ? WHERE user_id = ?`).bind(name, bio, username, user.sub).run();
    }
    return json({ profile: toProfile(await readProfile(env, user.sub)) });
  }

  if (method === 'POST' && path === '/api/works') {
    return handleUpload(request, env, user, null);
  }

  m = path.match(/^\/api\/works\/([a-z0-9_]+)$/);
  if (m && method === 'POST') {
    const existing = await env.DB.prepare(`SELECT * FROM creations WHERE id = ?`).bind(m[1]).first();
    if (!existing) return bad('Not found', 404);
    if (existing.author_id !== user.sub) return bad('You can only change your own work.', 403);
    return handleUpload(request, env, user, existing);
  }
  if (m && method === 'DELETE') {
    const existing = await env.DB.prepare(`SELECT * FROM creations WHERE id = ?`).bind(m[1]).first();
    if (!existing) return bad('Not found', 404);
    if (existing.author_id !== user.sub) return bad('You can only delete your own work.', 403);
    if (existing.cover_key) await env.FILES.delete(existing.cover_key).catch(() => {});
    if (existing.file_key && existing.file_key !== existing.cover_key) await env.FILES.delete(existing.file_key).catch(() => {});
    await env.DB.batch([
      env.DB.prepare(`DELETE FROM likes WHERE creation_id = ?`).bind(existing.id),
      env.DB.prepare(`DELETE FROM creations WHERE id = ? AND author_id = ?`).bind(existing.id, user.sub),
    ]);
    return json({ ok: true });
  }

  m = path.match(/^\/api\/works\/([a-z0-9_]+)\/like$/);
  if (method === 'POST' && m) {
    const row = await env.DB.prepare(`SELECT id, status FROM creations WHERE id = ?`).bind(m[1]).first();
    if (!row || row.status !== 'published') return bad('Not found', 404);
    const already = await env.DB.prepare(`SELECT 1 FROM likes WHERE creation_id = ? AND user_id = ?`).bind(m[1], user.sub).first();
    if (already) {
      await env.DB.prepare(`DELETE FROM likes WHERE creation_id = ? AND user_id = ?`).bind(m[1], user.sub).run();
    } else {
      await env.DB.prepare(`INSERT OR IGNORE INTO likes (creation_id, user_id, created_at) VALUES (?, ?, ?)`).bind(m[1], user.sub, Date.now()).run();
    }
    const count = await env.DB.prepare(`SELECT COUNT(*) AS n FROM likes WHERE creation_id = ?`).bind(m[1]).first();
    const likes = count?.n || 0;
    await env.DB.prepare(`UPDATE creations SET likes_count = ? WHERE id = ?`).bind(likes, m[1]).run();
    return json({ liked: !already, likes });
  }

  m = path.match(/^\/api\/creators\/([^/]+)\/follow$/);
  if (method === 'POST' && m) {
    const authorId = m[1];
    if (authorId === user.sub) return bad('You cannot follow yourself.');
    const target = await env.DB.prepare(`SELECT user_id FROM profiles WHERE user_id = ?`).bind(authorId).first();
    if (!target) return bad('Not found', 404);
    const already = await env.DB.prepare(`SELECT 1 FROM follows WHERE follower_id = ? AND author_id = ?`).bind(user.sub, authorId).first();
    if (already) {
      await env.DB.prepare(`DELETE FROM follows WHERE follower_id = ? AND author_id = ?`).bind(user.sub, authorId).run();
    } else {
      await env.DB.prepare(`INSERT OR IGNORE INTO follows (follower_id, author_id, created_at) VALUES (?, ?, ?)`).bind(user.sub, authorId, Date.now()).run();
    }
    const count = await env.DB.prepare(`SELECT COUNT(*) AS n FROM follows WHERE author_id = ?`).bind(authorId).first();
    return json({ following: !already, followers: count?.n || 0 });
  }

  if (method === 'POST' && path === '/api/reports') {
    let body = {};
    try { body = await request.json(); } catch { return bad('Bad request'); }
    const target = cleanText(body.target, 80);
    const reason = cleanText(body.reason, 80);
    const details = cleanText(body.details, 500);
    if (!target || !reason) return bad('Pick a reason first.');
    const id = `r${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    await env.DB.prepare(`INSERT INTO reports (id, reporter_id, target, reason, details, created_at) VALUES (?, ?, ?, ?, ?, ?)`).bind(id, user.sub, target, reason, details, Date.now()).run();
    return json({ ok: true });
  }

  // ---- conversations + messages (buyer <-> seller chat) ----

  if (method === 'GET' && path === '/api/conversations') {
    const rows = await env.DB.prepare(
      `SELECT c.id, c.work_id, c.buyer_id, c.seller_id, c.last_message, c.last_at, c.created_at,
        (SELECT w.title FROM creations w WHERE w.id = c.work_id) AS work_title,
        (SELECT w.price_cents FROM creations w WHERE w.id = c.work_id) AS work_price,
        (SELECT o.id FROM orders o WHERE o.work_id = c.work_id AND o.buyer_id = c.buyer_id ORDER BY o.created_at DESC LIMIT 1) AS order_id,
        (SELECT o.status FROM orders o WHERE o.work_id = c.work_id AND o.buyer_id = c.buyer_id ORDER BY o.created_at DESC LIMIT 1) AS order_status,
        (SELECT o.amount_cents FROM orders o WHERE o.work_id = c.work_id AND o.buyer_id = c.buyer_id ORDER BY o.created_at DESC LIMIT 1) AS order_amount
       FROM conversations c
       WHERE c.buyer_id = ? OR c.seller_id = ?
       ORDER BY (CASE WHEN c.last_at > 0 THEN c.last_at ELSE c.created_at END) DESC
       LIMIT 100`,
    ).bind(user.sub, user.sub).all();
    const list = [];
    for (const r of rows.results || []) {
      const otherId = r.buyer_id === user.sub ? r.seller_id : r.buyer_id;
      const other = await env.DB.prepare(`SELECT name, color FROM profiles WHERE user_id = ?`).bind(otherId).first();
      list.push({
        id: r.id,
        workId: r.work_id,
        workTitle: r.work_title || 'Work',
        workPrice: r.work_price || 0,
        buyerId: r.buyer_id,
        sellerId: r.seller_id,
        otherId,
        otherName: other?.name || 'Creator',
        otherColor: other?.color || '#8E8E93',
        lastMessage: r.last_message || '',
        lastAt: r.last_at || r.created_at,
        isBuyer: r.buyer_id === user.sub,
        orderId: r.order_id || null,
        orderStatus: r.order_status || null,
        orderAmount: r.order_amount || 0,
      });
    }
    return json({ conversations: list });
  }

  if (method === 'POST' && path === '/api/conversations') {
    let body = {};
    try { body = await request.json(); } catch { return bad('Bad request'); }
    const workId = cleanText(body.workId, 40);
    const work = await env.DB.prepare(`SELECT id, author_id, title, price_cents, status FROM creations WHERE id = ?`).bind(workId).first();
    if (!work || work.status !== 'published') return bad('Not found', 404);
    if (work.author_id === user.sub) return bad('You cannot message yourself about your own work.');
    const existing = await env.DB.prepare(`SELECT id FROM conversations WHERE work_id = ? AND buyer_id = ?`).bind(workId, user.sub).first();
    let convId = existing ? existing.id : null;
    if (!convId) {
      convId = `cv${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      const now = Date.now();
      await env.DB.prepare(`INSERT INTO conversations (id, work_id, buyer_id, seller_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`)
        .bind(convId, workId, user.sub, work.author_id, now, now)
        .run();
    }
    return json({ conversation: { id: convId, workId, workTitle: work.title, workPrice: work.price_cents || 0 } });
  }

  let cm = path.match(/^\/api\/conversations\/([a-z0-9_]+)$/);
  if (method === 'GET' && cm) {
    const conv = await env.DB.prepare(`SELECT * FROM conversations WHERE id = ?`).bind(cm[1]).first();
    if (!conv) return bad('Not found', 404);
    if (conv.buyer_id !== user.sub && conv.seller_id !== user.sub) return bad('Not allowed', 403);
    const otherId = conv.buyer_id === user.sub ? conv.seller_id : conv.buyer_id;
    const other = await env.DB.prepare(`SELECT user_id, name, color, username FROM profiles WHERE user_id = ?`).bind(otherId).first();
    const work = await env.DB.prepare(`SELECT title, price_cents FROM creations WHERE id = ?`).bind(conv.work_id).first();
    const msgs = await env.DB.prepare(`SELECT id, sender_id, body, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at ASC LIMIT 300`).bind(cm[1]).all();
    return json({
      conversation: {
        id: conv.id,
        workId: conv.work_id,
        workTitle: work?.title || 'Work',
        workPrice: work?.price_cents || 0,
        buyerId: conv.buyer_id,
        sellerId: conv.seller_id,
        otherId,
        otherName: other?.name || 'Creator',
        otherColor: other?.color || '#8E8E93',
        isBuyer: conv.buyer_id === user.sub,
      },
      messages: (msgs.results || []).map((r) => ({
        id: r.id,
        senderId: r.sender_id,
        body: r.body,
        createdAt: r.created_at,
        mine: r.sender_id === user.sub,
      })),
    });
  }

  cm = path.match(/^\/api\/conversations\/([a-z0-9_]+)\/messages$/);
  if (method === 'POST' && cm) {
    const conv = await env.DB.prepare(`SELECT * FROM conversations WHERE id = ?`).bind(cm[1]).first();
    if (!conv) return bad('Not found', 404);
    if (conv.buyer_id !== user.sub && conv.seller_id !== user.sub) return bad('Not allowed', 403);
    let body = {};
    try { body = await request.json(); } catch { return bad('Bad request'); }
    const text = cleanText(body.body, 1000);
    if (text.length < 1) return bad('Write a message first.');
    const id = `m${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const now = Date.now();
    await env.DB.prepare(`INSERT INTO messages (id, conversation_id, sender_id, body, created_at) VALUES (?, ?, ?, ?, ?)`)
      .bind(id, cm[1], user.sub, text, now)
      .run();
    await env.DB.prepare(`UPDATE conversations SET last_message = ?, last_at = ?, updated_at = ? WHERE id = ?`)
      .bind(text.slice(0, 120), now, now, cm[1])
      .run();
    return json({ message: { id, senderId: user.sub, body: text, createdAt: now, mine: true } });
  }

  // ---- manual orders ----

  if (method === 'POST' && path === '/api/orders') {
    let body = {};
    try { body = await request.json(); } catch { return bad('Bad request'); }
    const workId = cleanText(body.workId, 40);
    const work = await env.DB.prepare(`SELECT id, author_id, title, price_cents, status FROM creations WHERE id = ?`).bind(workId).first();
    if (!work || work.status !== 'published') return bad('Not found', 404);
    if (work.author_id === user.sub) return bad('You made this work. It is already yours.');
    if ((work.price_cents || 0) <= 0) return bad('This work is free to open.');
    const existing = await env.DB.prepare(`SELECT id, status FROM orders WHERE work_id = ? AND buyer_id = ? ORDER BY created_at DESC LIMIT 1`).bind(workId, user.sub).first();
    let orderId = existing && existing.status !== 'cancelled' ? existing.id : null;
    if (!orderId) {
      orderId = `ord${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      await env.DB.prepare(`INSERT INTO orders (id, work_id, buyer_id, seller_id, amount_cents, status, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?)`)
        .bind(orderId, workId, user.sub, work.author_id, work.price_cents || 0, Date.now())
        .run();
    }
    // ensure a conversation exists for this buyer/seller/work
    const conv = await env.DB.prepare(`SELECT id FROM conversations WHERE work_id = ? AND buyer_id = ?`).bind(workId, user.sub).first();
    let convId = conv ? conv.id : null;
    if (!convId) {
      convId = `cv${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
      const now = Date.now();
      await env.DB.prepare(`INSERT INTO conversations (id, work_id, buyer_id, seller_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`)
        .bind(convId, workId, user.sub, work.author_id, now, now)
        .run();
    }
    return json({ order: { id: orderId, workId, amountCents: work.price_cents || 0, status: 'pending' }, conversationId: convId });
  }

  cm = path.match(/^\/api\/orders\/([a-z0-9_]+)\/mark-paid$/);
  if (method === 'POST' && cm) {
    const order = await env.DB.prepare(`SELECT * FROM orders WHERE id = ?`).bind(cm[1]).first();
    if (!order) return bad('Not found', 404);
    if (order.seller_id !== user.sub) return bad('Only the seller can mark this as paid.', 403);
    if (order.status === 'paid') return json({ ok: true });
    if (order.status !== 'pending') return bad('This order is not pending.');
    const now = Date.now();
    await env.DB.prepare(`UPDATE orders SET status = 'paid', paid_at = ? WHERE id = ?`).bind(now, cm[1]).run();
    // grant file access via purchases row
    const purchaseId = `pur${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    await env.DB.prepare(
      `INSERT OR IGNORE INTO purchases (id, work_id, buyer_id, seller_id, amount_cents, fee_cents, currency, stripe_session_id, status, created_at, paid_at)
       VALUES (?, ?, ?, ?, ?, 0, 'usd', ?, 'paid', ?, ?)`,
    )
      .bind(purchaseId, order.work_id, order.buyer_id, order.seller_id, order.amount_cents, `manual_${order.id}`, now, now)
      .run();
    return json({ ok: true });
  }

  if (method === 'GET' && path === '/api/orders') {
    const rows = await env.DB.prepare(
      `SELECT o.id, o.work_id, o.buyer_id, o.seller_id, o.amount_cents, o.status, o.created_at, o.paid_at,
        (SELECT w.title FROM creations w WHERE w.id = o.work_id) AS work_title
       FROM orders o
       WHERE o.buyer_id = ? OR o.seller_id = ?
       ORDER BY o.created_at DESC LIMIT 100`,
    ).bind(user.sub, user.sub).all();
    const list = [];
    for (const r of rows.results || []) {
      const otherId = r.buyer_id === user.sub ? r.seller_id : r.buyer_id;
      const other = await env.DB.prepare(`SELECT name, color FROM profiles WHERE user_id = ?`).bind(otherId).first();
      list.push({
        id: r.id,
        workId: r.work_id,
        workTitle: r.work_title || 'Work',
        amountCents: r.amount_cents || 0,
        status: r.status,
        buyerId: r.buyer_id,
        sellerId: r.seller_id,
        otherId,
        otherName: other?.name || 'Creator',
        otherColor: other?.color || '#8E8E93',
        isBuyer: r.buyer_id === user.sub,
        createdAt: r.created_at,
        paidAt: r.paid_at,
      });
    }
    return json({ orders: list });
  }

  return bad('Not found', 404);
}

export { handleApi };

export default {
  fetch(request, env) {
    return (async () => {
      await ensureSchema(env);
      const url = new URL(request.url);
      if (url.pathname.startsWith('/api/')) {
        try {
          return await handleApi(request, env, url);
        } catch (err) {
          console.error('api error', err && err.message);
          return bad('Something went wrong. Please try again.', 500);
        }
      }
      if (env.ASSETS && typeof env.ASSETS.fetch === 'function') {
        return env.ASSETS.fetch(request);
      }
      return new Response('Not found', { status: 404 });
    })();
  },
};
