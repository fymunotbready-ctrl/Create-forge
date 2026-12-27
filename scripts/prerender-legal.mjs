// Writes static public pages for /privacy and /terms after `vite build`.
// Content comes from src/data/legal.ts, the same source as the in-app screens.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PRIVACY, TERMS, LEGAL_META, LEGAL_UPDATED, SUPPORT_EMAIL } from '../src/data/legal.ts';

const DIST = path.resolve('dist');

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Escaped text -> HTML, with the support email turned into a mailto link.
const withEmail = (s) =>
  esc(s).replaceAll(esc(SUPPORT_EMAIL), `<a class="mail" href="mailto:${esc(SUPPORT_EMAIL)}">${esc(SUPPORT_EMAIL)}</a>`);

const CSS = `
:root{color-scheme:dark}
*{box-sizing:border-box}
html,body{margin:0}
body{
  min-height:100vh;
  background:radial-gradient(80% 42% at 18% 0%,rgba(130,88,255,.2),transparent 68%),radial-gradient(60% 36% at 100% 100%,rgba(61,125,255,.14),transparent 70%),#0b0810;
  color:#f7f5fb;
  font-family:Inter,-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,sans-serif;
  line-height:1.6;
  -webkit-font-smoothing:antialiased;
}
a{color:inherit}
.wrap{max-width:720px;margin:0 auto;padding:24px 24px calc(56px + env(safe-area-inset-bottom))}
.top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:36px}
.brand{font-family:Sacramento,"Snell Roundhand",cursive;font-size:27px;line-height:1;text-decoration:none;color:#f5f5f7}
.back{display:inline-flex;align-items:center;gap:8px;height:42px;padding:0 16px;border-radius:999px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);  text-decoration:none;font-size:13.5px;font-weight:600;white-space:nowrap;backdrop-filter:blur(22px) saturate(180%);-webkit-backdrop-filter:blur(22px) saturate(180%)}
.label{font-size:11.5px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:#8b8b93}
h1{font-size:clamp(32px,6vw,44px);line-height:1.02;letter-spacing:-.04em;font-weight:800;margin:10px 0 0}
.updated{color:#a1a1aa;font-size:13.5px;margin:10px 0 0}
main{margin-top:30px;display:flex;flex-direction:column;gap:22px}
section h2{font-size:17px;letter-spacing:-.02em;margin:0;font-weight:700}
section p{margin:8px 0 0;font-size:15px;color:#bdb7c9}
.mail{color:#9db8ff;font-weight:600;text-decoration:underline;text-underline-offset:2px;word-break:break-word}
.cta-row{display:flex;justify-content:center;margin-top:36px}
.cta{display:inline-flex;align-items:center;justify-content:center;width:100%;max-width:320px;height:52px;border-radius:999px;background:linear-gradient(180deg,rgba(255,255,255,.22),rgba(255,255,255,0) 52%),#3d7dff;color:#fff;font-weight:700;font-size:15px;text-decoration:none;box-shadow:0 14px 34px -10px rgba(61,125,255,.7),inset 0 1px 0 rgba(255,255,255,.5)}
footer{margin-top:40px;padding-top:20px;border-top:1px solid rgba(255,255,255,.08);display:flex;flex-wrap:wrap;gap:8px 20px;font-size:13px;color:#8b8b93}
footer a{color:#b4b4bd;text-decoration:none}
footer a:hover,.back:hover{color:#fff}
@media (max-width:560px){.wrap{padding:16px 20px calc(44px + env(safe-area-inset-bottom))}.top{margin-bottom:30px}}
`.trim();

function renderPage(kind) {
  const meta = LEGAL_META[kind];
  const sections = kind === 'privacy' ? PRIVACY : TERMS;
  const otherKind = kind === 'privacy' ? 'terms' : 'privacy';
  const other = LEGAL_META[otherKind];
  const body = sections
    .map(
      (s) =>
        `      <section>\n        <h2>${esc(s.heading)}</h2>\n${s.body.map((p) => `        <p>${withEmail(p)}</p>`).join('\n')}\n      </section>`,
    )
    .join('\n');

  return `<!doctype html>
<html lang="en" data-theme="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#0B0810" />
    <meta name="color-scheme" content="dark" />
    <meta name="description" content="${esc(meta.description)}" />
    <meta property="og:title" content="${esc(meta.title)}" />
    <meta property="og:description" content="${esc(meta.description)}" />
    <meta property="og:type" content="website" />
    <title>${esc(meta.title)}</title>
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400;14..32,500;14..32,600;14..32,700;14..32,800&family=Sacramento&display=swap"
      rel="stylesheet"
    />
    <style>${CSS}</style>
  </head>
  <body>
    <div class="wrap">
      <header class="top">
        <a class="brand" href="/">CreateForge</a>
        <a class="back" href="/" aria-label="Back to CreateForge">← Open the app</a>
      </header>
      <div class="label">Legal</div>
      <h1>${esc(meta.heading)}</h1>
      <p class="updated">Last updated ${esc(LEGAL_UPDATED)} · CreateForge 1.0</p>
      <main>
${body}
      </main>
      <div class="cta-row"><a class="cta" href="/">Open CreateForge</a></div>
      <footer>
        <span>© ${new Date().getFullYear()} CreateForge</span>
        <a href="${other.path}">${esc(other.heading)}</a>
        <a href="/">Home</a>
        <a class="mail" href="mailto:${esc(SUPPORT_EMAIL)}">${esc(SUPPORT_EMAIL)}</a>
      </footer>
    </div>
  </body>
</html>
`;
}

for (const kind of ['privacy', 'terms']) {
  const html = renderPage(kind);
  const dir = path.join(DIST, kind);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'index.html'), html, 'utf8');
  await writeFile(path.join(DIST, `${kind}.html`), html, 'utf8');
  console.log(`prerendered /${kind} (${html.length} bytes)`);
}
