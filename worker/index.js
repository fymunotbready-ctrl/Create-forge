// CreateForge backend: Sign in with Freebuff + D1 database + R2 file storage.
// Runs on Freebuff Sites (Cloudflare Workers). Bundled to worker.js by scripts/build-worker.mjs.

import { createFreebuffAuth, isSameOriginRequest } from '@freebuff/auth';

const CATEGORIES = ['Art', 'Story', 'Game', 'Music', 'Video', 'Comic', 'Other'];
const COLORS = ['#0A84FF', '#30B0C7', '#34C759', '#FF9F0A', '#FF375F', '#BF5AF2', '#5E5CE6', '#64D2FF', '#AC8E68', '#8E8E93'];
const MAX_COVER = 8 * 1024 * 1024;
const MAX_FILE = 40 * 1024 * 1024;
const ID_RE = /^[a-z0-9_]{6,40}$/;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS profiles (
    user_id TEXT PRIMARY KEY,
    name TEXT NOT NULL DEFAULT 'Creator',
    bio TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL DEFAULT '#0A84FF',
    created_at INTEGER NOT NULL
  )`,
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
];

let schemaPromise = null;
function ensureSchema(env) {
  if (!schemaPromise) {
    schemaPromise = env.DB.batch(SCHEMA.map((sql) => env.DB.prepare(sql))).catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store' },
  });

const bad = (message, status = 400) => json({ error: message }, status);

const WORK_SELECT = `SELECT c.*, COALESCE(p.name, 'Creator') AS author_name, COALESCE(p.color, '#0A84FF') AS author_color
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

async function ensureProfile(env, user) {
  const name = cleanText(user.name || user.email?.split('@')[0] || 'Creator', 32) || 'Creator';
  await env.DB.prepare(
    `INSERT OR IGNORE INTO profiles (user_id, name, bio, color, created_at) VALUES (?, ?, '', ?, ?)`,
  )
    .bind(user.sub, name, colorFor(user.sub), Date.now())
    .run();
}

async function readProfile(env, sub) {
  return env.DB.prepare(
    `SELECT p.user_id, p.name, p.bio, p.color,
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

async function handleUpload(request, env, auth, existing) {
  const user = await auth.getUser(request);
  if (!user) return bad('Sign in required', 401);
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

  // An image work with no cover uses the image itself as the cover.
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
      `UPDATE creations SET title = ?, tagline = ?, category = ?, kind = ?, cover_key = ?, file_key = ?, file_name = ?, file_type = ?, file_size = ?, status = ?, pledge = ?, updated_at = ? WHERE id = ? AND author_id = ?`,
    )
      .bind(title, tagline, category, kind, coverKey, fileKey, fileName, fileType, fileSize, status, pledge || existing.pledge || '', now, id, user.sub)
      .run();
  } else {
    await env.DB.prepare(
      `INSERT INTO creations (id, author_id, title, tagline, category, kind, cover_key, file_key, file_name, file_type, file_size, status, pledge, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(id, user.sub, title, tagline, category, kind, coverKey, fileKey, fileName, fileType, fileSize, status, pledge, now, now)
      .run();
  }

  const row = await env.DB.prepare(`${WORK_SELECT} WHERE c.id = ?`).bind(id).first();
  return json({ work: toWork(row) });
}

async function serveFile(request, env, auth, id, which) {
  const row = await env.DB.prepare(`SELECT id, author_id, status, kind, cover_key, file_key, file_name, file_type, updated_at FROM creations WHERE id = ?`).bind(id).first();
  if (!row) return bad('Not found', 404);
  if (row.status !== 'published') {
    const user = await auth.getUser(request);
    if (!user || user.sub !== row.author_id) return bad('Not found', 404);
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
    // Sandbox uploaded pages and SVGs so their scripts run in an opaque origin.
    if (row.kind === 'html' || /svg/.test(type)) {
      headers.set('content-security-policy', 'sandbox allow-scripts allow-forms allow-modals allow-popups allow-downloads');
    }
  }
  return new Response(obj.body, { status: 200, headers });
}

async function handleApi(request, env, auth, url) {
  await ensureSchema(env);
  const method = request.method.toUpperCase();
  const path = url.pathname;
  const mutating = method !== 'GET' && method !== 'HEAD';
  if (mutating && !isSameOriginRequest(request, env.APP_ORIGIN)) {
    return bad('This request must come from the site.', 403);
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
    return serveFile(request, env, auth, m[1], m[2]);
  }

  m = path.match(/^\/api\/works\/([a-z0-9_]+)\/view$/);
  if (method === 'POST' && m) {
    await env.DB.prepare(`UPDATE creations SET views_count = views_count + 1 WHERE id = ? AND status = 'published'`).bind(m[1]).run();
    return json({ ok: true });
  }

  // ---- signed-in user ----
  if (path === '/api/me') {
    const user = await auth.getUser(request);
    if (!user) return bad('Sign in required', 401);
    await ensureProfile(env, user);
    const [profileRow, mine, likes, follows] = await env.DB.batch([
      env.DB.prepare(
        `SELECT p.user_id, p.name, p.bio, p.color,
          (SELECT COUNT(*) FROM follows f WHERE f.author_id = p.user_id) AS followers,
          (SELECT COUNT(*) FROM follows f WHERE f.follower_id = p.user_id) AS following_count
         FROM profiles p WHERE p.user_id = ?`,
      ).bind(user.sub),
      env.DB.prepare(`${WORK_SELECT} WHERE c.author_id = ? ORDER BY c.updated_at DESC`).bind(user.sub),
      env.DB.prepare(`SELECT creation_id FROM likes WHERE user_id = ?`).bind(user.sub),
      env.DB.prepare(`SELECT author_id FROM follows WHERE follower_id = ?`).bind(user.sub),
    ]);
    return json({
      user: { sub: user.sub, name: user.name || '', email: user.email || '', picture: user.picture || '' },
      profile: toProfile(profileRow.results?.[0]),
      works: (mine.results || []).map(toWork),
      liked: (likes.results || []).map((r) => r.creation_id),
      following: (follows.results || []).map((r) => r.author_id),
    });
  }

  const user = await auth.getUser(request);
  if (!user) return bad('Sign in required', 401);

  if (method === 'POST' && path === '/api/profile') {
    await ensureProfile(env, user);
    let body = {};
    try {
      body = await request.json();
    } catch {
      return bad('Bad request');
    }
    const name = cleanText(body.name, 32);
    const bio = cleanText(body.bio, 160);
    if (name.length < 2) return bad('Your name needs at least 2 characters.');
    await env.DB.prepare(`UPDATE profiles SET name = ?, bio = ? WHERE user_id = ?`).bind(name, bio, user.sub).run();
    return json({ profile: toProfile(await readProfile(env, user.sub)) });
  }

  if (method === 'POST' && path === '/api/works') {
    return handleUpload(request, env, auth, null);
  }

  m = path.match(/^\/api\/works\/([a-z0-9_]+)$/);
  if (m && method === 'POST') {
    const existing = await env.DB.prepare(`SELECT * FROM creations WHERE id = ?`).bind(m[1]).first();
    if (!existing) return bad('Not found', 404);
    if (existing.author_id !== user.sub) return bad('You can only change your own work.', 403);
    return handleUpload(request, env, auth, existing);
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
    try {
      body = await request.json();
    } catch {
      return bad('Bad request');
    }
    const target = cleanText(body.target, 80);
    const reason = cleanText(body.reason, 80);
    const details = cleanText(body.details, 500);
    if (!target || !reason) return bad('Pick a reason first.');
    const id = `r${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    await env.DB.prepare(`INSERT INTO reports (id, reporter_id, target, reason, details, created_at) VALUES (?, ?, ?, ?, ?, ?)`).bind(id, user.sub, target, reason, details, Date.now()).run();
    return json({ ok: true });
  }

  return bad('Not found', 404);
}

let cached = null;

function setup(env) {
  if (cached && cached.key === `${env.FREEBUFF_CLIENT_ID}|${env.APP_ORIGIN}`) return cached.handler;
  const auth = createFreebuffAuth({
    clientId: env.FREEBUFF_CLIENT_ID,
    issuer: env.FREEBUFF_ISSUER,
    baseUrl: env.APP_ORIGIN,
    scopes: ['openid', 'email', 'profile'],
  });
  const handler = auth.wrap(async (request, workerEnv) => {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, workerEnv, auth, url);
      } catch (err) {
        console.error('api error', err && err.message);
        return bad('Something went wrong. Please try again.', 500);
      }
    }
    return workerEnv.ASSETS.fetch(request);
  });
  cached = { key: `${env.FREEBUFF_CLIENT_ID}|${env.APP_ORIGIN}`, handler };
  return handler;
}

export { handleApi };

export default {
  fetch(request, env) {
    return setup(env)(request, env);
  },
};
