// Local API test: in-memory SQLite stands in for D1, a Map stands in for R2,
// and handleApi runs with cookie-based auth. Run: node scripts/test-api.mjs
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { handleApi } from '../worker/index.js';

class Stmt {
  constructor(db, sql, params = []) {
    this.db = db;
    this.sql = sql;
    this.params = params;
  }
  bind(...p) {
    return new Stmt(this.db, this.sql, p);
  }
  async first() {
    return this.db.prepare(this.sql).get(...this.params) ?? null;
  }
  async all() {
    return { results: this.db.prepare(this.sql).all(...this.params), success: true };
  }
  async run() {
    const r = this.db.prepare(this.sql).run(...this.params);
    return { success: true, meta: { changes: r.changes } };
  }
}
class D1 {
  constructor() {
    this.db = new DatabaseSync(':memory:');
  }
  prepare(sql) {
    return new Stmt(this.db, sql);
  }
  async batch(stmts) {
    return Promise.all(stmts.map((s) => (/^\s*(SELECT|WITH)/i.test(s.sql) ? s.all() : s.run())));
  }
}
class R2 {
  constructor() {
    this.map = new Map();
  }
  async put(key, data, opts = {}) {
    let bytes;
    if (data instanceof ArrayBuffer) bytes = new Uint8Array(data);
    else if (ArrayBuffer.isView(data)) bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    else if (data && typeof data.arrayBuffer === 'function') bytes = new Uint8Array(await data.arrayBuffer());
    else bytes = new TextEncoder().encode(String(data));
    this.map.set(key, { bytes, httpMetadata: opts.httpMetadata || {} });
  }
  async get(key) {
    const v = this.map.get(key);
    if (!v) return null;
    return {
      body: new Blob([v.bytes]).stream(),
      httpMetadata: v.httpMetadata,
      arrayBuffer: async () => v.bytes.slice().buffer,
    };
  }
  async delete(key) {
    this.map.delete(key);
  }
}

const ORIGIN = 'https://createforge.test';
const env = { DB: new D1(), FILES: new R2(), APP_ORIGIN: ORIGIN, ASSETS: { fetch: async () => new Response('asset') } };

async function call(method, path, { cookie = null, json, form, headers = {}, origin = ORIGIN } = {}) {
  const h = new Headers(headers);
  if (origin) h.set('origin', origin);
  if (cookie) h.set('cookie', `cf_session=${cookie}`);
  let body;
  if (form) body = form;
  else if (json !== undefined) {
    h.set('content-type', 'application/json');
    body = JSON.stringify(json);
  }
  const req = new Request(`${ORIGIN}${path}`, { method, headers: h, body });
  const res = await handleApi(req, env, new URL(req.url));
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json() : await res.text();
  return { res, data };
}

async function signupUser(name) {
  const email = `${name}@test.dev`;
  const r = await call('POST', '/api/auth/signup', { json: { email, password: 'password123', name: `User ${name}` } });
  assert.equal(r.res.status, 200, JSON.stringify(r.data));
  const setCookie = r.res.headers.get('set-cookie') || '';
  const m = setCookie.match(/cf_session=([^;]+)/);
  assert.ok(m, 'signup sets session cookie');
  return { name, email, id: r.data.user.sub, cookie: decodeURIComponent(m[1]) };
}

// 1. empty feed creates the schema
let r = await call('GET', '/api/works');
assert.equal(r.res.status, 200);
assert.deepEqual(r.data.works, []);

const alice = await signupUser('alice');
const bob = await signupUser('bob');

// 2. auth + pledge + csrf checks
r = await call('POST', '/api/works', { form: new FormData() });
assert.equal(r.res.status, 401);
r = await call('POST', '/api/works', { cookie: alice.cookie, origin: 'https://evil.test', form: new FormData() });
assert.equal(r.res.status, 403);
r = await call('GET', '/api/me');
assert.equal(r.res.status, 401);
r = await call('GET', '/api/me', { cookie: alice.cookie });
assert.equal(r.res.status, 200);
assert.equal(r.data.profile.name, 'User alice');

// 3. publish HTML work
const htmlForm = new FormData();
htmlForm.append('title', 'My Tiny Game');
htmlForm.append('tagline', 'A small hand-coded game');
htmlForm.append('category', 'Game');
htmlForm.append('status', 'published');
htmlForm.append('file', new File(['<html><body><h1>Hi</h1><script>parent.postMessage(1,"*")</script></body></html>'], 'game.html', { type: 'text/html' }));
r = await call('POST', '/api/works', { cookie: alice.cookie, form: htmlForm });
assert.equal(r.res.status, 400, 'publish needs the pledge');
assert.match(r.data.error, /human-made/i);

const htmlForm2 = new FormData();
htmlForm2.append('title', 'My Tiny Game');
htmlForm2.append('tagline', 'A small hand-coded game');
htmlForm2.append('category', 'Game');
htmlForm2.append('status', 'published');
htmlForm2.append('pledge', '1');
htmlForm2.append('file', new File(['<html><body><h1>Hi</h1></body></html>'], 'game.html', { type: 'text/html' }));
r = await call('POST', '/api/works', { cookie: alice.cookie, form: htmlForm2 });
assert.equal(r.res.status, 200, JSON.stringify(r.data));
const game = r.data.work;
assert.equal(game.kind, 'html');
assert.equal(game.status, 'published');
assert.equal(game.hasFile, true);

// 4. public feed + file serving with sandbox header
r = await call('GET', '/api/works');
assert.equal(r.data.works.length, 1);
r = await call('GET', `/api/file/${game.id}/content`);
assert.equal(r.res.status, 200);
assert.match(r.res.headers.get('content-type'), /text\/html/);
assert.match(r.res.headers.get('content-security-policy'), /sandbox/);
assert.match(r.data, /My Tiny Game|Hi/);

// 5. image upload uses itself as cover, drafts stay private
const imgForm = new FormData();
imgForm.append('title', 'Ink Drawing');
imgForm.append('tagline', 'Drawn by hand');
imgForm.append('category', 'Art');
imgForm.append('status', 'published');
imgForm.append('pledge', '1');
imgForm.append('file', new File([new Uint8Array([137, 80, 78, 71])], 'drawing.png', { type: 'image/png' }));
r = await call('POST', '/api/works', { cookie: alice.cookie, form: imgForm });
assert.equal(r.res.status, 200, JSON.stringify(r.data));
const img = r.data.work;
assert.equal(img.kind, 'image');
assert.ok(img.cover, 'image gets an auto cover');
r = await call('GET', img.cover);
assert.equal(r.res.status, 200);
assert.equal(r.res.headers.get('content-type'), 'image/png');

const draftForm = new FormData();
draftForm.append('title', 'Secret Draft');
draftForm.append('status', 'draft');
draftForm.append('file', new File(['draft text'], 'note.txt', { type: 'text/plain' }));
r = await call('POST', '/api/works', { cookie: alice.cookie, form: draftForm });
assert.equal(r.res.status, 200, JSON.stringify(r.data));
const draft = r.data.work;
r = await call('GET', '/api/works');
assert.equal(r.data.works.length, 2, 'draft is not in the public feed');
r = await call('GET', `/api/file/${draft.id}/content`);
assert.equal(r.res.status, 404, 'draft file hidden from guests');
r = await call('GET', `/api/file/${draft.id}/content`, { cookie: alice.cookie });
assert.equal(r.res.status, 200);
r = await call('GET', `/api/file/${draft.id}/content`, { cookie: bob.cookie });
assert.equal(r.res.status, 404);

// 6. likes, follows, views, reports
r = await call('POST', `/api/works/${game.id}/like`, { cookie: bob.cookie });
assert.deepEqual(r.data, { liked: true, likes: 1 });
r = await call('POST', `/api/works/${draft.id}/like`, { cookie: bob.cookie });
assert.equal(r.res.status, 404);
r = await call('POST', `/api/works/${game.id}/like`, { cookie: bob.cookie });
assert.deepEqual(r.data, { liked: false, likes: 0 });
r = await call('POST', `/api/creators/${alice.id}/follow`, { cookie: bob.cookie });
assert.deepEqual(r.data, { following: true, followers: 1 });
r = await call('POST', `/api/works/${game.id}/view`);
assert.equal(r.res.status, 200);
r = await call('POST', '/api/reports', { cookie: bob.cookie, json: { target: `creation:${game.id}`, reason: 'AI-generated content', details: 'check this' } });
assert.equal(r.res.status, 200);
r = await call('GET', `/api/creators/${alice.id}`);
assert.equal(r.data.profile.followers, 1);
assert.equal(r.data.works.length, 2);
const row = env.DB.db.prepare('SELECT views_count, likes_count FROM creations WHERE id = ?').get(game.id);
assert.equal(row.views_count, 1);
assert.equal(env.DB.db.prepare('SELECT COUNT(*) AS n FROM reports').get().n, 1);

// 7. update: another user cannot edit or delete; owner can
const editForm = new FormData();
editForm.append('title', 'My Tiny Game v2');
editForm.append('tagline', 'Updated');
editForm.append('category', 'Game');
editForm.append('status', 'published');
editForm.append('pledge', '1');
r = await call('POST', `/api/works/${game.id}`, { cookie: bob.cookie, form: editForm });
assert.equal(r.res.status, 403);
r = await call('POST', `/api/works/${game.id}`, { cookie: alice.cookie, form: editForm });
assert.equal(r.res.status, 200, JSON.stringify(r.data));
assert.equal(r.data.work.title, 'My Tiny Game v2');
assert.equal(r.data.work.hasFile, true, 'file kept on metadata edit');
r = await call('DELETE', `/api/works/${game.id}`, { cookie: bob.cookie });
assert.equal(r.res.status, 403);
r = await call('DELETE', `/api/works/${game.id}`, { cookie: alice.cookie });
assert.equal(r.res.status, 200);
r = await call('GET', `/api/works/${game.id}`);
assert.equal(r.res.status, 404);
assert.equal(env.FILES.map.has(`files/${game.id}`), false, 'files removed with the work');

// 8. profile update
r = await call('POST', '/api/profile', { cookie: alice.cookie, json: { name: 'Alice Maker', bio: 'I paint.' } });
assert.equal(r.res.status, 200);
assert.equal(r.data.profile.name, 'Alice Maker');
r = await call('POST', '/api/profile', { cookie: alice.cookie, json: { name: 'A', bio: '' } });
assert.equal(r.res.status, 400);

// 9. password change
const extraSession = await call('POST', '/api/auth/signin', { json: { email: alice.email, password: 'password123' } });
const extraCookie = decodeURIComponent((extraSession.res.headers.get('set-cookie') || '').match(/cf_session=([^;]+)/)[1]);
r = await call('POST', '/api/auth/password', { cookie: alice.cookie, json: { current: 'password123', next: 'newpassword123' } });
assert.equal(r.res.status, 200, JSON.stringify(r.data));
r = await call('POST', '/api/auth/signin', { json: { email: alice.email, password: 'password123' } });
assert.equal(r.res.status, 401);
r = await call('GET', '/api/me', { cookie: extraCookie });
assert.equal(r.res.status, 401, 'other sessions revoked after password change');
r = await call('POST', '/api/auth/signin', { json: { email: alice.email, password: 'newpassword123' } });
assert.equal(r.res.status, 200);

console.log('API tests passed: schema, auth, CSRF, upload, cover, draft privacy, likes, follows, views, reports, edit, delete, profile, password');
