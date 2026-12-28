const ORIGIN = 'http://127.0.0.1:3000';
async function call(method, path, { cookie, json, form } = {}) {
  const h = {};
  if (cookie) h.cookie = `cf_session=${cookie}`;
  let body;
  if (form) body = form;
  else if (json !== undefined) { h['content-type'] = 'application/json'; body = JSON.stringify(json); }
  const r = await fetch(ORIGIN + path, { method, headers: h, body });
  const ct = r.headers.get('content-type') || '';
  const data = ct.includes('json') ? await r.json() : await r.text();
  return { r, data, setCookie: r.headers.get('set-cookie') };
}
const su = await call('POST', '/api/auth/signup', { json: { email: 'seed@test.dev', password: 'password123', name: 'Seeder' } });
const cookie = decodeURIComponent(su.setCookie.match(/cf_session=([^;]+)/)[1]);
console.log('signup', su.r.status);
for (let i = 0; i < 20; i++) {
  const form = new FormData();
  form.append('title', `Seeded Work ${i + 1}`);
  form.append('tagline', `A seeded work number ${i + 1}`);
  form.append('category', ['Art','Story','Game','Music','Video','Comic','Other'][i % 7]);
  form.append('status', 'published');
  form.append('pledge', '1');
  form.append('file', new File(['hello world'], `work${i}.txt`, { type: 'text/plain' }));
  const r = await call('POST', '/api/works', { cookie, form });
  if (r.r.status !== 200) console.log('upload fail', i, r.r.status, r.data);
}
const feed = await call('GET', '/api/works');
console.log('feed count:', feed.data.works.length);