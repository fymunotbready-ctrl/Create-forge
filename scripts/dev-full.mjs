import { createServer as createHttpServer } from 'node:http';
import { createServer as createViteServer } from 'vite';
import { handleApi } from '../worker/index.js';

class Stmt {
  constructor(db, sql, params = []) { this.db = db; this.sql = sql; this.params = params; }
  bind(...p) { return new Stmt(this.db, this.sql, p); }
  async first() { return this.db.prepare(this.sql).get(...this.params) ?? null; }
  async all() { return { results: this.db.prepare(this.sql).all(...this.params), success: true }; }
  async run() { const r = this.db.prepare(this.sql).run(...this.params); return { success: true, meta: { changes: r.changes } }; }
}
import { DatabaseSync } from 'node:sqlite';
class D1b {
  constructor() { this.db = new DatabaseSync(':memory:'); }
  prepare(sql) { return new Stmt(this.db, sql); }
  async batch(stmts) { return Promise.all(stmts.map((s) => (/^\s*(SELECT|WITH)/i.test(s.sql) ? s.all() : s.run()))); }
}
class R2 {
  constructor() { this.map = new Map(); }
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
    return { body: new Blob([v.bytes]).stream(), httpMetadata: v.httpMetadata, arrayBuffer: async () => v.bytes.slice().buffer };
  }
  async delete(key) { this.map.delete(key); }
}

const ORIGIN = process.env.APP_ORIGIN || 'https://pv-02678e8ea2ba-a37l-354bef0a-edf7-4c76-840f-62af28475583.freebuff.site';
const env = {
  DB: new D1b(),
  FILES: new R2(),
  APP_ORIGIN: ORIGIN,
  ASSETS: { fetch: async () => new Response('asset') },
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
  STRIPE_API_BASE: process.env.STRIPE_API_BASE,
  PLATFORM_FEE_BPS: process.env.PLATFORM_FEE_BPS,
};

const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });

const server = createHttpServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    try {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const buf = Buffer.concat(chunks);
      // Use the public preview origin for the request URL, like a real deployment.
      const webUrl = new URL(`${url.pathname}${url.search}`, ORIGIN);
      const webReq = new Request(webUrl, {
        method: req.method,
        headers: req.headers,
        body: buf.length && req.method !== 'GET' && req.method !== 'HEAD' ? buf : undefined,
      });
      const r = await handleApi(webReq, env, url);
      const out = await r.arrayBuffer();
      res.statusCode = r.status;
      r.headers.forEach((v, k) => res.setHeader(k, v));
      res.end(Buffer.from(out));
    } catch (e) {
      res.statusCode = 500;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ error: e.message }));
    }
    return;
  }
  vite.middlewares(req, res, () => {
    res.statusCode = 404;
    res.end('not found');
  });
});

server.on('upgrade', (req, socket, head) => vite.ws.handleUpgrade(req, socket, head));
server.listen(3000, '0.0.0.0', () => {
  console.log('dev-full ready on http://0.0.0.0:3000');
});
